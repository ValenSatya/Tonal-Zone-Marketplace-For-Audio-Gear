/**
 * Shared catalog product, seller offer, and badge types for TonalZone.
 */

export interface SellerOffer {
  id: string;
  productId: string;
  storeId: string;
  storeName: string;
  storeCity?: string;
  storeLogo?: string;
  sellerType: "OFFICIAL" | "AUTHORIZED";
  badgeLabel: "OFFICIAL STORE" | "VERIFIED RETAILER";
  condition?: string;
  price: number;
  originalPrice?: number;
  discountPercent?: number;
  stock: number;
  inStock: boolean;
  highlightTag?: string;
}

export interface CatalogProduct {
  id: string;
  name: string;
  price: number;
  stock: number;
  experienceLevel: "BEGINNER" | "INTERMEDIATE" | "ENTHUSIAST" | "FLAGSHIP";
  soundSignature: "NEUTRAL" | "WARM" | "V_SHAPE" | "BRIGHT" | "BASSHEAD";
  category: string;
  brand: string;
  storeId?: string;
  storeName: string;
  storeCity: string;
  storeLogo?: string;
  storeAvatar?: string;
  storeBanner?: string;
  description: string;
  images: string[];
  image: string;
  rating: number;
  reviews: number;
  badge?: string;
  inStock: boolean;
  preOrder: boolean;
  driverType?: string;
  material?: string;
  tuning?: string;
  impedance?: string;
  sensitivity?: string;
  frequencyResponse?: string;
  cableTermination?: string;
  squiglinkUrl?: string;
  variants?: any;
  colors?: any;
  warrantyMonths?: number;
  condition?: string;
  sellerOffers?: SellerOffer[];
  totalSellers?: number;
  siblingProductIds?: string[];
  minPrice?: number;
  maxPrice?: number;
}

export type AllowedBadge = "New Arrival" | "Best Seller" | "Top Rated" | "Hype Audiophile" | string;
