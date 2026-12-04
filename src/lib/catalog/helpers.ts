import type { AllowedBadge, CatalogProduct } from "./types";
import { FALLBACK_CATALOG } from "./fallback-data";
import { ID_ALIASES, KNOWN_CLEAN_NAMES, PRODUCT_SPECS_MAP } from "./specs";

/**
 * Extracts embedded JSON metadata specs from product description if present.
 * Format: <!--TZ_SPECS:{"driverType":"...","impedance":"..."}-->\n\nActual Description
 */
export function extractSpecsFromDescription(rawDesc?: string | null): {
  cleanDescription: string;
  specs: {
    driverType?: string;
    impedance?: string;
    sensitivity?: string;
    frequencyResponse?: string;
    cableTermination?: string;
    pinType?: string;
    material?: string;
    cableMaterial?: string;
    warrantyMonths?: number;
    tuning?: string;
    condition?: string;
    badge?: string;
    dacChipset?: string;
    outputPower?: string;
    inputs?: string;
    outputs?: string;
    snrThd?: string;
    headphoneDesign?: string;
    headphoneDriverSize?: string;
    weightGrams?: string;
    dapOS?: string;
    dapStorage?: string;
    batteryLife?: string;
    conductorMaterial?: string;
    cableLength?: string;
    speakerSystem?: string;
    speakerPower?: string;
    accessoryMaterial?: string;
  };
} {
  if (!rawDesc) return { cleanDescription: "", specs: {} };
  const match = rawDesc.match(/<!--TZ_SPECS:([\s\S]*?)-->/);
  if (match) {
    try {
      const specs = JSON.parse(match[1]);
      const cleanDescription = rawDesc.replace(/<!--TZ_SPECS:[\s\S]*?-->\s*/g, "").trim();
      return { cleanDescription, specs };
    } catch (e) {
      return { cleanDescription: rawDesc, specs: {} };
    }
  }
  return { cleanDescription: rawDesc, specs: {} };
}


const DEAD_IMAGE_PATTERNS = [
  "cn.cdn.moondroplab.com",
  "images.unsplash.com",
  "DSCF4788_grande.png",
  "airpods-pro-2-witb-202409",
  "4_34cb8892-8086-4556-9a2c-c51d6c8dfd82.png",
  "5_ecb7b415-4121-4f11-a8b4-0230f65ba3e4.jpg",
];

/**
 * Checks whether an image URL is syntactically valid and not on a known dead/placeholder host.
 */
export function isValidImageUrl(url?: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    !trimmed.startsWith("http://") &&
    !trimmed.startsWith("https://") &&
    !trimmed.startsWith("/") &&
    !trimmed.startsWith("data:")
  ) {
    return false;
  }
  return !DEAD_IMAGE_PATTERNS.some((pattern) => trimmed.includes(pattern));
}

/**
 * Normalizes product image lists from array, JSON string, or single URL string,
 * filtering out dead/placeholder URLs and duplicates.
 */
export function parseImagesField(rawImages: unknown, fallbackImage?: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(rawImages)) {
    list = rawImages;
  } else if (typeof rawImages === "string") {
    const trimmed = rawImages.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    } else if (trimmed) {
      list = [trimmed];
    }
  }

  if (fallbackImage && typeof fallbackImage === "string") {
    list = [...list, fallbackImage];
  }

  const valid: string[] = [];
  for (const item of list) {
    if (isValidImageUrl(item)) {
      const clean = item.trim();
      if (!valid.includes(clean)) valid.push(clean);
    }
  }
  return valid;
}

/**
 * Checks if a product has authentic non-placeholder imagery (handles both array and JSON string).
 */
export function isAuthenticProduct(product?: Partial<CatalogProduct> | Record<string, any> | null): boolean {
  if (!product) return false;
  const validImgs = parseImagesField(product.images, product.image);
  return validImgs.length > 0;
}

/**
 * Normalizes an identifier or product title into a canonical search key.
 * Converts Roman numerals (iii -> 3, ii -> 2, iv -> 4) and removes special characters.
 */
