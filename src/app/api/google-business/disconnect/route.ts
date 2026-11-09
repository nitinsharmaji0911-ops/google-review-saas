import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { FirestoreDB } from "@/lib/firestore-db";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession();
    if (!session || !session.userId) {
      return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });
    }

    let business: any = null;
    if (session.businessSlug) {
      business = await FirestoreDB.getBusinessBySlug(session.businessSlug);
    }
    if (!business) {
      business = await FirestoreDB.getBusinessByUserId(session.userId);
    }

    if (!business) {
      return NextResponse.json({ success: false, error: "Business not found." }, { status: 404 });
    }

    await FirestoreDB.saveBusiness({
      ...business,
      googleBusiness: {
        connected: false,
        accessToken: "",
        refreshToken: "",
        tokenExpiry: 0,
        accountId: "",
        locationId: "",
      },
    });

    return NextResponse.json({
      success: true,
      message: "Google Business Profile disconnected successfully.",
    });
  } catch (error: any) {
    console.error("POST /api/google-business/disconnect error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to disconnect Google Business Profile." },
      { status: 500 }
    );
  }
}
