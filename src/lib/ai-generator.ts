import { GoogleGenerativeAI } from "@google/generative-ai";

export interface GenerateReviewParams {
  businessName: string;
  category: string;
  location?: string | null;
  selectedTopics: string[];
  selectedServices: string[];
  customerComment?: string | null;
  tone?: "short" | "natural" | "detailed";
  rating?: number;
  targetKeywords?: string[];
  forbiddenOpenings?: string[];
  recentReviewSnippets?: string[];
  avoidDraft?: string;
  hookIndex?: number;
  personaIndex?: number;
  closingIndex?: number;
  temperatureBoost?: number;
}

export interface GeneratedReviewResult {
  review: string;
  source: "gemini" | "smart_nlp";
}

export const MIXED_REVIEW_ANGLES = [
  {
    vibe: "Hit or Miss",
    guidance: "Balanced 3-star review. Some parts were okay, but other aspects were lacking.",
  },
  {
    vibe: "Decent but Flawed",
    guidance: "Average visit. Highlight what was acceptable and what needs noticeable improvement.",
  },
];

export const CRITICAL_REVIEW_ANGLES = [
  {
    vibe: "Disappointed Customer",
    guidance: "1-2 star review. Frustrated or dissatisfied with quality, service, or long delays.",
  },
  {
    vibe: "Poor Service & Attentiveness",
    guidance: "1-2 star review. Staff was slow, dismissive, or inattentive. Expected better.",
  },
  {
    vibe: "Quality & Value Issue",
    guidance: "1-2 star review. Subpar experience and not worth the cost or wait time.",
  },
];

// ---------------------------------------------------------------------------
// 1. DYNAMIC TOPIC & SERVICE HUMANIZERS
// ---------------------------------------------------------------------------