export function normalizeSearchKey(str?: string | null): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .trim()
    .replace(/\biii\b/g, "3")
    .replace(/\bii\b/g, "2")
    .replace(/\biv\b/g, "4")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Checks if a brand or product belongs to Moondrop.
 * Eliminates repetitive uppercase checks across database queries.
 */
export function isMoondropBrand(
  brandName?: string | null,
  productName?: string | null,
  fallbackBrand?: string | null
): boolean {
  const b = (brandName || "").toUpperCase();
  const n = (productName || "").toUpperCase();
  const fb = (fallbackBrand || "").toUpperCase();
  return b.includes("MOONDROP") || n.includes("MOONDROP") || fb.includes("MOONDROP");
}

/**
 * Unified identity matcher for catalog products.
 * Handles exact ID, normalized alias, sibling offers, and partial token matches.
 */
export function matchesProductIdentity(
  p: CatalogProduct,
  targetId: string,
  targetNorm: string
): boolean {
  if (p.id === targetId) return true;
  const pNorm = normalizeSearchKey(p.id);
  if (pNorm === targetNorm) return true;
  if (p.siblingProductIds?.includes(targetId)) return true;
  if (p.sellerOffers?.some((o) => o.productId === targetId || o.id === targetId)) return true;
  if (targetNorm.length >= 3) {
    const pNameNorm = normalizeSearchKey(p.name);
    if (pNorm.includes(targetNorm) || targetNorm.includes(pNorm) || pNameNorm.includes(targetNorm)) {
      return true;
    }
  }
  return false;
}

/**
 * Ensures product name is clean and bounded to 2-4 words.
 * Strips verbose marketing/category suffixes ("High-Performance Dynamic In-Ear Monitor", etc.)
 */
export function cleanProductName(name: string, id?: string): string {
  if (id && KNOWN_CLEAN_NAMES[id]) {
    return KNOWN_CLEAN_NAMES[id];
  }

  if (id) {
    const canonicalId = ID_ALIASES[id.toLowerCase()];
    if (canonicalId && KNOWN_CLEAN_NAMES[canonicalId]) {
      return KNOWN_CLEAN_NAMES[canonicalId];
    }
  }

  if (!name) return "";

  // Check matching by ID in fallback catalog
  const fallback = FALLBACK_CATALOG?.find(
    (p) => (id && p.id === id) || p.name.toLowerCase() === name.toLowerCase()
  );
  if (fallback && fallback.name) {
    const fbWords = fallback.name.split(/\s+/).length;
    if (fbWords >= 2 && fbWords <= 4) {
      return fallback.name;
    }
  }

  let cleaned = name
    .trim()
    .replace(/\s*\([^)]*\)/g, "") // remove parenthetical specs like (USB-C)
    .replace(
      /\b(High-Performance|Dynamic In-Ear Monitor|In-Ear Monitor|Stage Monitor|Audiophile Headphones|Wireless Noise Canceling|True Wireless ANC|True Wireless|Open-Back|Closed-Back|Gaming & Studio|Gaming &|Multi-Driver|Beryllium Dynamic|Planar Magnetic|Tribrid|Quadbrid|Dual Dynamic|Single Dynamic|Sub-bass Cannon|Masterpiece|Reference Headphone|Reference Flagship|Reference|Headphones?|Earphones?|Earbuds?|IEM|TWS|ANC)\b/gi,
      ""
    )
    .replace(/[\s\-_&/]+$/g, "") // strip trailing dangling connectors
    .replace(/\s+/g, " ")
    .trim();

  const words = cleaned.split(/\s+/);
  if (words.length > 4) {
    return words.slice(0, 4).join(" ");
  }
  return cleaned.length >= 2 ? cleaned : name;
}

/**
 * Computes a truthful, metric-driven badge for a product:
 * - Explicit badges like "New Arrival", "Hype Audiophile", "Best Seller" take precedence.
 * - "Top Rated": Strictly requires authentic reviews (reviews >= 1) AND high rating (rating >= 4.5).
 *   A product with 0 reviews can NEVER be "Top Rated".
 * - "Best Seller": Products with verified high sales (sales >= 10) or marked best seller.
 * - "New Arrival": New releases, products marked as new arrival, or newly listed products with 0 reviews.
 */
