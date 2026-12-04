import { supabase } from "../supabase";
import { generateProductId } from "../id-generator";
import type { DbProduct } from "./types";
import { globalProductStockCache } from "./helpers";

export const productRepo = {
  async create(product: {
    id?: string;
    name: string;
    storeId: string;
    brandId: string;
    categoryId: string;
    description?: string;
    price: number;
    stock: number;
    experienceLevel?: any;
    soundSignature?: any;
    images?: string[];
  }): Promise<DbProduct | null> {
    const payload = {
      id: product.id || generateProductId(product.name),
      name: product.name,
      storeId: product.storeId,
      brandId: product.brandId,
      categoryId: product.categoryId,
      description: product.description || "",
      price: product.price,
      stock: product.stock,
      experienceLevel: product.experienceLevel || "INTERMEDIATE",
      soundSignature: product.soundSignature || "NEUTRAL",
      status: "APPROVED",
      images: product.images || ["/model-iem-untuk-hero.webp"],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase.from("Product").insert(payload).select().single();
    if (error) {
      console.error("[Supabase DB] create product error:", error.message);
      return null;
    }
    return data;
  },

  async upsert(product: {
    id: string;
    name: string;
    storeId: string;
    brandId: string;
    categoryId: string;
    description?: string;
    price: number;
    stock: number;
    experienceLevel?: any;
    soundSignature?: any;
    images?: string[];
  }): Promise<DbProduct | null> {
    const payload = {
      id: product.id,
      name: product.name,
      storeId: product.storeId,
      brandId: product.brandId,
      categoryId: product.categoryId,
      description: product.description || "",
      price: product.price,
      stock: product.stock,
      experienceLevel: product.experienceLevel || "INTERMEDIATE",
      soundSignature: product.soundSignature || "NEUTRAL",
      status: "APPROVED",
      images: product.images || ["/model-iem-untuk-hero.webp"],
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("Product")
      .upsert(payload, { onConflict: "id" })
      .select()
      .single();

    if (error) {
      console.error("[Supabase DB] upsert product error:", error.message);
      return null;
    }
    return data;
  },

  async findById(id: string): Promise<any | null> {
    const { data, error } = await supabase
      .from("Product")
      .select(`
        *,
        brand:Brand(id, name),
        category:Category(id, name),
        store:Store(id, storeName, address)
      `)
      .eq("id", id)
      .maybeSingle();

    if (error || !data) return null;
    return data;
  },

  async findByStoreId(storeId?: string | null): Promise<any[]> {
    if (!storeId) return [];

    let cleanStoreId = storeId;
    if (storeId === "store-bass-audio" || (storeId.toLowerCase().includes("bass") && !storeId.includes("-"))) {
      const { data: bStore } = await supabase.from("Store").select("id").ilike("storeName", "%bass audio%").maybeSingle();
      if (bStore?.id) cleanStoreId = bStore.id;
    } else if (storeId === "store-csi-zone" || (storeId.toLowerCase().includes("csi") && !storeId.includes("-"))) {
      const { data: cStore } = await supabase.from("Store").select("id").ilike("storeName", "%csi zone%").maybeSingle();
      if (cStore?.id) cleanStoreId = cStore.id;
    }

    const { data, error } = await supabase
      .from("Product")
      .select(`
        *,
        brand:Brand(id, name),
        category:Category(id, name),
        store:Store(id, storeName, address)
      `)
      .eq("storeId", cleanStoreId)
      .order("createdAt", { ascending: false });

    if (error || !data) {
      console.error("[Supabase DB] findByStoreId error:", error?.message);
      return [];
    }
    return data;
  },

  async update(id: string, updates: Partial<DbProduct>): Promise<any | null> {
    const payload = {
      ...updates,
      updatedAt: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("Product")
      .update(payload)
      .eq("id", id)
      .select(`
        *,
        brand:Brand(id, name),
        category:Category(id, name),
        store:Store(id, storeName, address)
      `)
      .single();

    if (error) {
      console.error("[Supabase DB] update product error:", error.message);
      return null;
    }
    return data;
  },

  async delete(id: string): Promise<boolean> {
    const { error } = await supabase
      .from("Product")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("[Supabase DB] delete product error:", error.message);
      return false;
    }
    return true;
  },

  async deleteMany() {
    await supabase.from("OrderItem").delete().neq("id", "0");
    await supabase.from("Product").delete().neq("id", "0");
  },

  async getStock(productId: string): Promise<number> {
    const cleanId = (productId || "").trim().toLowerCase();
    if (globalProductStockCache.has(cleanId)) {
      return globalProductStockCache.get(cleanId)!;
    }
    try {
      const { data } = await supabase.from("Product").select("stock").eq("id", cleanId).maybeSingle();
      if (data && data.stock !== undefined && data.stock !== null) {
        const val = Number(data.stock);
        globalProductStockCache.set(cleanId, val);
        return val;
      }
    } catch {}
    return 10;
  },

  async deductStock(productId: string, quantity: number): Promise<{ success: boolean; remainingStock: number; error?: string }> {
    const cleanId = (productId || "").trim().toLowerCase();
    const current = await this.getStock(cleanId);
    if (current < quantity) {
      return {
        success: false,
        remainingStock: current,
        error: `Stok produk tidak mencukupi. Tersedia: ${current} unit, diminta: ${quantity} unit.`,
      };
    }
    const remaining = current - quantity;
    globalProductStockCache.set(cleanId, remaining);

    try {
      await supabase.from("Product").update({ stock: remaining }).eq("id", cleanId);
    } catch {}

    return { success: true, remainingStock: remaining };
  },

  async restoreStock(productId: string, quantity: number): Promise<{ success: boolean; remainingStock: number }> {
    const cleanId = (productId || "").trim().toLowerCase();
    const current = await this.getStock(cleanId);
    const newStock = current + quantity;
    globalProductStockCache.set(cleanId, newStock);

    try {
      await supabase.from("Product").update({ stock: newStock }).eq("id", cleanId);
    } catch {}

    return { success: true, remainingStock: newStock };
  },

  async updateStock(productId: string, newStock: number): Promise<boolean> {
    const cleanId = (productId || "").trim().toLowerCase();
    const stockVal = Math.max(0, newStock);
    globalProductStockCache.set(cleanId, stockVal);

    try {
      await supabase.from("Product").update({ stock: stockVal }).eq("id", cleanId);
    } catch {}

    return true;
  },
};
