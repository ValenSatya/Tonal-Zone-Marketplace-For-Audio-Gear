import type { DbOrder, DbReturnRequest, DbStore, DbUserAddress } from "./types";

export function extractBrandFromStoreName(name?: string | null, email?: string | null): string | null {
  const isOfficialDomain = email ? (email.toLowerCase().endsWith("@tonalzone.id") || email.toLowerCase().includes("valenandra")) : false;
  const text = `${name || ""} ${isOfficialDomain ? email : ""}`.toLowerCase().trim();

  // Multi-brand retailers must never be classified as single-brand manufacturer flagships
  if (
    text.includes("bass audio") ||
    text.includes("bassaudio") ||
    text.includes("csi zone") ||
    text.includes("csizone") ||
    text.includes("kuping sensi") ||
    text.includes("soundstage")
  ) {
    return null;
  }

  if (text.includes("epz")) return "EPZ";
  if (text.includes("tanchjim")) return "Tanchjim";
  if (text.includes("sennheiser")) return "Sennheiser";
  if (text.includes("truthear")) return "Truthear";
  if (text.includes("xinhs")) return "Xinhs";
  if (text.includes("moondrop") || text.includes("valenandra")) return "MOONDROP";
  if (text.includes("tangzu")) return "Tangzu";
  if (text.includes("7hz")) return "7Hz";
  if (text.includes("thieaudio")) return "THIEAUDIO";
  if (text.includes("kiwi ear")) return "Kiwi Ears";
  if (text.includes("kinera")) return "Kinera Audio";
  if (text.includes("earfun")) return "Earfun";
  if (text.includes("kbear")) return "KBEAR";
  if (text.includes("effect audio")) return "Effect Audio";
  if (text.includes("sony")) return "Sony";
  if (text.includes("tin hifi") || text.includes("tinhifi")) return "TinHiFi";
  if (text.includes("verus")) return "Verus Audio";
  if (text.includes("fiio")) return "FiiO";
  if (text.includes("topping")) return "Topping";
  if (text.includes("hifiman")) return "Hifiman";
  if (text.includes("64 audio")) return "64 Audio";
  if (text.includes("dunu")) return "Dunu";

  if (text.includes("official") && name) {
    const withoutOfficial = name.replace(/official.*$/i, "").trim();
    if (withoutOfficial.length > 0) return withoutOfficial;
  }
  return null;
}

export function parseStoreMetadata(store: any): DbStore {
  if (!store) return store;
  const desc = store.description || "";
  const name = store.storeName || "";
  const nameLower = name.toLowerCase();

  const isRetailer =
    nameLower.includes("bass audio") ||
    nameLower.includes("csi zone") ||
    nameLower.includes("kuping sensi") ||
    nameLower.includes("soundstage") ||
    store.id === "store-bass-audio" ||
    store.id === "04595ba3-8657-4aa6-95da-941f6e1717f8" ||
    store.id === "store-csi-zone";

  const detectedBrand = isRetailer ? null : extractBrandFromStoreName(name);

  const isOfficial =
    !isRetailer &&
    (desc.includes("OFFICIAL_BRAND") ||
      nameLower.includes("moondrop") ||
      store.id === "store-moondrop-official" ||
      Boolean(detectedBrand));

  let brandName = detectedBrand;
  if (!brandName && isOfficial) {
    const match = desc.match(/OFFICIAL_BRAND:([A-Za-z0-9_\s-]+)/);
    brandName = match ? match[1].trim() : "MOONDROP";
  }

  const logo = store.logo || store.avatarUrl || null;
  const banner = store.banner || store.bannerUrl || null;

  return {
    ...store,
    logo,
    banner,
    avatarUrl: logo,
    bannerUrl: banner,
    storeType: isRetailer ? "RETAIL_MERCHANT" : isOfficial && brandName ? "OFFICIAL_BRAND" : (store.storeType || "RETAIL_MERCHANT"),
    brandName: isRetailer ? null : (brandName || store.brandName || null),
  };
}

export const globalUserAddressCache = new Map<string, DbUserAddress[]>();

export function parseUserAddresses(locationStr?: string | null): DbUserAddress[] {
  if (!locationStr) return [];
  try {
    const parsed = JSON.parse(locationStr);
    if (Array.isArray(parsed)) {
      return parsed;
    }
    if (parsed && Array.isArray(parsed.addresses)) {
      return parsed.addresses;
    }
  } catch {
    // Plain location string
  }
  return [];
}