export function computeDynamicProductBadge(params: {
  rawBadge?: string | null;
  rating?: number | null;
  reviews?: number | null;
  salesCount?: number | null;
  createdAt?: string | null;
}): AllowedBadge | undefined {
  const reviewsCount = Number(params.reviews) || 0;
  const ratingScore = Number(params.rating) || 0;
  const sales = Number(params.salesCount) || 0;
  const raw = (params.rawBadge || "").trim();
  const rawLower = raw.toLowerCase().replace(/[\-_]/g, " ");

  // 1. Explicit curated or catalog badges take priority if provided
  if (rawLower === "new arrival") return "New Arrival";
  if (rawLower === "hype audiophile") return "Hype Audiophile";
  if (rawLower === "best seller" || rawLower === "bestseller") return "Best Seller";
  if (raw && rawLower !== "top rated" && rawLower !== "toprated") return raw;

  // 2. TOP RATED: Only earned if there are real reviews and rating >= 4.5
  if (reviewsCount > 0 && ratingScore >= 4.5) {
    return "Top Rated";
  }

  // 3. BEST SELLER: Verified high volume
  if (sales >= 10) {
    return "Best Seller";
  }

  // 4. NEW ARRIVAL: Explicit new arrival, or fallback for new catalog items / zero-review releases
  if (
    (rawLower === "top rated" && reviewsCount === 0) ||
    (rawLower === "toprated" && reviewsCount === 0)
  ) {
    return "New Arrival";
  }

  return undefined;
}

/**
 * Normalizes allowed badges dynamically based on rating and reviews
 */
export function normalizeAllowedBadge(
  badge?: string | null,
  rating?: number | null,
  reviews?: number | null
): AllowedBadge | undefined {
  return computeDynamicProductBadge({
    rawBadge: badge,
    rating,
    reviews,
  });
}

/**
 * Safely parses stock values without corrupting legitimate 0 (out of stock) values.
 * Using `Number(val) || 10` is buggy because 0 is falsy and converts to 10.
 */
export function safeParseStock(val: any, fallbackVal: number = 0): number {
  if (val === undefined || val === null || val === "") return fallbackVal;
  const num = Number(val);
  return isNaN(num) ? fallbackVal : Math.max(0, num);
}

// In-memory live store for recalculated ratings from authentic buyer reviews (starts at 0)
const productRatingOverrides: Map<string, { rating: number; reviews: number }> = new Map();

/**
 * Record a new authentic buyer review score for a product and recalculate dynamic rating average
 */
export function recordProductReviewScore(
  productId: string,
  newRating: number
): { rating: number; reviews: number } {
  const cleanId = (productId || "").trim().toLowerCase();

  const existing = productRatingOverrides.get(cleanId);
  const currentRating = existing ? existing.rating : 0;
  const currentReviews = existing ? existing.reviews : 0;

  const updatedReviews = currentReviews + 1;
  const updatedRating =
    currentReviews === 0
      ? newRating
      : Math.round(((currentRating * currentReviews + newRating) / updatedReviews) * 10) / 10;

  const result = { rating: updatedRating, reviews: updatedReviews };
  productRatingOverrides.set(cleanId, result);
  return result;
}

export function getProductRatingScore(
  productId: string
): { rating: number; reviews: number } | null {
  return productRatingOverrides.get((productId || "").trim().toLowerCase()) || null;
}

/**
 * Resolves product image: preserves valid Supabase links, remote URLs, or local assets.
 * Only if the image URL is missing/empty does it provide a contextual fallback.
 */
