import { generateConversationId, generateMessageId } from "../id-generator";
import type {
  DbChatConversation,
  DbChatMessage,
  DbChatTemplate,
  DbOperatingHoursSchedule,
  DbStoreChatSettings,
} from "./types";

const globalForChat = globalThis as unknown as {
  tonalConversationsCache?: Map<string, DbChatConversation>;
  tonalChatMessagesCache?: Map<string, DbChatMessage[]>;
  tonalChatSettingsCache?: Map<string, DbStoreChatSettings>;
};

if (!globalForChat.tonalConversationsCache) {
  globalForChat.tonalConversationsCache = new Map();
}
if (!globalForChat.tonalChatMessagesCache) {
  globalForChat.tonalChatMessagesCache = new Map();
}
if (!globalForChat.tonalChatSettingsCache) {
  globalForChat.tonalChatSettingsCache = new Map();
}

const globalConversationsCache: Map<string, DbChatConversation> = globalForChat.tonalConversationsCache;
const globalChatMessagesCache: Map<string, DbChatMessage[]> = globalForChat.tonalChatMessagesCache;

export const chatRepo = {
  async getConversations(buyerEmail?: string, storeId?: string, storeName?: string): Promise<DbChatConversation[]> {
    const all = Array.from(globalConversationsCache.values()).sort(
      (a, b) => new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime()
    );
    if (buyerEmail) {
      const cleanEmail = buyerEmail.trim().toLowerCase();
      return all.filter((c) => c.buyerEmail.toLowerCase() === cleanEmail);
    }
    if (storeId || storeName) {
      const cleanStoreId = storeId ? storeId.trim().toLowerCase() : "";
      const cleanStoreName = storeName ? storeName.trim().toLowerCase() : "";
      return all.filter((c) => {
        const matchId = cleanStoreId && (c.storeId.toLowerCase() === cleanStoreId || c.storeId.toLowerCase().includes(cleanStoreId));
        const matchName = cleanStoreName && (c.storeName.toLowerCase() === cleanStoreName || c.storeName.toLowerCase().includes(cleanStoreName));
        return matchId || matchName;
      });
    }
    return all;
  },

  async getConversationById(id: string): Promise<DbChatConversation | null> {
    const trimmed = id.trim();
    return globalConversationsCache.get(trimmed) || null;
  },

  async findOrCreateConversation(params: {
    buyerEmail: string;
    buyerName: string;
    storeId: string;
    storeName: string;
    storeType?: string;
  }): Promise<DbChatConversation> {
    const cleanEmail = params.buyerEmail.trim().toLowerCase();
    const cleanStoreId = params.storeId.trim().toLowerCase();
    const cleanStoreName = params.storeName.trim().toLowerCase();

    // Check existing conversation
    for (const conv of globalConversationsCache.values()) {
      if (
        conv.buyerEmail.toLowerCase() === cleanEmail &&
        (conv.storeId.toLowerCase() === cleanStoreId || conv.storeName.toLowerCase() === cleanStoreName)
      ) {
        return conv;
      }
    }

    // Create new conversation
    const id = generateConversationId();
    const now = new Date().toISOString();
    const newConv: DbChatConversation = {
      id,
      buyerEmail: params.buyerEmail.trim(),
      buyerName: params.buyerName.trim(),
      storeId: params.storeId.trim(),
      storeName: params.storeName.trim(),
      storeType:
        params.storeType ||
        (params.storeName.toLowerCase().includes("official") ? "Official Store" : "Authorized Dealer"),
      lastMessage: "",
      lastMessageAt: now,
      unreadBuyer: 0,
      unreadSeller: 0,
      createdAt: now,
      updatedAt: now,
    };

    globalConversationsCache.set(id, newConv);
    globalChatMessagesCache.set(id, []);
    return newConv;
  },

  async getMessages(conversationId: string): Promise<DbChatMessage[]> {
    const trimmed = conversationId.trim();
    const msgs = globalChatMessagesCache.get(trimmed) || [];
    return [...msgs].sort(
      (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
    );
  },

  async sendMessage(params: {
    conversationId: string;
    senderRole: "buyer" | "seller";
    senderName: string;
    senderEmail?: string;
    text: string;
    productCard?: any;
    orderCard?: any;
  }): Promise<DbChatMessage> {
    const conversation = await this.getConversationById(params.conversationId);
    const now = new Date().toISOString();
    const id = generateMessageId();

    const newMsg: DbChatMessage = {
      id,
      conversationId: params.conversationId,
      senderRole: params.senderRole,
      senderName: params.senderName,
      senderEmail: params.senderEmail,
      text: params.text,
      createdAt: now,
      productCard: params.productCard,
      orderCard: params.orderCard,
    };

    const msgs = globalChatMessagesCache.get(params.conversationId) || [];
    msgs.push(newMsg);
    globalChatMessagesCache.set(params.conversationId, msgs);

    if (conversation) {
      conversation.lastMessage =
        params.text.trim() ||
        (params.productCard ? `Menanyakan: ${params.productCard.name}` : "") ||
        (params.orderCard ? `Pesanan #${params.orderCard.orderNumber}` : "Lampiran");
      conversation.lastMessageAt = now;
      conversation.updatedAt = now;
      if (params.senderRole === "buyer") {
        conversation.unreadSeller += 1;
      } else {
        conversation.unreadBuyer += 1;
      }
      globalConversationsCache.set(conversation.id, conversation);
    }

    return newMsg;
  },

  async markAsRead(conversationId: string, role: "buyer" | "seller"): Promise<void> {
    const conv = await this.getConversationById(conversationId);
    if (conv) {
      if (role === "buyer") {
        conv.unreadBuyer = 0;
      } else {
        conv.unreadSeller = 0;
      }
      globalConversationsCache.set(conv.id, conv);
    }
  },
};

const DEFAULT_TEMPLATES: DbChatTemplate[] = [
  {
    id: "tpl-1",
    title: "Konfirmasi Stok & Ketersediaan",
    content: "Halo kak! Unit IEM ini ready stock 100% original BNIB bergaransi resmi distributor. Siap langsung kami proses dan kirim hari ini.",
    shortcut: "/ready",
    category: "Stok",
  },
  {
    id: "tpl-2",
    title: "Garansi & Keaslian Unit",
    content: "Tentu kak! Seluruh unit bergaransi distributor resmi 1 tahun. Serial number terdaftar resmi dan kami siap bantu klaim garansi jika ada kendala akustik atau channel imbalance.",
    shortcut: "/garansi",
    category: "Garansi",
  },
  {
    id: "tpl-3",
    title: "Jadwal & Batas Kirim",
    content: "Pesanan yang terverifikasi sebelum pukul 16:00 WIB langsung kami serahkan ke kurir di hari yang sama dengan perlindungan packing bubble wrap tebal.",
    shortcut: "/kirim",
    category: "Pengiriman",
  },
  {
    id: "tpl-4",
    title: "Karakter & Tuning Suara",
    content: "Karakter suara unit ini mengacu pada target neutral-balanced dengan vokal yang jernih, detail treble halus, serta respons bass yang padat dan terkontrol rapi.",
    shortcut: "/tuning",
    category: "Akustik",
  },
  {
    id: "tpl-5",
    title: "Kelengkapan Dalam Boks",
    content: "Paket penjualan lengkap meliputi 1 pasang housing IEM, kabel bawaan silver-plated, 3 pasang eartips silikon berbagai ukuran, pouch penyimpanan, dan buku panduan/garansi.",
    shortcut: "/kelengkapan",
    category: "Produk",
  },
];

const DEFAULT_SCHEDULE: DbOperatingHoursSchedule[] = [
  { day: "Senin", isOpen: true, openTime: "09:00", closeTime: "18:00" },
  { day: "Selasa", isOpen: true, openTime: "09:00", closeTime: "18:00" },
  { day: "Rabu", isOpen: true, openTime: "09:00", closeTime: "18:00" },
  { day: "Kamis", isOpen: true, openTime: "09:00", closeTime: "18:00" },
  { day: "Jumat", isOpen: true, openTime: "09:00", closeTime: "18:00" },
  { day: "Sabtu", isOpen: true, openTime: "09:00", closeTime: "15:00" },
  { day: "Minggu", isOpen: false, openTime: "09:00", closeTime: "15:00" },
];

const globalChatSettingsCache: Map<string, DbStoreChatSettings> = globalForChat.tonalChatSettingsCache!;

export const chatSettingsRepo = {
  async getSettings(storeId: string): Promise<DbStoreChatSettings> {
    const cleanId = (storeId || "default-store").trim().toLowerCase();
    const existing = globalChatSettingsCache.get(cleanId);
    if (existing) return existing;

    const initial: DbStoreChatSettings = {
      storeId: cleanId,
      templates: [...DEFAULT_TEMPLATES],
      operatingHours: {
        enabled: true,
        timezone: "WIB",
        schedule: [...DEFAULT_SCHEDULE],
      },
      autoReplyOutOfHours: true,
      outOfHoursMessage:
        "Halo kak! Terima kasih sudah menghubungi kami. Saat ini toko sedang berada di luar jam operasional (Senin-Jumat 09.00-18.00 WIB, Sabtu 09.00-15.00 WIB). Pesan Anda telah kami terima dan akan dibalas secepatnya saat jam operasional kembali aktif.",
      welcomeMessageEnabled: false,
      welcomeMessage:
        "Halo! Selamat datang di toko kami di TonalZone. Ada yang bisa kami bantu mengenai IEM, kabel, atau DAC pilihan kakak?",
      updatedAt: new Date().toISOString(),
    };

    globalChatSettingsCache.set(cleanId, initial);
    return initial;
  },

  async updateSettings(
    storeId: string,
    updates: Partial<DbStoreChatSettings>
  ): Promise<DbStoreChatSettings> {
    const current = await this.getSettings(storeId);
    const updated: DbStoreChatSettings = {
      ...current,
      ...updates,
      storeId: current.storeId,
      updatedAt: new Date().toISOString(),
    };

    globalChatSettingsCache.set(current.storeId, updated);
    return updated;
  },

  async isStoreOpen(storeId: string): Promise<{ isOpen: boolean; scheduleText: string; reason?: string }> {
    const settings = await this.getSettings(storeId);
    if (!settings.operatingHours.enabled) {
      return { isOpen: true, scheduleText: "Buka 24 Jam (Operasional Fleksibel)" };
    }

    // Get current Jakarta time (WIB, UTC+7)
    const now = new Date();
    const jakartaTimeStr = now.toLocaleString("en-US", { timeZone: "Asia/Jakarta" });
    const jakartaDate = new Date(jakartaTimeStr);

    const dayIndex = jakartaDate.getDay(); // 0 = Sunday, 1 = Monday, ...
    const dayNames = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
    const todayName = dayNames[dayIndex];

    const todaySched = settings.operatingHours.schedule.find(
      (s) => s.day.toLowerCase() === todayName.toLowerCase()
    );

    if (!todaySched || !todaySched.isOpen) {
      return {
        isOpen: false,
        scheduleText: `${todayName}: Tutup / Libur`,
        reason: `Toko tutup pada hari ${todayName}`,
      };
    }

    const currentMinutes = jakartaDate.getHours() * 60 + jakartaDate.getMinutes();

    const [openH, openM] = todaySched.openTime.split(":").map(Number);
    const [closeH, closeM] = todaySched.closeTime.split(":").map(Number);
    const openMinutes = (openH || 0) * 60 + (openM || 0);
    const closeMinutes = (closeH || 0) * 60 + (closeM || 0);

    const isOpenNow = currentMinutes >= openMinutes && currentMinutes <= closeMinutes;

    return {
      isOpen: isOpenNow,
      scheduleText: `${todayName} ${todaySched.openTime} - ${todaySched.closeTime} WIB`,
      reason: isOpenNow ? undefined : `Di luar jam kerja (${todaySched.openTime} - ${todaySched.closeTime} WIB)`,
    };
  },
};