export const globalProductStockCache: Map<string, number> = new Map();

declare global {
  var __tonalzone_orders_cache: Map<string, DbOrder> | undefined;
  var __tonalzone_orders_meta: Record<string, any> | undefined;
}

// Live shared cache across all Next.js API route handler bundles
export const globalOrdersCache: Map<string, DbOrder> =
  globalThis.__tonalzone_orders_cache ||
  (globalThis.__tonalzone_orders_cache = new Map());

export function getNodeFs() {
  if (typeof window !== "undefined") return null;
  try {
    const nodeReq = eval("require");
    return {
      fs: nodeReq("fs"),
      path: nodeReq("path"),
    };
  } catch {
    return null;
  }
}

export function loadPersistentOrdersMeta(): Record<string, any> {
  if (globalThis.__tonalzone_orders_meta) {
    return globalThis.__tonalzone_orders_meta;
  }
  const node = getNodeFs();
  if (!node) {
    globalThis.__tonalzone_orders_meta = globalThis.__tonalzone_orders_meta || {};
    return globalThis.__tonalzone_orders_meta;
  }
  try {
    const metaFile = node.path.join(process.cwd(), "data", "orders_metadata.json");
    if (node.fs.existsSync(metaFile)) {
      const content = node.fs.readFileSync(metaFile, "utf-8");
      const parsed = JSON.parse(content);
      globalThis.__tonalzone_orders_meta = parsed;
      return parsed;
    }
  } catch (e) {
    console.warn("[Orders Persistent Storage] Failed to read orders_metadata.json:", e);
  }
  globalThis.__tonalzone_orders_meta = {};
  return globalThis.__tonalzone_orders_meta;
}

export function savePersistentOrdersMeta(meta: Record<string, any>) {
  globalThis.__tonalzone_orders_meta = meta;
  const node = getNodeFs();
  if (!node) return;
  try {
    const metaFile = node.path.join(process.cwd(), "data", "orders_metadata.json");
    const dir = node.path.dirname(metaFile);
    if (!node.fs.existsSync(dir)) {
      node.fs.mkdirSync(dir, { recursive: true });
    }
    node.fs.writeFileSync(metaFile, JSON.stringify(meta, null, 2), "utf-8");
  } catch (e) {
    console.warn("[Orders Persistent Storage] Failed to write orders_metadata.json:", e);
  }
}

export function formatCheckpointTime(date: Date = new Date()): string {
  const hours = date.getHours().toString().padStart(2, "0");
  const minutes = date.getMinutes().toString().padStart(2, "0");
  return `${hours}.${minutes}`;
}

export const globalReturnsCache: Map<string, DbReturnRequest> = new Map([
  [
    "RET-2026-0816-01",
    {
      id: "RET-2026-0816-01",
      orderId: "ORD-9935",
      buyerId: "usr-reza",
      buyerName: "Reza Pratama",
      buyerEmail: "reza.p@example.com",
      buyerPhone: "08129876123",
      storeId: "store-moondrop-official",
      storeName: "MOONDROP Official Flagship Store",
      productId: "prod-blessing3",
      productName: "MOONDROP BLESSING 3 Hybrid",
      productImage: "/hero-blessing-3.jpg",
      productPrice: 319,
      quantity: 1,
      selectedVariant: "3.5mm SE",
      reason: "Cacat Suara / Driver Imbalance",
      description: "Earpiece sebelah kiri volume lebih pelan -3dB dan terdapat suara distorsi halus pada frekuensi 4kHz saat mendengarkan vokal akustik.",
      evidenceImages: ["/hero-blessing-3.jpg"],
      unboxingVideoUrl: "https://assets.mixkit.co/videos/preview/mixkit-hands-opening-a-box-41551-large.mp4",
      unboxingVideoType: "upload",
      requestedSolution: "REPLACEMENT",
      shippingFeeBearer: "SELLER",
      returnShippingCost: 0,
      qcStage: "STAGE_1_INITIAL_REVIEW",
      qcStatus: "PENDING",
      status: "REQUESTED",
      refundAmount: 319,
      createdAt: "2026-08-16T19:00:00.000Z",
      updatedAt: "2026-08-16T19:00:00.000Z",
    },
  ],
]);
