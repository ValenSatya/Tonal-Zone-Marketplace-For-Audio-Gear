import { supabase } from "../supabase";
import { broadcastRealtime } from "../realtime-bus";
import type { CatalogProduct, SellerOffer } from "./types";
import { FALLBACK_CATALOG } from "./fallback-data";
import { ID_ALIASES } from "./specs";
import {
  enhanceProductWithSpecs,
  extractSpecsFromDescription,
  findFallbackMatch,
  isMoondropBrand,
  matchesProductIdentity,
  parseImagesField,
  resolveOfflineImage,
  safeParseStock,
} from "./helpers";

// In-memory catalog cache with request deduplication
let cachedCatalog: CatalogProduct[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5m memory cache with background revalidation
const CACHE_STORAGE_KEY = "tonalzone_cached_catalog_v5";
const LEGACY_CACHE_KEYS = ["tonalzone_cached_catalog", "tonalzone_cached_catalog_v4"];
let pendingCatalogPromise: Promise<CatalogProduct[]> | null = null;

// Multi-tab synchronization BroadcastChannel
const SYNC_CHANNEL_NAME = "tonalzone_catalog_sync";
let catalogBroadcastChannel: BroadcastChannel | null = null;

if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
  try {
    catalogBroadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    catalogBroadcastChannel.onmessage = (event) => {
      invalidateCatalogCache();
      window.dispatchEvent(new CustomEvent("productsUpdated", { detail: event.data }));
    };
  } catch (e) {}
}

export function notifyCatalogUpdated(detail?: any): void {
  invalidateCatalogCache();
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("tonalzone_catalog_updated_at", Date.now().toString());
      if (catalogBroadcastChannel) {
        catalogBroadcastChannel.postMessage(detail || { type: "CATALOG_UPDATED", timestamp: Date.now() });
      }
      window.dispatchEvent(new CustomEvent("productsUpdated", { detail }));
      broadcastRealtime("CATALOG", detail || { type: "CATALOG_UPDATED", timestamp: Date.now() });
    } catch (e) {}
  }
}

