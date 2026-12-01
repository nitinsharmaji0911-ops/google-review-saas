import crypto from "crypto";
import { FirestoreREST } from "./firestore-rest";

export interface ReviewRotationState {
  businessSlug: string;
  keywordDeck: string[];
  recentKeywords: string[];
  recentOpenings: string[];
  recentReviews: string[];
  recentHashes: string[];
  recentHooks: number[];
  recentPersonas: number[];
  recentClosings: number[];
  totalGenerated: number;
  updatedAt: string;
  loadedAt: number;
}

const MAX_RECENT_REVIEWS = 40;
const MAX_RECENT_OPENINGS = 60;
const MAX_RECENT_HASHES = 500;
const STATE_CACHE_TTL_MS = 60 * 1000; // 60s before re-syncing with Firestore

const rotationCache = new Map<string, ReviewRotationState>();

function normalizeForCompare(text: string): string {
  return (text || "")
    .toLowerCase()
    .replace(/[\u2018\u2019']/g, "")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function hashNormalizedReview(text: string): string {
  const norm = normalizeForCompare(text);
  return crypto.createHash("sha1").update(norm).digest("hex").slice(0, 12);
}

export function extractOpeningSignature(text: string, wordCount = 4): string {
  const words = normalizeForCompare(text).split(" ").filter(Boolean);
  return words.slice(0, wordCount).join(" ");
}

function shuffleArray<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Normalizes keywords from Firestore (`keywords` comma-separated string, `seoKeywords` array, or `services`).
 */
export function parseBusinessKeywords(
  keywordsRaw?: unknown,
  seoKeywordsRaw?: unknown,
  fallbackServices?: unknown
): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  const addCandidate = (raw: unknown) => {
    let val = "";
    if (typeof raw === "string") {
      val = raw.trim();
    } else if (raw && typeof raw === "object") {
      val = String((raw as any).keyword || (raw as any).name || "").trim();
    }
    if (!val) return;
    const key = val.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(val);
    }
  };

  if (Array.isArray(seoKeywordsRaw)) {
    for (const item of seoKeywordsRaw) {
      if (typeof item === "string" && item.trim().startsWith("{")) {
        try {
          addCandidate(JSON.parse(item));
          continue;
        } catch {}
      }
      addCandidate(item);
    }
  }

  if (typeof keywordsRaw === "string" && keywordsRaw.trim()) {
    for (const part of keywordsRaw.split(/[,\n;|]+/)) {
      addCandidate(part);
    }
  } else if (Array.isArray(keywordsRaw)) {
    for (const item of keywordsRaw) {
      addCandidate(item);
    }
  }

  if (result.length === 0 && Array.isArray(fallbackServices)) {
    for (const srv of fallbackServices) {
      addCandidate(srv);
    }
  }

  return result;
}

function createEmptyState(businessSlug: string): ReviewRotationState {
  return {
    businessSlug,
    keywordDeck: [],
    recentKeywords: [],
    recentOpenings: [],
    recentReviews: [],
    recentHashes: [],
    recentHooks: [],
    recentPersonas: [],
    recentClosings: [],
    totalGenerated: 0,
    updatedAt: new Date().toISOString(),
    loadedAt: Date.now(),
  };
}

/**
 * Loads per-business anti-repetition & keyword-rotation state.
 * Seeds from historical reviews on first run so existing reviews never repeat either.
 */