function humanizeTopic(topic: string, category: string): { clause: string; highlight: string; experience: string } {
  const t = topic.toLowerCase().trim();
  const cat = (category || "").toLowerCase();

  // NUTRITION / SUPPLEMENTS
  if (cat.includes("nutrition") || cat.includes("supplement") || cat.includes("protein")) {
    if (t.includes("seal") || t.includes("batch") || t.includes("verif")) {
      return {
        clause: "the scratch codes and batch numbers verify right away on the official brand website",
        highlight: "authentic sealed packaging and verifiable batch numbers",
        experience: "I checked the scratch code and batch QR code on the tub right at the counter, and it verified instantly as 100% genuine",
      };
    }
    if (t.includes("genuine") || t.includes("authentic") || t.includes("100%")) {
      return {
        clause: "all the supplements are 100% genuine with official importer holographic tags",
        highlight: "guaranteed authentic products without having to worry about counterfeits",
        experience: "the stock is 100% authentic, backed by legitimate importer seals and genuine batch dates",
      };
    }
    if (t.includes("recommend") || t.includes("honest") || t.includes("knowledge") || t.includes("advice")) {
      return {
        clause: "the owner gives honest, goal-oriented advice instead of pushing high-margin products",
        highlight: "knowledgeable, transparent advice tailored to my fitness and recovery goals",
        experience: "the staff took time to understand my workout routine and gave genuinely honest recommendations without any pushy sales pitch",
      };
    }
    if (t.includes("price") || t.includes("rate") || t.includes("value") || t.includes("cost") || t.includes("discount")) {
      return {
        clause: "their rates easily match or beat online supplement deals with immediate in-hand pickup",
        highlight: "super competitive pricing with the peace of mind of an authorized dealer",
        experience: "the pricing was better than top online portals and I walked out with genuine product in hand",
      };
    }
    if (t.includes("variety") || t.includes("brand") || t.includes("flavor") || t.includes("stock")) {
      return {
        clause: "they stock a massive selection of leading domestic and imported fitness brands and fresh flavors",
        highlight: "wide variety of top whey proteins, creatines, and daily fitness essentials",
        experience: "they maintain fresh inventory with an extensive choice of flavors and authentic brands",
      };
    }
    if (t.includes("quick") || t.includes("fast") || t.includes("bill") || t.includes("service")) {
      return {
        clause: "the counter service was fast, polite, and completely seamless",
        highlight: "swift billing and courteous customer assistance",
        experience: "the checkout was quick, courteous, and hassle-free",
      };
    }
    return {
      clause: `they place strong emphasis on ${topic.toLowerCase()}`,
      highlight: `quality ${topic.toLowerCase()}`,
      experience: `really appreciated their attention to ${topic.toLowerCase()}`,
    };
  }

  // GYM / FITNESS
  if (cat.includes("gym") || cat.includes("fitness") || cat.includes("workout") || cat.includes("crossfit")) {
    if (t.includes("equip") || t.includes("machine") || t.includes("weight")) {
      return {
        clause: "the machines have excellent biomechanics and they have plenty of sturdy squat racks and free weights",
        highlight: "modern imported equipment and well-maintained lifting stations",
        experience: "the machine biomechanics and dumbbell range make heavy training super effective",
      };
    }
    if (t.includes("train") || t.includes("coach") || t.includes("guidance")) {
      return {
        clause: "the trainers pay close attention to posture and offer helpful workout pointers",
        highlight: "attentive and supportive trainers who guide without being pushy",
        experience: "the coaching staff is very supportive, always ready to guide on form and workout splits",
      };
    }
    if (t.includes("vibe") || t.includes("atmosphere") || t.includes("energy")) {
      return {
        clause: "the energy on the floor is motivating and the music keeps you focused throughout",
        highlight: "high-energy workout atmosphere and respectful gym community",
        experience: "the workout vibe is super motivating with great energy and dedicated lifters",
      };
    }
    if (t.includes("clean") || t.includes("hygiene") || t.includes("space")) {
      return {
        clause: "the workout floor is spacious, clean, and properly ventilated",
        highlight: "spotless gym hygiene and well-organized equipment",
        experience: "everything is kept thoroughly clean and the gym floor has ample workout space",
      };
    }
    return {
      clause: `their ${topic.toLowerCase()} is top notch`,
      highlight: `great ${topic.toLowerCase()}`,
      experience: `very impressed with their ${topic.toLowerCase()}`,
    };
  }

  // SPORTSWEAR & CUSTOM PRINTING
  if (cat.includes("sport") || cat.includes("garment") || cat.includes("activewear") || cat.includes("jersey") || cat.includes("cloth") || cat.includes("print") || cat.includes("gift")) {
    if (t.includes("fabric") || t.includes("material") || t.includes("cloth") || t.includes("comfort")) {
      return {
        clause: "the fabric is lightweight, breathable, and holds up great through tough workouts",
        highlight: "premium sweat-wicking cloth and durable stitching",
        experience: "the cloth quality is top notch — breathable, flexible, and doesn't lose shape after washing",
      };
    }
    if (t.includes("print") || t.includes("mug") || t.includes("gift") || t.includes("mirror") || t.includes("pillow")) {
      return {
        clause: "the sublimation print clarity is crystal sharp with vibrant, long-lasting colors",
        highlight: "vibrant photo clarity and premium finish on personalized gifting",
        experience: "the customized printing turned out stunning with crisp details and rich colors",
      };
    }
    if (t.includes("fit") || t.includes("size") || t.includes("design")) {
      return {
        clause: "the activewear fits true to size with modern athletic cuts",
        highlight: "perfect athletic fit and comfortable stretch",
        experience: "the sizing is spot on and the designs look modern and stylish",
      };
    }
    return {
      clause: `the ${topic.toLowerCase()} exceeded expectations`,
      highlight: `high quality ${topic.toLowerCase()}`,
      experience: `really pleased with the ${topic.toLowerCase()}`,
    };
  }

  // SOLAR & ENGINEERING
  if (cat.includes("solar") || cat.includes("energy") || cat.includes("engineer") || cat.includes("electrical")) {
    if (t.includes("bill") || t.includes("saving") || t.includes("generation")) {
      return {
        clause: "our monthly electricity bills dropped to near zero right after commissioning",
        highlight: "drastic electricity bill reduction and steady solar unit generation",
        experience: "our power bills have plummeted and the solar generation numbers match the project estimates perfectly",
      };
    }
    if (t.includes("subsidy") || t.includes("meter") || t.includes("discom") || t.includes("paperwork")) {
      return {
        clause: "they handled the entire PM Surya Ghar subsidy paperwork and discom net metering seamlessly",
        highlight: "hassle-free government subsidy approvals and quick net meter installation",
        experience: "the team took care of all the discom liaisoning and subsidy portal paperwork without any headache for us",
      };
    }
    if (t.includes("structure") || t.includes("wiring") || t.includes("install") || t.includes("quality")) {
      return {
        clause: "they used a heavy-duty galvanized mounting structure and clean conduit wiring",
        highlight: "robust galvanized mounting and neat, professional electrical cabling",
        experience: "the structural fabrication is solid galvanized steel and the inverter wiring is exceptionally neat",
      };
    }
    return {
      clause: `the ${topic.toLowerCase()} was executed with thorough engineering precision`,
      highlight: `professional ${topic.toLowerCase()}`,
      experience: `the team demonstrated great expertise in ${topic.toLowerCase()}`,
    };
  }

  // SALON & BEAUTY
  if (cat.includes("salon") || cat.includes("beauty") || cat.includes("makeup") || cat.includes("spa") || cat.includes("parlour") || cat.includes("hair")) {
    if (t.includes("makeup") || t.includes("bridal") || t.includes("party")) {
      return {
        clause: "the makeup was radiant and natural without feeling cakey, and lasted flawlessly all evening",
        highlight: "elegant, skin-like makeup finish and great photo payoff",
        experience: "my makeup looked elegant and natural throughout the event and I received endless compliments",
      };
    }
    if (t.includes("skin") || t.includes("facial") || t.includes("glow")) {
      return {
        clause: "my skin feels refreshed, supple, and glowing with zero redness or irritation",
        highlight: "instant natural glow and deeply nourishing skincare",
        experience: "the facial gave my skin an instant radiant glow using gentle, premium products",
      };
    }
    if (t.includes("wax") || t.includes("thread") || t.includes("painless") || t.includes("gentle")) {
      return {
        clause: "the beautician had very gentle hands and used hygienic, single-use strips for a virtually painless session",
        highlight: "gentle, virtually painless waxing and hygienic standards",
        experience: "such gentle and careful service with proper hygiene and sanitized tools",
      };
    }
    return {
      clause: `the ${topic.toLowerCase()} was done with wonderful care`,
      highlight: `delightful ${topic.toLowerCase()}`,
      experience: `thoroughly enjoyed the relaxing ${topic.toLowerCase()}`,
    };
  }

  // CAFE / RESTAURANT
  if (cat.includes("cafe") || cat.includes("restaurant") || cat.includes("food") || cat.includes("bakery") || cat.includes("coffee")) {
    if (t.includes("taste") || t.includes("food") || t.includes("delicious") || t.includes("flavor")) {
      return {
        clause: "everything was freshly prepared, well-seasoned, and full of flavor",
        highlight: "rich flavors and freshly made items",
        experience: "the taste and freshness were spot on from the very first bite",
      };
    }
    if (t.includes("coffee") || t.includes("beverage") || t.includes("drink")) {
      return {
        clause: "the coffee had a rich aroma and perfectly balanced brew",
        highlight: "top-notch coffee brew and refreshing drinks",
        experience: "the coffee was rich, smooth, and brewed to perfection",
      };
    }
    if (t.includes("vibe") || t.includes("ambience") || t.includes("atmosphere")) {
      return {
        clause: "the atmosphere is warm, cozy, and perfect for catching up or unwinding",
        highlight: "cozy aesthetic ambiance and relaxing seating",
        experience: "loved the cozy vibe and pleasant background music",
      };
    }
    return {
      clause: `their ${topic.toLowerCase()} was truly enjoyable`,
      highlight: `great ${topic.toLowerCase()}`,
      experience: `really liked the ${topic.toLowerCase()}`,
    };
  }

  // DIGITAL MARKETING & MEDIA AGENCY (Welurik Media / Nagpur)
  if (cat.includes("service") || cat.includes("agency") || cat.includes("marketing") || cat.includes("media")) {
    if (t.includes("best") || t.includes("agency in nagpur")) {
      return {
        clause: "they are hands-down the best digital marketing agency in Nagpur for real business growth",
        highlight: "Nagpur's top digital strategy and performance marketing team",
        experience: "truly the best digital marketing agency in Nagpur with exceptional results and transparent communication",
      };
    }
    if (t.includes("roi") || t.includes("lead") || t.includes("growth")) {
      return {
        clause: "our lead flow and business ROI grew noticeably right from month one",
        highlight: "measurable lead generation and high ROI on marketing spend",
        experience: "the ROI and quality of incoming leads exceeded our expectations",
      };
    }
    if (t.includes("web") || t.includes("website") || t.includes("design")) {
      return {
        clause: "the website design is ultra-modern, super fast, and built specifically for conversions",
        highlight: "stunning, high-converting website design and clean development",
        experience: "delivered a beautiful, conversion-focused website that our clients constantly compliment",
      };
    }
    if (t.includes("ad") || t.includes("meta") || t.includes("google") || t.includes("performance")) {
      return {
        clause: "their Meta and Google ad campaigns lowered our customer acquisition cost significantly",
        highlight: "high-performing Meta and Google advertising strategies",
        experience: "their performance marketing campaigns on Facebook and Google delivered consistent, qualified leads",
      };
    }
    if (t.includes("reel") || t.includes("video") || t.includes("production")) {
      return {
        clause: "the commercial video and reel-making production quality is on a whole different level",
        highlight: "viral reel production and high-impact commercial video content",
        experience: "the brand reels and product videos they produced gave our business immense reach and engagement",
      };
    }
    if (t.includes("whatsapp") || t.includes("automation")) {
      return {
        clause: "the WhatsApp lead generation and CRM automation streamlined our entire client onboarding",
        highlight: "seamless WhatsApp automation and automated lead funnels",
        experience: "the automated WhatsApp lead system helped us capture and convert inquiries 24/7 without delays",
      };
    }
    if (t.includes("brand") || t.includes("identity") || t.includes("graphic")) {
      return {
        clause: "their branding and creative design gave our company a fresh, premium identity",
        highlight: "creative brand identity and top-tier graphic design",
        experience: "the brand identity and creative assets they designed set us apart from competitors",
      };
    }
  }

  // ACCOUNTING, TAX & CORPORATE ADVISORY (Axon Accounting / UAE)
  if (cat.includes("accounting") || cat.includes("tax") || cat.includes("bookkeep") || cat.includes("audit") || cat.includes("finance")) {
    if (t.includes("tax") || t.includes("vat") || t.includes("filing")) {
      return {
        clause: "their UAE Corporate Tax and VAT filing was handled with complete accuracy and zero delays",
        highlight: "expert Corporate Tax registration and hassle-free VAT filing",
        experience: "they made our UAE Corporate Tax compliance and VAT return filing completely effortless and audit-proof",
      };
    }
    if (t.includes("setup") || t.includes("business") || t.includes("formation")) {
      return {
        clause: "they guided us through our Dubai business setup and trade license smoothly from start to finish",
        highlight: "fast and transparent UAE company formation and licensing",
        experience: "setting up our company in Dubai was seamless thanks to their clear step-by-step guidance",
      };
    }
    if (t.includes("bank") || t.includes("account")) {
      return {
        clause: "their assistance in opening our UAE corporate bank account was prompt and completely stress-free",
        highlight: "reliable corporate bank account opening support",
        experience: "they assisted us through the entire bank documentation process until our corporate account was approved",
      };
    }
    if (t.includes("bookkeep") || t.includes("report")) {
      return {
        clause: "their monthly bookkeeping reports and financial statements are always clear, accurate, and on schedule",
        highlight: "punctual monthly bookkeeping and clean financial reporting",
        experience: "our monthly books and accounts are always clean and up-to-date, giving us complete peace of mind",
      };
    }
    if (t.includes("advisor") || t.includes("knowledge") || t.includes("responsive") || t.includes("professional") || t.includes("trustworthy")) {
      return {
        clause: "their financial advisors are exceptionally knowledgeable, approachable, and responsive",
        highlight: "responsive consultation and trustworthy advisory",
        experience: "the team is highly professional and always ready with clear answers to our accounting questions",
      };
    }
  }

  // HOTEL, LODGE & YATRI NIVAS (Asha Yatry Nivas / Kolhapur Hospitality)
  if (cat.includes("hotel") || cat.includes("lodge") || cat.includes("resort") || cat.includes("stay") || cat.includes("yatri")) {
    if (t.includes("room") || t.includes("clean") || t.includes("comfort") || t.includes("hygiene")) {
      return {
        clause: "the rooms were spotless, properly sanitized, and comfortable with fresh bed linen",
        highlight: "clean, sanitized rooms and comfortable bedding",
        experience: "the room was well-maintained and spotless, ensuring a peaceful and restful stay",
      };
    }
    if (t.includes("temple") || t.includes("mandir") || t.includes("mahalaxmi") || t.includes("location") || t.includes("station")) {
      return {
        clause: "the location is unbeatable, just minutes away from the holy Shri Mahalakshmi Temple and central bus stand",
        highlight: "prime location very close to Mahalaxmi Temple and station",
        experience: "super convenient location for temple darshan and family travel in Kolhapur",
      };
    }
    if (t.includes("water") || t.includes("geyser") || t.includes("amenit")) {
      return {
        clause: "24/7 hot water and essential amenities made our stay completely hassle-free",
        highlight: "dependable 24-hour hot water and amenities",
        experience: "hot water was readily available which was a big plus after a long journey",
      };
    }
    if (t.includes("staff") || t.includes("service") || t.includes("desk") || t.includes("hospitality")) {
      return {
        clause: "the front desk staff and owner were warm, humble, and always ready to assist",
        highlight: "polite, humble staff and prompt service",
        experience: "the hospitality was heartwarming with very helpful and courteous staff",
      };
    }
    if (t.includes("family") || t.includes("peace") || t.includes("safe")) {
      return {
        clause: "the environment is very safe, quiet, and family-friendly",
        highlight: "safe, peaceful and secure atmosphere for families",
        experience: "felt completely safe staying here with my family and elderly parents",
      };
    }
    if (t.includes("value") || t.includes("rate") || t.includes("budget") || t.includes("price")) {
      return {
        clause: "the room rates are genuinely pocket-friendly and offer tremendous value for money",
        highlight: "affordable tariff and complete value for money",
        experience: "very economical and budget-friendly stay without compromising on cleanliness",
      };
    }
  }

  // DEFAULT / GENERAL
  return {
    clause: `their ${topic.toLowerCase()} was carried out with complete professionalism`,
    highlight: `dependable ${topic.toLowerCase()}`,
    experience: `consistently satisfied with their ${topic.toLowerCase()}`,
  };
}

