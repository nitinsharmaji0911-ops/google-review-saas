import { FirestoreREST } from "./firestore-rest";
export { FirestoreREST };
import { getFirebaseAdmin } from "./firebase";
import { DEMO_BUSINESS } from "./db";
import { prisma } from "./prisma";

// In-Memory Fallback Cache for local offline tests
const inMemoryStore = {
  users: new Map<string, any>(),
  businesses: new Map<string, any>(),
  reviews: [] as any[],
  feedback: [] as any[],
  analytics: [] as any[],
};

inMemoryStore.businesses.set("welurik-media", {
  ...DEMO_BUSINESS,
  id: "welurik-media",
  slug: "welurik-media",
  userId: "demo-user-id",
  createdAt: new Date().toISOString(),
});

inMemoryStore.businesses.set("the-coffee-house", {
  ...DEMO_BUSINESS,
  id: "welurik-media",
  slug: "welurik-media",
  userId: "demo-user-id",
  createdAt: new Date().toISOString(),
});

function emailToDocId(email: string) {
  return "usr_" + Buffer.from(email.toLowerCase().trim()).toString("hex");
}

function normalizeBusiness(b: any) {
  if (!b) return null;
  return {
    ...b,
    services: (b.services || []).map((s: any) => ({
      id: s.id,
      name: s.name,
    })),
    topics: (b.topics || []).map((t: any) => ({
      id: t.id,
      name: t.name,
      type: t.type || "positive",
    })),
  };
}

/**
 * Universal Database Service
 * Prioritizes high-speed Self-Hosted PostgreSQL (via Prisma)
 * with zero Firebase free-tier limits, falling back gracefully if needed.
 */
