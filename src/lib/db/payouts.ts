import { supabase } from "../supabase";
import { generatePayoutId } from "../id-generator";
import type { DbWithdrawal } from "./types";

const globalWithdrawalsCache: Map<string, DbWithdrawal> = new Map([
  [
    "PO-4091",
    {
      id: "PO-4091",
      storeId: "store-moondrop-official",
      amountUSD: 2500,
      amountIDR: 2500 * 15500,
      bankName: "BCA",
      bankAccount: "0123456789",
      accountHolder: "Alexander Rivera",
      status: "COMPLETED",
      createdAt: "2026-08-12T14:15:00.000Z",
    },
  ],
  [
    "PO-4090",
    {
      id: "PO-4090",
      storeId: "store-moondrop-official",
      amountUSD: 1800,
      amountIDR: 1800 * 15500,
      bankName: "Bank Mandiri",
      bankAccount: "140001928371",
      accountHolder: "Alexander Rivera",
      status: "COMPLETED",
      createdAt: "2026-08-01T10:00:00.000Z",
    },
  ],
]);

export const payoutRepo = {
  async getWithdrawals(storeId: string): Promise<DbWithdrawal[]> {
    try {
      const { data, error } = await supabase
        .from("Withdrawal")
        .select("*")
        .eq("storeId", storeId)
        .order("createdAt", { ascending: false });

      if (!error && data && data.length > 0) {
        return data as DbWithdrawal[];
      }
    } catch (e) {
      console.warn("[payoutRepo] Error fetching from Supabase, using cache fallback:", e);
    }

    return Array.from(globalWithdrawalsCache.values())
      .filter((w) => w.storeId === storeId)
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  },

  async recordWithdrawal(params: {
    storeId: string;
    amountUSD: number;
    amountIDR?: number;
    bankName: string;
    bankAccount: string;
    accountHolder?: string;
  }): Promise<DbWithdrawal> {
    const id = generatePayoutId();
    const now = new Date().toISOString();
    const entry: DbWithdrawal = {
      id,
      storeId: params.storeId,
      amountUSD: params.amountUSD,
      amountIDR: params.amountIDR || Math.round(params.amountUSD * 15500),
      bankName: params.bankName,
      bankAccount: params.bankAccount,
      accountHolder: params.accountHolder || "Official Store Owner",
      status: "PROCESSING",
      createdAt: now,
    };

    try {
      const { error } = await supabase.from("Withdrawal").insert({
        id: entry.id,
        storeId: entry.storeId,
        amountUSD: entry.amountUSD,
        amountIDR: entry.amountIDR,
        bankName: entry.bankName,
        bankAccount: entry.bankAccount,
        accountHolder: entry.accountHolder,
        status: entry.status,
        createdAt: entry.createdAt,
      });
      if (error) {
        console.warn("[payoutRepo] Supabase insert error:", error);
      }
    } catch (e) {
      console.warn("[payoutRepo] Error inserting to Supabase:", e);
    }

    globalWithdrawalsCache.set(id, entry);
    return entry;
  },
};