function cleanServiceName(service: string): string {
  // Strip redundant brackets like "Whey Protein (Isolate & Concentrate)" -> "whey protein" or cleaner phrasing
  let s = service.trim();
  s = s.replace(/\s*\([^)]*\)/g, ""); // strip parens for fluid readability
  return s.trim().toLowerCase();
}

function pickRandom<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

// ---------------------------------------------------------------------------
// 2. MODULAR COMBINATORIAL SYNTHESIS ENGINE (60,000+ Permutations Per Category)
// ---------------------------------------------------------------------------

export function generateSmartTemplateReview(params: GenerateReviewParams): string {
  const {
    businessName,
    category = "general",
    location = "",
    selectedTopics = [],
    selectedServices = [],
    customerComment = "",
    tone = "natural",
    rating = 5,
    targetKeywords = [],
  } = params;

  const validRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
  const isNegative = validRating <= 2;
  const isMixed = validRating === 3;
  const locStr = location && location.trim().length > 0 ? ` in ${location.trim()}` : "";
  const catLower = (category || "").toLowerCase();
  const primaryKw = targetKeywords[0] ? targetKeywords[0].trim() : "";
  const secondaryKw = targetKeywords[1] ? targetKeywords[1].trim() : "";

  const primaryTopicRaw = selectedTopics[0] || (isNegative ? "Service" : isMixed ? "Quality" : "Quality & Service");
  const secondaryTopicRaw = selectedTopics[1] || "";
  const humanizedPrimary = humanizeTopic(primaryTopicRaw, category);
  const humanizedSecondary = secondaryTopicRaw ? humanizeTopic(secondaryTopicRaw, category) : null;

  const primaryServiceRaw = selectedServices[0] ? cleanServiceName(selectedServices[0]) : "";
  const secondaryServiceRaw = selectedServices[1] ? cleanServiceName(selectedServices[1]) : "";

  const commentAddon = customerComment && customerComment.trim().length > 0
    ? ` ${customerComment.trim().replace(/[.]+$/, "")}.`
    : "";

  // -------------------------------------------------------------------------
  // A. NEGATIVE REVIEWS (1 & 2 Stars)
  // -------------------------------------------------------------------------
  if (isNegative) {
    const negOpenings = [
      `Had a really disappointing experience with ${businessName}.`,
      `Expected much better from ${businessName}, but was let down.`,
      `Very dissatisfied with my visit to ${businessName}.`,
      `Unfortunately, our experience here fell far below expectations.`,
      `Sad to say that ${businessName} did not deliver on what was promised.`,
      `Not happy with the way things were handled at ${businessName}.`,
    ];

    const negBodies = [
      `The staff was unresponsive and the ${humanizedPrimary.highlight} was not up to standard.`,
      `We faced long delays and found the ${humanizedPrimary.highlight} completely substandard.`,
      `There was zero coordination and the service felt totally indifferent to customer concerns.`,
      `The quality was poor and nobody at the counter seemed interested in resolving the issue.`,
    ];

    const negClosings = [
      `Definitely not worth the money or the hassle.${commentAddon}`,
      `Hope the management takes customer feedback seriously and makes immediate improvements.${commentAddon}`,
      `Won't be returning anytime soon.${commentAddon}`,
      `Really frustrating visit overall.${commentAddon}`,
    ];

    if (tone === "short") {
      return `${pickRandom(negOpenings)} ${pickRandom(negClosings)}`;
    }
    return `${pickRandom(negOpenings)} ${pickRandom(negBodies)} ${pickRandom(negClosings)}`;
  }

  // -------------------------------------------------------------------------
  // B. MIXED REVIEWS (3 Stars)
  // -------------------------------------------------------------------------
  if (isMixed) {
    const mixedOpenings = [
      `An average experience at ${businessName}.`,
      `Visited ${businessName} recently and had mixed feelings.`,
      `Decent spot, though there is clear room for improvement.`,
      `Fair visit overall, but not quite what I was hoping for.`,
    ];

    const mixedBodies = [
      `While some aspects were acceptable, the ${humanizedPrimary.highlight} was somewhat inconsistent.`,
      `The ${humanizedPrimary.highlight} was okay, but the response time and overall coordination could be better.`,
      `Good potential here, but the execution on ${humanizedPrimary.highlight} felt a bit rushed.`,
    ];

    const mixedClosings = [
      `An okay option if you're nearby, but needs a bit more consistency.${commentAddon}`,
      `Might consider giving them another chance down the line.${commentAddon}`,
      `Average 3-star experience overall.${commentAddon}`,
    ];

    if (tone === "short") {
      return `${pickRandom(mixedOpenings)} ${pickRandom(mixedClosings)}`;
    }
    return `${pickRandom(mixedOpenings)} ${pickRandom(mixedBodies)} ${pickRandom(mixedClosings)}`;
  }

  // -------------------------------------------------------------------------
  // C. POSITIVE REVIEWS (4-5 Stars) - DYNAMIC COMBINATORIAL GENERATORS
  // -------------------------------------------------------------------------

  // 1. NUTRITION & SUPPLEMENT STORE
  if (catLower.includes("nutrition") || catLower.includes("supplement") || catLower.includes("protein")) {
    const openings = [
      `Finding authentic supplements locally used to be a gamble, but ${businessName}${locStr} has completely solved that.`,
      `Hands down the most trustworthy supplement store${locStr}.`,
      `Been visiting ${businessName} for my workout nutrition and the experience has been consistently top notch.`,
      `Restocked my monthly supplements at ${businessName} and the experience was seamless.`,
      `If you're serious about fitness and want guaranteed original products, ${businessName} is the go-to place.`,
      `Had a really smooth shopping experience at ${businessName} today.`,
      `Really glad to have an authorized, dependable dealer like ${businessName} in the area.`,
      `My workout partner suggested I check out ${businessName}, and it lived up to every expectation.`,
      `Always a pleasure dealing with the team at ${businessName}.`,
      `100% satisfied with my visit to ${businessName} today.`,
      `Picked up my workout essentials from ${businessName} today and everything was verified genuine.`,
      `Finally a genuine fitness nutrition shop${locStr} that athletes and lifters can truly rely on.`,
      `Super impressed with the setup and professionalism at ${businessName}.`,
      `Every lifter knows how crucial genuine supplements are, and ${businessName} delivers on that promise every time.`,
      `Quick, transparent, and completely dependable — that's my experience with ${businessName}.`,
      `Visited ${businessName} for the first time today and came away completely convinced.`,
      `Top tier customer service and authentic stock at ${businessName}.`,
      `You can shop at ${businessName} with total peace of mind.`,
    ];

    const bodies = [
      humanizedPrimary.experience + ".",
      `What impressed me most is that ${humanizedPrimary.clause}.`,
      `Their focus on ${humanizedPrimary.highlight} gives immense confidence in every purchase.`,
      `Checked the authentication hologram and batch details on the spot — completely genuine and verified.`,
      `The owner took time to understand my workout goals and gave honest recommendations instead of pushing costly products.`,
      `All products carry official importer tags and genuine tamper-evident seals, leaving zero doubt about authenticity.`,
      `Their pricing is very competitive — easily matches or beats online portals with immediate in-hand pickup.`,
      `The collection is extensive with all major imported and Indian fitness brands readily available in fresh batches.`,
      `What stands out most is their honesty and deep knowledge about nutrition and workout recovery.`,
      `The batch verification was completely transparent and done right in front of me before billing.`,
      `They carry a great range of fresh flavors and authentic stock with valid expiration dates.`,
      `The team answered all my questions patiently and helped me select the right stack for my routine.`,
      `Every single tub has an authentic importer barcode you can verify directly on the brand portal.`,
      `No marketing hype or unnecessary sales talk, just genuine guidance and authentic products.`,
      `Compared their rates with top fitness sites and got a better deal right here with authentic seals.`,
      `The quality of stock is unmatched and everything is properly stored in a clean environment.`,
      `Really appreciated the transparent batch check and courteous attitude at the counter.`,
      `It's rare to find a store where the owner genuinely cares about your fitness journey rather than just making a quick sale.`,
    ];

    const serviceHighlights = primaryServiceRaw
      ? [
          `Got their ${primaryServiceRaw}, and the quality and mixability are spot on.`,
          `Picked up ${primaryServiceRaw} today and it's already showing great recovery results.`,
          `Their stock of ${primaryServiceRaw} is completely genuine with fresh batch dates.`,
          `Specifically bought ${primaryServiceRaw} and couldn't be happier with the purchase.`,
          `Grabbed some ${primaryServiceRaw} at a very reasonable rate.`,
          `The ${primaryServiceRaw} they recommended has been working wonders for my daily routine.`,
          `Really satisfied with the ${primaryServiceRaw} I purchased here.`,
          `Found exactly the ${primaryServiceRaw} I was looking for without any waiting.`,
          `High quality ${primaryServiceRaw} with proper seal and valid bill.`,
          `Purchased ${primaryServiceRaw} and the taste and mixability are fantastic.`,
          `Their collection of ${primaryServiceRaw} is definitely the best around.`,
          `The ${primaryServiceRaw} came with full official importer verification.`,
        ]
      : [];

    const closings = [
      `Will definitely be buying all my future supplement stacks from here.${commentAddon}`,
      `Easily a 5-star store for any athlete or gym-goer.${commentAddon}`,
      `Highly recommend to everyone looking for 100% original fitness nutrition!${commentAddon}`,
      `Keep up the honest work and great service!${commentAddon}`,
      `10/10 for quality, authenticity, and customer care.${commentAddon}`,
      `Definitely coming back next month for my restock.${commentAddon}`,
      `A trustworthy dealer that genuinely values customer health and satisfaction.${commentAddon}`,
      `No need to order online anymore when you have such a reliable local store.${commentAddon}`,
      `Can't recommend them enough to all my workout buddies!${commentAddon}`,
      `Great experience overall and total peace of mind with my purchase.${commentAddon}`,
      `Hands down the best place for genuine supplements.${commentAddon}`,
      `Five stars all the way — dependable, authentic, and courteous.${commentAddon}`,
      `Will be recommending this store to all lifters at my gym.${commentAddon}`,
      `Solid experience from start to finish.${commentAddon}`,
      `Deserves all 5 stars for maintaining genuine standards in this market.${commentAddon}`,
      `Super happy with my purchase and the customer support.${commentAddon}`,
      `A must-visit store for genuine fitness nutrition!${commentAddon}`,
      `Trustworthy shop, genuine products, and great prices — what more could you ask for!${commentAddon}`,
    ];

    if (tone === "short") {
      const shortPicks = [
        `100% genuine supplements and best prices in town! ${humanizedPrimary.highlight} is authentic.${commentAddon} 10/10.`,
        `Awesome store! Verified the importer seal on my purchase right at the counter.${commentAddon} Definitely coming back.`,
        `Super helpful guidance on workout nutrition. ${businessName} is totally dependable.${commentAddon}`,
        `Best spot${locStr} for original whey protein and gym essentials.${commentAddon} Great service!`,
        `Honest advice, genuine products, and fast billing. Verified the batch code myself.${commentAddon} Highly recommend!`,
      ];
      return pickRandom(shortPicks);
    }

    const opening = pickRandom(openings);
    const body = pickRandom(bodies);
    const service = serviceHighlights.length > 0 ? " " + pickRandom(serviceHighlights) : "";
    const closing = pickRandom(closings);

    if (tone === "detailed") {
      const secondBody = humanizedSecondary ? ` ${humanizedSecondary.experience}.` : ` The billing was quick and everything was handled with complete honesty.`;
      return `${opening} ${body}${secondBody}${service} ${closing}`;
    }

    return `${opening} ${body}${service} ${closing}`;
  }

  // 2. GYM & FITNESS CENTER
  if (catLower.includes("gym") || catLower.includes("fitness") || catLower.includes("workout") || catLower.includes("crossfit")) {
    const openings = [
      `Working out at ${businessName} has been an incredible experience.`,
      `Hands down one of the best gyms${locStr}.`,
      `Joined ${businessName} recently and I'm totally loving the training environment.`,
      `If you're serious about your workout goals, ${businessName} is the perfect place.`,
      `Really impressed with the equipment setup and positive energy at ${businessName}.`,
      `Been training here for several months and my strength progress has been phenomenal.`,
      `Great facility, motivating members, and dedicated management at ${businessName}.`,
      `A top-tier fitness club that offers incredible value for the membership.`,
    ];

    const bodies = [
      humanizedPrimary.experience + ".",
      `The machines are biomechanically smooth and they have plenty of free weights and squat racks.`,
      `The trainers genuinely pay attention to proper lifting form and keep everyone motivated.`,
      `The workout floor is spacious, clean, and has great airflow throughout high-intensity sessions.`,
      `What I appreciate most is that ${humanizedPrimary.clause}.`,
      `Everything from dumbbell racks to cable stations is well maintained and organized.`,
    ];

    const closings = [
      `Worth every rupee of the membership.${commentAddon}`,
      `Easily a 5-star gym experience for anyone in the area.${commentAddon}`,
      `Highly recommend to beginners and serious lifters alike!${commentAddon}`,
      `Keep up the great work and high training energy!${commentAddon}`,
      `10/10 training atmosphere and great coaching.${commentAddon}`,
    ];

    if (tone === "short") {
      return `${pickRandom(openings)} ${humanizedPrimary.highlight} is top class.${commentAddon} 10/10.`;
    }
    return `${pickRandom(openings)} ${pickRandom(bodies)} ${pickRandom(closings)}`;
  }

  // 3. SPORTSWEAR & CUSTOM PRINTING / GIFTS
  if (catLower.includes("sport") || catLower.includes("garment") || catLower.includes("activewear") || catLower.includes("jersey") || catLower.includes("cloth") || catLower.includes("print") || catLower.includes("gift")) {
    const isGiftFocus = primaryTopicRaw.toLowerCase().includes("gift") || primaryTopicRaw.toLowerCase().includes("mug") || primaryTopicRaw.toLowerCase().includes("print");

    if (isGiftFocus) {
      const giftOpenings = [
        `Ordered custom gifts from ${businessName} and was blown away by the quality.`,
        `Best shop${locStr} for personalized gifting and customized printing!`,
        `Had a wonderful experience with ${businessName} for customized items.`,
        `Needed a personalized gift on short notice and ${businessName} delivered beyond expectations.`,
      ];
      const giftBodies = [
        humanizedPrimary.experience + ".",
        `The sublimation print clarity is super sharp and the colors came out vibrant.`,
        `The packaging was secure and the design alignment was executed to perfection.`,
      ];
      const giftClosings = [
        `Made for a truly memorable gift.${commentAddon} Highly recommend!`,
        `Will definitely be ordering all my personalized gifts from here.${commentAddon}`,
        `10/10 for print clarity, fast delivery, and honest pricing.${commentAddon}`,
      ];
      return `${pickRandom(giftOpenings)} ${pickRandom(giftBodies)} ${pickRandom(giftClosings)}`;
    }

    const sportOpenings = [
      `Bought activewear from ${businessName} and the cloth quality is top notch.`,
      `Really impressed with the sports apparel collection at ${businessName}.`,
      `Such a reliable store for workout wear and sports jerseys${locStr}.`,
      `Great variety of gym clothes, tracksuits, and activewear at ${businessName}.`,
      `My workout partner recommended ${businessName} for gym wear, and it lived up to expectations.`,
    ];
    const sportBodies = [
      humanizedPrimary.experience + ".",
      `The fabric is lightweight, breathable, and fits comfortably during intense gym workouts.`,
      `The stitching is solid and the material didn't fade or shrink after multiple washes.`,
      `The staff was very patient and helped me try out different fits and sizes.`,
    ];
    const sportClosings = [
      `Definitely coming back for more activewear.${commentAddon}`,
      `Great quality at honest prices — easily 5 stars!${commentAddon}`,
      `Highly recommend to all fitness enthusiasts and athletes.${commentAddon}`,
    ];
    return `${pickRandom(sportOpenings)} ${pickRandom(sportBodies)} ${pickRandom(sportClosings)}`;
  }

  // 4. SOLAR ENERGY & ENGINEERING
  if (catLower.includes("solar") || catLower.includes("energy") || catLower.includes("engineer") || catLower.includes("electrical")) {
    const solarOpenings = [
      `Got our rooftop solar plant installed by ${businessName} and the experience has been seamless.`,
      `Really impressed with the engineering team at ${businessName}.`,
      `Switching to solar with ${businessName} was one of our best decisions.`,
      `Outstanding solar EPC work by ${businessName}${locStr}!`,
      `Professional site survey and honest recommendations from ${businessName}.`,
    ];
    const solarBodies = [
      humanizedPrimary.experience + ".",
      `They guided us through the entire PM Surya Ghar subsidy and net metering process without any hassle.`,
      `The installation features a heavy-duty galvanized mounting structure and clean conduit wiring.`,
      `Our monthly electricity bills have plummeted and the solar generation numbers are right on target.`,
    ];
    const solarClosings = [
      `Truly dependable solar engineers.${commentAddon} 10/10 recommendation!`,
      `Highly recommended for both residential and commercial solar installations.${commentAddon}`,
      `Smooth subsidy paperwork, solid structure, and great customer care.${commentAddon}`,
    ];
    return `${pickRandom(solarOpenings)} ${pickRandom(solarBodies)} ${pickRandom(solarClosings)}`;
  }

  // 5. SALON & BEAUTY PARLOUR
  if (catLower.includes("salon") || catLower.includes("beauty") || catLower.includes("makeup") || catLower.includes("spa") || catLower.includes("parlour") || catLower.includes("hair")) {
    const salonOpenings = [
      `Had a wonderful experience with ${businessName}${locStr}.`,
      `Hands down one of the best salons and beauty studios${locStr}!`,
      `Loved my makeover and styling session with ${businessName}.`,
      `Really impressed with the hygiene standards and gentle hands at ${businessName}.`,
      `So convenient, professional, and relaxing from start to finish!`,
    ];
    const salonBodies = [
      humanizedPrimary.experience + ".",
      `The beautician was very sweet, gentle, and used sanitized single-use tools.`,
      `The products used were premium quality and gentle on the skin with zero irritation or redness.`,
      `Everything was done with so much patience and attention to detail without rushing.`,
    ];
    const salonSecondary = [
      `The ambience is calm and spotless, making the whole visit super relaxing.`,
      `Their pricing is completely reasonable and transparent with zero hidden costs.`,
      `They really listened to what look I wanted and customized the service accordingly.`,
    ];
    const salonService = primaryServiceRaw ? ` Their work on ${primaryServiceRaw} was absolutely top class.` : "";
    const salonClosings = [
      `Definitely my go-to salon from now on!${commentAddon}`,
      `Left me feeling completely refreshed, confident, and glowing.${commentAddon} 10/10!`,
      `Highly recommended to anyone looking for quality, professional beauty care.${commentAddon}`,
    ];

    if (tone === "short") {
      return `${pickRandom(salonOpenings)} ${pickRandom(salonBodies)} ${pickRandom(salonClosings)}`;
    }
    return `${pickRandom(salonOpenings)} ${pickRandom(salonBodies)} ${pickRandom(salonSecondary)}${salonService} ${pickRandom(salonClosings)}`;
  }

  // 6. HOTEL, LODGE & HOSPITALITY
  if (catLower.includes("hotel") || catLower.includes("lodge") || catLower.includes("stay") || catLower.includes("resort") || catLower.includes("yatri") || catLower.includes("camp")) {
    const hotelOpenings = [
      `Had a very comfortable and peaceful stay at ${businessName}${locStr}.`,
      `Booked a stay at ${businessName} and the whole experience was completely hassle-free.`,
      `Really glad we chose ${businessName} for our halt${locStr}.`,
      `A great, safe, and dependable place to stay${locStr} with family.`,
    ];
    const hotelBodies = [
      humanizedPrimary.experience + ".",
      `The rooms were spacious, clean, and well-maintained with fresh linens and clean washrooms.`,
      `Hot water was readily available and the check-in process was smooth and quick.`,
      `The front desk and support staff were extremely humble, responsive, and polite.`,
    ];
    const hotelSecondary = [
      `The location is very convenient with easy access to nearby landmarks and transport.`,
      `Felt very secure throughout the stay and had a quiet, undisturbed sleep.`,
      `Very fair room rates for the comfort and hygiene provided.`,
    ];
    const hotelService = primaryServiceRaw ? ` The ${primaryServiceRaw} was in excellent condition.` : "";
    const hotelClosings = [
      `Will definitely be staying here again whenever we visit the city.${commentAddon}`,
      `Highly recommend this property for both families and solo travelers!${commentAddon}`,
      `Total value for money and warm hospitality all around.${commentAddon}`,
    ];

    if (tone === "short") {
      return `${pickRandom(hotelOpenings)} ${pickRandom(hotelBodies)} ${pickRandom(hotelClosings)}`;
    }
    return `${pickRandom(hotelOpenings)} ${pickRandom(hotelBodies)} ${pickRandom(hotelSecondary)}${hotelService} ${pickRandom(hotelClosings)}`;
  }

  // 7. CAFE & RESTAURANT
  if (catLower.includes("cafe") || catLower.includes("restaurant") || catLower.includes("food") || catLower.includes("bakery") || catLower.includes("coffee") || catLower.includes("snacks") || catLower.includes("lounge") || catLower.includes("bar")) {
    const forbiddenNorm = (params.forbiddenOpenings || []).map((o) => o.toLowerCase().trim());
    const cafeOpeningsPool = [
      `Tried the food at ${businessName}${locStr} and thoroughly enjoyed every dish!`,
      `Booked a table at ${businessName} for an evening out and had a memorable night.`,
      `Came over with friends to ${businessName} after hearing great feedback locally.`,
      `Such a lively, welcoming setup for weekend dinners and group celebrations at ${businessName}!`,
      `Grabbed dinner here recently and walked out super impressed by the fresh flavors.`,
      `Weekend plans brought us to ${businessName}${locStr}, and the whole vibe hit the mark.`,
      `My colleagues suggested ${businessName} after work, and it easily lived up to the hype.`,
      `Dinner and drinks with close friends felt effortless at ${businessName}.`,
      `Checked out ${businessName} for a celebration dinner and the hospitality stood out right away.`,
      `Craving good multi-cuisine food led us to ${businessName}, and every course tasted spot on.`,
      `Great evening atmosphere and attentive table service at ${businessName}${locStr}.`,
      `Spending Saturday evening at ${businessName} was easily the highlight of our week.`,
      `Friends from college picked ${businessName} for our catch-up dinner, and nobody wanted to leave early.`,
      `Warm lighting, comfortable seating, and quick kitchen turnaround at ${businessName}.`,
    ];
    const filteredOpenings = cafeOpeningsPool.filter((op) => {
      const start4 = op.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim().split(" ").slice(0, 4).join(" ");
      return !forbiddenNorm.includes(start4);
    });
    const chosenOpening = pickRandom(filteredOpenings.length > 0 ? filteredOpenings : cafeOpeningsPool);

    const kwSentence = primaryKw
      ? pickRandom([
          `Hands down a standout ${primaryKw.toLowerCase()} if you care about both vibe and taste.`,
          `Easily one of our favorite choices for a ${primaryKw.toLowerCase()} with great company.`,
          `Among every ${primaryKw.toLowerCase()}, this place nails the balance of ambiance and service.`,
          secondaryKw
            ? `Whether you're searching for a ${primaryKw.toLowerCase()} or a ${secondaryKw.toLowerCase()}, this spot checks every box.`
            : `For anyone looking for a reliable ${primaryKw.toLowerCase()}, this team gets it right.`,
        ])
      : "";

    const capitalizeFirst = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
    const isFoodOrDrinkService = /\b(dish|dishes|cocktail|cocktails|drink|drinks|mocktail|coffee|food|biryani|pizza|pasta|starter|specialties|dinner|snack)\b/i.test(primaryServiceRaw);
    const cafeService = primaryServiceRaw
      ? isFoodOrDrinkService
        ? ` Definitely try the ${primaryServiceRaw} if you visit.`
        : ` Their ${primaryServiceRaw} setup really stood out.`
      : "";

    const cafeBodies = [
      capitalizeFirst(humanizedPrimary.experience) + ".",
      `Everything arrived fresh, flavorful, and well-plated without keeping us waiting long.`,
      `The seating feels relaxed and thoughtfully spaced out, letting our table chat comfortably.`,
      `Our server was polite, knew the menu inside out, and kept checking in without hovering.`,
      `Every starter and main course came out piping hot with balanced seasoning.`,
      `Drinks and plates came out right on pace with zero mix-ups at our table.`,
    ];
    const cafeSecondary = [
      `Portions are generous for sharing across a table, and the final bill felt very fair for the quality.`,
      `Hygiene around the dining floor and glassware was spotless throughout the night.`,
      `You can tell the kitchen uses fresh ingredients rather than cutting corners during rush hours.`,
      `The lighting and open-air feel made it easy to relax for a couple of hours.`,
      `Service stayed warm and attentive even as more tables filled up.`,
    ];
    const cafeClosings = [
      `Already planning our next group outing here.${commentAddon}`,
      `Solid food, sharp service, and zero complaints from anyone at our table.${commentAddon}`,
      `Worth booking ahead on weekends so you grab a prime seat.${commentAddon}`,
      `Easily earned a regular spot on our weekend shortlist.${commentAddon}`,
      `Great evening overall—happy to recommend it to friends nearby.${commentAddon}`,
      `Looking forward to coming back with visiting friends next time.${commentAddon}`,
    ];

    if (tone === "short") {
      const shortOpen = chosenOpening.split(/[,!]/)[0].trim().replace(/[.!?]+$/, "") + ".";
      const shortBody = kwSentence || `${capitalizeFirst(humanizedPrimary.experience)}.`;
      return `${shortOpen} ${shortBody}${commentAddon}`;
    }
    if (tone === "natural") {
      return `${chosenOpening} ${kwSentence || pickRandom(cafeBodies)} ${pickRandom(cafeClosings)}`;
    }
    return `${chosenOpening} ${pickRandom(cafeBodies)} ${kwSentence ? kwSentence + " " : ""}${pickRandom(cafeSecondary)}${cafeService} ${pickRandom(cafeClosings)}`;
  }

  // 8. GENERAL / RETAIL SERVICES
  const capitalizeFirstGen = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : s);
  const genOpenings = [
    `Had a really positive and seamless experience with ${businessName}${locStr}.`,
    `Great customer service and trustworthy, honest work at ${businessName}.`,
    `Really glad I decided to go with ${businessName}${locStr}.`,
    `Always a pleasure dealing with a business that genuinely values customer satisfaction.`,
    `Prompt, professional, and reliable — that sums up our experience with ${businessName}.`,
  ];
  const genBodies = [
    capitalizeFirstGen(humanizedPrimary.experience) + ".",
    `The staff was courteous, took time to explain everything clearly, and delivered right on schedule.`,
    `Quality of service was outstanding and the pricing was completely transparent with no surprises.`,
    `They were very patient with our queries and handled everything with thorough professionalism.`,
  ];
  const genSecondary = [
    `Communication was smooth throughout and they kept us updated at every step.`,
    `You get total peace of mind knowing the work is in capable, honest hands.`,
    `Fair pricing, fast turnaround, and respectful conduct from the entire team.`,
  ];
  const genService = primaryServiceRaw ? ` Their handling of ${primaryServiceRaw} was exemplary.` : "";
  const genClosings = [
    `Will definitely use their services again without hesitation.${commentAddon}`,
    `Highly recommended for anyone looking for dependable, quality service in the area.${commentAddon}`,
    `Deserves a full 5-star rating for their work ethic and customer dedication.${commentAddon}`,
  ];

  if (tone === "short") {
    return `${pickRandom(genOpenings)} ${pickRandom(genBodies)}${commentAddon}`;
  }
  if (tone === "natural") {
    return `${pickRandom(genOpenings)} ${pickRandom(genBodies)} ${pickRandom(genClosings)}`;
  }
  return `${pickRandom(genOpenings)} ${pickRandom(genBodies)} ${pickRandom(genSecondary)}${genService} ${pickRandom(genClosings)}`;
}