export async function loadRotationState(businessSlug: string): Promise<ReviewRotationState> {
  const slug = (businessSlug || "").toLowerCase().trim();
  const cached = rotationCache.get(slug);
  if (cached && Date.now() - cached.loadedAt < STATE_CACHE_TTL_MS) {
    return cached;
  }

  try {
    const doc = await FirestoreREST.getDocument("ai_rotation_state", slug);
    if (doc) {
      const state: ReviewRotationState = {
        businessSlug: slug,
        keywordDeck: Array.isArray(doc.keywordDeck) ? doc.keywordDeck.map(String) : [],
        recentKeywords: Array.isArray(doc.recentKeywords) ? doc.recentKeywords.map(String) : [],
        recentOpenings: Array.isArray(doc.recentOpenings) ? doc.recentOpenings.map(String) : [],
        recentReviews: Array.isArray(doc.recentReviews) ? doc.recentReviews.map(String) : [],
        recentHashes: Array.isArray(doc.recentHashes) ? doc.recentHashes.map(String) : [],
        recentHooks: Array.isArray(doc.recentHooks) ? doc.recentHooks.map(Number).filter((n: number) => !Number.isNaN(n)) : [],
        recentPersonas: Array.isArray(doc.recentPersonas) ? doc.recentPersonas.map(Number).filter((n: number) => !Number.isNaN(n)) : [],
        recentClosings: Array.isArray(doc.recentClosings) ? doc.recentClosings.map(Number).filter((n: number) => !Number.isNaN(n)) : [],
        totalGenerated: Number(doc.totalGenerated) || 0,
        updatedAt: doc.updatedAt || new Date().toISOString(),
        loadedAt: Date.now(),
      };
      // Preserve any newly appended in-memory entries from very recent concurrent requests
      if (cached) {
        state.recentReviews = Array.from(new Set([...cached.recentReviews, ...state.recentReviews])).slice(0, MAX_RECENT_REVIEWS);
        state.recentOpenings = Array.from(new Set([...cached.recentOpenings, ...state.recentOpenings])).slice(0, MAX_RECENT_OPENINGS);
        state.recentHashes = Array.from(new Set([...cached.recentHashes, ...state.recentHashes])).slice(0, MAX_RECENT_HASHES);
      }
      rotationCache.set(slug, state);
      return state;
    }

    // First-time cold seed from existing `reviews` collection in Firestore
    const existingDocs = await FirestoreREST.queryDocuments("reviews", "businessSlug", slug, 150);
    const sorted = existingDocs
      .filter((d) => typeof d?.generatedReview === "string" && d.generatedReview.trim().length > 10)
      .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));

    const seeded = createEmptyState(slug);
    seeded.recentReviews = sorted.slice(0, MAX_RECENT_REVIEWS).map((d) => String(d.generatedReview).trim());
    seeded.recentOpenings = Array.from(
      new Set(sorted.slice(0, MAX_RECENT_OPENINGS).map((d) => extractOpeningSignature(String(d.generatedReview), 4)).filter(Boolean))
    );
    seeded.recentHashes = Array.from(
      new Set(sorted.slice(0, MAX_RECENT_HASHES).map((d) => hashNormalizedReview(String(d.generatedReview))))
    );
    seeded.totalGenerated = sorted.length;

    rotationCache.set(slug, seeded);
    // Persist initial seed non-blocking
    const { loadedAt: _ignore, ...persistableSeed } = seeded;
    FirestoreREST.setDocument("ai_rotation_state", slug, persistableSeed).catch(() => {});
    return seeded;
  } catch (err) {
    console.warn("loadRotationState fallback to memory:", err);
    const fallback = cached || createEmptyState(slug);
    rotationCache.set(slug, fallback);
    return fallback;
  }
}

/**
 * Picks `count` SEO keywords from a shuffled deck without repeating any keyword
 * until the full set of business keywords has been cycled through.
 */
export function selectRotatedKeywords(
  allKeywords: string[],
  state: ReviewRotationState,
  count = 2
): { picked: string[]; nextDeck: string[] } {
  if (!allKeywords || allKeywords.length === 0) {
    return { picked: [], nextDeck: [] };
  }

  const validSet = new Map(allKeywords.map((k) => [k.toLowerCase(), k]));
  let deck = (state.keywordDeck || [])
    .map((k) => validSet.get(k.toLowerCase()))
    .filter((k): k is string => Boolean(k));

  const recentSet = new Set((state.recentKeywords || []).slice(0, Math.min(4, Math.max(0, allKeywords.length - count))).map((k) => k.toLowerCase()));
  const picked: string[] = [];
  const pickedLower = new Set<string>();

  const refillDeck = () => {
    const fresh = shuffleArray(allKeywords);
    // Avoid putting recently used keywords at the very front of the new cycle
    const deferred = fresh.filter((k) => recentSet.has(k.toLowerCase()));
    const prioritized = fresh.filter((k) => !recentSet.has(k.toLowerCase()));
    deck = [...prioritized, ...deferred];
  };

  if (deck.length === 0) {
    refillDeck();
  }

  while (picked.length < Math.min(count, allKeywords.length)) {
    if (deck.length === 0) {
      refillDeck();
    }
    const next = deck.shift();
    if (!next) break;
    const lower = next.toLowerCase();
    if (!pickedLower.has(lower)) {
      picked.push(next);
      pickedLower.add(lower);
    }
  }

  return { picked, nextDeck: deck };
}

/**
 * Picks an index from [0, poolSize) that is NOT in `recentIndices`.
 */
export function pickNonRepeatingIndex(poolSize: number, recentIndices: number[] = []): number {
  if (poolSize <= 1) return 0;
  const avoidCount = Math.min(recentIndices.length, poolSize - 1);
  const avoidSet = new Set(recentIndices.slice(0, avoidCount));
  const candidates: number[] = [];
  for (let i = 0; i < poolSize; i++) {
    if (!avoidSet.has(i)) candidates.push(i);
  }
  const source = candidates.length > 0 ? candidates : Array.from({ length: poolSize }, (_, i) => i);
  return source[Math.floor(Math.random() * source.length)];
}

function getWordTrigrams(normText: string): Set<string> {
  const words = normText.split(" ").filter(Boolean);
  const grams = new Set<string>();
  for (let i = 0; i <= words.length - 3; i++) {
    grams.add(`${words[i]} ${words[i + 1]} ${words[i + 2]}`);
  }
  return grams;
}

/**
 * Checks whether a candidate review duplicates or too closely resembles any recent review.
 */