export function invalidateCatalogCache(): void {
  cachedCatalog = null;
  cacheTimestamp = 0;
  pendingCatalogPromise = null;
  if (typeof window !== "undefined") {
    try {
      [CACHE_STORAGE_KEY, ...LEGACY_CACHE_KEYS].forEach((k) => {
        sessionStorage.removeItem(k);
        localStorage.removeItem(k);
      });
    } catch {}
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("productsUpdated", () => invalidateCatalogCache());
  window.addEventListener("storage", (e) => {
    if (
      e.key === "tonalzone_catalog_updated_at" ||
      e.key === "tonalzone_custom_products"
    ) {
      invalidateCatalogCache();
      window.dispatchEvent(new CustomEvent("productsUpdated"));
    }
  });

  // Supabase Realtime Product changes listener
  try {
    supabase
      .channel("public:Product:realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "Product" },
        (payload) => {
          invalidateCatalogCache();
          window.dispatchEvent(new CustomEvent("productsUpdated", { detail: payload }));
        }
      )
      .subscribe();
  } catch (e) {}
}

/**
 * Normalizes product name and brand into a canonical model key
 * to deduplicate identical models across multiple sellers.
 */
export function normalizeProductModelKey(name: string, brand?: string): string {
  if (!name) return "";
  let norm = name.toLowerCase().trim();

  // Normalize Roman numerals: "iii" -> "3", "ii" -> "2", "iv" -> "4"
  norm = norm
    .replace(/\biii\b/g, "3")
    .replace(/\bii\b/g, "2")
    .replace(/\biv\b/g, "4");

  // Remove common generic suffix words
  norm = norm
    .replace(/\bgaming\s+iem\b/g, "")
    .replace(/\bin-?ear\s+monitors?\b/g, "")
    .replace(/\biems?\b/g, "")
    .replace(/\bearphones?\b/g, "")
    .replace(/\bearbuds?\b/g, "")
    .replace(/\baudiophile\b/g, "")
    .replace(/\bheadphones?\b/g, "");

  // Remove non-alphanumeric characters
  norm = norm.replace(/[^a-z0-9]/g, "");

  // If brand is provided and not already at start of norm, prepend brand
  if (brand) {
    const brandClean = brand.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (brandClean && !norm.startsWith(brandClean)) {
      norm = `${brandClean}${norm}`;
    }
  }

  return norm;
}

/**
 * Deduplicates and groups identical models across multiple sellers into a single master product.
 * Each master product attaches `sellerOffers` array containing all participating sellers.
 */
export function groupProductsByModel(products: CatalogProduct[]): CatalogProduct[] {
  if (!Array.isArray(products) || products.length === 0) return [];

  const groups = new Map<string, CatalogProduct[]>();

  for (const p of products) {
    const key = normalizeProductModelKey(p.name, p.brand) || p.id.toLowerCase().replace(/[^a-z0-9]/g, "");
    const list = groups.get(key) || [];
    list.push(p);
    groups.set(key, list);
  }

  const result: CatalogProduct[] = [];

  for (const group of groups.values()) {
    if (group.length === 1) {
      const p = group[0];
      const isOfficial = (p.storeName || "").toLowerCase().includes("official") || p.storeId === "store-moondrop-official";
      const origPrice = Math.round(p.price * 1.15);
      const discount = Math.round(((origPrice - p.price) / origPrice) * 100);

      const parsedStock = Math.max(0, Number(p.stock) || 0);
      const isOutOfStock = parsedStock <= 0 || p.inStock === false || (p as any).status === "OUT_OF_STOCK";

      const singleOffer: SellerOffer = {
        id: `off-${p.id}`,
        productId: p.id,
        storeId: p.storeId || "",
        storeName: p.storeName || "TonalZone Partner",
        storeCity: p.storeCity || "Jakarta",
        storeLogo: p.storeLogo || p.storeAvatar,
        sellerType: isOfficial ? "OFFICIAL" : "AUTHORIZED",
        badgeLabel: isOfficial ? "OFFICIAL STORE" : "VERIFIED RETAILER",
        condition: p.condition || "Brand New Sealed",
        price: p.price,
        originalPrice: origPrice,
        discountPercent: discount > 0 ? discount : undefined,
        stock: parsedStock,
        inStock: !isOutOfStock,
        highlightTag: isOfficial ? "Official Store" : "Verified Retailer",
      };

      result.push({
        ...p,
        stock: parsedStock,
        inStock: !isOutOfStock,
        sellerOffers: [singleOffer],
        totalSellers: 1,
        siblingProductIds: [p.id],
      });
      continue;
    }

    // Deduplicate group by storeId or storeName so a store only appears once per model
    const uniqueStoreMap = new Map<string, CatalogProduct>();
    for (const item of group) {
      const storeKey = (item.storeId || item.storeName || "").toLowerCase();
      if (!uniqueStoreMap.has(storeKey)) {
        uniqueStoreMap.set(storeKey, item);
      } else {
        const existing = uniqueStoreMap.get(storeKey)!;
        const itemUpdated = (item as any).updatedAt ? new Date((item as any).updatedAt).getTime() : 0;
        const existingUpdated = (existing as any).updatedAt ? new Date((existing as any).updatedAt).getTime() : 0;
        // Prioritize newer update or explicit zero-stock status over old cached stock
        if (itemUpdated >= existingUpdated || Number(item.stock) === 0) {
          uniqueStoreMap.set(storeKey, item);
        }
      }
    }
    const deduplicatedGroup = Array.from(uniqueStoreMap.values());

    // Determine primary master product
    // 1. Official store listing
    // 2. Lowest price
    // 3. First item
    let primary = deduplicatedGroup.find((p) => {
      const sName = (p.storeName || "").toLowerCase();
      return sName.includes("official") || p.storeId === "store-moondrop-official";
    });

    if (!primary) {
      primary = [...deduplicatedGroup].sort((a, b) => a.price - b.price)[0];
    }

    // Build sellerOffers sorted: Official store first, then lowest price
    const offers: SellerOffer[] = deduplicatedGroup
      .map((item) => {
        const isOfficial = (item.storeName || "").toLowerCase().includes("official") || item.storeId === "store-moondrop-official";
        const origPrice = Math.round(item.price * 1.15);
        const discount = Math.round(((origPrice - item.price) / origPrice) * 100);
        const itemStock = Math.max(0, Number(item.stock) || 0);

        return {
          id: `off-${item.id}`,
          productId: item.id,
          storeId: item.storeId || "",
          storeName: item.storeName || "TonalZone Partner",
          storeCity: item.storeCity || "Jakarta",
          storeLogo: item.storeLogo || item.storeAvatar,
          sellerType: (isOfficial ? "OFFICIAL" : "AUTHORIZED") as "OFFICIAL" | "AUTHORIZED",
          badgeLabel: (isOfficial ? "OFFICIAL STORE" : "VERIFIED RETAILER") as "OFFICIAL STORE" | "VERIFIED RETAILER",
          condition: item.condition || "Brand New Sealed",
          price: item.price,
          originalPrice: origPrice,
          discountPercent: discount > 0 ? discount : undefined,
          stock: itemStock,
          inStock: itemStock > 0,
          highlightTag: isOfficial ? "Official Store" : "Verified Retailer",
        };
      })
      .sort((a, b) => {
        if (a.sellerType === "OFFICIAL" && b.sellerType !== "OFFICIAL") return -1;
        if (b.sellerType === "OFFICIAL" && a.sellerType !== "OFFICIAL") return 1;
        return a.price - b.price;
      });

    const prices = offers.map((o) => o.price);
    const totalStock = deduplicatedGroup.reduce((sum, item) => sum + Math.max(0, Number(item.stock) || 0), 0);

    // Merge all unique product images from the group
    const allImages: string[] = [];
    deduplicatedGroup.forEach((item) => {
      if (Array.isArray(item.images)) {
        item.images.forEach((img) => {
          if (img && !allImages.includes(img)) allImages.push(img);
        });
      } else if (item.image && !allImages.includes(item.image)) {
        allImages.push(item.image);
      }
    });

    const masterProduct: CatalogProduct = {
      ...primary,
      images: allImages.length >= 3 ? allImages : primary.images,
      image: primary.image || allImages[0],
      stock: totalStock,
      inStock: totalStock > 0,
      sellerOffers: offers,
      totalSellers: offers.length,
      siblingProductIds: group.map((g) => g.id),
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
    };

    result.push(masterProduct);
  }

  return result;
}

let deterministicFallbackCatalog: CatalogProduct[] | null = null;

function getGroupedFallbackCatalog(): CatalogProduct[] {
  const raw = FALLBACK_CATALOG.map((p) => {
    const isMoondrop = isMoondropBrand(p.brand, p.name);
    return enhanceProductWithSpecs({
      ...p,
      storeId: isMoondrop ? "store-moondrop-official" : p.storeId || "store-bass-audio",
      storeName: isMoondrop ? "MOONDROP Official Flagship Store" : p.storeName,
    });
  });
  return groupProductsByModel(raw);
}

/**
 * Maps a raw database product record (Supabase or Prisma) into a normalized CatalogProduct.
 * Preserves authentic DB images first and cleans/falls back only when images are missing or dead.
 */
function mapDbRowToCatalogProduct(item: any, index: number = 0): CatalogProduct {
  const brandName = Array.isArray(item.brand) ? item.brand[0]?.name : item.brand?.name || "Audiophile";
  const fallbackMatch = findFallbackMatch(item.id, item.name);
  const storeRaw = Array.isArray(item.store) ? item.store[0] : item.store;
  const actualStoreName = storeRaw?.storeName || item.storeName;
  const isMoondrop = !actualStoreName && isMoondropBrand(brandName, item.name, fallbackMatch?.brand);

  const storeName = actualStoreName || (isMoondrop ? "MOONDROP Official Flagship Store" : "TonalZone Partner");
  const resolvedStoreId = item.storeId || storeRaw?.id || (isMoondrop ? "store-moondrop-official" : "store-bass-audio");
  const storeCity = storeRaw?.address || item.storeCity || "Jakarta";
  const storeLogo = storeRaw?.logo || storeRaw?.avatarUrl || undefined;
  const storeBanner = storeRaw?.banner || storeRaw?.bannerUrl || undefined;
  const catName = Array.isArray(item.category) ? item.category[0]?.name : item.category?.name || "IN-EAR MONITORS";

  const parsedDbImages = parseImagesField(item.images, item.image);
  const parsedFallbackImages = fallbackMatch ? parseImagesField(fallbackMatch.images, fallbackMatch.image) : [];
  const imgList =
    parsedDbImages.length > 0
      ? parsedDbImages
      : parsedFallbackImages.length > 0
      ? parsedFallbackImages
      : [resolveOfflineImage(undefined, catName, item.name, item.id)];

  const { cleanDescription, specs } = extractSpecsFromDescription(item.description);
  const rawStockVal = safeParseStock(item.stock, fallbackMatch?.stock ?? 10);
  const isExplicitlyOut = rawStockVal === 0 || item.status === "OUT_OF_STOCK";
  let parsedStock = isExplicitlyOut ? 0 : rawStockVal;

  let normalizedVariants = item.variants || item.variantOptions || item.variant_options;
  if (typeof normalizedVariants === "string") {
    try { normalizedVariants = JSON.parse(normalizedVariants); } catch {}
  }
  if (Array.isArray(normalizedVariants) && normalizedVariants.length > 0) {
    if (isExplicitlyOut) {
      normalizedVariants = normalizedVariants.map((v: any) => ({ ...v, stock: 0 }));
      parsedStock = 0;
    } else {
      const variantSum = normalizedVariants.reduce((sum: number, v: any) => sum + (Number(v.stock) || 0), 0);
      if (variantSum > 0) parsedStock = variantSum;
    }
  }

  let normalizedColors = item.colors || item.colorOptions || item.color_options;
  if (typeof normalizedColors === "string") {
    try { normalizedColors = JSON.parse(normalizedColors); } catch {}
  }

  const rawProduct: CatalogProduct = {
    ...item,
    id: item.id,
    name: item.name,
    price: Number(item.price) || fallbackMatch?.price || 99,
    stock: parsedStock,
    experienceLevel: item.experienceLevel || fallbackMatch?.experienceLevel || "INTERMEDIATE",
    soundSignature: item.soundSignature || fallbackMatch?.soundSignature || "NEUTRAL",
    category: catName,
    brand: isMoondrop ? "MOONDROP" : brandName,
    storeId: resolvedStoreId,
    storeName,
    storeCity,
    storeLogo,
    storeAvatar: storeLogo,
    storeBanner,
    description: cleanDescription || fallbackMatch?.description || "Audiophile Reference Gear",
    images: imgList,
    image: imgList[0],
    rating: fallbackMatch?.rating ?? (4.7 + (index % 4) * 0.1),
    reviews: fallbackMatch?.reviews ?? (24 + (index * 7) % 180),
    badge: fallbackMatch?.badge ?? (index < 6 ? "Best Seller" : index % 5 === 0 ? "New Arrival" : undefined),
    inStock: parsedStock > 0 && !isExplicitlyOut,
    preOrder: parsedStock > 0 && parsedStock <= 2 && !isExplicitlyOut,
    driverType: specs.driverType || item.driverType,
    impedance: specs.impedance || item.impedance,
    sensitivity: specs.sensitivity || item.sensitivity,
    frequencyResponse: specs.frequencyResponse || item.frequencyResponse,
    cableTermination: specs.cableTermination || item.cableTermination,
    material: specs.material || item.material,
    tuning: specs.tuning || item.tuning,
    warrantyMonths: specs.warrantyMonths || item.warrantyMonths,
    condition: specs.condition || item.condition,
    variants: normalizedVariants,
    colors: normalizedColors,
  };

  return enhanceProductWithSpecs(rawProduct);
}

export function getInstantCatalog(): CatalogProduct[] {
  if (cachedCatalog && cachedCatalog.length > 0) {
    return mergeWithAdminAndCustomProducts(cachedCatalog);
  }
  if (!deterministicFallbackCatalog) {
    deterministicFallbackCatalog = getGroupedFallbackCatalog();
  }
  return deterministicFallbackCatalog;
}

export async function fetchProductsFromDb(forceFresh: boolean = false): Promise<CatalogProduct[]> {
  const now = Date.now();
  if (!forceFresh && cachedCatalog && now - cacheTimestamp < CACHE_TTL_MS) {
    return mergeWithAdminAndCustomProducts(cachedCatalog);
  }

  // Fast-path: immediately return valid TTL-checked cache from storage and purge legacy v4 cache
  if (!forceFresh && !cachedCatalog && typeof window !== "undefined") {
    try {
      LEGACY_CACHE_KEYS.forEach((k) => {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      });

      const stored = sessionStorage.getItem(CACHE_STORAGE_KEY) || localStorage.getItem(CACHE_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          parsed &&
          !Array.isArray(parsed) &&
          typeof parsed.timestamp === "number" &&
          now - parsed.timestamp < CACHE_TTL_MS &&
          Array.isArray(parsed.items) &&
          parsed.items.length > 0
        ) {
          cachedCatalog = parsed.items;
          cacheTimestamp = parsed.timestamp;
          return mergeWithAdminAndCustomProducts(parsed.items);
        }
      }
    } catch {}
  }

  if (!forceFresh && pendingCatalogPromise) {
    const prods = await pendingCatalogPromise;
    return mergeWithAdminAndCustomProducts(prods);
  }

  pendingCatalogPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from("Product")
        .select(`
          id,
          name,
          price,
          stock,
          description,
          images,
          experienceLevel,
          soundSignature,
          brandId,
          storeId,
          categoryId,
          status,
          updatedAt,
          variants,
          colors,
          brand:Brand(name),
          store:Store(id, storeName, address, logo, avatarUrl),
          category:Category(name)
        `)
        .order("price", { ascending: false });

      if (!error && data && data.length > 0) {
        // Strictly use database records without injecting unrelated FALLBACK_CATALOG items
        const dbProducts = data
          .filter((item: any) => !["PENDING", "REJECTED"].includes(String(item.status || "APPROVED").toUpperCase()))
          .map((item: any, index: number) => mapDbRowToCatalogProduct(item, index));

        const grouped = groupProductsByModel(dbProducts);
        cachedCatalog = grouped;
        cacheTimestamp = Date.now();
        if (typeof window !== "undefined") {
          try {
            const payload = JSON.stringify({ timestamp: cacheTimestamp, items: grouped });
            sessionStorage.setItem(CACHE_STORAGE_KEY, payload);
            localStorage.setItem(CACHE_STORAGE_KEY, payload);
          } catch {}
        }
        return grouped;
      }

      const groupedFallback = getGroupedFallbackCatalog();
      cachedCatalog = groupedFallback;
      cacheTimestamp = Date.now();
      return groupedFallback;
    } catch (err) {
      console.error("[Products DB] Exception while fetching:", err);
      return getGroupedFallbackCatalog();
    } finally {
      pendingCatalogPromise = null;
    }
  })();

  const prods = await pendingCatalogPromise;
  return mergeWithAdminAndCustomProducts(prods);
}

