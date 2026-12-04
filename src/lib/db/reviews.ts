import { supabase } from "../supabase";
import { generateReviewId, generateReviewReplyId } from "../id-generator";
import type { DbReview, DbReviewReply } from "./types";

const initialSeedReviews: Omit<DbReview, "replies">[] = [
  {
    id: "rev-waner-01",
    orderId: "ORD-98210",
    productId: "prod-waner-sg2",
    productName: "Tangzu Wan'er S.G II",
    productImage: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800",
    variant: "White / 3,5mm",
    rating: 5,
    title: "Vokal super manis & fitting sangat nyaman",
    comment: "Tuning vokalnya beneran manis banget di kuping! Treble-nya smooth tanpa harshness, fitting juga sangat nyaman buat sesi mendengarkan lama. Packaging rapi dan pengiriman super cepat.",
    photos: [
      "https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=600",
      "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600",
    ],
    tags: ["Audiophile Grade", "Clear Vocal"],
    buyerName: "Dimas Anggara",
    buyerAvatar: "https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=200",
    isAnonymous: false,
    storeId: "store-tangzu-official",
    storeName: "TANGZU OFFICIAL SHOP",
    createdAt: "2026-09-10T14:30:00.000Z",
  },
  {
    id: "rev-waner-02",
    orderId: "ORD-98244",
    productId: "prod-waner-sg2",
    productName: "Tangzu Wan'er S.G II",
    productImage: "https://images.unsplash.com/photo-1546435770-a3e426bf472b?w=800",
    variant: "Black / 3,5mm",
    rating: 5,
    comment: "Karakter warm-neutral dengan bass yang punchy dan artikulasi instrumen yang detail. Worth every penny untuk IEM harga segini!",
    tags: ["Punchy Bass", "Great Soundstage"],
    buyerName: "Rizky Pratama",
    isAnonymous: false,
    storeId: "store-tangzu-official",
    storeName: "TANGZU OFFICIAL SHOP",
    createdAt: "2026-09-11T09:15:00.000Z",
  },
];

const initialSeedReplies: Omit<DbReviewReply & { reviewId: string }, never>[] = [
  {
    id: "rep-waner-01-1",
    reviewId: "rev-waner-01",
    authorName: "TANGZU OFFICIAL SHOP",
    authorRole: "seller",
    authorAvatar: "https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=200",
    replyToUser: "Dimas Anggara",
    comment: "Terima kasih banyak atas ulasan positif dan kepercayaannya kak Dimas! Senang sekali Wan'er S.G II cocok dengan tuning preferensi kakak. Selamat menikmati musik!",
    createdAt: "2026-09-10T16:00:00.000Z",
  },
];

// Auto-seed: insert seed data if Supabase table is empty (runs once)
async function seedReviewsIfEmpty() {
  try {
    const { count } = await supabase.from("Review").select("id", { count: "exact", head: true });
    if (count !== null && count > 0) return; // already has data

    // Insert seed reviews
    for (const rev of initialSeedReviews) {
      await supabase.from("Review").upsert({
        id: rev.id,
        orderId: rev.orderId,
        productId: rev.productId,
        productName: rev.productName,
        productImage: rev.productImage || null,
        variant: rev.variant || null,
        rating: rev.rating,
        title: rev.title || null,
        comment: rev.comment,
        photos: rev.photos || [],
        tags: rev.tags || [],
        buyerName: rev.buyerName,
        buyerAvatar: rev.buyerAvatar || null,
        isAnonymous: rev.isAnonymous,
        storeId: rev.storeId || null,
        storeName: rev.storeName || null,
        createdAt: rev.createdAt,
      });
    }

    // Insert seed replies
    for (const rep of initialSeedReplies) {
      await supabase.from("ReviewReply").upsert({
        id: rep.id,
        reviewId: rep.reviewId,
        authorName: rep.authorName,
        authorRole: rep.authorRole || "seller",
        authorAvatar: rep.authorAvatar || null,
        replyToUser: rep.replyToUser || null,
        comment: rep.comment,
        createdAt: rep.createdAt,
      });
    }

    console.log("[ReviewRepo] Seed data inserted into Supabase.");
  } catch (e) {
    console.error("[ReviewRepo] Seed error:", e);
  }
}

