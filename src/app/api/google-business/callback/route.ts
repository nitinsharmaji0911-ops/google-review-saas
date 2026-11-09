import { NextRequest, NextResponse } from "next/server";
import { GoogleBusinessService } from "@/lib/google-business";
import { FirestoreDB } from "@/lib/firestore-db";

export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const code = url.searchParams.get("code");
  const error = url.searchParams.get("error");
  const state = url.searchParams.get("state");

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || url.origin || "http://localhost:3000";

  if (error) {
    console.error("Google OAuth callback error:", error);
    return NextResponse.redirect(`${baseUrl}/reviews?error=${encodeURIComponent(error)}`);
  }

  if (!code) {
    return NextResponse.redirect(`${baseUrl}/reviews?error=Missing+authorization+code`);
  }

  let slug = "";
  try {
    if (state) {
      const decoded = JSON.parse(Buffer.from(state, "base64").toString("utf-8"));
      slug = decoded.slug || "";
    }
  } catch (err) {
    console.warn("Could not parse OAuth state:", err);
  }

  try {
    const tokens = await GoogleBusinessService.exchangeCodeForTokens(code);

    let business: any = null;
    if (slug) {
      business = await FirestoreDB.getBusinessBySlug(slug);
    }

    let accountId = "";
    let accountName = "";
    let locationId = "";
    let locationName = "";
    let locationTitle = "";

    // Attempt to discover account and location automatically
    try {
      const accounts = await GoogleBusinessService.fetchAccounts(tokens.accessToken);
      if (accounts && accounts.length > 0) {
        accountName = accounts[0].name; // e.g. "accounts/12345678"
        accountId = accountName.replace("accounts/", "");

        const locations = await GoogleBusinessService.fetchLocations(tokens.accessToken, accountName);
        if (locations && locations.length > 0) {
          locationName = locations[0].name; // e.g. "locations/87654321"
          locationId = locationName.replace("locations/", "");
          locationTitle = locations[0].title || business?.name || "Primary Location";
        }
      }
    } catch (gErr: any) {
      console.warn("Auto-discovery of GBP locations notice (may require GBP API quota):", gErr?.message);
    }

    const tokenExpiry = Date.now() + (tokens.expiresIn || 3600) * 1000;

    const googleBusinessData = {
      connected: true,
      connectedAt: new Date().toISOString(),
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken || business?.googleBusiness?.refreshToken || "",
      tokenExpiry,
      accountId: accountId || business?.googleBusiness?.accountId || "",
      accountName: accountName || business?.googleBusiness?.accountName || "",
      locationId: locationId || business?.googleBusiness?.locationId || "",
      locationName: locationName || business?.googleBusiness?.locationName || "",
      locationTitle: locationTitle || business?.name || "Main Location",
    };

    if (business) {
      await FirestoreDB.saveBusiness({
        ...business,
        googleBusiness: googleBusinessData,
      });
    }

    return NextResponse.redirect(`${baseUrl}/reviews?connected=true`);
  } catch (err: any) {
    console.error("Error processing Google Business callback:", err);
    return NextResponse.redirect(`${baseUrl}/reviews?error=${encodeURIComponent(err?.message || "OAuth exchange failed")}`);
  }
}
