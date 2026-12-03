# Tonal Zone — UI/UX Design Guide (Synced Edition)

> **Gaya Desain:** Industrial Noir × Swiss Editorial Minimalism (*Tonal Depth / Zero-Stroke System*)  
> **Prinsip Inti:** Pemisahan visual berbasis gradasi permukaan gelap (*tonal surface separation*), **tanpa border/stroke**, dengan sudut **rounded rectangle (`8px–18px`)** yang konsisten dan aksen `#BFDD25` yang sangat selektif.

---

## 1. Filosofi Desain & Identitas Visual

Tonal Zone adalah marketplace vertikal khusus perangkat audio high-fidelity (IEM, TWS, Headphone, DAC/Amp, dan Kabel Upgrade). Bahasanya memadukan ketegasan katalog teknis laboratorium dengan kehalusan antarmuka editorial modern:

1. **Dark-First, Zero-Monotony**: Menggunakan kanvas utama `#030303` dengan lapisan permukaan bertingkat (`#0A0A0A` → `#141414` → `#1f1f1f`) untuk menciptakan kedalaman visual tanpa rasa datar.
2. **Tonal Depth (Zero-Stroke Rule)**: Elemen tidak dipisahkan dengan garis tepi (*border*) atau bayangan bersinar (*glow*), melainkan lewat perbedaan nilai warna latar (*background contrast*).
3. **Structured Soft Geometry**: Meninggalkan sudut tajam kaku (`rounded-none`). Seluruh card, modal, dan input menggunakan lekukan terukur (*rounded rectangle* `8px–18px`), sementara kontrol aksi utama dan filter menggunakan bentuk pil (*capsule* `rounded-full`).
4. **Restrained Brand Accent**: Warna lime `#BFDD25` dipakai sangat hemat hanya sebagai *focal point* bernilai tinggi agar tetap terasa premium, bukan ramai atau generik.
5. **Authentic Studio Product Presentation**: Foto produk studio asli ditempatkan penuh (*full-bleed `object-cover`*) di atas wadah netral terang `#F4F4F6` (untuk kartu & galeri detail) agar bentuk shell IEM, kabel, dan tekstur material langsung terbaca jelas.

---

## 2. Golden Rules UI (Aturan Wajib Proyek)

Seluruh halaman (`Storefront`, `Collection`, `Product Detail`, `Checkout`, `Orders`, `Seller Dashboard`, dan `Admin Panel`) wajib mengikuti aturan berikut:

