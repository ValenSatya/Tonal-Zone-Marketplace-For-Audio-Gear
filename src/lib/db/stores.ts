import { supabase } from "../supabase";
import { generateBrandId, generateCategoryId, generateStoreId } from "../id-generator";
import type { DbStore } from "./types";
import { loadPersistentOrdersMeta, parseStoreMetadata } from "./helpers";

export const storeRepo = {
  async findById(id: string): Promise<DbStore | null> {
    const { data, error } = await supabase
      .from("Store")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (!error && data) return parseStoreMetadata(data);

    if (id === "store-bass-audio" || id.toLowerCase().includes("bassaudio") || id.toLowerCase().includes("bass-audio")) {
      const { data: bStore } = await supabase.from("Store").select("*").ilike("storeName", "%bass audio%").maybeSingle();
      if (bStore) return parseStoreMetadata(bStore);
    }

    if (id === "store-csi-zone" || id.toLowerCase().includes("csizone") || id.toLowerCase().includes("csi-zone")) {
      const { data: cStore } = await supabase.from("Store").select("*").ilike("storeName", "%csi zone%").maybeSingle();
      if (cStore) return parseStoreMetadata(cStore);
    }

    if (id === "store-moondrop-official" || id.toLowerCase().includes("moondrop")) {
      return {
        id: "store-moondrop-official",
        userId: "usr-moondrop",
        storeName: "MOONDROP Official Flagship Store",
        status: "APPROVED",
        storeType: "OFFICIAL_BRAND",
        brandName: "MOONDROP",
        createdAt: "2024-01-01",
        updatedAt: "2024-01-01",
      };
    }

    try {
      const metaStore = loadPersistentOrdersMeta();
      for (const order of Object.values(metaStore)) {
        if (order.storeId === id) {
          return {
            id: order.storeId,
            userId: order.buyerId || "usr-seller",
            storeName: order.storeName || "Seller Store",
            status: "APPROVED",
            storeType: "RETAIL_MERCHANT",
            createdAt: "2024-01-01",
            updatedAt: "2024-01-01",
          };
        }
      }
    } catch (e) {}

    return null;
  },

  async findByUserId(userId: string): Promise<DbStore | null> {
    const { data, error } = await supabase
      .from("Store")
      .select("*")
      .eq("userId", userId)
      .maybeSingle();

    if (!error && data) return parseStoreMetadata(data);

    if (userId === "usr-moondrop" || userId.toLowerCase().includes("moondrop")) {
      return {
        id: "store-moondrop-official",
        userId: "usr-moondrop",
        storeName: "MOONDROP Official Flagship Store",
        status: "APPROVED",
        storeType: "OFFICIAL_BRAND",
        brandName: "MOONDROP",
        createdAt: "2024-01-01",
        updatedAt: "2024-01-01",
      };
    }

    return null;
  },

  async findByName(storeName: string): Promise<DbStore | null> {
    const { data, error } = await supabase
      .from("Store")
      .select("*")
      .eq("storeName", storeName.trim())
      .limit(1);

    if (error || !data || data.length === 0) return null;
    return parseStoreMetadata(data[0]);
  },

  async update(id: string, updates: Partial<DbStore>): Promise<DbStore | null> {
    const payload: any = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };
    delete payload.storeType;
    delete payload.brandName;

    const { data, error } = await supabase
      .from("Store")
      .update(payload)
      .eq("id", id)
      .select()
      .maybeSingle();

    if (error || !data) {
      console.error("[Supabase DB] update store error:", error?.message);
      return null;
    }
    return parseStoreMetadata(data);
  },

  async create(store: {
    userId: string;
    storeName: string;
    description?: string;
    address?: string;
    status?: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
    bankName?: string;
    bankAccount?: string;
    logo?: string | null;
    banner?: string | null;
    avatarUrl?: string | null;
    bannerUrl?: string | null;
  }): Promise<DbStore | null> {
    const payload = {
      id: generateStoreId(store.storeName),
      userId: store.userId,
      storeName: store.storeName.trim(),
      description: store.description || "",
      address: store.address || "Jakarta",
      status: store.status || "PENDING",
      bankName: store.bankName || "BCA",
      bankAccount: store.bankAccount || "",
      logo: store.logo || store.avatarUrl || null,
      banner: store.banner || store.bannerUrl || null,
      avatarUrl: store.avatarUrl || store.logo || null,
      bannerUrl: store.bannerUrl || store.banner || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("Store")
      .insert(payload)
      .select()
      .single();

    if (error) {
      console.error("[Supabase DB] create store error:", error.message);
      return null;
    }
    return parseStoreMetadata(data);
  },
};

// -------------------------------------------------------------
// BRAND & CATEGORY REPOSITORIES (PURE SUPABASE)
// -------------------------------------------------------------
export const brandRepo = {
  async upsert(name: string, submittedById?: string): Promise<{ id: string; name: string }> {
    const trimmed = name.trim();
    const { data: existing } = await supabase
      .from("Brand")
      .select("id, name")
      .eq("name", trimmed)
      .limit(1);

    if (existing && existing.length > 0) {
      return existing[0];
    }

    const payload = {
      id: generateBrandId(trimmed),
      name: trimmed,
      status: "APPROVED",
      submittedById: submittedById || null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase.from("Brand").insert(payload).select("id, name").single();
    if (error) return { id: payload.id, name: trimmed };
    return data;
  },
};

export const categoryRepo = {
  async upsert(name: string): Promise<{ id: string; name: string }> {
    const formatted = name.trim().toUpperCase();
    const { data: existing } = await supabase
      .from("Category")
      .select("id, name")
      .eq("name", formatted)
      .limit(1);

    if (existing && existing.length > 0) {
      return existing[0];
    }

    const payload = {
      id: generateCategoryId(formatted),
      name: formatted,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase.from("Category").insert(payload).select("id, name").single();
    if (error) return { id: payload.id, name: formatted };
    return data;
  },
};