// Fire seed check once on module load (non-blocking)
seedReviewsIfEmpty();

// Helper: attach replies to a list of reviews
async function attachReplies(reviews: Omit<DbReview, "replies">[]): Promise<DbReview[]> {
  if (reviews.length === 0) return [];
  const ids = reviews.map((r) => r.id);
  const { data: replies } = await supabase
    .from("ReviewReply")
    .select("*")
    .in("reviewId", ids)
    .order("createdAt", { ascending: true });

  const replyMap = new Map<string, DbReviewReply[]>();
  (replies || []).forEach((rep: any) => {
    const arr = replyMap.get(rep.reviewId) || [];
    arr.push({
      id: rep.id,
      authorName: rep.authorName,
      authorRole: rep.authorRole,
      authorAvatar: rep.authorAvatar,
      replyToUser: rep.replyToUser,
      comment: rep.comment,
      createdAt: rep.createdAt,
    });
    replyMap.set(rep.reviewId, arr);
  });

  return reviews.map((r) => ({ ...r, replies: replyMap.get(r.id) || [] }));
}

export const reviewRepo = {
  async getAll(): Promise<DbReview[]> {
    const { data, error } = await supabase
      .from("Review")
      .select("*")
      .order("createdAt", { ascending: false });

    if (error) {
      console.error("[ReviewRepo] getAll error:", error.message);
      return [];
    }
    return attachReplies(data || []);
  },

  async findByProductId(productId: string): Promise<DbReview[]> {
    const cleanId = productId.trim().toLowerCase();
    // Use ilike for flexible matching
    const { data, error } = await supabase
      .from("Review")
      .select("*")
      .or(`productId.ilike.%${cleanId}%`)
      .order("createdAt", { ascending: false });

    if (error) {
      console.error("[ReviewRepo] findByProductId error:", error.message);
      return [];
    }
    return attachReplies(data || []);
  },

  async findByOrderId(orderId: string): Promise<DbReview[]> {
    const { data, error } = await supabase
      .from("Review")
      .select("*")
      .eq("orderId", orderId.trim())
      .order("createdAt", { ascending: false });

    if (error) {
      console.error("[ReviewRepo] findByOrderId error:", error.message);
      return [];
    }
    return attachReplies(data || []);
  },

  async create(review: Omit<DbReview, "id" | "createdAt">): Promise<DbReview> {
    const id = generateReviewId();
    const now = new Date().toISOString();

    const payload = {
      id,
      orderId: review.orderId,
      productId: review.productId,
      productName: review.productName,
      productImage: review.productImage || null,
      variant: review.variant || null,
      rating: review.rating,
      title: review.title || null,
      comment: review.comment,
      photos: review.photos || [],
      tags: review.tags || [],
      buyerName: review.buyerName,
      buyerAvatar: review.buyerAvatar || null,
      isAnonymous: review.isAnonymous,
      storeId: review.storeId || null,
      storeName: review.storeName || null,
      createdAt: now,
    };

    const { data, error } = await supabase.from("Review").insert(payload).select().single();
    if (error) {
      console.error("[ReviewRepo] create error:", error.message);
      // Fallback: return constructed object
      return { ...payload, replies: [] };
    }
    return { ...data, replies: [] };
  },

  async addReply(
    reviewId: string,
    reply: Omit<DbReviewReply, "id" | "createdAt">
  ): Promise<DbReviewReply | null> {
    // Verify review exists
    const { data: rev } = await supabase.from("Review").select("id").eq("id", reviewId).maybeSingle();
    if (!rev) return null;

    const newReply = {
      id: generateReviewReplyId(),
      reviewId,
      authorName: reply.authorName,
      authorRole: reply.authorRole || "seller",
      authorAvatar: reply.authorAvatar || null,
      replyToUser: reply.replyToUser || null,
      comment: reply.comment,
      createdAt: new Date().toISOString(),
    };

    const { data, error } = await supabase.from("ReviewReply").insert(newReply).select().single();
    if (error) {
      console.error("[ReviewRepo] addReply error:", error.message);
      return null;
    }
    return {
      id: data.id,
      authorName: data.authorName,
      authorRole: data.authorRole,
      authorAvatar: data.authorAvatar,
      replyToUser: data.replyToUser,
      comment: data.comment,
      createdAt: data.createdAt,
    };
  },
};
