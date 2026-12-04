/**
 * TonalZone Modular Database Access Layer (src/lib/db/).
 * Re-exports all domain repositories, shared types, and helpers.
 */
export { supabase } from "../supabase";

export type {
  DbUser,
  DbUserAddress,
  DbStore,
  DbProduct,
  DbOrderItem,
  TrackingStatusCode,
  DbTrackingCheckpoint,
  DbOrder,
  ReturnStatusCode,
  DbReturnRequest,
  DbNotification,
  DbWithdrawal,
  DbReviewReply,
  DbReview,
  DbChatConversation,
  DbChatMessage,
  DbChatTemplate,
  DbOperatingHoursSchedule,
  DbStoreChatSettings,
  VoucherDiscountType,
  DbVoucher,
} from "./types";

export {
  extractBrandFromStoreName,
  parseStoreMetadata,
  globalUserAddressCache,
  parseUserAddresses,
  globalProductStockCache,
} from "./helpers";

export { userRepo } from "./users";
export { storeRepo, brandRepo, categoryRepo } from "./stores";
export { productRepo } from "./products";
export { notificationRepo } from "./notifications";
export { orderRepo } from "./orders";
export { returnRepo } from "./returns";
export { payoutRepo } from "./payouts";
export { reviewRepo } from "./reviews";
export { chatRepo, chatSettingsRepo } from "./chat";
export { voucherRepo } from "./vouchers";
