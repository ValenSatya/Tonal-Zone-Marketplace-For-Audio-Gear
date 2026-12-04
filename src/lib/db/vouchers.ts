import { supabase } from "../supabase";
import { generateVoucherId } from "../id-generator";
import type { DbVoucher, VoucherDiscountType } from "./types";
import { getNodeFs } from "./helpers";

declare global {
  var __tonalzone_vouchers_cache: Map<string, DbVoucher> | undefined;
}

const globalVouchersCache: Map<string, DbVoucher> =
  globalThis.__tonalzone_vouchers_cache || new Map();
globalThis.__tonalzone_vouchers_cache = globalVouchersCache;

const INITIAL_VOUCHERS: DbVoucher[] = [
  {
    id: "vouch-tonal10",
    code: "TONAL10",
    title: "Diskon 10% Spesial Member",
    description: "Potongan harga 10% untuk semua koleksi In-Ear Monitor.",
    discountType: "PERCENTAGE",
    discountValue: 10,
    minSpend: 0,
    maxDiscount: 50,
    quota: 500,
    usedCount: 24,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "vouch-audiophile",
    code: "AUDIOPHILE",
    title: "Voucher Audiophile 15%",
    description: "Diskon 15% khusus pecinta audio resolusi tinggi dengan minimal belanja $50.",
    discountType: "PERCENTAGE",
    discountValue: 15,
    minSpend: 50,
    maxDiscount: 100,
    quota: 250,
    usedCount: 42,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "vouch-tonal50",
    code: "TONAL50",
    title: "Diskon 50% Flash Sale",
    description: "Promo potongan harga 50% kuota terbatas.",
    discountType: "PERCENTAGE",
    discountValue: 50,
    minSpend: 100,
    maxDiscount: 150,
    quota: 50,
    usedCount: 18,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "vouch-potongan50rb",
    code: "POTONGAN50RB",
    title: "Potongan Rp 50.000",
    description: "Potongan langsung Rp 50.000 (sekitar $3.12) untuk pesanan minimal $20.",
    discountType: "FIXED_AMOUNT",
    discountValue: 3.125,
    minSpend: 20,
    quota: 200,
    usedCount: 15,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
  {
    id: "vouch-demo1rp",
    code: "DEMO1RP",
    title: "Voucher Demo Rp 1",
    description: "Kode redeem simulasi transaksi pembayaran instan Rp 1.",
    discountType: "SPECIAL_RP1",
    discountValue: 1,
    minSpend: 0,
    quota: 99999,
    usedCount: 135,
    isActive: true,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  },
];

function loadPersistentVouchers(): DbVoucher[] {
  const node = getNodeFs();
  if (!node) {
    if (globalVouchersCache.size === 0) {
      INITIAL_VOUCHERS.forEach((v) => globalVouchersCache.set(v.id, v));
    }
    return Array.from(globalVouchersCache.values());
  }

  try {
    const vouchersFile = node.path.join(process.cwd(), "data", "vouchers.json");
    if (node.fs.existsSync(vouchersFile)) {
      const content = node.fs.readFileSync(vouchersFile, "utf-8");
      const list: DbVoucher[] = JSON.parse(content);
      if (Array.isArray(list) && list.length > 0) {
        globalVouchersCache.clear();
        list.forEach((v) => globalVouchersCache.set(v.id, v));
        return list;
      }
    }
  } catch (e) {
    console.warn("[Vouchers Storage] Failed to read vouchers.json:", e);
  }

  // Fallback to initial vouchers
  globalVouchersCache.clear();
  INITIAL_VOUCHERS.forEach((v) => globalVouchersCache.set(v.id, v));
  savePersistentVouchers(INITIAL_VOUCHERS);
  return INITIAL_VOUCHERS;
}

function savePersistentVouchers(list: DbVoucher[]) {
  const node = getNodeFs();
  if (!node) return;
  try {
    const vouchersFile = node.path.join(process.cwd(), "data", "vouchers.json");
    const dir = node.path.dirname(vouchersFile);
    if (!node.fs.existsSync(dir)) {
      node.fs.mkdirSync(dir, { recursive: true });
    }
    node.fs.writeFileSync(vouchersFile, JSON.stringify(list, null, 2), "utf-8");
  } catch (e) {
    console.warn("[Vouchers Storage] Failed to save vouchers.json:", e);
  }
}

export const voucherRepo = {
  async getAll(): Promise<DbVoucher[]> {
    const list = loadPersistentVouchers();
    return [...list].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async getById(id: string): Promise<DbVoucher | null> {
    loadPersistentVouchers();
    return globalVouchersCache.get(id) || null;
  },

  async getByCode(code: string): Promise<DbVoucher | null> {
    const list = loadPersistentVouchers();
    const clean = code.trim().toUpperCase();
    return list.find((v) => v.code.toUpperCase() === clean) || null;
  },

  async create(
    data: Omit<DbVoucher, "id" | "usedCount" | "createdAt" | "updatedAt">
  ): Promise<DbVoucher> {
    loadPersistentVouchers();
    const cleanCode = data.code.trim().toUpperCase();
    const existing = Array.from(globalVouchersCache.values()).find(
      (v) => v.code.toUpperCase() === cleanCode
    );
    if (existing) {
      throw new Error(`Kode voucher "${cleanCode}" sudah digunakan.`);
    }

    const now = new Date().toISOString();
    const newVoucher: DbVoucher = {
      id: generateVoucherId(cleanCode),
      ...data,
      code: cleanCode,
      usedCount: 0,
      createdAt: now,
      updatedAt: now,
    };

    globalVouchersCache.set(newVoucher.id, newVoucher);
    savePersistentVouchers(Array.from(globalVouchersCache.values()));

    try {
      supabase
        .from("Vouchers")
        .insert({
          id: newVoucher.id,
          code: newVoucher.code,
          title: newVoucher.title,
          description: newVoucher.description,
          discount_type: newVoucher.discountType,
          discount_value: newVoucher.discountValue,
          min_spend: newVoucher.minSpend,
          max_discount: newVoucher.maxDiscount,
          quota: newVoucher.quota,
          used_count: newVoucher.usedCount,
          start_date: newVoucher.startDate,
          expiry_date: newVoucher.expiryDate,
          is_active: newVoucher.isActive,
          created_at: now,
          updated_at: now,
        })
        .then(() => {});
    } catch {}

    return newVoucher;
  },

  async update(id: string, data: Partial<DbVoucher>): Promise<DbVoucher | null> {
    loadPersistentVouchers();
    const existing = globalVouchersCache.get(id);
    if (!existing) return null;

    if (data.code) {
      const cleanCode = data.code.trim().toUpperCase();
      const duplicate = Array.from(globalVouchersCache.values()).find(
        (v) => v.id !== id && v.code.toUpperCase() === cleanCode
      );
      if (duplicate) {
        throw new Error(`Kode voucher "${cleanCode}" sudah digunakan oleh voucher lain.`);
      }
      data.code = cleanCode;
    }

    const now = new Date().toISOString();
    const updated: DbVoucher = {
      ...existing,
      ...data,
      updatedAt: now,
    };

    globalVouchersCache.set(id, updated);
    savePersistentVouchers(Array.from(globalVouchersCache.values()));

    try {
      supabase
        .from("Vouchers")
        .update({
          code: updated.code,
          title: updated.title,
          description: updated.description,
          discount_type: updated.discountType,
          discount_value: updated.discountValue,
          min_spend: updated.minSpend,
          max_discount: updated.maxDiscount,
          quota: updated.quota,
          used_count: updated.usedCount,
          start_date: updated.startDate,
          expiry_date: updated.expiryDate,
          is_active: updated.isActive,
          updated_at: now,
        })
        .eq("id", id)
        .then(() => {});
    } catch {}

    return updated;
  },

  async delete(id: string): Promise<boolean> {
    loadPersistentVouchers();
    const deleted = globalVouchersCache.delete(id);
    if (deleted) {
      savePersistentVouchers(Array.from(globalVouchersCache.values()));
      try {
        supabase.from("Vouchers").delete().eq("id", id).then(() => {});
      } catch {}
    }
    return deleted;
  },

  async incrementUsage(code: string): Promise<boolean> {
    loadPersistentVouchers();
    const v = await this.getByCode(code);
    if (!v) return false;
    v.usedCount = (v.usedCount || 0) + 1;
    v.updatedAt = new Date().toISOString();
    globalVouchersCache.set(v.id, v);
    savePersistentVouchers(Array.from(globalVouchersCache.values()));
    return true;
  },

  async validate(
    code: string,
    currentSubtotalUSD: number
  ): Promise<{
    valid: boolean;
    message: string;
    discountUSD: number;
    discountType?: VoucherDiscountType;
    isDemoRp1?: boolean;
    voucher?: DbVoucher;
  }> {
    const cleanCode = code.trim().toUpperCase();
    if (!cleanCode) {
      return { valid: false, message: "Silakan masukkan kode voucher.", discountUSD: 0 };
    }

    // Special hardcoded aliases for demo 1 rupiah
    if (["RP1", "DEMO", "TONAL1RP"].includes(cleanCode)) {
      return {
        valid: true,
        message: "Voucher Demo Aktif: Total Pembayaran Menjadi Rp 1!",
        discountUSD: Math.max(0, currentSubtotalUSD - 0.0000625),
        discountType: "SPECIAL_RP1",
        isDemoRp1: true,
      };
    }

    const v = await this.getByCode(cleanCode);
    if (!v) {
      return { valid: false, message: "Kode voucher tidak ditemukan.", discountUSD: 0 };
    }

    if (!v.isActive) {
      return { valid: false, message: "Kode voucher sedang dinonaktifkan.", discountUSD: 0 };
    }

    if (v.expiryDate && new Date(v.expiryDate).getTime() < Date.now()) {
      return { valid: false, message: "Kode voucher telah kedaluwarsa.", discountUSD: 0 };
    }

    if (v.quota > 0 && v.usedCount >= v.quota) {
      return { valid: false, message: "Kuota pemakaian voucher telah habis.", discountUSD: 0 };
    }

    if (v.minSpend > 0 && currentSubtotalUSD < v.minSpend) {
      return {
        valid: false,
        message: `Minimal belanja untuk menggunakan kode ini adalah $${v.minSpend}.`,
        discountUSD: 0,
      };
    }

    if (v.discountType === "SPECIAL_RP1") {
      return {
        valid: true,
        message: "Voucher Demo Aktif: Total Pembayaran Menjadi Rp 1!",
        discountUSD: Math.max(0, currentSubtotalUSD - 0.0000625),
        discountType: "SPECIAL_RP1",
        isDemoRp1: true,
        voucher: v,
      };
    }

    if (v.discountType === "PERCENTAGE") {
      let rawDiscount = currentSubtotalUSD * (v.discountValue / 100);
      if (v.maxDiscount && rawDiscount > v.maxDiscount) {
        rawDiscount = v.maxDiscount;
      }
      return {
        valid: true,
        message: `Kode Promo Diterapkan: Diskon ${v.discountValue}%`,
        discountUSD: Math.round(rawDiscount * 100) / 100,
        discountType: "PERCENTAGE",
        voucher: v,
      };
    }

    if (v.discountType === "FIXED_AMOUNT") {
      const rawDiscount = Math.min(currentSubtotalUSD, v.discountValue);
      return {
        valid: true,
        message: `Kode Promo Diterapkan: Potongan $${v.discountValue.toFixed(2)}`,
        discountUSD: Math.round(rawDiscount * 100) / 100,
        discountType: "FIXED_AMOUNT",
        voucher: v,
      };
    }

    return { valid: false, message: "Tipe diskon tidak didukung.", discountUSD: 0 };
  },
};
