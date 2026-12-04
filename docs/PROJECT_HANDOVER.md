# TONALZONE (IEM MARKETPLACE) - PROJECT HANDOVER & CONTEXT

> Dokumen ini adalah jembatan konteks agar di percakapan/chat baru kamu bisa langsung melanjutkan tanpa perlu menjelaskan ulang dari awal. Cukup berikan perintah:
> **baca PROJECT_HANDOVER.md dan lanjutkan [Poin X]**

---

## 1. Aturan Wajib (Golden Rules & Design Language)
1. **STRICTLY DO NOT USE PLAYWRIGHT MCP**: User yang akan mengetes langsung di browser (`http://localhost:3000`). Jangan pernah jalankan tool MCP Playwright/browser testing otomatis.
2. **Desain & Estetika (Tonal Depth / Zero-Stroke + Rounded Rectangle)**:
   - Rujukan lengkap ada di `docs/design-guide.md`.
   - **Palet Warna & Surface Hierarchy**: Kanvas utama `#030303`, lapisan gelap bertingkat `#0A0A0A` / `#121212` / `#141414` / `#181818` / `#1f1f1f`, teks `#FAF9F6` / `#D1D1D6` / `#888888`, serta container foto produk `#F4F4F6`.
   - **Zero-Border / Tanpa Outline & No Glow**: Elemen card, input, dropdown, dan tombol gelap (`#141414`, `#1f1f1f`, dll.) **TIDAK boleh memakai border, stroke, atau glow**. Pemisahan elemen dilakukan murni dengan kontras *surface color*.
   - **Rounded Rectangle & Pill**: Modal, card, dan container menggunakan lekukan terukur **`8px–18px`** (`rounded-lg`, `rounded-xl`, `rounded-2xl`, `rounded-[20px]`), sedangkan tombol CTA, tab, badge, dan pagination menggunakan kapsul (`rounded-full`). **DILARANG** memakai kotak sudut tajam (`rounded-none`).
   - **Warna Aksen (`#BFDD25` / Lime)**: Digunakan **SANGAT MINIMAL & SELEKTIF** (maksimal 1–2 elemen per viewport: Logo, CTA Utama Hero/Login, atau indikator tab aktif). Jangan gunakan untuk border kartu, badge acak, atau background section.
3. **Efisiensi Token & Kebersihan Kode**: Komunikasi ringkas, padat, *straight to the point*, gunakan ID generator terpusat (`src/lib/id-generator.ts`), dan hindari duplikasi logika.

---

## 2. Arsitektur Data & Persistence
Next.js App Router berbasis **Supabase Live Database + SQLite/Prisma Fallback + Real-Time Event Bus**:
- **Modular Database Layer (`src/lib/db/`)**: Terpecah per domain (`users.ts`, `stores.ts`, `products.ts`, `orders.ts`, `returns.ts`, `payouts.ts`, `reviews.ts`, `chat.ts`, `notifications.ts`, `vouchers.ts`) dengan *compatibility barrel* `src/lib/supabase-db.ts` dan `src/lib/db.ts`.
- **Modular Catalog Source (`src/lib/catalog/`)**: `fetchProductsFromDb()` (di-export ulang melalui `src/lib/products-db.ts`) mengambil katalog langsung dari tabel `Product` Supabase tanpa menyuntikkan item `FALLBACK_CATALOG` tambahan saat database tersedia; dilengkapi TTL cache (`tonalzone_cached_catalog_v5`), validasi URL gambar (`DEAD_IMAGE_PATTERNS`), dan pengelompokan model multi-penjual (`groupProductsByModel`).
- `tonalzone_user`: State sesi pengguna (Buyer, Seller, Admin).
- `tonalzone_custom_products`: Produk yang diunggah Seller (`PENDING`, `APPROVED`, `REJECTED`).
- `tonalzone_admin_products`: Override harga, stok, dan status approval oleh Admin.
- `tonalzone_admin_banners` / `landing_config`: CMS Banner promo & kurasi landing page.
- `tonalzone_cart`: Keranjang belanja buyer.
- **Realtime Event Bus**: Setiap perubahan di admin/seller menembakkan Custom Event `productsUpdated`, `bannersUpdated`, `systemSettingsUpdated`, serta `BroadcastChannel` (`tonalzone_catalog_sync`) agar halaman buyer auto-refresh seketika.

---

## 3. Fitur yang Sudah Selesai (Completed)
1. **Auth & UI Polish**:
   - `Navbar.tsx`: Modal konfirmasi logout modern (`rounded-2xl`, pill button), tombol login beraksen `#BFDD25`.
   - `/login` & `/signup`: Form bersih dark aesthetic zero-border, pill buttons, preference cards `rounded-xl`.
2. **Dedicated Payment Page (`/checkout/payment`) & Midtrans Integration**:
   - Halaman mandiri pembayaran dengan QRIS, countdown timer, breakdown biaya.
   - Penguncian metode pembayaran dengan modal batal yang mengembalikan barang ke keranjang dan redirect ke `/checkout`.
3. **Integrasi Admin CMS, Katalog Live Supabase & Storefront**:
   - Hero Banner terhubung dinamis ke CMS banner admin dengan fallback Chu III.
   - Upload produk seller berstatus `PENDING` dan masuk ke moderasi admin; hanya produk `APPROVED` yang tampil di storefront.
   - Sinkronisasi katalog murni berbasis record Supabase + pembersihan produk dummy Unsplash & URL gambar mati.
   - Generator ID terstandarisasi di `src/lib/id-generator.ts` (`prod-`, `ORD-`, `item-`, `usr-`, `store-`, `brd-`, `cat-`, `RET-`, `PO-`, `rev-`, `rep-`, `chk-`, `notif-`, `conv-`, `msg-`, `vouch-`, `log-`, `BAN-`, `courier-`, `cli-`).
4. **Pengaturan Rekber & Platform Fee Dinamis (`/admin/config/system` <-> `/checkout`)**:
   - `escrowFeePercent` (default `1.5%`) dan `inspectionWindowHours` (default `48 jam`) tersinkronisasi realtime lewat `AdminDataContext` dan event `systemSettingsUpdated`.

---

## 4. Antrean Roadmap Fitur Berikutnya

- [x] **POIN 3: Fungsionalkan Pengaturan Rekber / Platform Fee (`/admin/config/system` <-> `/checkout`)**
  - Menghubungkan `escrowFeePercent` dan `inspectionWindowHours` secara dinamis pada perhitungan checkout & box garansi.

- [ ] **POIN 4: Sinkronisasi Ekspedisi & Ongkir (`/admin/logistics/couriers` <-> `/checkout`)**
  - Hubungkan daftar kurir aktif dari `couriers` di `AdminDataContext` ke pilihan pengiriman di `src/app/checkout/page.tsx`.
  - Jika kurir dinonaktifkan di admin, kurir tersebut hilang dari opsi checkout buyer.

- [ ] **POIN 5: Real Escrow Payouts (`/admin/transactions` <-> Seller Wallet)**
  - Buat aksi admin *Release Payout* / pencairan dana rekber benar-benar menambah saldo dompet seller (`seller_wallet`) dan mencatat riwayat mutasi dana.

- [ ] **POIN 6: Content Policy Anti-Counterfeit Validation (`/admin/config/content` <-> Seller Product Form)**
  - Validasi kata kunci terlarang (`fake`, `kw`, `clone`, `oem`) saat seller menginput produk baru di `/seller/products/new`.