export function resolveOfflineImage(
  url?: string | null,
  category?: string,
  name?: string,
  id?: string
): string {
  // Preserve valid, reachable URLs directly; fall back locally for missing or known-dead URLs
  if (isValidImageUrl(url)) {
    return url.trim();
  }

  const n = (name || id || "").toLowerCase();
  const c = (category || "").toLowerCase();

  // Model & Brand specific local offline mappings (only used if image is completely missing!)
  if (n.includes("aria")) return "/images/Headphone-Zone-Moondrop-Chu-II-02.jpg";
  if (n.includes("chu iii") || n.includes("chu 3")) return "/images/transparent/chu3-transparent.png";
  if (n.includes("chu")) return "/images/Headphone-Zone-Moondrop-Chu-II-01.jpg";
  if (n.includes("dusk")) return "/images/chu3-preview-1.webp";
  if (n.includes("sparxie")) return "/images/collab-sparxie-earbuds.png";
  if (n.includes("red lion") || n.includes("redlion")) return "/images/transparent/waner-redlion-transparent.png";
  if (n.includes("wan'er") || n.includes("waner")) return "/images/transparent/waner-sg-transparent.png";
  if (n.includes("cadenza")) return "/images/transparent/cadenza-transparent.png";
  if (n.includes("7hz") || n.includes("salnotes") || (n.includes("zero") && !n.includes("red"))) return "/images/transparent/7hz-zero-transparent.png";
  if (n.includes("zero:red") || n.includes("zero red")) return "/images/Headphone-Zone-Truthear-x-Crinacle-ZERO-BLUE2-Withmic-unboxing-grid-image-02.webp";
  if (n.includes("mimisbrunnr")) return "/figma/prod-mimisbrunnr.png";
  if (n.includes("g30") || n.includes("epz")) return "/figma/prod-epz-g30.png";
  if (n.includes("wukong")) return "/figma/prod-wukong.png";
  if (n.includes("sennheiser") || n.includes("ie 900") || n.includes("ie900") || n.includes("ie 600") || n.includes("ie600") || n.includes("hd 800") || n.includes("hd800")) {
    return "/figma/sennheiser-main.png";
  }
  if (n.includes("nora")) return "/images/tanchjim-nora.webp";
  if (n.includes("bunny")) return "/images/tanchjim-bunny.webp";
  if (n.includes("space travel") || n.includes("spacetravel")) return "/images/transparent/space-travel-transparent.png";

  // Category specific local mappings (only used if image is completely missing!)
  if (
    c.includes("wireless") ||
    c.includes("tws") ||
    n.includes("airpods") ||
    n.includes("buds") ||
    n.includes("wf-1000") ||
    n.includes("earfun") ||
    n.includes("golden ages") ||
    n.includes("ultrasonic")
  ) {
    return "/images/transparent/space-travel-transparent.png";
  }

  if (c.includes("headphone") || n.includes("wh-1000") || n.includes("bathys") || n.includes("max") || n.includes("arya") || n.includes("109 pro") || n.includes("m50x")) {
    return "/figma/sennheiser-sec.png";
  }

  if (c.includes("cable") || c.includes("accessories") || n.includes("ares s")) {
    return "/images/Headphone-Zone-Moondrop-Chu-II-06.jpg";
  }

  if (c.includes("dac") || c.includes("amp") || n.includes("mojo") || n.includes("btr") || n.includes("dawn") || n.includes("dx3") || n.includes("qudelix") || n.includes("go blu")) {
    return "/figma/prod-epz-g30.png";
  }

  // Universal clean fallback
  return "/images/fallback-product.svg";
}

/**
 * Resolves an array of product images: preserves all valid Supabase links and local URLs.
 * Only fills with fallbacks if no images exist.
 */
export function resolveOfflineImages(
  images: string[] | undefined,
  category?: string,
  name?: string,
  id?: string
): string[] {
  const result = parseImagesField(images);

  if (result.length > 0) {
    return result;
  }

  // Only if no valid images exist at all, provide a single clean fallback
  const primary = resolveOfflineImage(undefined, category, name, id);
  return [primary];
}

/**
 * Resolves the best matching reference product from FALLBACK_CATALOG.
 * Handles exact IDs, canonical ID aliases, clean title matching, and token overlap.
 */
