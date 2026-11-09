import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { FirestoreDB } from "@/lib/firestore-db";
import { GoogleBusinessService } from "@/lib/google-business";

export async function GET(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    const { isConfigured } = GoogleBusinessService.getOAuthConfig();
    if (!isConfigured) {
      return NextResponse.json({
        success: false,
        error: "Google OAuth credentials (GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET) are not set in .env.",
        isConfigured: false,
      }, { status: 400 });
    }

    let business: any = null;
    if (session.businessSlug) {
      business = await FirestoreDB.getBusinessBySlug(session.businessSlug);
    }
    if (!business) {
      business = await FirestoreDB.getBusinessByUserId(session.userId);
    }

    const slug = business?.slug || session.businessSlug || "business";
    const authUrl = GoogleBusinessService.getAuthUrl({ slug, returnUrl: "/reviews" });

    return NextResponse.json({
      success: true,
      url: authUrl,
    });
  } catch (error: any) {
    console.error("GET /api/google-business/auth error:", error);
    return NextResponse.json(
      { success: false, error: error?.message || "Failed to initiate Google Business authentication." },
      { status: 500 }
    );
  }
}