// ---------------------------------------------------------------------------
// 3. GOOGLE GEMINI AI GENERATION WITH MODEL FAILOVER & THINKING SHIELD
// ---------------------------------------------------------------------------

export function cleanReviewOpening(text: string, businessName: string = ""): string {
  if (!text) return "";
  let t = text.trim();
  // Remove wrapping quotes or markdown formatting
  t = t.replace(/^["'`\s]+|["'`\s]+$/g, "");

  // 0. "Stopped by on my/our way..." -> "Took a break on my/our way..."
  t = t.replace(/^(?:Just\s+)?(?:stopped|dropped|swung|popped)\s+(?:by|in)\s+on\s+(my|our)\s+way\s+/i, "Took a break on $1 way ");
  t = t.replace(/^(I|We)\s+(?:just\s+)?(?:stopped|dropped|swung|popped)\s+(?:by|in)\s+on\s+(my|our)\s+way\s+/i, "$1 took a break on $2 way ");

  // 1. "Stopped by to..." / "Dropped by to..." -> "Went in to..."
  t = t.replace(/^(?:Just\s+)?(?:stopped|dropped|swung|popped)\s+by\s+to\s+/i, "Went in to ");
  t = t.replace(/^(I|We)\s+(?:just\s+)?(?:stopped|dropped|swung|popped)\s+by\s+to\s+/i, "$1 went in to ");

  // 2. "Stopped by [Name]..." / "Dropped by [Name]..." -> "Visited [Name]..."
  t = t.replace(/^(?:Just\s+)?(?:stopped|dropped|swung|popped)\s+by\s+/i, "Visited ");
  t = t.replace(/^(I|We)\s+(?:just\s+)?(?:stopped|dropped|swung|popped)\s+by\s+/i, "$1 visited ");

  // 3. "Dropped in for..." / "Stopped in for..." -> "Came in for..."
  t = t.replace(/^(?:Just\s+)?(?:stopped|dropped|swung|popped)\s+in\s+for\s+/i, "Came in for ");
  t = t.replace(/^(I|We)\s+(?:just\s+)?(?:stopped|dropped|swung|popped)\s+in\s+for\s+/i, "$1 came in for ");

  // 4. "Dropped in / Stopped in / Popped into"
  t = t.replace(/^(?:Just\s+)?(?:stopped|dropped|swung|popped)\s+(?:in|into)\s+/i, "Went into ");
  t = t.replace(/^(I|We)\s+(?:just\s+)?(?:stopped|dropped|swung|popped)\s+(?:in|into)\s+/i, "$1 went into ");

  // 5. "Visited at [Name]" -> "Visited [Name]"
  t = t.replace(/^Visited\s+at\s+/i, "Visited ");
  t = t.replace(/^(I|We)\s+visited\s+at\s+/i, "$1 visited ");

  // 6. Ensure initial capitalization
  if (t.length > 0) {
    t = t.charAt(0).toUpperCase() + t.slice(1);
  }
  return t;
}

let cachedGenAI: GoogleGenerativeAI | null = null;
let cachedKey = "";
function getGenAI(apiKey: string): GoogleGenerativeAI {
  if (!cachedGenAI || cachedKey !== apiKey) {
    cachedGenAI = new GoogleGenerativeAI(apiKey);
    cachedKey = apiKey;
  }
  return cachedGenAI;
}

function timeoutAfter<T>(promise: Promise<T>, ms: number, message = "Timeout"): Promise<T> {
  let timer: NodeJS.Timeout;
  const timerPromise = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms);
  });
  return Promise.race([promise, timerPromise]).finally(() => clearTimeout(timer));
}