export function findFallbackMatch(id?: string, name?: string): CatalogProduct | undefined {
  if (!id && !name) return undefined;
  const cleanId = (id || "").trim().toLowerCase();
  const resolvedId = ID_ALIASES[cleanId] || cleanId;

  // 1. Direct ID match
  let match = FALLBACK_CATALOG.find((p) => p.id === id || p.id === cleanId || p.id === resolvedId);
  if (match) return match;

  if (!name) return undefined;
  const targetClean = cleanProductName(name, id).toLowerCase().replace(/[^a-z0-9]/g, "");
  const targetNorm = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const targetTokens = name.toLowerCase().split(/[\s\-_,()]+/).filter((t) => t.length > 2);

  // 2. Exact clean name match
  match = FALLBACK_CATALOG.find((p) => {
    const pClean = cleanProductName(p.name, p.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    return pClean === targetClean;
  });
  if (match) return match;

  // 3. Substring inclusion
  match = FALLBACK_CATALOG.find((p) => {
    const pNorm = p.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const pClean = cleanProductName(p.name, p.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    return pNorm.includes(targetClean) || targetNorm.includes(pNorm) || targetClean.includes(pClean);
  });
  if (match) return match;

  // 4. Token overlap
  let bestItem: CatalogProduct | undefined = undefined;
  let bestScore = 0;
  for (const p of FALLBACK_CATALOG) {
    const pTokens = p.name.toLowerCase().split(/[\s\-_,()]+/).filter((t) => t.length > 2);
    const score = targetTokens.filter((t) => pTokens.includes(t)).length;
    if (score > bestScore) {
      bestScore = score;
      bestItem = p;
    }
  }

  if (bestScore >= 2) return bestItem;
  return undefined;
}

export function enhanceProductWithSpecs(product: CatalogProduct): CatalogProduct {
  const norm = product.id.toLowerCase().replace(/[^a-z0-9]/g, "");
  const norm3 = norm.replace(/iii/g, "3").replace(/ii/g, "2");
  let matchedSpecs = PRODUCT_SPECS_MAP[product.id];

  if (!matchedSpecs) {
    const key = Object.keys(PRODUCT_SPECS_MAP).find((k) => {
      const kNorm = k.toLowerCase().replace(/[^a-z0-9]/g, "");
      const kNorm3 = kNorm.replace(/iii/g, "3").replace(/ii/g, "2");
      const kWords = k.replace("prod-", "").replace(/-/g, " ");
      const pNameNorm = product.name.toLowerCase().replace(/\biii\b/g, "3").replace(/\bii\b/g, "2");
      return (
        k === product.id ||
        norm === kNorm ||
        norm3 === kNorm3 ||
        norm3.includes(kNorm3) ||
        kNorm3.includes(norm3) ||
        product.name.toLowerCase().includes(kWords) ||
        pNameNorm.includes(kWords)
      );
    });
    if (key) matchedSpecs = PRODUCT_SPECS_MAP[key];
  }

  // Fallback defaults based on acoustics
  const isWirelessProduct =
    product.category.includes("WIRELESS") ||
    product.category.includes("TWS") ||
    (product.name && product.name.toLowerCase().includes("tws")) ||
    (product.name && product.name.toLowerCase().includes("buds")) ||
    (product.cableTermination && (product.cableTermination.toLowerCase().includes("bluetooth") || product.cableTermination.toLowerCase().includes("wireless")));

  const defaultDriver = isWirelessProduct
    ? "High-Resolution Composite Dynamic Transducer"
    : product.category.includes("HEADPHONE")
    ? "Acoustically Optimized Dynamic Transducer"
    : product.category.includes("CABLE")
    ? "High-Purity Single-Crystal OCC Upgrade Cable"
    : product.category.includes("DAC")
    ? "Dual High-Performance Audio DAC Architecture"
    : "10mm High-Performance Dynamic Acoustic Driver";

  const defaultMaterial = isWirelessProduct
    ? "Ergonomic Acoustic Polymer (IPX4/IPX5 Water Resistant)"
    : product.category.includes("HEADPHONE")
    ? "Aircraft-Grade Aluminum & Memory Foam"
    : product.category.includes("CABLE")
    ? "Ultra-Flexible Braided PVC & Metal Splitter"
    : "Medical-Grade 3D Printed Resin / Anodized Aluminum";

  const defaultCableTermination = isWirelessProduct
    ? "Bluetooth 5.3 / AAC / SBC / LDAC Wireless"
    : product.category.includes("DAC")
    ? "USB Type-C Digital / 3.5mm SE & 4.4mm Balanced"
    : product.category.includes("HEADPHONE")
    ? "3.5mm SE with 6.35mm Adapter / Detachable Cable"
    : "3.5mm Single-Ended / 0.78mm 2-Pin";

  const defaultSquiglink = product.squiglinkUrl || (product.category.includes("IN-EAR") ? `https://squig.link/?share=${encodeURIComponent(product.name.replace(/\s+/g, "_"))}` : "https://squig.link");

  // Find fallback match if available to preserve badge, ratings, and gallery images
  const fallbackMatch = typeof findFallbackMatch === "function"
    ? findFallbackMatch(product.id, product.name)
    : FALLBACK_CATALOG?.find(
        (p) => p.id === product.id || p.name.toLowerCase() === product.name.toLowerCase()
      );

  const cleanedTitle = cleanProductName(product.name, product.id);
  const ratingOverride = productRatingOverrides.get(product.id.toLowerCase());
  const liveReviews = ratingOverride ? ratingOverride.reviews : (product.reviews !== undefined ? product.reviews : (fallbackMatch?.reviews ?? 0));
  const liveRating = ratingOverride ? ratingOverride.rating : (liveReviews === 0 ? 0 : (product.rating ?? fallbackMatch?.rating ?? 0));

  // Build robust deduplicated multi-image list
  let rawImages = Array.isArray(product.images) && product.images.length > 0
    ? product.images
    : [product.image].filter(Boolean);
  rawImages = Array.from(new Set(rawImages.filter((img) => typeof img === "string" && img.trim().length > 0)));

  // If product has no images at all, check if a known fallback match has authentic images
  if (rawImages.length === 0 && fallbackMatch?.images && fallbackMatch.images.length > 0) {
    rawImages = [...fallbackMatch.images];
  }

  // Preserve authentic image URLs (from Supabase or local assets)
  const productImages = resolveOfflineImages(rawImages, product.category, product.name, product.id);
  const primaryImage = product.image
    ? resolveOfflineImage(product.image, product.category, product.name, product.id)
    : (productImages[0] || resolveOfflineImage(undefined, product.category, product.name, product.id));

  // Ensure wireless products NEVER have cable terminations
  const finalCableTermination = isWirelessProduct
    ? (matchedSpecs?.cableTermination || (product.cableTermination && !product.cableTermination.toLowerCase().includes("pin") && !product.cableTermination.toLowerCase().includes("3.5mm") ? product.cableTermination : defaultCableTermination))
    : (product.cableTermination || matchedSpecs?.cableTermination || defaultCableTermination);

  return {
    ...product,
    name: cleanedTitle,
    images: productImages,
    image: primaryImage,
    badge: normalizeAllowedBadge(product.badge || fallbackMatch?.badge, liveRating, liveReviews),
    rating: liveRating,
    reviews: liveReviews,
    driverType: product.driverType || matchedSpecs?.driverType || defaultDriver,
    material: product.material || matchedSpecs?.material || defaultMaterial,
    tuning: product.tuning || matchedSpecs?.tuning || `${product.soundSignature ? product.soundSignature.replace(/_/g, " ") : "NEUTRAL"} Audiophile Target Curve`,
    impedance: product.impedance || matchedSpecs?.impedance || "16Ω - 32Ω (@1kHz)",
    sensitivity: product.sensitivity || matchedSpecs?.sensitivity || "108dB - 119dB SPL/mW",
    frequencyResponse: product.frequencyResponse || matchedSpecs?.frequencyResponse || "20Hz – 20kHz",
    cableTermination: finalCableTermination,
    squiglinkUrl: product.squiglinkUrl || matchedSpecs?.squiglinkUrl || defaultSquiglink,
  };
}
