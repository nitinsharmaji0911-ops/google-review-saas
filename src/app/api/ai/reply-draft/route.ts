import { NextRequest, NextResponse } from "next/server";
import { generateOwnerReplies } from "@/lib/ai-reply-generator";
import { getSession } from "@/lib/auth";
import { FirestoreDB } from "@/lib/firestore-db";

export async function POST(req: NextRequest) {
  try {
    const session = await getSession().catch(() => null);

    const body = await req.json().catch(() => ({}));
    const {
      reviewText,
      starRating = 5,
      customerName = "",
      customNotes = "",
      businessName: passedBusinessName,
      category: passedCategory,
    } = body;

    if (!reviewText || typeof reviewText !== "string" || !reviewText.trim()) {
      return NextResponse.json(
        { success: false, error: "Review text is required to generate reply options." },
        { status: 400 }
      );
    }

    let businessName = passedBusinessName;
    let category = passedCategory;

    if (!businessName || !category) {
      let business: any = null;
      if (session?.businessSlug) {
        business = await FirestoreDB.getBusinessBySlug(session.businessSlug).catch(() => null);
      }
      if (!business && session?.userId) {
        business = await FirestoreDB.getBusinessByUserId(session.userId).catch(() => null);
      }
      if (!business) {
        business = await FirestoreDB.getBusinessBySlug("welurik-media").catch(() => null);
      }

      businessName = businessName || business?.name || "welurik.media";
      category = category || business?.category || "services";
    }

    const validRating = Math.max(1, Math.min(5, Math.round(Number(starRating) || 5)));

    const result = await generateOwnerReplies({
      businessName,
      category,
      customerName,
      starRating: validRating,
      reviewText: reviewText.trim(),
      customNotes: typeof customNotes === "string" ? customNotes.trim() : undefined,
    });

    return NextResponse.json({
      success: true,
      options: result.options,
      source: result.source,
    });
  } catch (error: any) {
    console.error("POST /api/ai/reply-draft error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate AI replies." },
      { status: 500 }
    );
  }
}