export function mergeWithAdminAndCustomProducts(baseList: CatalogProduct[]): CatalogProduct[] {
  if (typeof window === "undefined") return baseList;

  let result = [...baseList];

  try {
    const adminRaw = localStorage.getItem("tonalzone_admin_products");
    const adminList: any[] = adminRaw ? JSON.parse(adminRaw) : [];

    const customRaw = localStorage.getItem("tonalzone_custom_products");
    const customList: any[] = customRaw ? JSON.parse(customRaw) : [];

    // 1. Process custom seller products
    customList.forEach((cp: any) => {
      const existingInDb = result.find((r) => r.id === cp.id);
      const adminOverride = adminList.find((ap: any) => ap.id === cp.id);
      const isOfficialBrand = (cp.brand || "").toUpperCase().includes("MOONDROP") || (cp.storeId === "store-moondrop-official");
      const effectiveStatus = adminOverride?.status || (isOfficialBrand ? "APPROVED" : (existingInDb ? "APPROVED" : cp.status)) || "APPROVED";

      // If APPROVED by admin or official brand, inject or ensure in storefront
      if (effectiveStatus === "APPROVED") {
        const existingIdx = result.findIndex((r) => r.id === cp.id);
        const { cleanDescription, specs } = extractSpecsFromDescription(cp.description);
        const cpStock = safeParseStock(adminOverride?.stock ?? cp.stock, 0);
        const mappedProd: CatalogProduct = {
          id: cp.id,
          name: adminOverride?.name || cp.name,
          price: Number(adminOverride?.price ?? cp.priceUSD ?? cp.price) || 99,
          stock: cpStock,
          experienceLevel: cp.experienceLevel || "INTERMEDIATE",
          soundSignature: ((cp.soundSignature || "NEUTRAL") as string).toUpperCase().replace("-", "_") as any,
          category: adminOverride?.category || cp.category || "IN-EAR MONITORS",
          brand: cp.brand || "Custom Brand",
          storeId: cp.storeId || "store-seller",
          storeName: cp.storeName || "Seller Store",
          storeCity: cp.storeCity || "Jakarta",
          description: cleanDescription || cp.description || cp.specsSummary || "Audiophile Reference Gear",
          images: cp.images && cp.images.length > 0 ? cp.images : [cp.image || "/model-iem-untuk-hero.webp"],
          image: cp.image || cp.images?.[0] || "/model-iem-untuk-hero.webp",
          rating: 5.0,
          reviews: 1,
          inStock: cpStock > 0,
          preOrder: false,
          driverType: cp.driverType || specs.driverType,
          impedance: cp.impedance || specs.impedance,
          sensitivity: cp.sensitivity || specs.sensitivity,
          frequencyResponse: cp.frequencyResponse || specs.frequencyResponse,
          cableTermination: cp.cableTermination || specs.cableTermination,
          material: cp.material || specs.material,
          tuning: cp.tuning || specs.tuning,
          warrantyMonths: cp.warrantyMonths || specs.warrantyMonths,
          condition: cp.condition || specs.condition,
          variants: cp.variants,
        };

        if (existingIdx >= 0) {
          result[existingIdx] = enhanceProductWithSpecs({ ...result[existingIdx], ...mappedProd });
        } else {
          if (cpStock > 0) {
            result.unshift(enhanceProductWithSpecs(mappedProd));
          } else {
            result.push(enhanceProductWithSpecs(mappedProd));
          }
        }
      } else {
        // If explicitly REJECTED by admin, ensure it is NOT visible in storefront
        if (adminOverride?.status === "REJECTED") {
          result = result.filter((r) => r.id !== cp.id);
        }
      }
    });

    // 2. Apply admin overrides (price, stock, rejection) to any catalog product
    adminList.forEach((ap: any) => {
      const idx = result.findIndex((r) => r.id === ap.id);
      if (idx >= 0) {
        if (ap.status === "REJECTED" || ap.status === "PENDING") {
          result.splice(idx, 1);
        } else {
          const apStock = safeParseStock(ap.stock, result[idx].stock);
          result[idx] = {
            ...result[idx],
            name: ap.name || result[idx].name,
            price: Number(ap.price) || result[idx].price,
            stock: apStock,
            category: ap.category || result[idx].category,
            inStock: apStock > 0,
          };
        }
      }
    });

    // Always sort out of stock items to the absolute bottom of the merged catalog
    result.sort((a, b) => {
      const aOut = Number(a.stock) <= 0 || a.inStock === false || (a as any).status === "OUT_OF_STOCK";
      const bOut = Number(b.stock) <= 0 || b.inStock === false || (b as any).status === "OUT_OF_STOCK";
      if (aOut !== bOut) return aOut ? 1 : -1;
      return 0;
    });
  } catch (e) {
    console.warn("Error merging admin/custom products:", e);
  }

  return groupProductsByModel(result);
}

