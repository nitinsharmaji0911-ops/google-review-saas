import { NextRequest, NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { FirestoreDB } from "@/lib/firestore-db";
import { GoogleBusinessService } from "@/lib/google-business";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession().catch(() => null);

    const body = await req.json().catch(() => ({}));
    const { reviewId, comment } = body;

    if (!reviewId || typeof reviewId !== "string") {
      return NextResponse.json({ success: false, error: "Review ID is required." }, { status: 400 });
    }

    if (!comment || typeof comment !== "string" || !comment.trim()) {
      return NextResponse.json({ success: false, error: "Reply comment cannot be empty." }, { status: 400 });
    }

    let business: any = null;
    if (session?.businessSlug) {
      business = await FirestoreDB.getBusinessBySlug(session.businessSlug).catch(() => null);
    }
    if (!business && session?.userId) {
      business = await FirestoreDB.getBusinessByUserId(session.userId).catch(() => null);
    }
    if (!business) {
      const requestedSlug = body.businessSlug || "welurik-media";
      business = await FirestoreDB.getBusinessBySlug(requestedSlug).catch(() => null);
    }

    if (!business) {
      return NextResponse.json({ success: false, error: "Business not found." }, { status: 404 });
    }

    const gData = business.googleBusiness;
    const isLiveConnected = Boolean(gData?.connected && gData?.accessToken);
    let livePosted = false;
    let liveError: string | null = null;

    // 1. If connected live with Google, attempt to post via Google Business Profile API
    if (isLiveConnected) {
      try {
        const accessToken = await GoogleBusinessService.getValidAccessToken(business);
        const accountName = body.accountName || gData.accountName;
        const locationName = body.locationName || gData.locationName;

        if (accessToken && accountName && locationName && !reviewId.startsWith("sample_")) {
          await GoogleBusinessService.replyToReview(
            accessToken,
            accountName,
            locationName,
            reviewId,
            comment.trim()
          );
          livePosted = true;
        }
      } catch (err: any) {
        console.warn("Live Google API reply error:", err?.message);
        liveError = err?.message || "Failed to post directly to Google API";
      }
    }

    // 2. Persist the reply in the business record
    const existingReplies = business.reviewReplies || {};
    const updatedReplies = {
      ...existingReplies,
      [reviewId]: {
        comment: comment.trim(),
        updateTime: new Date().toISOString(),
        livePosted,
      },
    };

    await FirestoreDB.saveBusiness({
      ...business,
      reviewReplies: updatedReplies,
    });

    return NextResponse.json({
      success: true,
      message: livePosted
        ? "Reply published live to Google Business Profile!"
        : "Reply saved successfully!",
      livePosted,
      liveError,
      reply: {
        comment: comment.trim(),
        updateTime: new Date().toISOString(),
      },
    });
  } catch (error: any) {
    console.error("POST /api/google-business/reply error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to publish review reply." },
      { status: 500 }
    );
  }
}
