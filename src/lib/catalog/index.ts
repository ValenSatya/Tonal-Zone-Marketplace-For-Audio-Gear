/**
 * TonalZone Modular Product Catalog Layer (src/lib/catalog/).
 * Re-exports catalog types, specs maps, fallback data, helpers, and fetch/search services.
 */

export type { SellerOffer, CatalogProduct, AllowedBadge } from "./types";
export { PRODUCT_SPECS_MAP, KNOWN_CLEAN_NAMES, ID_ALIASES } from "./specs";
export { FALLBACK_CATALOG, PRODUCTS_DB } from "./fallback-data";
export {
  extractSpecsFromDescription,
  isValidImageUrl,
  parseImagesField,
  isAuthenticProduct,
  normalizeSearchKey,
  isMoondropBrand,
  matchesProductIdentity,
  cleanProductName,
  computeDynamicProductBadge,
  normalizeAllowedBadge,
  safeParseStock,
  recordProductReviewScore,
  getProductRatingScore,
  resolveOfflineImage,
  resolveOfflineImages,
  findFallbackMatch,
  enhanceProductWithSpecs,
} from "./helpers";
export {
  notifyCatalogUpdated,
  invalidateCatalogCache,
  normalizeProductModelKey,
  groupProductsByModel,
  getInstantCatalog,
  fetchProductsFromDb,
  mergeWithAdminAndCustomProducts,
  fetchProductByIdFromDb,
  searchCatalog,
} from "./service";
