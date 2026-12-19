import { NextRequest, NextResponse } from "next/server";
import {
  generateReview,
  generateSmartTemplateReview,
  OPENING_HOOKS_COUNT,
  CLOSING_STYLES_COUNT,
  PERSONAS_COUNT,
} from "@/lib/ai-generator";
import { prisma } from "@/lib/prisma";
import { FirestoreDB, FirestoreREST } from "@/lib/firestore-db";
import { checkRateLimit, rateLimitExceededResponse } from "@/lib/rate-limit";
import {
  parseBusinessKeywords,
  loadRotationState,
  selectRotatedKeywords,
  pickNonRepeatingIndex,
  extractOpeningSignature,
  isReviewTooSimilar,
  recordGeneratedReview,
} from "@/lib/review-rotation";

// In-memory cache for business metadata to achieve sub-10ms business lookups
interface CachedBusinessMeta {
  businessName: string;
  category: string;
  location: string;
  businessId: string;
  keywords: string[];
  aiCallsThisMonth: number;
  monthlyAiQuota: number;
  cachedAt: number;
}
const businessMetaCache = new Map<string, CachedBusinessMeta>();
const META_TTL_MS = 5 * 60 * 1000; // 5 minutes TTL

export async function POST(req: NextRequest) {
  try {
    // 1. Rate Limiting: 20 AI generations per minute per IP
    const rl = await checkRateLimit(req, "ai_generate", { limit: 20, windowSeconds: 60 });
    if (!rl.success) {
      return rateLimitExceededResponse(rl.limit, rl.resetAt);
    }

    const body = await req.json().catch(() => ({}));
    let businessSlug = body.businessSlug || body.slug;
    if (businessSlug === "unique-ladies-beauty-salon" || businessSlug === "uniqueladiesbeautysaloon") {
      businessSlug = "unique-ladies-beauty-saloon";
    }
    const {
      selectedTopics = body.topics || [],
      selectedServices = body.services || [],
      customerComment = body.comment || "",
      tone = "natural",
      rating = 5,
      businessName: clientBusinessName,
      category: clientCategory,
      location: clientLocation,
    } = body;

    if (!businessSlug || typeof businessSlug !== "string") {
      return NextResponse.json({ error: "A valid business slug is required." }, { status: 400 });
    }

    // 2. Input validation & sanitization
    const validRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
    const validTone = (["short", "natural", "detailed"].includes(tone) ? tone : "natural") as "short" | "natural" | "detailed";
    const sanitizedTopics = Array.isArray(selectedTopics)
      ? selectedTopics.filter((t): t is string => typeof t === "string").map((t) => t.slice(0, 50).trim()).slice(0, 10)
      : [];
    const sanitizedServices = Array.isArray(selectedServices)
      ? selectedServices.filter((s): s is string => typeof s === "string").map((s) => s.slice(0, 50).trim()).slice(0, 10)
      : [];
    const sanitizedComment = typeof customerComment === "string" ? customerComment.slice(0, 300).trim() : "";

    // 3. Fast Business Metadata Resolution (Cache First -> Client Body -> DB Fallback)
    let businessName = clientBusinessName || "Our Business";
    let category = clientCategory || "local service";
    let location = clientLocation || "";
    let businessId: string | null = null;
    let businessKeywords: string[] = [];
    let isQuotaExceeded = false;

    const cached = businessMetaCache.get(businessSlug);
    if (cached && Date.now() - cached.cachedAt < META_TTL_MS) {
      businessName = clientBusinessName || cached.businessName;
      category = clientCategory || cached.category;
      location = clientLocation || cached.location;
      businessId = cached.businessId;
      businessKeywords = cached.keywords || [];
      if (cached.aiCallsThisMonth >= cached.monthlyAiQuota) {
        isQuotaExceeded = true;
      }
    } else {
      // Resolve from Firestore / DB once and cache
      try {
        const fsBiz = await FirestoreDB.getBusinessBySlug(businessSlug);
        if (fsBiz) {
          // Subscription & Trial Access Guard
          const isDemo = businessSlug === "welurik-media" || businessSlug === "the-coffee-house";
          if (!isDemo) {
            const isRevoked = fsBiz.isRevoked === true || fsBiz.isPro === false;
            const trialEndsAt = fsBiz.trialEndsAt;
            const isTrialPlan = (fsBiz.planName || "").toLowerCase().includes("trial");
            const isTrialExpired = trialEndsAt ? new Date(trialEndsAt).getTime() <= Date.now() : (isTrialPlan && fsBiz.isPro !== true);
            const isLifetime = (fsBiz.planName || "").toLowerCase().includes("lifetime") && !isTrialPlan;

            if (isRevoked || (isTrialExpired && !isLifetime)) {
              return NextResponse.json(
                { error: "Review generation is disabled because this business trial has expired.", isExpired: true },
                { status: 403 }
              );
            }
          }

          businessName = fsBiz.name || clientBusinessName || businessName;
          category = fsBiz.category || clientCategory || category;
          location = fsBiz.location || clientLocation || "";
          businessId = fsBiz.id || fsBiz.slug;
          businessKeywords = parseBusinessKeywords(fsBiz.keywords, fsBiz.seoKeywords);
          if (businessKeywords.length === 0) {
            const fsDoc = await FirestoreREST.getDocument("businesses", businessSlug).catch(() => null);
            if (fsDoc) {
              businessKeywords = parseBusinessKeywords(fsDoc.keywords, fsDoc.seoKeywords, fsDoc.services);
            }
          }
          if (businessKeywords.length === 0) {
            businessKeywords = parseBusinessKeywords(undefined, undefined, fsBiz.services);
          }
        }
      } catch (err: any) {
        if (err && err.status === 403) throw err;
      }

      // Always ensure Firestore keywords & seoKeywords are loaded if still missing
      if (businessKeywords.length === 0) {
        try {
          const fsDoc = await FirestoreREST.getDocument("businesses", businessSlug);
          if (fsDoc) {
            businessKeywords = parseBusinessKeywords(fsDoc.keywords, fsDoc.seoKeywords, fsDoc.services);
            if (!businessId) {
              businessName = fsDoc.name || clientBusinessName || businessName;
              category = fsDoc.category || clientCategory || category;
              location = fsDoc.location || clientLocation || "";
              businessId = fsDoc.id || fsDoc.slug;
            }
          }
        } catch {}
      }

      if (!businessId) {
        try {
          const b = await prisma.business.findUnique({
            where: { slug: businessSlug },
            include: { services: true },
          });
          if (b) {
            businessName = b.name || clientBusinessName || businessName;
            category = b.category || clientCategory || category;
            location = b.location || clientLocation || "";
            businessId = b.id;
            if (businessKeywords.length === 0 && b.services?.length) {
              businessKeywords = parseBusinessKeywords(undefined, undefined, b.services);
            }
            if (b.aiCallsThisMonth >= b.monthlyAiQuota) {
              isQuotaExceeded = true;
            }
          }
        } catch {}
      }

      if (!businessId && (businessSlug === "welurik-media" || businessSlug === "the-coffee-house")) {
        businessName = "welurik.media";
        category = "services";
        location = "Nagpur, Maharashtra";
        businessId = "welurik-media";
      }

      if (businessId) {
        businessMetaCache.set(businessSlug, {
          businessName,
          category,
          location,
          businessId,
          keywords: businessKeywords,
          aiCallsThisMonth: 0,
          monthlyAiQuota: 500,
          cachedAt: Date.now(),
        });
      }
    }

    if (!businessId && !clientBusinessName) {
      return NextResponse.json({ error: "Business not found or inactive." }, { status: 404 });
    }

    // 4. Keyword Rotation & Zero-Repetition Memory Guard
    const rotationState = await loadRotationState(businessSlug);
    const keywordCount = validTone === "short" ? 1 : validTone === "detailed" ? 3 : 2;
    const { picked: rotatedKeywords, nextDeck } = selectRotatedKeywords(
      businessKeywords,
      rotationState,
      keywordCount
    );

    let hookIndex = pickNonRepeatingIndex(OPENING_HOOKS_COUNT, rotationState.recentHooks);
    let personaIndex = pickNonRepeatingIndex(PERSONAS_COUNT, rotationState.recentPersonas);
    let closingIndex = pickNonRepeatingIndex(CLOSING_STYLES_COUNT, rotationState.recentClosings);

    const forbiddenOpenings = [...rotationState.recentOpenings];
    const recentReviewSnippets = rotationState.recentReviews
      .slice(0, 12)
      .map((r) => r.split(/\s+/).slice(0, 14).join(" "));

    let result: { review: string; source: "gemini" | "smart_nlp" };

    if (isQuotaExceeded) {
      let bestFallback = "";
      for (let i = 0; i < 12; i++) {
        const cand = generateSmartTemplateReview({
          businessName,
          category,
          location,
          selectedTopics: sanitizedTopics,
          selectedServices: sanitizedServices,
          customerComment: sanitizedComment,
          tone: validTone,
          rating: validRating,
          targetKeywords: rotatedKeywords,
          forbiddenOpenings,
        });
        bestFallback = cand;
        if (!isReviewTooSimilar(cand, rotationState.recentReviews, forbiddenOpenings, rotationState.recentHashes).isDuplicate) {
          break;
        }
        const sig = extractOpeningSignature(cand, 4);
        if (sig) forbiddenOpenings.unshift(sig);
      }
      result = { review: bestFallback, source: "smart_nlp" };
    } else {
      let avoidDraft: string | undefined;
      result = await generateReview({
        businessName,
        category,
        location,
        selectedTopics: sanitizedTopics,
        selectedServices: sanitizedServices,
        customerComment: sanitizedComment,
        tone: validTone,
        rating: validRating,
        targetKeywords: rotatedKeywords,
        forbiddenOpenings,
        recentReviewSnippets,
        hookIndex,
        personaIndex,
        closingIndex,
      });

      // Deduplication Gate: up to 2 Gemini retries if opening or phrasing matches recent reviews
      for (let retry = 1; retry <= 2; retry++) {
        const simCheck = isReviewTooSimilar(
          result.review,
          rotationState.recentReviews,
          forbiddenOpenings,
          rotationState.recentHashes
        );
        if (!simCheck.isDuplicate) {
          break;
        }
        console.warn(`[Anti-Repeat] Duplicate/similar review detected (${simCheck.reason}) for ${businessSlug}. Retrying (${retry}/2)...`);
        avoidDraft = result.review;
        const badSig = extractOpeningSignature(result.review, 4);
        if (badSig && !forbiddenOpenings.includes(badSig)) {
          forbiddenOpenings.unshift(badSig);
        }
        hookIndex = pickNonRepeatingIndex(OPENING_HOOKS_COUNT, [...rotationState.recentHooks, hookIndex]);
        personaIndex = pickNonRepeatingIndex(PERSONAS_COUNT, [...rotationState.recentPersonas, personaIndex]);
        closingIndex = pickNonRepeatingIndex(CLOSING_STYLES_COUNT, [...rotationState.recentClosings, closingIndex]);

        result = await generateReview({
          businessName,
          category,
          location,
          selectedTopics: sanitizedTopics,
          selectedServices: sanitizedServices,
          customerComment: sanitizedComment,
          tone: validTone,
          rating: validRating,
          targetKeywords: rotatedKeywords,
          forbiddenOpenings,
          recentReviewSnippets,
          avoidDraft,
          hookIndex,
          personaIndex,
          closingIndex,
          temperatureBoost: 0.08 * retry,
        });
      }

      // Final safety net: if still colliding after 2 retries, fall back to a verified-unique smart combinatorial review
      if (isReviewTooSimilar(result.review, rotationState.recentReviews, forbiddenOpenings, rotationState.recentHashes).isDuplicate) {
        for (let i = 0; i < 12; i++) {
          const cand = generateSmartTemplateReview({
            businessName,
            category,
            location,
            selectedTopics: sanitizedTopics,
            selectedServices: sanitizedServices,
            customerComment: sanitizedComment,
            tone: validTone,
            rating: validRating,
            targetKeywords: rotatedKeywords,
            forbiddenOpenings,
          });
          result = { review: cand, source: "smart_nlp" };
          if (!isReviewTooSimilar(cand, rotationState.recentReviews, forbiddenOpenings, rotationState.recentHashes).isDuplicate) {
            break;
          }
        }
      }
    }

    // Record immediately in memory + persist asynchronously so next customer gets brand-new keywords & phrasing
    recordGeneratedReview({
      businessSlug,
      reviewText: result.review,
      usedKeywords: rotatedKeywords,
      nextDeck,
      hookIndex,
      personaIndex,
      closingIndex,
    });

    // 5. Non-blocking asynchronous persistence (does NOT block customer response)
    const persistPromises: Promise<any>[] = [
      FirestoreDB.createReview({
        businessSlug: businessSlug || "my-business",
        rating: validRating,
        selectedTopics: sanitizedTopics,
        selectedServices: sanitizedServices,
        customerComment: sanitizedComment || null,
        generatedReview: result.review,
        tone: validTone,
        status: "generated",
      }).catch((e) => console.warn("Firestore createReview non-blocking notice:", e)),

      FirestoreDB.trackEvent(businessSlug || "my-business", "review_generated", {
        source: result.source,
        tone: validTone,
      }).catch((e) => console.warn("Firestore trackEvent non-blocking notice:", e)),
    ];

    if (businessId && businessId !== "the-coffee-house" && businessId !== "welurik-media") {
      persistPromises.push(
        prisma.reviewSession.create({
          data: {
            businessId,
            rating: validRating,
            selectedTopics: JSON.stringify(sanitizedTopics),
            selectedServices: JSON.stringify(sanitizedServices),
            customerComment: sanitizedComment || null,
            generatedReview: result.review,
            tone: validTone,
            status: "generated",
          },
        }).catch(() => {}),

        prisma.analyticsEvent.create({
          data: {
            businessId,
            eventType: "review_generated",
            metadata: JSON.stringify({ source: result.source, tone: validTone }),
          },
        }).catch(() => {})
      );
    }

    // Fire non-blocking promises concurrently
    Promise.allSettled(persistPromises);

    return NextResponse.json({
      success: true,
      review: result.review,
      source: result.source,
    });
  } catch (error: any) {
    console.error("AI Generation error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to generate review. Please try again." },
      { status: 500 }
    );
  }
}