const pendingProductByIdPromises = new Map<string, Promise<CatalogProduct | null>>();

export async function fetchProductByIdFromDb(id: string, forceFresh: boolean = false): Promise<CatalogProduct | null> {
  const cleanId = (id || "").trim().toLowerCase();
  const resolvedId = ID_ALIASES[cleanId] || cleanId;
  const dedupKey = `${resolvedId}:${forceFresh ? "1" : "0"}`;

  const inflight = pendingProductByIdPromises.get(dedupKey);
  if (inflight) return inflight;

  const task = _fetchProductByIdInternal(cleanId, resolvedId, forceFresh).finally(() => {
    pendingProductByIdPromises.delete(dedupKey);
  });
  pendingProductByIdPromises.set(dedupKey, task);
  return task;
}

async function _fetchProductByIdInternal(
  cleanId: string,
  resolvedId: string,
  forceFresh: boolean
): Promise<CatalogProduct | null> {
  const norm = resolvedId.replace(/[^a-z0-9]/g, "");
  const norm3 = norm.replace(/iii/g, "3").replace(/ii/g, "2");

  // Check client custom / admin products first
  if (typeof window !== "undefined") {
    try {
      const customRaw = localStorage.getItem("tonalzone_custom_products");
      const adminRaw = localStorage.getItem("tonalzone_admin_products");
      const customList: any[] = customRaw ? JSON.parse(customRaw) : [];
      const adminList: any[] = adminRaw ? JSON.parse(adminRaw) : [];

      const customMatch = customList.find((c) => c.id === resolvedId || c.id === cleanId);
      if (customMatch) {
        const adminOverride = adminList.find((a) => a.id === customMatch.id);
        const effectiveStatus = adminOverride?.status || customMatch.status || "PENDING";
        if (effectiveStatus === "APPROVED") {
          const { cleanDescription, specs } = extractSpecsFromDescription(customMatch.description);
          const matchedStock = safeParseStock(adminOverride?.stock ?? customMatch.stock, 0);
          const customProd = enhanceProductWithSpecs({
            id: customMatch.id,
            name: adminOverride?.name || customMatch.name,
            price: Number(adminOverride?.price ?? customMatch.priceUSD ?? customMatch.price) || 99,
            stock: matchedStock,
            experienceLevel: customMatch.experienceLevel || "INTERMEDIATE",
            soundSignature: ((customMatch.soundSignature || "NEUTRAL") as string).toUpperCase().replace("-", "_") as any,
            category: adminOverride?.category || customMatch.category || "IN-EAR MONITORS",
            brand: customMatch.brand || "Custom Brand",
            storeId: customMatch.storeId || "store-seller",
            storeName: customMatch.storeName || "Seller Store",
            storeCity: customMatch.storeCity || "Jakarta",
            description: cleanDescription || customMatch.description || customMatch.specsSummary || "Audiophile Reference Gear",
            images: customMatch.images && customMatch.images.length > 0 ? customMatch.images : [customMatch.image || "/model-iem-untuk-hero.webp"],
            image: customMatch.image || customMatch.images?.[0] || "/model-iem-untuk-hero.webp",
            rating: 5.0,
            reviews: 1,
            inStock: matchedStock > 0,
            preOrder: false,
            driverType: customMatch.driverType || specs.driverType,
            impedance: customMatch.impedance || specs.impedance,
            sensitivity: customMatch.sensitivity || specs.sensitivity,
            frequencyResponse: customMatch.frequencyResponse || specs.frequencyResponse,
            cableTermination: customMatch.cableTermination || specs.cableTermination,
            material: customMatch.material || specs.material,
            tuning: customMatch.tuning || specs.tuning,
            warrantyMonths: customMatch.warrantyMonths || specs.warrantyMonths,
            condition: customMatch.condition || specs.condition,
            variants: customMatch.variants,
          });

          // Check if there is a parent grouped product with all sibling offers
          const allDb = await fetchProductsFromDb(forceFresh);
          const groupedParent = allDb.find((p) =>
            p.id === customProd.id ||
            p.siblingProductIds?.includes(customProd.id) ||
            p.sellerOffers?.some((o) => o.productId === customProd.id) ||
            normalizeProductModelKey(p.name, p.brand) === normalizeProductModelKey(customProd.name, customProd.brand)
          );
          return groupedParent ? enhanceProductWithSpecs(groupedParent) : customProd;
        }
      }
    } catch (e) {}
  }

  // Fast-path: Check in-memory cache before hitting Supabase network roundtrip (only when NOT forceFresh)
  if (!forceFresh && cachedCatalog && cachedCatalog.length > 0) {
    const cachedItem = cachedCatalog.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    if (cachedItem) {
      return enhanceProductWithSpecs(cachedItem);
    }
  }

  // If the full catalog fetch is already in-flight (e.g. from landing sections), wait for it instead of firing a duplicate query
  if (!forceFresh && pendingCatalogPromise) {
    const allInflight = await fetchProductsFromDb(false);
    const matched = allInflight.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    if (matched) {
      return enhanceProductWithSpecs(matched);
    }
  }

  try {
    let data: any = null;
    let error: any = null;

    if (typeof window === "undefined") {
      try {
        const { prisma } = await import("../prisma");
        const p = await prisma.product.findUnique({
          where: { id: resolvedId },
          include: { brand: true, store: true, category: true },
        });
        if (p) {
          data = {
            ...p,
            images: typeof p.images === "string" ? JSON.parse(p.images) : p.images,
            variants: typeof p.variants === "string" ? JSON.parse(p.variants) : p.variants,
            colors: typeof p.colors === "string" ? JSON.parse(p.colors) : p.colors,
            brand: p.brand ? { name: p.brand.name } : null,
            store: p.store ? { id: p.store.id, storeName: p.store.storeName, address: p.store.address, logo: p.store.logo, avatarUrl: p.store.avatarUrl } : null,
            category: p.category ? { name: p.category.name } : null,
          };
        }
      } catch {}
    }

    // Run single-product lookup and catalog fetch in parallel (no sequential waterfall!)
    const allDbPromise = fetchProductsFromDb(forceFresh);

    if (!data) {
      const res = await supabase
        .from("Product")
        .select(`
          id,
          name,
          price,
          stock,
          description,
          images,
          experienceLevel,
          soundSignature,
          brandId,
          storeId,
          categoryId,
          status,
          updatedAt,
          variants,
          colors,
          brand:Brand(name),
          store:Store(id, storeName, address, logo, avatarUrl),
          category:Category(name)
        `)
        .eq("id", resolvedId)
        .maybeSingle();
      data = res.data;
      error = res.error;
    }

    const allDb = await allDbPromise;

    if (!error && data) {
      const item: any = data;
      const brandName = Array.isArray(item.brand) ? item.brand[0]?.name : item.brand?.name || "Audiophile";

      const parentGrouped = allDb.find((p) =>
        p.id === data.id ||
        p.siblingProductIds?.includes(data.id) ||
        p.sellerOffers?.some((o) => o.productId === data.id) ||
        normalizeProductModelKey(p.name, p.brand) === normalizeProductModelKey(data.name, brandName)
      );

      if (parentGrouped) {
        // Guarantee that the live stock from Supabase overrides whatever offer was matched
        const dbStockVal = safeParseStock(data.stock, 0);
        const isDbOut = dbStockVal === 0 || (data as any).status === "OUT_OF_STOCK";
        if (parentGrouped.sellerOffers) {
          parentGrouped.sellerOffers = parentGrouped.sellerOffers.map((o) => {
            if (o.productId === data.id || o.id === `off-${data.id}`) {
              return { ...o, stock: isDbOut ? 0 : dbStockVal, inStock: !isDbOut && dbStockVal > 0 };
            }
            return o;
          });
        }
        if (parentGrouped.id === data.id) {
          parentGrouped.stock = isDbOut ? 0 : dbStockVal;
          parentGrouped.inStock = !isDbOut && dbStockVal > 0;
        }
        return enhanceProductWithSpecs(parentGrouped);
      }

      return mapDbRowToCatalogProduct(data);
    }

    const dbFound = allDb.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    if (dbFound) return enhanceProductWithSpecs(dbFound);

    // 3. Fallback to FALLBACK_CATALOG if not found in database
    const fallback = FALLBACK_CATALOG.find((p) => matchesProductIdentity(p, resolvedId, norm3));

    if (fallback) return enhanceProductWithSpecs(fallback);

    return null;
  } catch (err) {
    console.error("[Products DB] Exception while fetching by ID:", err);
    const fallback = FALLBACK_CATALOG.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    return fallback ? enhanceProductWithSpecs(fallback) : null;
  }
}

