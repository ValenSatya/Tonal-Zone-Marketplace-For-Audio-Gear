/**
 * TonalZone Centralized ID Generator
 * Standardized, clean, K-sortable, and human-readable ID formats.
 * Eliminates ad-hoc Date.now() + Math.random() strings across the codebase.
 */

// Format timestamp as compact YYYYMMDD
export function getCompactDateStr(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

// Generate a random alphanumeric string with specified length
export function randomSuffix(length: number = 6): string {
  const chars = "0123456789abcdefghijklmnopqrstuvwxyz";
  let result = "";
  for (let i = 0; i < length; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}

// Clean slug generator for brand/category/product names
export function slugify(text: string): string {
  return (text || "")
    .toLowerCase()
    .trim()
    .replace(/[^\w\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Standard ID Generators
 */

// Product: prod-[slug] or prod-[date]-[random]
export function generateProductId(slugOrName?: string): string {
  if (slugOrName) {
    const slug = slugify(slugOrName);
    if (slug) return `prod-${slug}`;
  }
  return `prod-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Order: ORD-[YYYYMMDD]-[4-digit random]
export function generateOrderId(date: Date = new Date()): string {
  const dateStr = getCompactDateStr(date);
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `ORD-${dateStr}-${rand}`;
}

// User: usr_[random] or usr-[slug]
export function generateUserId(nameOrEmail?: string): string {
  if (nameOrEmail) {
    const clean = slugify(nameOrEmail.split("@")[0]);
    if (clean) return `usr-${clean}-${randomSuffix(4)}`;
  }
  return `usr-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Store: store-[slug]
export function generateStoreId(storeName?: string): string {
  if (storeName) {
    const slug = slugify(storeName);
    if (slug) return `store-${slug}`;
  }
  return `store-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Brand: brd-[slug] or brd-[date]-[random]
export function generateBrandId(brandName?: string): string {
  if (brandName) {
    const clean = slugify(brandName).replace(/-/g, "");
    if (clean) return `brd-${clean}`;
  }
  return `brd-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Category: cat-[slug] or cat-[date]-[random]
export function generateCategoryId(catName?: string): string {
  if (catName) {
    const slug = slugify(catName);
    if (slug) return `cat-${slug}`;
  }
  return `cat-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Address: addr-[random]
export function generateAddressId(): string {
  return `addr-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Review: rev-[random]
export function generateReviewId(): string {
  return `rev-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Voucher: vouch-[slug] or vouch-[random]
export function generateVoucherId(code?: string): string {
  if (code) {
    const clean = slugify(code).toUpperCase().replace(/-/g, "");
    if (clean) return `vouch-${clean}`;
  }
  return `vouch-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Notification: notif-[random]
export function generateNotificationId(): string {
  return `notif-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Conversation: conv-[random]
export function generateConversationId(): string {
  return `conv-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Message: msg-[random]
export function generateMessageId(): string {
  return `msg-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Audit Log: log-[date]-[random]
export function generateLogId(): string {
  return `log-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Banner: BAN-[date]-[random]
export function generateBannerId(): string {
  return `BAN-${getCompactDateStr()}-${randomSuffix(4)}`;
}

// Courier Partner: courier-[slug] or courier-[date]-[random]
export function generateCourierId(name?: string): string {
  if (name) {
    const slug = slugify(name);
    if (slug) return `courier-${slug}`;
  }
  return `courier-${getCompactDateStr()}-${randomSuffix(4)}`;
}

// Tracking Checkpoint: chk-[date]-[random]
export function generateCheckpointId(): string {
  return `chk-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Order Item: item-[date]-[random]
export function generateOrderItemId(): string {
  return `item-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Seller Payout: PO-[YYYYMMDD]-[4-digit random]
export function generatePayoutId(date: Date = new Date()): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `PO-${getCompactDateStr(date)}-${rand}`;
}

// Return Request: RET-[YYYYMMDD]-[4-digit random]
export function generateReturnId(date: Date = new Date()): string {
  const rand = Math.floor(1000 + Math.random() * 9000);
  return `RET-${getCompactDateStr(date)}-${rand}`;
}

// Review Reply: rep-[date]-[random]
export function generateReviewReplyId(): string {
  return `rep-${getCompactDateStr()}-${randomSuffix(6)}`;
}

// Client Tab/Session Instance: cli-[date]-[random]
export function generateClientInstanceId(): string {
  return `cli-${getCompactDateStr()}-${randomSuffix(6)}`;
}

