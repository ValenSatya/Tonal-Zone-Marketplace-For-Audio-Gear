/**
 * Shared database entity interfaces and status union types for TonalZone.
 */

export interface DbUser {
  id: string;
  email: string;
  name?: string | null;
  avatar?: string | null;
  role: "BUYER" | "SELLER" | "ADMIN";
  location?: string | null;
  language?: string | null;
  tuningPreference?: string | null;
  passwordHash?: string | null;
  createdAt?: string;
  updatedAt?: string;
  store?: DbStore | null;
}

export interface DbUserAddress {
  id: string;
  label?: string;
  recipientName: string;
  phone: string;
  street: string;
  city: string;
  province?: string;
  postalCode: string;
  country?: string;
  isDefault: boolean;
}

export interface DbStore {
  id: string;
  userId: string;
  storeName: string;
  description?: string | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  address?: string | null;
  bankName?: string | null;
  bankAccount?: string | null;
  nik?: string | null;
  ktpUrl?: string | null;
  logo?: string | null;
  banner?: string | null;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
  createdAt?: string;
  updatedAt?: string;
  storeType?: "RETAIL_MERCHANT" | "OFFICIAL_BRAND";
  brandName?: string | null;
}

export interface DbProduct {
  id: string;
  storeId: string;
  brandId: string;
  categoryId: string;
  name: string;
  description?: string | null;
  price: number;
  stock: number;
  experienceLevel?: "BEGINNER" | "INTERMEDIATE" | "ENTHUSIAST" | "FLAGSHIP" | null;
  soundSignature?: "NEUTRAL" | "WARM" | "V_SHAPE" | "BRIGHT" | "BASSHEAD" | null;
  status: "PENDING" | "APPROVED" | "REJECTED" | "SUSPENDED";
  images?: string[] | null;
  createdAt?: string;
  updatedAt?: string;
}

export interface DbOrderItem {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  brand: string;
  category?: string;
  price: number;
  quantity: number;
  selectedVariant?: string;
  image?: string;
  itemTotal: number;
}

export type TrackingStatusCode =
  | "ORDER_CREATED"
  | "PAYMENT_CONFIRMED"
  | "PACKED"
  | "PICKED_UP"
  | "SORTING_HUB_ORIGIN"
  | "IN_TRANSIT"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED";

export interface DbTrackingCheckpoint {
  id: string;
  orderId: string;
  status: TrackingStatusCode;
  title: string;
  description: string;
  location: string;
  timestamp: string;
  timeFormatted: string;
  isCompleted: boolean;
}