/**
 * Unified audiophile-grade product search across catalog.
 * Matches keywords across title, brand, category, driver configuration,
 * materials, sound signature, tuning target, and descriptions with
 * Roman-numeral transliteration support (e.g. 'Chu 3' <-> 'Chu III').
 */
export function searchCatalog(products: CatalogProduct[], query: string): CatalogProduct[] {
  const q = (query || "").trim().toLowerCase();
  if (!q) return products;

  // Normalize Roman numerals: "iii" <-> "3", "ii" <-> "2", "iv" <-> "4"
  const qNormalized = q.replace(/\biii\b/g, "3").replace(/\bii\b/g, "2").replace(/\biv\b/g, "4");
  const qTerms = qNormalized.split(/\s+/).filter(Boolean);

  return products.filter((p) => {
    const pNameNorm = p.name.toLowerCase().replace(/\biii\b/g, "3").replace(/\bii\b/g, "2").replace(/\biv\b/g, "4");
    const searchableText = [
      p.id,
      p.name,
      pNameNorm,
      p.brand,
      p.category,
      p.storeName,
      p.soundSignature,
      p.description,
      p.driverType || "",
      p.material || "",
      p.tuning || "",
      p.badge || "",
    ].join(" ").toLowerCase();

    return qTerms.every((term) => searchableText.includes(term));
  });
}
