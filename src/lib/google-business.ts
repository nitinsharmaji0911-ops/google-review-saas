import { FirestoreDB, FirestoreREST } from "./firestore-db";

export interface GoogleBusinessTokenData {
  accessToken: string;
  refreshToken?: string;
  tokenExpiry: number; // Unix timestamp in ms
  accountId?: string;
  accountName?: string;
  locationId?: string;
  locationTitle?: string;
  connected: boolean;
  connectedAt?: string;
}

export interface GoogleReviewItem {
  reviewId: string;
  reviewerName: string;
  reviewerPhotoUrl?: string;
  starRating: number; // 1 to 5
  comment: string;
  createTime: string;
  updateTime?: string;
  reply?: {
    comment: string;
    updateTime?: string;
  };
  isSample?: boolean;
}

const DEFAULT_SAMPLE_REVIEWS: GoogleReviewItem[] = [
  {
    reviewId: "sample_rev_1",
    reviewerName: "Rahul Sharma",
    starRating: 5,
    comment: "Outstanding experience! The staff was incredibly welcoming, service was prompt, and the quality exceeded all expectations. Highly recommended to everyone in the city!",
    createTime: new Date(Date.now() - 1000 * 60 * 60 * 18).toISOString(),
    isSample: true,
  },
  {
    reviewId: "sample_rev_2",
    reviewerName: "Priya Patel",
    starRating: 5,
    comment: "Visited yesterday with family. Beautiful atmosphere, courteous team, and great attention to detail. Will definitely be a regular customer from now on.",
    createTime: new Date(Date.now() - 1000 * 60 * 60 * 42).toISOString(),
    reply: {
      comment: "Thank you so much Priya! We're thrilled that you and your family had a wonderful time. Looking forward to welcoming you back soon!",
      updateTime: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
    },
    isSample: true,
  },
  {
    reviewId: "sample_rev_3",
    reviewerName: "Ankit Verma",
    starRating: 4,
    comment: "Good overall service and great quality. It took slightly longer during peak hours, but the staff managed it well. Worth visiting.",
    createTime: new Date(Date.now() - 1000 * 60 * 60 * 72).toISOString(),
    isSample: true,
  },
  {
    reviewId: "sample_rev_4",
    reviewerName: "Sneha Mukherjee",
    starRating: 2,
    comment: "Disappointed with the turnaround time on our ad graphics. Had to follow up twice and the initial drafts were not aligned with our brief.",
    createTime: new Date(Date.now() - 1000 * 60 * 60 * 96).toISOString(),
    isSample: true,
  },
  {
    reviewId: "sample_rev_5",
    reviewerName: "Vikram Malhotra",
    starRating: 5,
    comment: "Best digital marketing agency we have worked with! Meta ads ROI jumped from 1.8x to 4.2x within the first 45 days. Transparent reporting and very responsive team.",
    createTime: new Date(Date.now() - 1000 * 60 * 60 * 120).toISOString(),
    isSample: true,
  },
  {
    reviewId: "sample_rev_6",
    reviewerName: "Pooja Deshmukh",
    starRating: 5,
    comment: "Our new Shopify store and landing page designed by Welurik look absolutely world-class. Our customer conversion rate doubled right after launch!",
    createTime: new Date(Date.now() - 1000 * 60 * 60 * 150).toISOString(),
    reply: {
      comment: "Thank you Pooja! We loved building your high-converting Shopify store and watching your conversions double. Cheers to more growth ahead!",
      updateTime: new Date(Date.now() - 1000 * 60 * 60 * 140).toISOString(),
    },
    isSample: true,
  },
];

export class GoogleBusinessService {
  /**
   * Helper to get Google OAuth Client configuration
   */
  static getOAuthConfig() {
    const clientId = process.env.GOOGLE_CLIENT_ID || process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID || "";
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET || "";
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
    const redirectUri = `${baseUrl.replace(/\/$/, "")}/api/google-business/callback`;

    return {
      clientId,
      clientSecret,
      redirectUri,
      isConfigured: Boolean(clientId && clientSecret),
    };
  }