| Aturan | Standar Wajib (**DO**) | Larangan (**DON'T**) |
| :--- | :--- | :--- |
| **Border & Outline** | Gunakan pemisahan warna surface (`#141414`, `#181818`, `#1f1f1f`). | **DILARANG** memberi `border`, `stroke`, atau `outline` pada card, input, atau tombol `#1f1f1f` (kecuali `ring-2` status terpilih/aktif atau divider section tipis bila benar-benar diperlukan). |
| **Efek Cahaya (Glow)** | Gunakan transisi kontras latar & bayangan natural lembut (`shadow-sm` / `shadow-2xl`). | **DILARANG** memakai efek *neon glow* atau `box-shadow` berwarna mencolok pada elemen biasa. |
| **Corner Radius** | **Rounded Rectangle**: Card/container `8px–18px` (`rounded-lg`, `rounded-xl`, `rounded-2xl`); tombol/tab/pagination `rounded-full`. | **DILARANG** memakai kotak tajam (`rounded-none` / `0px`) pada card, modal, tombol, atau input. |
| **Pemakaian `#BFDD25`** | Maksimal **1–2 elemen aksen per viewport** (Logo, CTA utama Hero/Login, atau underline/text tab aktif). | **DILARANG** memakai `#BFDD25` untuk border kartu, badge acak, tombol sekunder, atau background section besar. |
| **Kebersihan Gambar** | Gunakan aset foto produk studio asli / CDN resmi pabrikan (`object-cover`, tanpa margin aneh). | **DILARANG** memakai gambar stok generik (Unsplash) atau placeholder palsu pada katalog aktif. |

---

## 3. Color Palette & Surface Hierarchy

Token warna diselaraskan langsung dengan [`src/app/globals.css`](file:///c:/PJBL%20XI%20Webssite%20marketplace%20for%20IEM/tonal-zone/src/app/globals.css) dan implementasi komponen aktual:

### 3.1 Dark Surface Elevation (Zero-Border Layering)

| Level | Token / Hex | Penggunaan |
| :--- | :--- | :--- |
| **Level 0 — Base Canvas** | `#030303` (`--background`) | Latar utama seluruh halaman (`body`, hero fade, section canvas) |
| **Level 1 — Deep Container** | `#050505` / `#0A0A0A` (`--card`) | Container palet perintah, panel dasar sekunder |
| **Level 2 — Primary Surface** | `#121212` / `#141414` | Kartu dashboard, sidebar filter (`/collection`), panel ringkasan, skeleton loader, empty state |
| **Level 3 — Elevated / Interactive** | `#161616` / `#181818` / `#1a1a1a` | Nested card, dropdown menu, tombol pagination default, item baris interaktif |
| **Level 4 — Control / Input Surface** | `#1c1c1c` / `#1f1f1f` / `#252525` | Input field, tombol sekunder, search pill, hover state dropdown & filter |
| **Product Display Surface** | `#F4F4F6` (hover `#EAEAEA`) | Container foto produk pada `ProductCard` & galeri `/product/[id]` |
| **Out-of-Stock Surface** | `#181818` + overlay `bg-black/60` | Container foto produk habis dengan saturasi teredam (`grayscale-[60%]`) |

### 3.2 Typography, Brand Accent & Semantic Colors

| Token | Hex | Penggunaan |
| :--- | :--- | :--- |
| **Brand Accent (Lime)** | `#BFDD25` (`--primary`, `--accent`) | CTA krusial, logo, underline/label tab aktif (`FigmaNewArrival`), selection highlight |
| **Text Primary** | `#FAF9F6` / `#FFFFFF` / `#EDEDED` | Headline utama, harga produk, teks aktif, CTA kontras |
| **Text Secondary** | `#D1D1D6` / `#C7C7CC` / `#e5e2e1` | Judul produk pada card (`ProductCard`), subheading section |
| **Text Muted / Label** | `#888888` / `#7A7A80` / `#a3a3a3` | Nama toko/brand, label spesifikasi, deskripsi sekunder, pagination inactive |
| **Text Subtle / Counter** | `#555555` | Jumlah ulasan `(0)`, ellipsis pagination `...`, ikon tidak aktif |
| **Rating Gold** | `#fbbf24` | Ikon bintang rating (`★`) di sudut kanan bawah card & detail ulasan |
| **Destructive / Error** | `#ff3333` (`--destructive`) | Status ditolak (`REJECTED`), peringatan pembatalan/error |

---

## 4. Typography System

Konfigurasi font didefinisikan pada [`src/app/layout.tsx`](file:///c:/PJBL%20XI%20Webssite%20marketplace%20for%20IEM/tonal-zone/src/app/layout.tsx) dan [`src/app/globals.css`](file:///c:/PJBL%20XI%20Webssite%20marketplace%20for%20IEM/tonal-zone/src/app/globals.css):

| CSS Variable / Class | Font Family | Weight | Peran Penggunaan |
| :--- | :--- | :--- | :--- |
| `--font-heading` (`.font-heading`) | **Manrope** (Google Font) | `400–800` (default `600` pada `.font-heading`) | Hero display title, section headline, judul halaman error/modal |
| `--font-sans` (`font-sans`) | **General Sans** (Local Font: Regular, Medium, Italic) | `400`, `500`, `600`, `700`, `800` | Seluruh teks fungsional: navbar, deskripsi, nama produk, harga, tab, tombol, form |
| `--font-mono` (`font-mono`) | **Geist Mono** | `400`, `500` | Metadata toko, label badge jumlah toko, rating/ulasan, kode Order (`ORD-`), kode SKU |

### Skala Tipografi Aktual

| Elemen | Class / Size Desktop | Tracking / Leading | Case |
| :--- | :--- | :--- | :--- |
| **Hero Flagship Title** | `font-heading font-bold text-5xl sm:text-7xl lg:text-[128px]` | `leading-none tracking-tight sm:tracking-[1.28px]` | `UPPERCASE` |
| **Collection Page Title** | `font-heading text-6xl md:text-8xl lg:text-[104px] font-bold` | `leading-[0.88] tracking-tight` | `UPPERCASE` |
| **Section Heading (`NEW ARRIVAL`, dll.)** | `font-sans font-medium text-5xl sm:text-6xl` | `tracking-[-3.2px] leading-none` | `UPPERCASE` |
| **Product Card Title** | `font-sans text-xs sm:text-[15px] font-medium` | `leading-snug line-clamp-2 sm:line-clamp-1` | Title Case Akurat (`IEM`, `TWS`, `DAC` tetap uppercase) |
| **Product Price** | `font-sans text-xs sm:text-base md:text-lg font-bold` | `tracking-wide` | Nominal (`Rp ...` / `$...`) |
| **Store / Brand Meta** | `font-mono text-[9px] sm:text-[11px]` | `tracking-wider` | `UPPERCASE` |
| **Tab & Button CTA Label** | `font-sans font-medium/bold text-[12px]` | `tracking-[2px]` – `tracking-[2.4px]` | `UPPERCASE` |

---

## 5. Corner Radius & Nested Geometry Scale

Diselaraskan dengan `@theme inline` pada [`globals.css`](file:///c:/PJBL%20XI%20Webssite%20marketplace%20for%20IEM/tonal-zone/src/app/globals.css) dan standar *nested rounded corners*:

| Token / Utility | Nilai | Penggunaan Aktual |
| :--- | :--- | :--- |
| `--radius-sm` / `rounded-lg` | `8px` | Foto utama & thumbnail galeri (`/product/[id]`), toast notification, inner item kecil |
| `--radius-md` | `10px` | Opsi item di dalam dropdown menu (`CustomSortDropdown`) |
| `--radius-lg` / `rounded-xl` | `12px–14px` | Search drawer, button block sekunder, banner info, panel ringkas |
| `--radius-2xl` / `rounded-2xl` | `16px` | **Product Card**, modal dialog utama, card dashboard seller/admin, dropdown container |
| `--radius-3xl` / `rounded-[20px]` | `18px–20px` | Sidebar filter (`/collection`), empty state container, container utama bertingkat (*outer shell*) |
| `rounded-full` | `9999px` | Tombol CTA utama/sekunder, grid column switcher, pagination circle (`w-10 h-10`), badge status (`BEST SELLER`, `NEW ARRIVAL`, `TOP RATED`), toggle switch |

**Aturan Nested Radius:** Jika wadah luar memiliki radius `16px–20px` dan padding `12px–24px`, elemen anak di dalamnya wajib memakai radius lebih kecil (`8px–12px`) agar lengkungan terlihat konsentris dan presisi.

---

## 6. Layout, Grid & Spacing

- **Container Width:** `w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12`
- **Vertical Section Rhythm (Landing Page):** `py-32 lg:py-40` untuk ruang napas editorial yang lapang.
- **Collection Product Grid (`/collection`):**
  - Mobile: `grid-cols-2` (`gap-x-2.5 gap-y-5`)
  - Desktop: Switchable `3`, `4`, atau `5` kolom (`gap-x-[18px] gap-y-8`)
  - **Aturan 3 Baris Penuh:** `itemsPerPage` selalu mengikuti jumlah kolom (`3 col -> 9`, `4 col -> 12`, `5 col -> 15`) agar grid setiap halaman selalu simetris 3 baris penuh.
- **Product Detail Hero (`/product/[id]`):** Split `lg:grid-cols-12` (`lg:col-span-7` untuk thumbnail vertikal + foto studio rasio `aspect-[494/506]`, dan `lg:col-span-5` untuk panel harga, varian, toko, & CTA).

---

## 7. Spesifikasi Komponen Inti

### 7.1 Product Card (`src/components/ProductCard.tsx`)
Struktur kartu wajib mempertahankan **hierarki 3 lapis tanpa border**:
1. **Visual Box**: `aspect-square rounded-2xl bg-[#F4F4F6]` (atau `bg-[#181818]` jika habis), gambar full `object-cover` dengan animasi halus `group-hover:scale-105`.
   - Pill tag kanan-atas: `bg-[#181818] text-white rounded-full text-[9px] sm:text-[10px] font-bold uppercase`.
   - Badge `TOP RATED` hanya boleh muncul secara jujur jika `reviews > 0` dan `rating >= 4.5`.
2. **Tier 1 (Toko & Multi-Seller)**: Nama toko `font-mono uppercase text-[#7A7A80]` + pill jumlah penjual (`N Pilihan Toko`, `bg-white/10 rounded-full`) bila >1 toko.
3. **Tier 2 (Judul Produk)**: `font-sans font-medium text-[#D1D1D6]` dengan format kapitalisasi presisi (`formatProductTitle`).
4. **Tier 3 (Harga & Rating)**: Harga di kiri bawah (`font-bold text-[#EDEDED]`), rating bintang `#fbbf24` + skor & jumlah review di kanan bawah.

### 7.2 Tombol & Kontrol Interaktif
- **Primary Storefront CTA (Hero / Login):** Pill `rounded-full` dengan teks tegas (aksen `#BFDD25` atau kontras putih `#FFFFFF` di atas canvas gelap).
- **Secondary Surface Button:** `bg-[#1f1f1f] hover:bg-[#282828] text-white`, tanpa border, radius `rounded-full` atau `rounded-xl`.
- **Pagination Controls (`/collection`):** Lingkaran pil `w-10 h-10 rounded-full`; halaman aktif `bg-white text-[#131313]`, halaman non-aktif `bg-[#141414] hover:bg-[#1f1f1f] text-[#888888]`.

### 7.3 Form, Dropdown & Input
- Background input/select: `#121212` / `#141414` / `#1f1f1f` dengan rounded corner `8px–14px` (`rounded-lg` / `rounded-xl`) tanpa border luar yang mencolok.
- Checkbox dark custom (`16px × 16px`, `rounded-[4px]`, bg `#141414`, checked `#262626`).

---

## 8. Motion & Interaction Guidelines

- **Smooth Scroll:** Menggunakan **Lenis** secara global ([`SmoothScroll.tsx`](file:///c:/PJBL%20XI%20Webssite marketplace for IEM/tonal-zone/src/components/SmoothScroll.tsx)). Area scroll internal (seperti daftar thumbnail vertikal di `/product/[id]` atau drawer) wajib menyertakan `data-lenis-prevent="true"` agar tidak bentrok.
- **Easing Curve:** Kurva editorial presisi `[0.16, 1, 0.3, 1]` dengan durasi cepat-halus (`0.12s` untuk dropdown, `0.3s–0.4s` untuk drawer, layout shift grid, dan modal).
- **Zero Abrupt Jumps:** Transisi perubahan jumlah kolom grid di `/collection` memakai `<motion.div layout />` agar perpindahan card mengalir mulus.

---

## 9. Konsistensi Dashboard (Admin & Seller)

Meskipun padat data (tabel transaksi, approval produk, pelacakan pengiriman, mutasi payout), panel `/admin` dan `/seller` tetap wajib mematuhi sistem yang sama:
- **Container Card & KPI Stat:** `bg-[#141414]` atau `bg-[#181818]` dengan `rounded-xl` / `rounded-2xl`, tanpa border kasar.
- **Status Pills:** Gunakan `rounded-full` dengan warna semantik lembut berbasis opasitas (misal `bg-emerald-500/15 text-emerald-400`, `bg-amber-500/15 text-amber-400`, `bg-red-500/15 text-red-400`) tanpa outline tebal.
- **Search & Filter Bar:** Input gelap `bg-[#1a1a1a]` / `bg-[#1f1f1f]` dengan `rounded-xl` atau `rounded-full`, bebas border putih keras.