export interface DbOrder {
  id: string;
  parentOrderId?: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  destinationAddress: string;
  destinationCity: string;
  destinationPostalCode: string;
  storeId: string;
  storeName: string;
  items: DbOrderItem[];
  itemsSubtotal: number;
  shippingFee: number;
  insuranceFee: number;
  totalAmount: number;
  platformFee?: number;
  platformCommissionRate?: number;
  platformCommissionFee?: number;
  netSellerPayout?: number;
  cancelReason?: string;
  cancelledBy?: "BUYER" | "SELLER";
  cancelledAt?: string;
  courierCode: string;
  serviceTier: string;
  waybillNumber?: string;
  paymentMethod: string;
  paymentStatus: "PENDING" | "PAID" | "FAILED" | "EXPIRED";
  escrowStatus: "PAYMENT_PENDING" | "HELD_IN_ESCROW" | "IN_TRANSIT" | "DELIVERED" | "FUNDS_RELEASED_TO_SELLER" | "DISPUTED" | "REFUNDED";
  midtransSnapToken?: string;
  midtransRedirectUrl?: string;
  disputeReason?: string;
  returnId?: string;
  returnStatus?: ReturnStatusCode;
  hasReviewed?: boolean;
  trackingHistory?: DbTrackingCheckpoint[];
  estimatedDeliveryDays?: number;
  isInsured?: boolean;
  deliveredAt?: string;
  inspectionExpiresAt?: string;
  autoSettled?: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ReturnStatusCode =
  | "REQUESTED"
  | "APPROVED_WAITING_SHIPMENT"
  | "IN_TRANSIT_TO_SELLER"
  | "RECEIVED_INSPECTING"
  | "REFUNDED"
  | "REPLACED"
  | "REJECTED"
  | "COMPLETED";

export interface DbReturnRequest {
  id: string;
  orderId: string;
  buyerId: string;
  buyerName: string;
  buyerEmail: string;
  buyerPhone?: string;
  storeId: string;
  storeName: string;
  productId: string;
  productName: string;
  productImage?: string;
  productPrice: number;
  quantity: number;
  selectedVariant?: string;
  reason: string;
  description: string;
  evidenceImages: string[];
  unboxingVideoUrl?: string;
  unboxingVideoType?: "upload" | "link";
  requestedSolution?: "REFUND" | "REPLACEMENT";
  resolutionType?: "REFUND" | "REPLACEMENT";
  replacementWaybillNumber?: string;
  replacementCourier?: string;
  shippingFeeBearer?: "SELLER" | "BUYER";
  returnShippingCost?: number;
  qcStage?: "STAGE_1_INITIAL_REVIEW" | "STAGE_2_ACOUSTIC_PHYSICAL_QC" | "COMPLETED";
  qcStatus?: "PENDING" | "PASSED" | "FAILED";
  qcNotes?: string;
  qcAcousticReport?: {
    channelBalancePassed: boolean;
    frequencyResponsePassed: boolean;
    shellIntegrityPassed: boolean;
    inspectorName?: string;
    inspectedAt?: string;
  };
  status: ReturnStatusCode;
  storeReturnAddress?: string;
  returnWaybillNumber?: string;
  returnCourier?: string;
  sellerRejectReason?: string;
  refundAmount: number;
  createdAt: string;
  updatedAt: string;
}

export interface DbNotification {
  id: string;
  recipientEmail: string;
  recipientRole?: "buyer" | "seller" | "admin";
  storeId?: string;
  type: "order" | "chat" | "system" | "promo";
  title: string;
  message: string;
  unread: boolean;
  actionLink: string;
  meta?: {
    orderId?: string;
    productName?: string;
    storeName?: string;
    image?: string;
  };
  createdAt: string;
}

export interface DbWithdrawal {
  id: string;
  storeId: string;
  amountUSD: number;
  amountIDR: number;
  bankName: string;
  bankAccount: string;
  accountHolder?: string;
  status: "COMPLETED" | "PROCESSING" | "REJECTED";
  createdAt: string;
}

export interface DbReviewReply {
  id: string;
  authorName: string;
  authorRole?: "seller" | "buyer" | "admin";
  authorAvatar?: string;
  replyToUser?: string;
  comment: string;
  createdAt: string;
}

export interface DbReview {
  id: string;
  orderId: string;
  productId: string;
  productName: string;
  productImage?: string | null;
  variant?: string | null;
  rating: number; // 1 to 5
  title?: string | null;
  comment: string;
  photos?: string[];
  tags?: string[];
  buyerName: string;
  buyerAvatar?: string | null;
  isAnonymous: boolean;
  storeId?: string | null;
  storeName?: string | null;
  createdAt: string;
  replies?: DbReviewReply[];
}

export interface DbChatConversation {
  id: string;
  buyerEmail: string;
  buyerName: string;
  storeId: string;
  storeName: string;
  storeType?: string;
  lastMessage: string;
  lastMessageAt: string;
  unreadBuyer: number;
  unreadSeller: number;
  createdAt: string;
  updatedAt: string;
}

export interface DbChatMessage {
  id: string;
  conversationId: string;
  senderRole: "buyer" | "seller";
  senderName: string;
  senderEmail?: string;
  text: string;
  createdAt: string;
  productCard?: {
    id: string;
    name: string;
    brand: string;
    price: number;
    image: string;
    soundSignature?: string;
    category?: string;
  };
  orderCard?: {
    orderNumber: string;
    productName: string;
    brand?: string;
    price: number;
    status: string;
    waybillNumber?: string;
    courierCode?: string;
    image?: string;
  };
}

export interface DbChatTemplate {
  id: string;
  title: string;
  content: string;
  shortcut?: string;
  category?: string;
}

export interface DbOperatingHoursSchedule {
  day: string; // "Senin" | "Selasa" | "Rabu" | "Kamis" | "Jumat" | "Sabtu" | "Minggu"
  isOpen: boolean;
  openTime: string; // "09:00"
  closeTime: string; // "18:00"
}

export interface DbStoreChatSettings {
  storeId: string;
  templates: DbChatTemplate[];
  operatingHours: {
    enabled: boolean;
    timezone: string;
    schedule: DbOperatingHoursSchedule[];
  };
  autoReplyOutOfHours: boolean;
  outOfHoursMessage: string;
  welcomeMessageEnabled: boolean;
  welcomeMessage: string;
  updatedAt: string;
}

export type VoucherDiscountType = "PERCENTAGE" | "FIXED_AMOUNT" | "SPECIAL_RP1";

export interface DbVoucher {
  id: string;
  code: string;
  title: string;
  description?: string;
  discountType: VoucherDiscountType;
  discountValue: number; // e.g. 10 for 10%, or fixed USD value, or 1 for Rp1
  minSpend: number; // in USD (0 = no min)
  maxDiscount?: number; // in USD cap
  quota: number; // max usage
  usedCount: number;
  startDate?: string;
  expiryDate?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}
