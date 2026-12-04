# TonalZone — Audiophile & IEM Marketplace

TonalZone adalah platform marketplace kurasi untuk In-Ear Monitor (IEM), Headphone, DAC/Amp, TWS audiophile, dan kabel upgrade dengan dukungan sistem escrow (rekber), pelacakan pengiriman, retur 2 tahap QC, serta portal terpisah untuk **Buyer**, **Seller**, dan **Admin**.

---

## Struktur Direktori Utama

```text
tonal-zone/
├── data/
│   ├── orders_metadata.json          # Fallback persistence lokal metadata order/escrow
│   ├── vouchers.json                 # Fallback persistence voucher lokal
│   └── templates/                    # Template impor katalog produk (.csv / .xlsx)
├── docs/                             # Dokumentasi PRD, desain, matriks, & handover
│   ├── PROJECT_HANDOVER.md           # Ringkasan arsitektur & panduan lanjutan tim
│   ├── design-guide.md               # Panduan Tonal Depth UI & zero-stroke
│   ├── admin-menu-spec.md            # Spesifikasi menu panel admin
│   ├── activity-diagrams.md          # Dokumentasi alur activity diagram
│   ├── prd-tonal-zone.md             # Product Requirements Document
│   ├── usecase-spec.json             # Spesifikasi use case terstruktur
│   └── matriks-tonal-zone.docx       # Matriks pengembangan proyek
├── prisma/
│   └── schema.prisma                 # Skema database Prisma (SQLite/Postgres)
├── public/                           # Aset statis, banner hero, logo, & gambar produk
├── scripts/
│   ├── db/                           # Skrip seeding, impor CSV/Excel, & template generator
│   ├── promo/                        # Skrip pembuatan aset audio/video promosi
│   └── verify/                       # Skrip verifikasi fitur (escrow, stok, tracking, CRUD)
└── src/
    ├── app/                          # Next.js App Router (Halaman Buyer, Seller, Admin, API)
    ├── components/                   # Komponen UI (charts/, landing/, ui/, admin/, & global drawers)
    ├── context/                      # React Context (Auth, Cart, Wishlist, Admin, Notification, Language)
    ├── lib/
    │   ├── auth/                     # Guard API, validasi role, session edge, hashing keamanan
    │   ├── catalog/                  # Modul katalog produk (types, specs, fallback-data, helpers, service)
    │   ├── currency/                 # Engine konversi kurs mata uang
    │   ├── db/                       # Repository layer terpisah per domain (users, stores, products, orders, returns, payouts, reviews, chat, notifications, vouchers)
    │   ├── escrow/                   # State machine rekber, order splitter, timer inspeksi, Midtrans, wallet
    │   ├── logistics/                # Kalkulasi dimensi, asuransi pengiriman, tarif & engine kurir
    │   ├── supabase/                 # Client SSR/Browser Supabase
    │   └── id-generator.ts           # Generator ID entitas terstandarisasi
    └── types/                        # Deklarasi tipe TypeScript global
```

> **Catatan Kompatibilitas Barrel:** `src/lib/supabase-db.ts`, `src/lib/db.ts`, dan `src/lib/products-db.ts` tetap dipertahankan sebagai *compatibility barrel* yang me-reexport `src/lib/db/index.ts` dan `src/lib/catalog/index.ts`, sehingga seluruh import lama maupun baru tetap berfungsi konsisten.

---

## Konvensi Penamaan ID Entitas (`src/lib/id-generator.ts`)

Semua pembuatan ID entitas baru dipusatkan pada `src/lib/id-generator.ts` agar format konsisten, K-sortable, dan mudah dilacak saat debugging:

| Entitas | Generator Function | Format Standar |
| :--- | :--- | :--- |
| Product | `generateProductId(slugOrName?)` | `prod-[slug]` atau `prod-YYYYMMDD-xxxxxx` |
| Order | `generateOrderId(date?)` | `ORD-YYYYMMDD-xxxx` |
| Order Item | `generateOrderItemId()` | `item-YYYYMMDD-xxxxxx` |
| User | `generateUserId(nameOrEmail?)` | `usr-[slug]-xxxx` atau `usr-YYYYMMDD-xxxxxx` |
| Store | `generateStoreId(storeName?)` | `store-[slug]` atau `store-YYYYMMDD-xxxxxx` |
| Brand | `generateBrandId(brandName?)` | `brd-[slug]` atau `brd-YYYYMMDD-xxxxxx` |
| Category | `generateCategoryId(catName?)` | `cat-[slug]` atau `cat-YYYYMMDD-xxxxxx` |
| Address | `generateAddressId()` | `addr-YYYYMMDD-xxxxxx` |
| Review | `generateReviewId()` | `rev-YYYYMMDD-xxxxxx` |
| Review Reply | `generateReviewReplyId()` | `rep-YYYYMMDD-xxxxxx` |
| Return Request | `generateReturnId(date?)` | `RET-YYYYMMDD-xxxx` |
| Payout | `generatePayoutId(date?)` | `PO-YYYYMMDD-xxxx` |
| Voucher | `generateVoucherId(code?)` | `vouch-[CODE]` atau `vouch-YYYYMMDD-xxxxxx` |
| Notification | `generateNotificationId()` | `notif-YYYYMMDD-xxxxxx` |
| Chat Conversation | `generateConversationId()` | `conv-YYYYMMDD-xxxxxx` |
| Chat Message | `generateMessageId()` | `msg-YYYYMMDD-xxxxxx` |
| Tracking Checkpoint | `generateCheckpointId()` | `chk-YYYYMMDD-xxxxxx` |
| Audit Log | `generateLogId()` | `log-YYYYMMDD-xxxxxx` |
| Banner | `generateBannerId()` | `BAN-YYYYMMDD-xxxx` |
| Courier Partner | `generateCourierId(name?)` | `courier-[slug]` atau `courier-YYYYMMDD-xxxx` |
| Realtime Client | `generateClientInstanceId()` | `cli-YYYYMMDD-xxxxxx` |

---

## Setup & Menjalankan Proyek

### 1. Konfigurasi Environment Variable
Salin `.env.example` menjadi `.env.local` lalu sesuaikan kredensialnya:
- `NEXT_PUBLIC_SUPABASE_URL` & `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `DATABASE_URL` & `DIRECT_URL`
- `NEXT_PUBLIC_MIDTRANS_MERCHANT_ID`, `NEXT_PUBLIC_MIDTRANS_CLIENT_KEY`, `MIDTRANS_SERVER_KEY`, `NEXT_PUBLIC_MIDTRANS_IS_PRODUCTION`, `MIDTRANS_IS_PRODUCTION`

### 2. Perintah Pengembangan & Verifikasi

```bash
# Install dependencies
npm install

# Jalankan server development (http://localhost:3000)
npm run dev

# Cek tipe TypeScript tanpa emit
npm run typecheck

# Cek ESLint
npm run lint

# Build produksi
npm run build

# Impor katalog CSV ke database & seed SQLite Prisma
npm run db:import
npm run db:seed:sqlite
```