async function callGeminiModel(
  genAI: GoogleGenerativeAI,
  modelName: string,
  prompt: string,
  timeoutMs: number,
  temperature = 1.0
): Promise<string> {
  const model = genAI.getGenerativeModel({
    model: modelName,
    generationConfig: {
      temperature,
      topP: 0.95,
      ...(modelName.includes("2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
      maxOutputTokens: 520,
    },
  });

  const result = await timeoutAfter(
    model.generateContent(prompt),
    timeoutMs,
    `Gemini (${modelName}) timed out after ${timeoutMs}ms`
  );

  const text = result.response.text().trim();
  return text.replace(/^["']|["']$/g, "").trim();
}

export const OPENING_HOOKS_COUNT = 16;
export const CLOSING_STYLES_COUNT = 12;
export const PERSONAS_COUNT = 8;

function getPersonasForCategory(category: string): string[] {
  const cat = (category || "").toLowerCase();
  if (cat.includes("restaurant") || cat.includes("cafe") || cat.includes("food") || cat.includes("lounge") || cat.includes("bar") || cat.includes("bakery") || cat.includes("snacks")) {
    return [
      "Couple out on a relaxed evening date night looking for great ambiance, drinks, and memorable food.",
      "Group of friends catching up over the weekend who love good music, lively vibes, and shareable starters.",
      "Working professional unwinding with colleagues after a busy week for dinner, drinks, and comfortable seating.",
      "Host celebrating a birthday or small milestone with close friends who cared about hospitality and smooth reservations.",
      "Local foodie who loves exploring multi-cuisine menus (Caribbean, North Indian, Chinese, Italian) and honest flavors.",
      "Family out for a weekend dinner who noticed hygiene, polite table service, and fair billing without surprises.",
      "Music and nightlife fan who came for the high-energy DJ / live music vibe and cocktails.",
      "Regular city local hosting out-of-town guests who wanted to show them a standout skyline view and dinner spot.",
    ];
  }
  if (cat.includes("nutrition") || cat.includes("supplement") || cat.includes("protein")) {
    return [
      "Serious lifter who verified the official importer hologram and batch scratch code right at the counter.",
      "Regular gym-goer who trusts their honest recommendations instead of pushy upselling.",
      "First-time customer comparing local store pricing against online marketplaces and getting immediate pickup.",
      "Fitness enthusiast happy with fresh stock, authentic flavors, and smooth counter billing.",
      "Athlete returning for a monthly stack restock because of reliable batch dates.",
      "Beginner who appreciated clear dosage/nutrition guidance tailored to personal goals.",
      "Sports nutrition buyer recommending the store to gym friends for guaranteed original products.",
      "Long-term customer praising consistent stock availability and transparent pricing.",
    ];
  }
  if (cat.includes("salon") || cat.includes("beauty") || cat.includes("makeup") || cat.includes("hair")) {
    return [
      "Bride or bridesmaid getting ready for a wedding or reception function needing long-lasting makeup.",
      "Local client coming in for skincare, hydra facial, or hair spa who noticed gentle handling and hygiene.",
      "Working woman booking a quick grooming or styling appointment before a family celebration.",
      "First-time visitor pleasantly surprised by polite beauticians and zero rush.",
      "Repeat client who relies on them for consistent hair styling and honest package rates.",
      "Customer accompanied by family members who appreciated the sanitized tools and relaxing vibe.",
      "Client thrilled with how natural and lightweight the makeup felt all evening.",
      "Neighbor recommending the studio for spotless cleanliness and attentive staff.",
    ];
  }
  return [
    "Regular customer who appreciates consistent quality, honesty, and dependable service.",
    "First-time visitor pleasantly surprised by smooth coordination and quick turnaround.",
    "Careful buyer who compared nearby alternatives and felt this business gave the best overall value.",
    "Local resident visiting with family or friends who noticed courteous hospitality and cleanliness.",
    "Busy professional valuing punctual communication, clear billing, and zero hassle.",
    "Word-of-mouth visitor who heard positive things locally and saw them proven true firsthand.",
    "Returning client happy with how reliably they deliver every single visit.",
    "Guest who appreciated patient, knowledgeable guidance without pushy sales tactics.",
  ];
}

function getOpeningHooksForCategory(category: string): string[] {
  const cat = (category || "").toLowerCase();
  const isDining =
    cat.includes("restaurant") ||
    cat.includes("cafe") ||
    cat.includes("food") ||
    cat.includes("lounge") ||
    cat.includes("bar") ||
    cat.includes("bakery") ||
    cat.includes("snacks");

  if (isDining) {
    return [
      "OCCASION LEAD: Start immediately by mentioning the specific occasion or plan (birthday celebration, date night, post-work catchup, weekend outing, or family dinner) using fresh, natural wording.",
      "DISH, DRINK OR SERVICE FIRST: Jump right into naming a specific item, cuisine, cocktail, or dish you ordered—skip any generic intro sentence.",
      "VIEW, BREEZE OR SETTING FIRST: Open directly with a sensory observation about the atmosphere, seating, skyline view, lighting, or terrace layout.",
      "FRIEND OR GROUP STORY: Begin casually by describing who picked the spot or who you went with, in completely original wording.",
      "TIME-OF-DAY MOMENT: Start with the exact moment of your visit (golden-hour sunset, late Saturday night, post-office evening, weekday dinner).",
      "CONTRAST / EXPECTATION SHIFT: Start by mentioning what you were worried about or didn't expect (e.g., weekend rush, parking, noise) and how well it turned out.",
      "STAFF / HOSPITALITY MOMENT: Open directly with a real interaction with the host, server, or team (table help, honest menu suggestions, warm welcome).",
      "NEIGHBORHOOD / LANDMARK CONTEXT: Start by tying your visit to being around the neighborhood or landmark naturally.",
      "MUSIC & ENERGY LEAD: Begin directly with the music, DJ energy, live singing, or relaxed background tempo setting the tone.",
      "VALUE & TRANSPARENCY TAKE: Open candidly around portion generosity, fair menu pricing, or zero hidden surprises.",
      "LOYALTY WITHOUT CLICHÉS: Start from the perspective of someone who has visited more than once and noticed consistent standards (avoid 'Always my go-to').",
      "CRISP UPFRONT VERDICT: Open with a short, grounded 4–6 word personal takeaway, then unpack what stood out.",
      "GROUP LOGISTICS ANGLE: Start with how easy it was to get seated or accommodated as a couple, small group, or celebration table.",
      "MENU EXPLORATION ANGLE: Begin by saying you wanted to try a different cuisine or specialty drink and landed on this choice.",
      "SPONTANEOUS LAST-MINUTE PLAN: Start by mentioning a last-minute plan or sudden craving that turned into a great evening.",
      "MORNING-AFTER REFLECTION: Start naturally as someone looking back on last night's great food and outing while scrolling Maps.",
    ];
  }

  return [
    "NEED / PROBLEM FIRST: Start immediately by explaining the specific need, project, booking, or purchase that brought you here.",
    "SPECIFIC SERVICE FIRST: Jump right into naming the exact service, treatment, room, or deliverable you experienced—skip any generic intro.",
    "STAFF / EXPERTISE IMPRESSION: Open directly with a real moment showing how patient, clear, or helpful the team or owner was.",
    "RECOMMENDATION / DISCOVERY STORY: Begin casually by explaining how you found or picked this business locally.",
    "CONVENIENCE & SPEED ANGLE: Start by highlighting how smooth, fast, or hassle-free the turnaround or check-in felt.",
    "HYGIENE & ENVIRONMENT LEAD: Open with a grounded observation about cleanliness, organization, comfort, or peace of mind.",
    "FAIR PRICING & TRANSPARENCY TAKE: Open candidly about honest rates, zero hidden charges, or clear communication.",
    "CONTRAST / EXPECTATION SHIFT: Start by noting an initial concern you had before visiting and how effortlessly they handled it.",
    "LOYALTY / REPEAT TRUST: Start as someone who has come back more than once because their standards never slip.",
    "CRISP UPFRONT VERDICT: Open with a sharp 4–6 word personal takeaway, then explain the details behind it.",
    "TIMING & SCHEDULING ANGLE: Begin around when you visited or how smoothly your appointment/request was handled on time.",
    "RESULT / OUTCOME FIRST: Start with the end result you walked away with (glow, clean stay, smooth filing, real leads, genuine product).",
    "COMPARISON TAKEAWAY: Start by briefly mentioning comparing nearby options and why this business stood out practically.",
    "FAMILY / TEAM CONTEXT: Begin by mentioning who you came with or who the service helped.",
    "LOCATION & ACCESSIBILITY CONTEXT: Start by tying your visit naturally to the neighborhood, landmark, or easy access.",
    "CANDID REFLECTION: Open naturally like someone sharing an honest recommendation to friends in a group chat.",
  ];
}

function getClosingStylesForCategory(category: string): string[] {
  const cat = (category || "").toLowerCase();
  const isDining =
    cat.includes("restaurant") ||
    cat.includes("cafe") ||
    cat.includes("food") ||
    cat.includes("lounge") ||
    cat.includes("bar") ||
    cat.includes("bakery") ||
    cat.includes("snacks");

  if (isDining) {
    return [
      "End with a practical tip for future visitors (e.g., reserving a table on weekends, arriving around sunset, or what seating to ask for).",
      "End by naming a specific dish, drink, or corner you want to try next time you're back.",
      "End with a relaxed, understated thumbs-up like a real person texting a friend—avoid exclamation spam.",
      "End by highlighting who this place fits best (date nights, office groups, birthday tables, or casual dinners).",
      "End with a brief genuine note praising the kitchen/bar or service team's consistency.",
      "End casually mentioning bringing visiting friends or colleagues along next time.",
      "End by tying back to fair pricing and why it beats noisy or overpriced alternatives nearby.",
      "End with a quick honest 5-star wrap-up without using 'Will definitely be back for sure' or 'Highly recommend'.",
      "End by noting the smooth pace of the evening and effortless vibe.",
      "End warmly acknowledging how well your celebration or catch-up went.",
      "End with a crisp two-sentence closing thought on ambiance + taste balance.",
      "End naturally by praising both the location convenience and overall hospitality.",
    ];
  }

  return [
    "End with a practical tip for future customers or visitors.",
    "End with a relaxed, understated endorsement without exclamation spam.",
    "End by highlighting who would benefit most from their service.",
    "End with a brief genuine appreciation for the team's responsiveness and care.",
    "End casually mentioning recommending them to friends, family, or colleagues.",
    "End by tying back to honest, transparent pricing and zero hidden surprises.",
    "End with a grounded 5-star summary without clichés like 'Will definitely be back for sure'.",
    "End by noting the overall peace of mind and smooth experience from start to finish.",
    "End warmly acknowledging how smoothly your booking, stay, or request went.",
    "End by mentioning why they remain a dependable local choice.",
    "End with a crisp closing thought balancing quality and speed.",
    "End naturally by praising both location convenience and professional conduct.",
  ];
}

async function generateWithGemini(
  apiKey: string,
  params: GenerateReviewParams
): Promise<string> {
  const genAI = getGenAI(apiKey);
  const rating = params.rating ? Math.min(5, Math.max(1, Math.round(params.rating))) : 5;
  const isNegative = rating <= 2;
  const isMixed = rating === 3;

  const toneLength = {
    short: "STRICT SHORT LENGTH: Write ONLY 1-2 brief, natural sentences totaling 18-30 words. Stop after 2 short sentences—do NOT write 3+ sentences or exceed 32 words.",
    natural: "STRICT MEDIUM LENGTH: Write ONLY 3 clear, natural sentences totaling 45-65 words. Balanced detail—longer than a 2-line blurb, shorter than a long paragraph. Do NOT exceed 72 words.",
    detailed: "DETAILED LENGTH: Write 5-6 descriptive sentences totaling 95-125 words. Give a thorough Google Local Guide account covering visit context, vibe, staff, value, and a helpful tip.",
  }[params.tone || "natural"];

  const personas = getPersonasForCategory(params.category);
  const personaIdx = typeof params.personaIndex === "number" ? params.personaIndex % personas.length : Math.floor(Math.random() * personas.length);
  const selectedStyle = personas[personaIdx];

  const openingHooks = getOpeningHooksForCategory(params.category);
  const hookIdx = typeof params.hookIndex === "number" ? params.hookIndex % openingHooks.length : Math.floor(Math.random() * openingHooks.length);
  const chosenOpeningHook = openingHooks[hookIdx];

  const closingStyles = getClosingStylesForCategory(params.category);
  const closingIdx = typeof params.closingIndex === "number" ? params.closingIndex % closingStyles.length : Math.floor(Math.random() * closingStyles.length);
  const chosenClosingStyle = closingStyles[closingIdx];

  const targetKws = (params.targetKeywords || []).filter(Boolean);
  const keywordDirective =
    targetKws.length > 0 && !isNegative
      ? `\nROTATED LOCAL SEO KEYWORDS (MANDATORY TO WEAVE IN NATURALLY):\n- Naturally include these ${targetKws.length} target search themes smoothly inside normal conversational sentences:\n  ${targetKws.map((k, i) => `${i + 1}. "${k}"`).join("\n  ")}\n- CRITICAL GRAMMAR RULE FOR KEYWORDS: Always write them in natural lowercase conversational English (never keep Title Case, brackets, or '&' symbols verbatim like a tag—e.g. write "live music and open-air terrace" or "favorite rooftop restaurant in Nagpur", never "Open-Air Terrace & Live Music Events"). Adapt plurals or prepositions slightly if needed so it reads 100% human.`
      : "";

  const forbiddenList = (params.forbiddenOpenings || []).filter(Boolean).slice(0, 28);
  const recentSnippets = (params.recentReviewSnippets || []).filter(Boolean).slice(0, 12);
  const antiRepeatBlock =
    forbiddenList.length > 0 || recentSnippets.length > 0 || params.avoidDraft
      ? `\nSTRICT ZERO-REPETITION MEMORY (DO NOT REPEAT OR COPY ANY OF THESE):\n${
          forbiddenList.length > 0
            ? `- FORBIDDEN STARTING WORDS (Your first 4 words MUST BE COMPLETELY DIFFERENT from ALL of these previously used openings):\n  ${forbiddenList.map((o) => `"${o}..."`).join(", ")}\n`
            : ""
        }${
          recentSnippets.length > 0
            ? `- RECENT REVIEWS ALREADY POSTED FOR THIS BUSINESS (Use completely different sentence structures, opening phrasing, vocabulary, and endings from all of these):\n  ${recentSnippets.map((s, i) => `[${i + 1}] "${s}..."`).join("\n  ")}\n`
            : ""
        }${
          params.avoidDraft
            ? `- REJECTED SIMILAR DRAFT (Too close to an older review—write a 100% fresh angle & completely new opening):\n  "${params.avoidDraft.slice(0, 120)}..."\n`
            : ""
        }`
      : "";

  let sentimentInstructions = "";
  if (isNegative) {
    const angle = pickRandom(CRITICAL_REVIEW_ANGLES);
    sentimentInstructions = `
CRITICAL SENTIMENT REQUIREMENT: THIS IS A NEGATIVE ${rating}-STAR REVIEW.
- Angle: ${angle.vibe} (${angle.guidance})
- Express genuine customer disappointment, frustration, or dissatisfaction with this business.
- Point out what went wrong honestly (${params.selectedTopics.length > 0 ? params.selectedTopics.join(", ") : "slow service, subpar quality"}).
- ABSOLUTELY BANNED WORDS FOR NEGATIVE REVIEWS: Do NOT say "loved", "great", "10/10", "amazing", "superb", "highly recommend", "definitely coming back", "best".
- End naturally for a negative review (e.g. "Really expected better.", "Needs serious improvement.", "Won't be returning anytime soon.", "Hope management takes note of this.").`;
  } else if (isMixed) {
    const angle = pickRandom(MIXED_REVIEW_ANGLES);
    sentimentInstructions = `
CRITICAL SENTIMENT REQUIREMENT: THIS IS AN AVERAGE / MIXED 3-STAR REVIEW.
- Angle: ${angle.vibe} (${angle.guidance})
- Balanced perspective. Mention what was okay, but point out what fell short or was underwhelming (${params.selectedTopics.length > 0 ? params.selectedTopics.join(", ") : "service could be better"}).
- ABSOLUTELY BANNED: Do NOT give 10/10 or say "perfect" or "flawless".
- End naturally for a 3-star review (e.g. "Decent spot, but has room for improvement.", "Average experience overall.", "Okay, but could be better.").`;
  } else {
    sentimentInstructions = `
CRITICAL SENTIMENT REQUIREMENT: THIS IS A POSITIVE ${rating}-STAR REVIEW.
- Warm, authentic appreciation for the highlights (${params.selectedTopics.length > 0 ? params.selectedTopics.join(", ") : "great quality and friendly service"}).
- Closing Directive: ${chosenClosingStyle}`;
  }

  const uniqueEntropyToken = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const prompt = `You are a genuine local customer writing a 100% original, authentic Google Maps review on your smartphone for "${params.businessName}" (${params.category}${params.location ? `, located in ${params.location}` : ""}). [Session Variation ID: ${uniqueEntropyToken}]

Star Rating: ${rating}/5
Customer Persona: ${selectedStyle}
Mandatory Opening Strategy: ${chosenOpeningHook}
Selected Customer Highlights: ${params.selectedTopics.length > 0 ? params.selectedTopics.join(", ") : "Great quality, genuine service"}
Specific Items/Services: ${params.selectedServices.length > 0 ? params.selectedServices.join(", ") : "None"}
Customer Note: ${params.customerComment ? `"${params.customerComment}"` : "None"}
Target Length: ${toneLength}
${keywordDirective}
${sentimentInstructions}
${antiRepeatBlock}

CRITICAL RULES TO MAKE THIS 100% HUMAN AND ZERO PERCENT AI OR REPETITIVE:
1. WRITE LIKE A REAL HUMAN TYPING ON A PHONE & OBEY TARGET LENGTH:
   - Use simple, straightforward everyday words. Keep it natural, relaxed, and conversational.
   - Contractions ("wasn't", "didn't", "we've", "it's") make it sound authentic and human.
   - STRICTLY FOLLOW THE TARGET WORD COUNT ABOVE (${toneLength}):
     * If Short: keep it super crisp (18–30 words, 1–2 sentences max).
     * If Medium: keep it tight and balanced (45–65 words, 3 sentences max).
     * If Detailed: give rich context (95–125 words, 5–6 sentences).
   - Never get cut off mid-sentence; finish every thought cleanly within the target word budget.
2. STRICT BANNED REVIEW OPENINGS (CRITICAL - NEVER START WITH ANY OF THESE):
   - ABSOLUTELY FORBIDDEN: Never start with "Stopped by...", "Dropped by...", "Dropped in...", "Stopped in...", "Popped into...", "Popped in...", "Swung by...", "Visited...", "First time at...", "First time visiting...", "Had a really pleasant...", "Honestly one of the...", "Always my go-to...", "Very calm and clean...", "Very fair pricing...", "Felt like total value...", "Found this spot while...", "Decided to check them...", "Appreciated the humble...", "Spotless, neat setup...", or "I recently visited...".
   - Invent a completely fresh, original first 5 words tailored to the Mandatory Opening Strategy above.
3. STRICT BANNED REPETITIVE CLICHÉS & ENDINGS:
   - Never say: "hidden gem", "nestled in", "from the moment I walked in", "look no further", "a testament to", "truly shines", "kudos to", "epitome of", "pleasantly surprised", "exceeded all expectations", "whether you are looking for...", "delightful", "impressed beyond measure".
   - Avoid overused endings like "Will definitely be back for sure!", "Definitely coming back!", or "10/10!" unless fitting naturally—follow the Closing Directive instead.
   - Never mention checking "product seals" or "batch codes" unless the business is a supplement/nutrition store.
4. MATCH THE BUSINESS CONTEXT NATURALLY (${params.category}):
   - If restaurant, rooftop lounge, bar, or cafe: talk naturally about seating/breeze, lighting or skyline view, starter/dish flavors, drinks/cocktails, music or DJ/live vibe, table pacing, and practical tips like evening timing or reservations.
   - If hotel, lodge, or yatri nivas (e.g. Asha Yatry Nivas in Kolhapur): talk like a traveler visiting for temple darshan or work—bedsheets, neat washroom, hot water, family safety, station/temple proximity, front desk.
   - If accounting/corporate advisory: fast VAT/corporate tax filing, zero penalties, responsive WhatsApp support, clean paperwork.
   - If digital marketing/media agency: real leads, calls, revenue growth from ads and reels.
   - If salon/beauty studio: long-lasting makeover, gentle skin/hair care, sanitized tools, patient stylists.
5. Output ONLY the raw review text. No quotes. No introductory notes. No hashtags.`;

  const temp = Math.min(1.2, Math.max(0.85, 1.0 + (params.temperatureBoost || 0)));

  // Try gemini-3.5-flash-lite first for lightning fast (~1s) review generation.
  // If it hits rate limit (429) or errors, failover to gemini-3.6-flash.
  let rawReview: string;
  try {
    rawReview = await callGeminiModel(genAI, "gemini-3.5-flash-lite", prompt, 6500, temp);
  } catch (err: any) {
    const isRateLimit = err?.message?.includes("429") || err?.status === 429;
    console.warn(`Gemini 3.5-flash-lite failed (${isRateLimit ? "429 Rate Limit" : err?.message}), attempting failover to gemini-3.6-flash...`);
    try {
      rawReview = await callGeminiModel(genAI, "gemini-3.6-flash", prompt, 6500, temp);
    } catch (fallbackErr: any) {
      console.warn("Gemini failover also failed, will use smart combinatorial NLP:", fallbackErr?.message);
      throw fallbackErr;
    }
  }

  return cleanReviewOpening(rawReview, params.businessName);
}

// ---------------------------------------------------------------------------
// 4. UNIFIED GENERATION PIPELINE
// ---------------------------------------------------------------------------

export async function generateCustomerReview(params: GenerateReviewParams): Promise<GeneratedReviewResult> {
  const apiKey = process.env.GEMINI_API_KEY;

  if (apiKey && apiKey.trim().length > 0) {
    try {
      const review = await generateWithGemini(apiKey, params);
      if (review && review.length > 15) {
        return { review: cleanReviewOpening(review, params.businessName), source: "gemini" };
      }
    } catch (err) {
      // Gracefully fall through to smart dynamic NLP engine
    }
  }

  return {
    review: cleanReviewOpening(generateSmartTemplateReview(params), params.businessName),
    source: "smart_nlp",
  };
}

export const generateReview = generateCustomerReview;