export const FirestoreDB = {
  // --- USERS ---
  async getUserByEmail(email: string) {
    if (!email || typeof email !== "string") return null;
    const normalized = email.toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const user = await prisma.user.findUnique({
        where: { email: normalized },
        include: { businesses: { include: { services: true, topics: true } } },
      });
      if (user) {
        const primaryBiz = user.businesses && user.businesses.length > 0 ? user.businesses[0] : null;
        return {
          id: user.id,
          email: user.email,
          password: user.password,
          createdAt: user.createdAt.toISOString(),
          business: primaryBiz ? normalizeBusiness(primaryBiz) : null,
          businessSlug: primaryBiz?.slug,
          businessId: primaryBiz?.id,
        };
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL getUserByEmail failed, checking fallback:", e);
    }

    // 2. Fallback: Firestore REST
    const docId = emailToDocId(normalized);
    const directDoc = await FirestoreREST.getDocument("users", docId);
    if (directDoc) return directDoc;

    const docs = await FirestoreREST.queryDocuments("users", "email", normalized);
    if (docs && docs.length > 0) return docs[0];

    return inMemoryStore.users.get(normalized) || null;
  },

  async createUser(data: { email: string; password?: string }) {
    if (!data || !data.email || typeof data.email !== "string") {
      throw new Error("Valid email is required to create user document");
    }
    const normalized = data.email.toLowerCase().trim();
    const id = emailToDocId(normalized);

    // 1. Primary: PostgreSQL
    try {
      const created = await prisma.user.upsert({
        where: { email: normalized },
        update: { password: data.password || "" },
        create: {
          id,
          email: normalized,
          password: data.password || "",
        },
      });
      return {
        id: created.id,
        email: created.email,
        password: created.password,
        createdAt: created.createdAt.toISOString(),
      };
    } catch (e) {
      console.warn("[DB] PostgreSQL createUser failed, using fallback:", e);
    }

    // 2. Fallback: Firestore REST
    const userDoc = {
      id,
      email: normalized,
      password: data.password || "",
      createdAt: new Date().toISOString(),
    };
    await FirestoreREST.setDocument("users", id, userDoc).catch(() => {});
    inMemoryStore.users.set(normalized, userDoc);
    return userDoc;
  },

  // --- BUSINESSES ---
  async getBusinessByUserId(userId: string) {
    if (!userId) return null;

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findFirst({
        where: { userId },
        include: { services: true, topics: true },
      });
      if (biz) return normalizeBusiness(biz);
    } catch (e) {
      console.warn("[DB] PostgreSQL getBusinessByUserId failed:", e);
    }

    // 2. Fallback: Firestore REST
    const userBiz = await FirestoreREST.getDocument("user_businesses", userId);
    if (userBiz?.businessSlug) {
      const biz = await this.getBusinessBySlug(userBiz.businessSlug);
      if (biz) return biz;
    }
    const directDoc = await FirestoreREST.getDocument("businesses", userId);
    if (directDoc) return directDoc;

    const docs = await FirestoreREST.queryDocuments("businesses", "userId", userId);
    if (docs && docs.length > 0) return docs[0];

    for (const b of Array.from(inMemoryStore.businesses.values())) {
      if (b.userId === userId) return b;
    }
    return null;
  },

  async getBusinessBySlug(slug: string) {
    if (!slug) return null;
    const lookupSlug = slug === "the-coffee-house" ? "welurik-media" : slug.toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({
        where: { slug: lookupSlug },
        include: { services: true, topics: true },
      });
      if (biz) return normalizeBusiness(biz);
    } catch (e) {
      console.warn("[DB] PostgreSQL getBusinessBySlug failed:", e);
    }

    // 2. Fallback: Firestore REST
    const doc = await FirestoreREST.getDocument("businesses", lookupSlug);
    if (doc) return doc;

    const docs = await FirestoreREST.queryDocuments("businesses", "slug", lookupSlug);
    if (docs && docs.length > 0) return docs[0];

    return inMemoryStore.businesses.get(lookupSlug) || (lookupSlug === "welurik-media" ? DEMO_BUSINESS : null);
  },

  async saveBusiness(data: any) {
    const slug = (data.slug || `biz_${Date.now()}`).toLowerCase().trim();
    const docId = data.id || slug;

    // 1. Primary: PostgreSQL
    try {
      // Upsert Business
      const biz = await prisma.business.upsert({
        where: { slug },
        update: {
          name: data.name,
          category: data.category || "general",
          location: data.location || "",
          description: data.description || "",
          logoUrl: data.logoUrl || null,
          googleReviewUrl: data.googleReviewUrl || "",
          brandColor: data.brandColor || "#4f46e5",
          phone: data.phone || "",
          isPro: Boolean(data.isPro),
          planName: data.planName || "free",
        },
        create: {
          id: docId,
          userId: data.userId || `usr_auto_${slug}`,
          name: data.name || slug,
          slug,
          category: data.category || "general",
          location: data.location || "",
          description: data.description || "",
          logoUrl: data.logoUrl || null,
          googleReviewUrl: data.googleReviewUrl || "",
          brandColor: data.brandColor || "#4f46e5",
          phone: data.phone || "",
          isPro: Boolean(data.isPro),
          planName: data.planName || "free",
        },
      });

      // Update services if provided
      if (Array.isArray(data.services) && data.services.length > 0) {
        await prisma.businessService.deleteMany({ where: { businessId: biz.id } }).catch(() => {});
        for (const s of data.services) {
          const sName = typeof s === "string" ? s : s.name;
          if (sName) {
            await prisma.businessService.create({
              data: { businessId: biz.id, name: sName },
            }).catch(() => {});
          }
        }
      }

      // Update topics if provided
      if (Array.isArray(data.topics) && data.topics.length > 0) {
        await prisma.businessTopic.deleteMany({ where: { businessId: biz.id } }).catch(() => {});
        for (const t of data.topics) {
          const tName = typeof t === "string" ? t : t.name;
          const tType = typeof t === "object" ? t.type || "positive" : "positive";
          if (tName) {
            await prisma.businessTopic.create({
              data: { businessId: biz.id, name: tName, type: tType },
            }).catch(() => {});
          }
        }
      }

      const refreshed = await this.getBusinessBySlug(slug);
      if (refreshed) return refreshed;
    } catch (e) {
      console.warn("[DB] PostgreSQL saveBusiness failed, falling back to Firestore:", e);
    }

    // 2. Fallback: Firestore REST
    const businessDoc = {
      ...data,
      id: docId,
      slug,
      updatedAt: new Date().toISOString(),
    };
    await FirestoreREST.setDocument("businesses", docId, businessDoc).catch(() => {});
    inMemoryStore.businesses.set(slug, businessDoc);
    return businessDoc;
  },

  // --- FEEDBACKS ---
  async createFeedback(data: any) {
    const id = `fb_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const bSlug = (data.businessSlug || "").toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({ where: { slug: bSlug } });
      if (biz) {
        const created = await prisma.feedback.create({
          data: {
            id,
            businessId: biz.id,
            customerName: data.customerName || null,
            customerPhone: data.customerPhone || null,
            customerEmail: data.customerEmail || null,
            message: data.message || "Feedback submitted",
            issueTopics: JSON.stringify(data.issueTopics || []),
            status: "unread",
          },
        });
        return {
          id: created.id,
          businessSlug: bSlug,
          customerName: created.customerName,
          customerPhone: created.customerPhone,
          customerEmail: created.customerEmail,
          message: created.message,
          issueTopics: data.issueTopics || [],
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        };
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL createFeedback failed:", e);
    }

    // 2. Fallback: Firestore REST
    const feedbackDoc = {
      ...(data || {}),
      id,
      status: "unread",
      createdAt: new Date().toISOString(),
    };
    await FirestoreREST.setDocument("feedback", id, feedbackDoc).catch(() => {});
    inMemoryStore.feedback.unshift(feedbackDoc);
    return feedbackDoc;
  },

  async getFeedbacksBySlug(slug: string, limit = 1000) {
    if (!slug) return [];
    const bSlug = slug.toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({ where: { slug: bSlug } });
      if (biz) {
        const rows = await prisma.feedback.findMany({
          where: { businessId: biz.id },
          orderBy: { createdAt: "desc" },
          take: limit,
        });
        if (rows && rows.length > 0) {
          return rows.map((r: any) => ({
            id: r.id,
            businessSlug: bSlug,
            customerName: r.customerName,
            customerPhone: r.customerPhone,
            customerEmail: r.customerEmail,
            message: r.message,
            issueTopics: typeof r.issueTopics === "string" ? JSON.parse(r.issueTopics || "[]") : r.issueTopics,
            status: r.status,
            createdAt: r.createdAt.toISOString(),
          }));
        }
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL getFeedbacksBySlug failed:", e);
    }

    // 2. Fallback: Firestore REST
    const docs = await FirestoreREST.queryDocuments("feedback", "businessSlug", bSlug, limit);
    if (docs && docs.length > 0) {
      return docs.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }
    return inMemoryStore.feedback.filter((f) => f.businessSlug === bSlug);
  },

  async updateFeedbackStatus(id: string, status: string, businessSlug?: string) {
    if (!id || !status) return false;

    // 1. Primary: PostgreSQL
    try {
      await prisma.feedback.update({
        where: { id },
        data: { status },
      });
      return true;
    } catch (e) {
      console.warn("[DB] PostgreSQL updateFeedbackStatus failed:", e);
    }

    // 2. Fallback: Firestore REST
    try {
      const fbDoc = await FirestoreREST.getDocument("feedback", id);
      if (fbDoc) {
        await FirestoreREST.setDocument("feedback", id, { ...fbDoc, status });
        return true;
      }
    } catch {}
    return false;
  },

  // --- REVIEWS ---
  async createReview(data: any) {
    return this.createReviewSession(data);
  },

  async createReviewSession(data: any) {
    const id = `rev_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const bSlug = (data.businessSlug || "").toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({ where: { slug: bSlug } });
      if (biz) {
        const created = await prisma.reviewSession.create({
          data: {
            id,
            businessId: biz.id,
            rating: Number(data.rating) || 5,
            selectedTopics: JSON.stringify(data.selectedTopics || []),
            selectedServices: JSON.stringify(data.selectedServices || []),
            customerComment: data.customerComment || null,
            generatedReview: data.generatedReview || null,
            editedReview: data.editedReview || null,
            tone: data.tone || "natural",
            status: data.status || "generated",
          },
        });
        return {
          id: created.id,
          businessSlug: bSlug,
          rating: created.rating,
          selectedTopics: data.selectedTopics || [],
          selectedServices: data.selectedServices || [],
          customerComment: created.customerComment,
          generatedReview: created.generatedReview,
          editedReview: created.editedReview,
          tone: created.tone,
          status: created.status,
          createdAt: created.createdAt.toISOString(),
        };
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL createReviewSession failed:", e);
    }

    // 2. Fallback: Firestore REST
    const reviewDoc = {
      ...(data || {}),
      id,
      createdAt: new Date().toISOString(),
    };
    await FirestoreREST.setDocument("reviews", id, reviewDoc).catch(() => {});
    inMemoryStore.reviews.unshift(reviewDoc);
    return reviewDoc;
  },

  async getReviewsBySlug(slug: string, limit = 5000) {
    if (!slug) return [];
    const bSlug = slug.toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({ where: { slug: bSlug } });
      if (biz) {
        const rows = await prisma.reviewSession.findMany({
          where: { businessId: biz.id },
          orderBy: { createdAt: "desc" },
          take: limit,
        });
        if (rows && rows.length > 0) {
          return rows.map((r: any) => ({
            id: r.id,
            businessSlug: bSlug,
            rating: r.rating,
            selectedTopics: typeof r.selectedTopics === "string" ? JSON.parse(r.selectedTopics || "[]") : r.selectedTopics,
            selectedServices: typeof r.selectedServices === "string" ? JSON.parse(r.selectedServices || "[]") : r.selectedServices,
            customerComment: r.customerComment,
            generatedReview: r.generatedReview,
            editedReview: r.editedReview,
            tone: r.tone,
            status: r.status,
            createdAt: r.createdAt.toISOString(),
          }));
        }
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL getReviewsBySlug failed:", e);
    }

    // 2. Fallback: Firestore REST
    const docs = await FirestoreREST.queryDocuments("reviews", "businessSlug", bSlug, limit);
    if (docs && docs.length > 0) {
      return docs.sort((a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime());
    }
    return inMemoryStore.reviews.filter((r) => r.businessSlug === bSlug);
  },

  // --- ANALYTICS ---
  async trackEvent(businessSlug: string, eventType: string, metadata?: any) {
    const id = `evt_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const bSlug = (businessSlug || "").toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({ where: { slug: bSlug } });
      if (biz) {
        await prisma.analyticsEvent.create({
          data: {
            id,
            businessId: biz.id,
            eventType,
            metadata: JSON.stringify(metadata || {}),
          },
        });
        return;
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL trackEvent failed:", e);
    }

    // 2. Fallback: Firestore REST
    const eventDoc = {
      businessSlug: bSlug,
      eventType,
      ...(metadata || {}),
      createdAt: new Date().toISOString(),
    };
    await FirestoreREST.setDocument("analytics", id, eventDoc).catch(() => {});
    inMemoryStore.analytics.push(eventDoc);
  },

  async getAnalyticsBySlug(slug: string, limit = 10000) {
    if (!slug) return [];
    const bSlug = slug.toLowerCase().trim();

    // 1. Primary: PostgreSQL
    try {
      const biz = await prisma.business.findUnique({ where: { slug: bSlug } });
      if (biz) {
        const rows = await prisma.analyticsEvent.findMany({
          where: { businessId: biz.id },
          orderBy: { createdAt: "desc" },
          take: limit,
        });
        if (rows && rows.length > 0) {
          return rows.map((r: any) => ({
            id: r.id,
            businessSlug: bSlug,
            eventType: r.eventType,
            metadata: typeof r.metadata === "string" ? JSON.parse(r.metadata || "{}") : r.metadata,
            createdAt: r.createdAt.toISOString(),
          }));
        }
      }
    } catch (e) {
      console.warn("[DB] PostgreSQL getAnalyticsBySlug failed:", e);
    }

    // 2. Fallback: Firestore REST
    const docs = await FirestoreREST.queryDocuments("analytics", "businessSlug", bSlug, limit);
    if (docs && docs.length > 0) return docs;
    return inMemoryStore.analytics.filter((a) => a.businessSlug === bSlug);
  },
};
