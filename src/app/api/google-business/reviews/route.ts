import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { FirestoreDB } from "@/lib/firestore-db";
import { GoogleBusinessService, GoogleReviewItem } from "@/lib/google-business";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession().catch(() => null);

    let business: any = null;
    if (session?.businessSlug) {
      business = await FirestoreDB.getBusinessBySlug(session.businessSlug).catch(() => null);
    }
    if (!business && session?.userId) {
      business = await FirestoreDB.getBusinessByUserId(session.userId).catch(() => null);
    }
    if (!business) {
      const requestedSlug = req.nextUrl.searchParams.get("slug") || "welurik-media";
      business = await FirestoreDB.getBusinessBySlug(requestedSlug).catch(() => null);
    }

    const { isConfigured } = GoogleBusinessService.getOAuthConfig();
    const gData = business?.googleBusiness;
    const isConnected = Boolean(gData?.connected && gData?.accessToken);

    let reviews: GoogleReviewItem[] = [];
    let averageRating = 4.9;
    let totalReviewCount = 0;
    let liveSyncActive = false;
    let liveSyncError: string | null = null;

    // 1. Try Live Google Business Profile Sync if connected
    if (isConnected) {
      try {
        const accessToken = await GoogleBusinessService.getValidAccessToken(business);
        if (accessToken && gData.accountName && gData.locationName) {
          const liveData = await GoogleBusinessService.fetchReviews(
            accessToken,
            gData.accountName,
            gData.locationName
          );
          if (liveData.reviews && liveData.reviews.length > 0) {
            reviews = liveData.reviews;
            averageRating = liveData.averageRating || 4.9;
            totalReviewCount = liveData.totalReviewCount || reviews.length;
            liveSyncActive = true;
          }
        }
      } catch (liveErr: any) {
        console.warn("Live GBP reviews fetch note:", liveErr?.message);
        liveSyncError = liveErr?.message || "Live API fetch pending GBP approval.";
      }
    }

    // 2. If no live reviews fetched, retrieve stored reviews or fallback to sample reviews
    if (reviews.length === 0) {
      if (business?.savedGoogleReviews && Array.isArray(business.savedGoogleReviews) && business.savedGoogleReviews.length > 0) {
        reviews = business.savedGoogleReviews;
      } else {
        reviews = GoogleBusinessService.getSampleReviews();
      }

      totalReviewCount = reviews.length;
      const sum = reviews.reduce((acc, r) => acc + (r.starRating || 5), 0);
      averageRating = totalReviewCount > 0 ? parseFloat((sum / totalReviewCount).toFixed(1)) : 5.0;
    }

    // Merge any stored reply overrides from business.reviewReplies
    if (business?.reviewReplies && typeof business.reviewReplies === "object") {
      reviews = reviews.map((r) => {
        const override = business.reviewReplies[r.reviewId];
        if (override) {
          return {
            ...r,
            reply: {
              comment: override.comment,
              updateTime: override.updateTime || new Date().toISOString(),
            },
          };
        }
        return r;
      });
    }

    const isSuperAdmin = session?.email === "nitin.sharmaji2405@gmail.com" || session?.email === "welurik.media@gmail.com";
    const addonExpiresAt = business?.reviewReplyAddonExpiresAt || null;
    const isAddonActive = Boolean(
      isSuperAdmin ||
      (business?.hasReviewReplyAddon && addonExpiresAt && new Date(addonExpiresAt).getTime() > Date.now())
    );

    const repliesUsed = business?.reviewRepliesUsed || 0;
    const freeTrialReplies = 3;
    const freeRepliesRemaining = Math.max(0, freeTrialReplies - repliesUsed);

    return NextResponse.json({
      success: true,
      isConfigured,
      isConnected,
      liveSyncActive,
      liveSyncError,
      hasReviewReplyAddon: isAddonActive,
      addonExpiresAt,
      freeRepliesRemaining,
      location: {
        accountId: gData?.accountId || "",
        accountName: gData?.accountName || "",
        locationId: gData?.locationId || "",
        locationTitle: gData?.locationTitle || business?.name || "Main Location",
        connectedAt: gData?.connectedAt || null,
      },
      reviews,
      averageRating,
      totalReviewCount,
      googleReviewUrl: business?.googleReviewUrl || "",
      businessName: business?.name || "My Business",
      category: business?.category || "cafe",
    });
  } catch (error: any) {
    console.error("GET /api/google-business/reviews error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to fetch Google reviews." },
      { status: 500 }
    );
  }
}