export function isReviewTooSimilar(
  candidate: string,
  recentReviews: string[],
  recentOpenings: string[],
  recentHashes: string[] = []
): { isDuplicate: boolean; reason?: string } {
  const normCandidate = normalizeForCompare(candidate);
  if (!normCandidate) {
    return { isDuplicate: true, reason: "empty_review" };
  }

  const candHash = hashNormalizedReview(candidate);
  if (recentHashes.includes(candHash)) {
    return { isDuplicate: true, reason: "exact_hash_match" };
  }
  const candWords = normCandidate.split(" ").filter(Boolean);
  const candOpen4 = candWords.slice(0, 4).join(" ");
  const candOpen3 = candWords.slice(0, 3).join(" ");

  // 1. Exact 4-word opening collision across last 60 openings
  for (const open of recentOpenings) {
    const openNorm = normalizeForCompare(open);
    if (!openNorm) continue;
    if (candOpen4 && openNorm === candOpen4) {
      return { isDuplicate: true, reason: `repeated_opening_4:${candOpen4}` };
    }
    const open3 = openNorm.split(" ").slice(0, 3).join(" ");
    if (candOpen3 && open3 && candOpen3 === open3 && candWords.length >= 4) {
      return { isDuplicate: true, reason: `repeated_opening_3:${candOpen3}` };
    }
  }

  // 2. Exact match & n-gram similarity against recent full reviews
  const candTrigrams = getWordTrigrams(normCandidate);

  for (const prev of recentReviews) {
    const prevNorm = normalizeForCompare(prev);
    if (!prevNorm) continue;

    if (prevNorm === normCandidate || hashNormalizedReview(prev) === candHash) {
      return { isDuplicate: true, reason: "exact_duplicate" };
    }

    const prevWords = prevNorm.split(" ").filter(Boolean);
    const prevOpen3 = prevWords.slice(0, 3).join(" ");
    if (candOpen3 && prevOpen3 === candOpen3) {
      return { isDuplicate: true, reason: `repeated_opening_recent:${candOpen3}` };
    }

    if (candTrigrams.size >= 4) {
      const prevTrigrams = getWordTrigrams(prevNorm);
      let intersection = 0;
      candTrigrams.forEach((g) => {
        if (prevTrigrams.has(g)) intersection++;
      });
      const union = candTrigrams.size + prevTrigrams.size - intersection;
      const jaccard = union > 0 ? intersection / union : 0;
      if (jaccard >= 0.28) {
        return { isDuplicate: true, reason: `high_trigram_similarity:${jaccard.toFixed(2)}` };
      }
    }
  }

  return { isDuplicate: false };
}

/**
 * Records a finalized unique review in memory synchronously and persists asynchronously to Firestore.
 */
export function recordGeneratedReview(params: {
  businessSlug: string;
  reviewText: string;
  usedKeywords: string[];
  nextDeck: string[];
  hookIndex?: number;
  personaIndex?: number;
  closingIndex?: number;
}): void {
  const slug = (params.businessSlug || "").toLowerCase().trim();
  if (!slug || !params.reviewText) return;

  const state = rotationCache.get(slug) || createEmptyState(slug);
  const opening4 = extractOpeningSignature(params.reviewText, 4);
  const revHash = hashNormalizedReview(params.reviewText);

  state.keywordDeck = params.nextDeck;
  state.recentKeywords = [
    ...params.usedKeywords,
    ...state.recentKeywords.filter((k) => !params.usedKeywords.some((u) => u.toLowerCase() === k.toLowerCase())),
  ].slice(0, 12);

  if (opening4) {
    state.recentOpenings = [opening4, ...state.recentOpenings.filter((o) => o !== opening4)].slice(0, MAX_RECENT_OPENINGS);
  }
  state.recentReviews = [params.reviewText.trim(), ...state.recentReviews].slice(0, MAX_RECENT_REVIEWS);
  state.recentHashes = [revHash, ...state.recentHashes.filter((h) => h !== revHash)].slice(0, MAX_RECENT_HASHES);

  if (typeof params.hookIndex === "number") {
    state.recentHooks = [params.hookIndex, ...state.recentHooks.filter((i) => i !== params.hookIndex)].slice(0, 10);
  }
  if (typeof params.personaIndex === "number") {
    state.recentPersonas = [params.personaIndex, ...state.recentPersonas.filter((i) => i !== params.personaIndex)].slice(0, 6);
  }
  if (typeof params.closingIndex === "number") {
    state.recentClosings = [params.closingIndex, ...state.recentClosings.filter((i) => i !== params.closingIndex)].slice(0, 8);
  }

  state.totalGenerated = (state.totalGenerated || 0) + 1;
  state.updatedAt = new Date().toISOString();
  state.loadedAt = Date.now();

  rotationCache.set(slug, state);

  // Persist non-blocking to Firestore
  const { loadedAt: _ignore, ...persistable } = state;
  FirestoreREST.setDocument("ai_rotation_state", slug, persistable).catch((e) =>
    console.warn("ai_rotation_state persist warning:", e)
  );
}