  /**
   * Generates Google OAuth consent URL with offline access and GBP scope
   */
  static getAuthUrl(stateData: { slug: string; returnUrl?: string }): string {
    const { clientId, redirectUri } = this.getOAuthConfig();
    if (!clientId) {
      throw new Error("Google Client ID is not configured in environment variables (GOOGLE_CLIENT_ID).");
    }

    const state = Buffer.from(JSON.stringify(stateData)).toString("base64");
    const scopes = [
      "openid",
      "email",
      "profile",
      "https://www.googleapis.com/auth/business.manage",
    ].join(" ");

    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "code",
      scope: scopes,
      access_type: "offline",
      prompt: "consent",
      state,
    });

    return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  }

  /**
   * Exchanges authorization code for access and refresh tokens
   */
  static async exchangeCodeForTokens(code: string): Promise<{
    accessToken: string;
    refreshToken?: string;
    expiresIn: number;
  }> {
    const { clientId, clientSecret, redirectUri } = this.getOAuthConfig();
    if (!clientId || !clientSecret) {
      throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be configured.");
    }

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: redirectUri,
        grant_type: "authorization_code",
      }),
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(data.error_description || data.error || "Failed to exchange Google OAuth code.");
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in || 3600,
    };
  }

  /**
   * Refreshes access token if expired
   */
  static async refreshAccessToken(refreshToken: string): Promise<{ accessToken: string; expiresIn: number }> {
    const { clientId, clientSecret } = this.getOAuthConfig();
    if (!clientId || !clientSecret) {
      throw new Error("GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are required to refresh tokens.");
    }

    const res = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: "refresh_token",
      }),
    });

    const data = await res.json();
    if (!res.ok || data.error) {
      throw new Error(data.error_description || data.error || "Failed to refresh Google access token.");
    }

    return {
      accessToken: data.access_token,
      expiresIn: data.expires_in || 3600,
    };
  }

  /**
   * Ensures business has a fresh access token, auto-refreshing if within 5 mins of expiry
   */
  static async getValidAccessToken(business: any): Promise<string | null> {
    const gData = business?.googleBusiness as GoogleBusinessTokenData | undefined;
    if (!gData || !gData.connected) {
      return null;
    }

    const now = Date.now();
    const expiry = gData.tokenExpiry || 0;

    // If token still valid for > 5 minutes
    if (gData.accessToken && expiry - now > 5 * 60 * 1000) {
      return gData.accessToken;
    }

    // Attempt token refresh
    if (gData.refreshToken) {
      try {
        const refreshed = await this.refreshAccessToken(gData.refreshToken);
        const updatedGData: GoogleBusinessTokenData = {
          ...gData,
          accessToken: refreshed.accessToken,
          tokenExpiry: Date.now() + refreshed.expiresIn * 1000,
        };

        // Persist updated token to business record
        await FirestoreDB.saveBusiness({
          ...business,
          googleBusiness: updatedGData,
        });

        return refreshed.accessToken;
      } catch (err) {
        console.error("Failed to auto-refresh Google token:", err);
      }
    }

    return gData.accessToken || null;
  }

  /**
   * Fetches Google Business accounts
   */
  static async fetchAccounts(accessToken: string): Promise<any[]> {
    const res = await fetch("https://mybusinessaccountmanagement.googleapis.com/v1/accounts", {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || "Failed to fetch Google Business accounts.");
    }

    const data = await res.json();
    return data.accounts || [];
  }

  /**
   * Fetches locations under a Google Business account
   */
  static async fetchLocations(accessToken: string, accountName: string): Promise<any[]> {
    const cleanAccountName = accountName.startsWith("accounts/") ? accountName : `accounts/${accountName}`;
    const url = `https://mybusinessbusinessinformation.googleapis.com/v1/${cleanAccountName}/locations?readMask=name,title,storefrontAddress,metadata`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || "Failed to fetch Google Business locations.");
    }

    const data = await res.json();
    return data.locations || [];
  }

  /**
   * Fetches reviews for a given Google Business location
   */
  static async fetchReviews(
    accessToken: string,
    accountName: string,
    locationName: string
  ): Promise<{ reviews: GoogleReviewItem[]; averageRating?: number; totalReviewCount?: number }> {
    const cleanAccountName = accountName.startsWith("accounts/") ? accountName : `accounts/${accountName}`;
    const cleanLocationName = locationName.startsWith("locations/") ? locationName : `locations/${locationName}`;

    const url = `https://mybusiness.googleapis.com/v4/${cleanAccountName}/${cleanLocationName}/reviews?pageSize=50`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || "Failed to fetch Google reviews from API.");
    }

    const data = await res.json();
    const rawReviews = data.reviews || [];

    const starMap: Record<string, number> = {
      ONE: 1,
      TWO: 2,
      THREE: 3,
      FOUR: 4,
      FIVE: 5,
    };

    const formattedReviews: GoogleReviewItem[] = rawReviews.map((r: any) => ({
      reviewId: r.reviewId || r.name?.split("/").pop() || `rev_${Date.now()}`,
      reviewerName: r.reviewer?.displayName || "Google Reviewer",
      reviewerPhotoUrl: r.reviewer?.profilePhotoUrl,
      starRating: starMap[r.starRating] || (typeof r.starRating === "number" ? r.starRating : 5),
      comment: r.comment || "",
      createTime: r.createTime || new Date().toISOString(),
      updateTime: r.updateTime,
      reply: r.reviewReply
        ? {
            comment: r.reviewReply.comment,
            updateTime: r.reviewReply.updateTime,
          }
        : undefined,
    }));

    return {
      reviews: formattedReviews,
      averageRating: data.averageRating,
      totalReviewCount: data.totalReviewCount || formattedReviews.length,
    };
  }

  /**
   * Replies to a Google Review via the Google My Business API
   */
  static async replyToReview(
    accessToken: string,
    accountName: string,
    locationName: string,
    reviewId: string,
    comment: string
  ): Promise<any> {
    const cleanAccountName = accountName.startsWith("accounts/") ? accountName : `accounts/${accountName}`;
    const cleanLocationName = locationName.startsWith("locations/") ? locationName : `locations/${locationName}`;

    const url = `https://mybusiness.googleapis.com/v4/${cleanAccountName}/${cleanLocationName}/reviews/${reviewId}/reply`;

    const res = await fetch(url, {
      method: "PUT",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ comment }),
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || "Failed to post review reply to Google Business API.");
    }

    return await res.json();
  }

  /**
   * Returns default sample reviews for instant testing/demo
   */
  static getSampleReviews(): GoogleReviewItem[] {
    return JSON.parse(JSON.stringify(DEFAULT_SAMPLE_REVIEWS));
  }
}
