import { supabase } from "./supabase";
import { broadcastRealtime } from "./realtime-bus";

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

/**
 * Extracts embedded JSON metadata specs from product description if present.
 * Format: <!--TZ_SPECS:{"driverType":"...","impedance":"..."}-->\n\nActual Description
 */
export function extractSpecsFromDescription(rawDesc?: string | null): {
  cleanDescription: string;
  specs: {
    driverType?: string;
    impedance?: string;
    sensitivity?: string;
    frequencyResponse?: string;
    cableTermination?: string;
    pinType?: string;
    material?: string;
    cableMaterial?: string;
    warrantyMonths?: number;
    tuning?: string;
    condition?: string;
    badge?: string;
    dacChipset?: string;
    outputPower?: string;
    inputs?: string;
    outputs?: string;
    snrThd?: string;
    headphoneDesign?: string;
    headphoneDriverSize?: string;
    weightGrams?: string;
    dapOS?: string;
    dapStorage?: string;
    batteryLife?: string;
    conductorMaterial?: string;
    cableLength?: string;
    speakerSystem?: string;
    speakerPower?: string;
    accessoryMaterial?: string;
  };
} {
  if (!rawDesc) return { cleanDescription: "", specs: {} };
  const match = rawDesc.match(/<!--TZ_SPECS:([\s\S]*?)-->/);
  if (match) {
    try {
      const specs = JSON.parse(match[1]);
      const cleanDescription = rawDesc.replace(/<!--TZ_SPECS:[\s\S]*?-->\s*/g, "").trim();
      return { cleanDescription, specs };
    } catch (e) {
      return { cleanDescription: rawDesc, specs: {} };
    }
  }
  return { cleanDescription: rawDesc, specs: {} };
}


const DEAD_IMAGE_PATTERNS = [
  "cn.cdn.moondroplab.com",
  "images.unsplash.com",
  "DSCF4788_grande.png",
  "airpods-pro-2-witb-202409",
  "4_34cb8892-8086-4556-9a2c-c51d6c8dfd82.png",
  "5_ecb7b415-4121-4f11-a8b4-0230f65ba3e4.jpg",
];

/**
 * Checks whether an image URL is syntactically valid and not on a known dead/placeholder host.
 */
export function isValidImageUrl(url?: unknown): url is string {
  if (typeof url !== "string") return false;
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (
    !trimmed.startsWith("http://") &&
    !trimmed.startsWith("https://") &&
    !trimmed.startsWith("/") &&
    !trimmed.startsWith("data:")
  ) {
    return false;
  }
  return !DEAD_IMAGE_PATTERNS.some((pattern) => trimmed.includes(pattern));
}

/**
 * Normalizes product image lists from array, JSON string, or single URL string,
 * filtering out dead/placeholder URLs and duplicates.
 */
export function parseImagesField(rawImages: unknown, fallbackImage?: unknown): string[] {
  let list: unknown[] = [];
  if (Array.isArray(rawImages)) {
    list = rawImages;
  } else if (typeof rawImages === "string") {
    const trimmed = rawImages.trim();
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        if (Array.isArray(parsed)) list = parsed;
      } catch {}
    } else if (trimmed) {
      list = [trimmed];
    }
  }

  if (fallbackImage && typeof fallbackImage === "string") {
    list = [...list, fallbackImage];
  }

  const valid: string[] = [];
  for (const item of list) {
    if (isValidImageUrl(item)) {
      const clean = item.trim();
      if (!valid.includes(clean)) valid.push(clean);
    }
  }
  return valid;
}

/**
 * Checks if a product has authentic non-placeholder imagery (handles both array and JSON string).
 */
export function isAuthenticProduct(product?: Partial<CatalogProduct> | Record<string, any> | null): boolean {
  if (!product) return false;
  const validImgs = parseImagesField(product.images, product.image);
  return validImgs.length > 0;
}

/**
 * Normalizes an identifier or product title into a canonical search key.
 * Converts Roman numerals (iii -> 3, ii -> 2, iv -> 4) and removes special characters.
 */
export function normalizeSearchKey(str?: string | null): string {
  if (!str) return "";
  return str
    .toLowerCase()
    .trim()
    .replace(/\biii\b/g, "3")
    .replace(/\bii\b/g, "2")
    .replace(/\biv\b/g, "4")
    .replace(/[^a-z0-9]/g, "");
}

/**
 * Checks if a brand or product belongs to Moondrop.
 * Eliminates repetitive uppercase checks across database queries.
 */
export function isMoondropBrand(
  brandName?: string | null,
  productName?: string | null,
  fallbackBrand?: string | null
): boolean {
  const b = (brandName || "").toUpperCase();
  const n = (productName || "").toUpperCase();
  const fb = (fallbackBrand || "").toUpperCase();
  return b.includes("MOONDROP") || n.includes("MOONDROP") || fb.includes("MOONDROP");
}

/**
 * Unified identity matcher for catalog products.
 * Handles exact ID, normalized alias, sibling offers, and partial token matches.
 */
export function matchesProductIdentity(
  p: CatalogProduct,
  targetId: string,
  targetNorm: string
): boolean {
  if (p.id === targetId) return true;
  const pNorm = normalizeSearchKey(p.id);
  if (pNorm === targetNorm) return true;
  if (p.siblingProductIds?.includes(targetId)) return true;
  if (p.sellerOffers?.some((o) => o.productId === targetId || o.id === targetId)) return true;
  if (targetNorm.length >= 3) {
    const pNameNorm = normalizeSearchKey(p.name);
    if (pNorm.includes(targetNorm) || targetNorm.includes(pNorm) || pNameNorm.includes(targetNorm)) {
      return true;
    }
  }
  return false;
}

export const PRODUCT_SPECS_MAP: Record<string, Partial<CatalogProduct>> = {
  "prod-waner-sg2": {
    driverType: "10mm PET Diaphragm Dual-Cavity Dynamic Driver with N52 Neodymium Magnets",
    material: "Acoustic Resin Housing with Fish-Scale Geometric Wave Faceplate",
    tuning: "Tangzu Balanced-Linear Target Curve",
    impedance: "16Ω (@1kHz)",
    sensitivity: "107dB/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Silver-Plated OFC Cable",
    squiglinkUrl: "https://squig.link/?share=Tangzu_Waner",
  },
  "prod-waner-redlion": {
    driverType: "10mm PET Diaphragm Dual-Cavity Dynamic Driver with Cultural Resonance Chamber",
    material: "Ruby Red Translucent Acoustic Resin with 3D Sculpted Lion Relief & CNC Gold Brass Nozzle",
    tuning: "Tangzu Warm-Musical Target with Expressive Vocal Presence",
    impedance: "16Ω (@1kHz)",
    sensitivity: "107dB/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin High-Purity OFC Detachable Cable",
    squiglinkUrl: "https://squig.link/?share=Tangzu_Waner",
  },
  "prod-tanchjim-nora": {
    driverType: "DMT5-Architecture Dual-Magnetic Dual-Cavity Dynamic Driver with DLC Dome",
    material: "High-Transparency Medical Resin Cavity with Aerospace Metal Frame & Sapphire Glass",
    tuning: "Tanchjim Reference Hi-Fi Studio Monitoring Curve",
    impedance: "16Ω (±5% @1kHz)",
    sensitivity: "125dB/Vrms",
    frequencyResponse: "2Hz – 48kHz",
    cableTermination: "Modular 3.5mm SE & 4.4mm BAL / 0.78mm 2-Pin Silver-Plated Cable",
    squiglinkUrl: "https://squig.link/?share=Tanchjim_Nora",
  },
  "prod-tanchjim-bunny": {
    driverType: "DMT 4 Ultra Dual-Chamber Dynamic Driver with Titanium Dome Composite Diaphragm",
    material: "Ultra-Lightweight Transparent Medical-Grade PC Cavity with Stainless Steel Faceplate",
    tuning: "Harman-Inspired Warm-Balanced Vocal Curve with Ultra-Low THD (<0.05%)",
    impedance: "30Ω (±10% @1kHz)",
    sensitivity: "123dB/Vrms",
    frequencyResponse: "8Hz – 48kHz",
    cableTermination: "3.5mm SE / Type-C DSP with Built-in DAC (0.78mm 2-Pin Detachable)",
    squiglinkUrl: "https://squig.link/?share=Tanchjim_Bunny",
  },
  "prod-kiwi-cadenza": {
    driverType: "10mm Beryllium-Coated Diaphragm Dynamic Driver",
    material: "Medical-Grade 3D-Printed Resin Acoustic Housing",
    tuning: "Harman-Inspired Warm-Balanced Audiophile Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "110dB SPL/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Braided Copper",
    squiglinkUrl: "https://squig.link/?share=Kiwi_Ears_Cadenza",
  },
  "prod-earfun-air-pro-4": {
    driverType: "10mm Composite Dynamic Driver with Qualcomm QCC3091 SoC",
    material: "Ergonomic Matte Finish Shell (IPX5 Water Resistant)",
    tuning: "Snapdragon Sound Audiophile Warm-Balanced Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "105dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC Hi-Res Audio)",
    cableTermination: "Bluetooth 5.4 / aptX Lossless / LDAC / LC3 / Auracast",
    squiglinkUrl: "https://squig.link",
  },
  "prod-earfun-free-pro-3": {
    driverType: "7mm Wool Composite Dynamic Driver with Qualcomm QCC3072",
    material: "Lightweight Ergonomic Shell with Silicone Ear Hooks (IPX5)",
    tuning: "Snapdragon Sound Warm-Punchy Target",
    impedance: "16Ω (@1kHz)",
    sensitivity: "102dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (aptX Adaptive 96kHz)",
    cableTermination: "Bluetooth 5.3 / aptX Adaptive / LC3 / AAC / Wireless Qi",
    squiglinkUrl: "https://squig.link",
  },
  "prod-redmi-buds-5-pro": {
    driverType: "Coaxial Dual Driver (11mm Titanium Dynamic + 10mm Ceramic Piezo Tweeter)",
    material: "High-Gloss Polycarbonate with Vegan Leather Texture Case (IP54)",
    tuning: "Hi-Res Audio Wireless Coaxial Hybrid Target",
    impedance: "16Ω (@1kHz)",
    sensitivity: "108dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC 24-bit/96kHz)",
    cableTermination: "Bluetooth 5.3 / LDAC / AAC / SBC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  "prod-space-travel": {
    driverType: "13mm Enhanced Titanium-Dome Composite Dynamic Driver",
    material: "Transparent Sci-Fi Open-Cradle Shell Design",
    tuning: "VDSF (Virtual Diffuse Sound Field) Target Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "106dB/Vrms",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "Bluetooth 5.3 / AAC / SBC Wireless",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Space_Travel",
  },
  "prod-golden-ages": {
    driverType: "13mm Super Linear Full-Frequency Annular Planar Magnetic Driver",
    material: "Custom Retrospective Cassette-Player Aesthetic Shell",
    tuning: "Bionic Acoustic VDSF Reference Planar Target",
    impedance: "16Ω (@1kHz)",
    sensitivity: "110dB SPL/mW",
    frequencyResponse: "10Hz – 45kHz",
    cableTermination: "Bluetooth 5.3 / LDAC / LC3 / AAC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  "prod-wf1000xm5": {
    driverType: "8.4mm Dynamic Driver X Transducer",
    material: "Aerodynamic Polyurethane Resin with Noise Isolation Foam Tips (IPX4)",
    tuning: "Sony Audiophile Master Tuning with High-Res Audio Wireless",
    impedance: "16Ω (@1kHz)",
    sensitivity: "108dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC 990kbps)",
    cableTermination: "Bluetooth 5.3 / LDAC / LC3 / AAC / Qi Wireless Charging",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=WF-1000XM5",
  },
  "prod-airpods-pro2": {
    driverType: "Custom High-Excursion Apple Dynamic Driver with Custom High Dynamic Range Amplifier",
    material: "Precision Molded Gloss Polycarbonate (IP54 Dust & Water Resistant)",
    tuning: "Apple Computational Acoustic In-Ear Target",
    impedance: "24Ω (@1kHz)",
    sensitivity: "109dB SPL/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "Bluetooth 5.3 / Apple H2 Chip / MagSafe USB-C Wireless Qi",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=AirPods_Pro_2",
  },
  "prod-galaxy-buds2-pro": {
    driverType: "Coaxial 2-Way Custom Speaker (10mm Woofer + 5.3mm Tweeter)",
    material: "Soft-Touch Matte Aerodynamic Finish with IPX7 Water Resistance",
    tuning: "Harman Target In-Ear Precision Tuning (AKG Acoustics)",
    impedance: "16Ω (@1kHz)",
    sensitivity: "107dB SPL/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "Bluetooth 5.3 / SSC (Samsung Seamless Codec) / AAC / SBC / Wireless Qi",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Buds2_Pro",
  },
  "prod-redmi-buds-4-pro": {
    driverType: "Dual Dynamic (10mm Aluminum Woofer + 6mm Titanium Tweeter)",
    material: "Ergonomic Gloss Streamlined Housing (IP54)",
    tuning: "Xiaomi Sound Lab Hi-Res Acoustic Tuning",
    impedance: "24Ω (@1kHz)",
    sensitivity: "106dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC Hi-Res)",
    cableTermination: "Bluetooth 5.3 / LDAC / AAC / SBC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  "prod-moondrop-ultrasonic": {
    driverType: "13mm Sapphire Dynamic + FRA Balanced Armature Hybrid",
    material: "Precision Acoustic Cavity with Cyberpunk Charging Cradle",
    tuning: "VDSF Target Hybrid Reference Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "108dB/Vrms",
    frequencyResponse: "15Hz – 40kHz",
    cableTermination: "Bluetooth 5.3 / LDAC / LC3 / AAC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  "prod-chu3": {
    driverType: "10mm Al-Mg Alloy Composite Diaphragm Dynamic Driver",
    material: "Zinc Alloy Die-Cast Cavity with Brass CNC Nozzle",
    tuning: "PopAvg-DF (JM-1) Harman Reference Curve",
    impedance: "16Ω ± 15% (@1kHz)",
    sensitivity: "119dB/Vrms (@1kHz)",
    frequencyResponse: "12Hz – 50kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Detachable",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Chu_II",
  },
  "prod-aria2": {
    driverType: "10mm TiN Ceramic-Coated Spherical Dome Composite Diaphragm Dynamic Driver",
    material: "CNC Zinc Alloy Housing with Replaceable Brass Acoustic Nozzle",
    tuning: "Moondrop VDSF Target (Warm-Neutral)",
    impedance: "33Ω ± 15% (@1kHz)",
    sensitivity: "122dB/Vrms (@1kHz)",
    frequencyResponse: "16Hz – 22kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "Modular 3.5mm SE & 4.4mm Balanced / 0.78mm 2-Pin",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IEF_Neutral_Target,Aria_2",
  },
  "prod-dusk": {
    driverType: "2DD (HODDDUS) + 2BA + 2 Planar Micro-tweeters Tribrid Acoustic Architecture",
    material: "Medical-grade 3D Printed Resin Cavity with Carbon-Fiber Faceplate",
    tuning: "Crinacle Dusky Target + Interactive DSP Profiles via FreeDSP USB-C",
    impedance: "14.5Ω ± 15% (@1kHz)",
    sensitivity: "119dB/Vrms (@1kHz)",
    frequencyResponse: "10Hz – 24kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "Modular 3.5mm SE, 4.4mm Balanced & Type-C DSP Cable / 0.78mm 2-Pin",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IEF_Neutral_Target,Dusk_DSP",
  },
  "prod-sparxie": {
    driverType: "10mm Wood Dome Diaphragm Dynamic Driver (Variable-Impedance Damping)",
    material: "Lightweight Bean-Shaped Ergonomic Housing + Acrylic Stand & Accessories",
    tuning: "Moondrop VDSF Target Curve with 10-Band Online Interactive DSP",
    impedance: "32Ω ± 15%",
    sensitivity: "120dB/Vrms",
    frequencyResponse: "15Hz – 25kHz",
    cableTermination: "Bluetooth 6.0 (LHDC-V / LC3 / AAC / SBC Wireless)",
    squiglinkUrl: "https://shenzhenaudio.com/products/honkai-star-rail-x-moondrop-sparxie-rt-adaptive-anc-mini-hi-fi-tws",
  },
  "prod-mimisbrunnr": {
    driverType: "1 Dynamic Driver + 4 Balanced Armatures + 2 Sonion EST Tribrid",
    material: "German Medical-Grade 3D Resin with Stabilized Nebula Faceplate",
    tuning: "Reference Studio Mastering Neutral Curve",
    impedance: "22Ω (@1kHz)",
    sensitivity: "112dB/mW",
    frequencyResponse: "8Hz – 45kHz",
    cableTermination: "4.4mm Balanced 8-Core OCC Silver / 0.78mm 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  "prod-epz-g30": {
    driverType: "10mm Dual-Cavity Dynamic + 1 Custom Balanced Armature",
    material: "Ergonomic 3D Resin Shell with Shock-Absorbing Inner Chamber",
    tuning: "Tactical Audio Spatial V-Shape Curve",
    impedance: "16Ω (@1kHz)",
    sensitivity: "115dB/Vrms (@1kHz)",
    frequencyResponse: "20Hz – 28kHz",
    cableTermination: "3.5mm SE with HD Detachable Boom Mic / 0.78mm 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  "prod-wukong": {
    driverType: "1 LCP Dynamic Subwoofer + 6 Knowles/Sonion BA + 2 Sonion EST",
    material: "Hand-Crafted Gold-Leaf Inlay Resin with Titanium Acoustic Nozzle",
    tuning: "Mythic Reference Warm-Neutral Curve",
    impedance: "18Ω (@1kHz)",
    sensitivity: "110dB/mW",
    frequencyResponse: "5Hz – 50kHz",
    cableTermination: "Modular 3.5mm/4.4mm 8-Core Gold-Silver Alloy / 0.78mm 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  "prod-blessing3": {
    driverType: "2DD (Horizontally Opposed 10mm) + 4 Custom Balanced Armatures",
    material: "HeyGears DLP 3D Medical Resin with CNC Stainless Steel Faceplate",
    tuning: "VDSF Target Reference Harman-Neutral",
    impedance: "14.8Ω ± 15% (@1kHz)",
    sensitivity: "120dB/Vrms (@1kHz)",
    frequencyResponse: "10Hz – 30kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Detachable",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Blessing_3",
  },
  "prod-momentum4": {
    driverType: "42mm Audiophile-Inspired Dynamic Transducer",
    material: "Premium Fabric Headband with Ultra-Soft Memory Foam Cushions",
    tuning: "Sennheiser Signature Audiophile Warm Curve",
    impedance: "Active: 470Ω / Passive: 60Ω",
    sensitivity: "106dB SPL (1kHz / 0 dB FS)",
    frequencyResponse: "6Hz – 22kHz",
    cableTermination: "Bluetooth 5.2 aptX Adaptive / 3.5mm Analog / USB-C Digital",
    squiglinkUrl: "https://squig.link",
  },
  "prod-hd600": {
    driverType: "Acoustically Optimized Dynamic Transducer with Aluminum Voice Coils",
    material: "Marble-Pattern Resilient Chassis with Velvet Ear Cushions",
    tuning: "Diffuse-Field Linear Reference Target",
    impedance: "300Ω",
    sensitivity: "97dB/1Vrms",
    frequencyResponse: "12Hz – 40.5kHz",
    cableTermination: "3.5mm SE with 6.35mm Screw-On Adapter / Dual 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  "prod-ier-z1r": {
    driverType: "HD Hybrid Driver System (12mm Dynamic + 5mm Super Tweeter + 1 BA)",
    material: "Zirconium Alloy Housing with Perlage-Finished Faceplate",
    tuning: "Sony Signature Atmospheric Deep Warm V-Shape",
    impedance: "40Ω (@1kHz)",
    sensitivity: "103dB/mW",
    frequencyResponse: "3Hz – 100kHz",
    cableTermination: "Modular 3.5mm & 4.4mm Balanced Silver-Coated OFC",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IER-Z1R",
  },
  "prod-ier-m9": {
    driverType: "5 Balanced Armature System with Magnesium Inner Housing",
    material: "Magnesium Alloy Inner Housing with Carbon Fiber Faceplates",
    tuning: "Clinical Soundstage Monitoring Target",
    impedance: "20Ω (@1kHz)",
    sensitivity: "103dB/mW",
    frequencyResponse: "5Hz – 40kHz",
    cableTermination: "3.5mm SE & 4.4mm Balanced Silver-Coated OFC",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IER-M9",
  },
  "prod-monarch-mk3": {
    driverType: "2DD (IMPACT2 Isobaric Subwoofer) + 6 BA + 2 Sonion EST Tribrid",
    material: "Handmade Medical-Grade Resin with Chameleon Galaxy Faceplate",
    tuning: "Monarch Reference Studio Audiophile Target",
    impedance: "20Ω (@1kHz)",
    sensitivity: "99dB/mW",
    frequencyResponse: "20Hz – 40kHz",
    cableTermination: "Modular Smart-Switch 3.5mm/4.4mm Silver-Plated Cable",
    squiglinkUrl: "https://squig.link/?share=Monarch_MKIII",
  },
  "prod-ie600": {
    driverType: "7mm TrueResponse Dynamic Transducer with D2CA Dual Resonators",
    material: "3D-Printed AMLOY-ZR01 Amorphous Zirconium Metal",
    tuning: "Sennheiser Holographic Detail V-Shape",
    impedance: "18Ω",
    sensitivity: "118dB SPL (1kHz, 1Vrms)",
    frequencyResponse: "7Hz – 48kHz",
    cableTermination: "Para-aramid Reinforced Cable with MMCX Gold Plated",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IE600",
  },
  "prod-variations": {
    driverType: "1DD (10mm LCP) + 2 Softears BA + 2 Sonion EST Tribrid",
    material: "HeyGears DLP Medical Resin with Matte Stainless Steel Faceplate",
    tuning: "VDSF Target 2020 Harman-Neutral Target",
    impedance: "15.2Ω ± 15% (@1kHz)",
    sensitivity: "118dB/Vrms (@1kHz)",
    frequencyResponse: "9Hz – 35kHz",
    cableTermination: "Modular 3.5mm/4.4mm 6N OCC Single Crystal Copper",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Variations",
  },
  "prod-waner": {
    driverType: "10mm High-Performance PET Diaphragm Dynamic Driver",
    material: "Acoustic Polycarbonate Cavity with Traditional Chinese Pattern Faceplate",
    tuning: "Smooth Warm-Neutral Vocal Target",
    impedance: "20Ω (@1kHz)",
    sensitivity: "107dB (@1kHz)",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "0.78mm 2-Pin 4-Core OFC Oxygen-Free Copper",
    squiglinkUrl: "https://squig.link/?share=Tangzu_Waner",
  },
  "prod-zero-red": {
    driverType: "Dual Dynamic Driver (10mm Subwoofer + 7.8mm Tweeter/Midrange)",
    material: "HeyGears DLP 3D Medical Resin with Anodized Aluminum Faceplate",
    tuning: "Crinacle Target with 10Ω Bass Impedance Adapter",
    impedance: "17.5Ω ± 15% (@1kHz)",
    sensitivity: "117.5dB/Vrms (@1kHz)",
    frequencyResponse: "20Hz – 20.5kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Silver-Plated Cable",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Zero_Red",
  },
};


export const KNOWN_CLEAN_NAMES: Record<string, string> = {
  "prod-waner-sg2": "Tangzu Wan'er SG 2",
  "prod-waner-redlion": "Tangzu Wan'er SG 2 Red Lion",
  "prod-tanchjim-nora": "Tanchjim Nora",
  "prod-tanchjim-bunny": "Tanchjim Bunny",
  "prod-chu3": "Moondrop CHU III",
  "prod-aria2": "Moondrop Aria 2",
  "prod-dusk": "Moondrop x Crinacle Dusk",
  "prod-sparxie": "Moondrop Sparxie TWS",
  "prod-mimisbrunnr": "Mimisbrunnr Flagship",
  "prod-epz-g30": "EPZ G30",
  "prod-wukong": "Tangzu WuKong",
  "prod-momentum4": "Sennheiser Momentum 4",
  "prod-hd600": "Sennheiser HD 600",
  "prod-blessing3": "Moondrop Blessing 3",
  "prod-ier-z1r": "Sony IER-Z1R",
  "prod-ier-m9": "Sony IER-M9",
  "prod-monarch-mk3": "Thieaudio Monarch MKIII",
  "prod-nanna-2": "Kinera Imperial Nanna",
  "prod-ie600": "Sennheiser IE 600",
  "prod-variations": "Moondrop Variations",
  "prod-u12t": "64 Audio U12t",
  "prod-ie900": "Sennheiser IE 900",
  "prod-ares-s": "Effect Audio Ares S",
  "prod-mojo2": "Chord Mojo 2",
  "prod-solaris": "Campfire Audio Solaris",
  "prod-diva": "Elysian Acoustic Diva",
  "prod-maestro-mini": "FatFreq Maestro Mini",
  "prod-quintet": "Kiwi Ears Quintet",
  "prod-ea1000": "Simgot EA1000 Fermat",
  "prod-s12pro": "Letshuoer S12 Pro",
  "prod-waner": "Tangzu Wan'er S.G",
  "prod-nezha": "Tangzu Nezha",
  "prod-zetian-wu": "Tangzu Zetian Wu",
  "prod-shimin-li": "Tangzu Shimin Li",
  "prod-arya": "HiFiMAN Arya Stealth",
  "prod-hd800s": "Sennheiser HD 800 S",
  "prod-wf1000xm5": "Sony WF-1000XM5",
  "prod-space-travel": "Moondrop Space Travel",
  "prod-airpods-pro2": "Apple AirPods Pro 2",
  "prod-eah-az80": "Technics EAH-AZ80",
  "prod-wh1000xm5": "Sony WH-1000XM5",
  "prod-focal-bathys": "Focal Bathys",
  "prod-m50x-bt2": "Audio-Technica M50xBT2",
  "prod-meze-109pro": "Meze 109 PRO",
  "prod-fiio-btr7": "FiiO BTR7",
  "prod-ifi-goblu": "iFi Audio GO blu",
  "prod-qudelix-5k": "Qudelix-5K DAC",
  "prod-dawn-pro": "Moondrop Dawn Pro",
  "prod-dx3-pro-plus": "Topping DX3 Pro+",
  "prod-zero-red": "Truthear Crinacle ZERO:RED",
  "prod-7hz-zero": "7Hz Salnotes Zero",
  "prod-kiwi-cadenza": "Kiwi Ears Cadenza",
  "prod-earfun-air-pro-4": "EarFun Air Pro 4",
  "prod-earfun-free-pro-3": "EarFun Free Pro 3",
  "prod-redmi-buds-5-pro": "Redmi Buds 5 Pro",
  "prod-redmi-buds-4-pro": "Redmi Buds 4 Pro",
  "prod-golden-ages": "Moondrop Golden Ages",
  "prod-moondrop-ultrasonic": "Moondrop Ultrasonic",
  "prod-galaxy-buds2-pro": "Samsung Galaxy Buds2 Pro",
};

/**
 * Ensures product name is clean and bounded to 2-4 words.
 * Strips verbose marketing/category suffixes ("High-Performance Dynamic In-Ear Monitor", etc.)
 */
export function cleanProductName(name: string, id?: string): string {
  if (id && KNOWN_CLEAN_NAMES[id]) {
    return KNOWN_CLEAN_NAMES[id];
  }

  if (id) {
    const canonicalId = ID_ALIASES[id.toLowerCase()];
    if (canonicalId && KNOWN_CLEAN_NAMES[canonicalId]) {
      return KNOWN_CLEAN_NAMES[canonicalId];
    }
  }

  if (!name) return "";

  // Check matching by ID in fallback catalog
  const fallback = FALLBACK_CATALOG?.find(
    (p) => (id && p.id === id) || p.name.toLowerCase() === name.toLowerCase()
  );
  if (fallback && fallback.name) {
    const fbWords = fallback.name.split(/\s+/).length;
    if (fbWords >= 2 && fbWords <= 4) {
      return fallback.name;
    }
  }

  let cleaned = name
    .trim()
    .replace(/\s*\([^)]*\)/g, "") // remove parenthetical specs like (USB-C)
    .replace(
      /\b(High-Performance|Dynamic In-Ear Monitor|In-Ear Monitor|Stage Monitor|Audiophile Headphones|Wireless Noise Canceling|True Wireless ANC|True Wireless|Open-Back|Closed-Back|Gaming & Studio|Gaming &|Multi-Driver|Beryllium Dynamic|Planar Magnetic|Tribrid|Quadbrid|Dual Dynamic|Single Dynamic|Sub-bass Cannon|Masterpiece|Reference Headphone|Reference Flagship|Reference|Headphones?|Earphones?|Earbuds?|IEM|TWS|ANC)\b/gi,
      ""
    )
    .replace(/[\s\-_&/]+$/g, "") // strip trailing dangling connectors
    .replace(/\s+/g, " ")
    .trim();

  const words = cleaned.split(/\s+/);
  if (words.length > 4) {
    return words.slice(0, 4).join(" ");
  }
  return cleaned.length >= 2 ? cleaned : name;
}

export type AllowedBadge = "New Arrival" | "Best Seller" | "Top Rated" | "Hype Audiophile" | string;

/**
 * Computes a truthful, metric-driven badge for a product:
 * - Explicit badges like "New Arrival", "Hype Audiophile", "Best Seller" take precedence.
 * - "Top Rated": Strictly requires authentic reviews (reviews >= 1) AND high rating (rating >= 4.5).
 *   A product with 0 reviews can NEVER be "Top Rated".
 * - "Best Seller": Products with verified high sales (sales >= 10) or marked best seller.
 * - "New Arrival": New releases, products marked as new arrival, or newly listed products with 0 reviews.
 */
export function computeDynamicProductBadge(params: {
  rawBadge?: string | null;
  rating?: number | null;
  reviews?: number | null;
  salesCount?: number | null;
  createdAt?: string | null;
}): AllowedBadge | undefined {
  const reviewsCount = Number(params.reviews) || 0;
  const ratingScore = Number(params.rating) || 0;
  const sales = Number(params.salesCount) || 0;
  const raw = (params.rawBadge || "").trim();
  const rawLower = raw.toLowerCase().replace(/[\-_]/g, " ");

  // 1. Explicit curated or catalog badges take priority if provided
  if (rawLower === "new arrival") return "New Arrival";
  if (rawLower === "hype audiophile") return "Hype Audiophile";
  if (rawLower === "best seller" || rawLower === "bestseller") return "Best Seller";
  if (raw && rawLower !== "top rated" && rawLower !== "toprated") return raw;

  // 2. TOP RATED: Only earned if there are real reviews and rating >= 4.5
  if (reviewsCount > 0 && ratingScore >= 4.5) {
    return "Top Rated";
  }

  // 3. BEST SELLER: Verified high volume
  if (sales >= 10) {
    return "Best Seller";
  }

  // 4. NEW ARRIVAL: Explicit new arrival, or fallback for new catalog items / zero-review releases
  if (
    (rawLower === "top rated" && reviewsCount === 0) ||
    (rawLower === "toprated" && reviewsCount === 0)
  ) {
    return "New Arrival";
  }

  return undefined;
}

/**
 * Normalizes allowed badges dynamically based on rating and reviews
 */
export function normalizeAllowedBadge(
  badge?: string | null,
  rating?: number | null,
  reviews?: number | null
): AllowedBadge | undefined {
  return computeDynamicProductBadge({
    rawBadge: badge,
    rating,
    reviews,
  });
}

/**
 * Safely parses stock values without corrupting legitimate 0 (out of stock) values.
 * Using `Number(val) || 10` is buggy because 0 is falsy and converts to 10.
 */
export function safeParseStock(val: any, fallbackVal: number = 0): number {
  if (val === undefined || val === null || val === "") return fallbackVal;
  const num = Number(val);
  return isNaN(num) ? fallbackVal : Math.max(0, num);
}

// In-memory live store for recalculated ratings from authentic buyer reviews (starts at 0)
const productRatingOverrides: Map<string, { rating: number; reviews: number }> = new Map();

/**
 * Record a new authentic buyer review score for a product and recalculate dynamic rating average
 */
export function recordProductReviewScore(
  productId: string,
  newRating: number
): { rating: number; reviews: number } {
  const cleanId = (productId || "").trim().toLowerCase();

  const existing = productRatingOverrides.get(cleanId);
  const currentRating = existing ? existing.rating : 0;
  const currentReviews = existing ? existing.reviews : 0;

  const updatedReviews = currentReviews + 1;
  const updatedRating =
    currentReviews === 0
      ? newRating
      : Math.round(((currentRating * currentReviews + newRating) / updatedReviews) * 10) / 10;

  const result = { rating: updatedRating, reviews: updatedReviews };
  productRatingOverrides.set(cleanId, result);
  return result;
}

export function getProductRatingScore(
  productId: string
): { rating: number; reviews: number } | null {
  return productRatingOverrides.get((productId || "").trim().toLowerCase()) || null;
}

/**
 * Resolves product image: preserves valid Supabase links, remote URLs, or local assets.
 * Only if the image URL is missing/empty does it provide a contextual fallback.
 */
export function resolveOfflineImage(
  url?: string | null,
  category?: string,
  name?: string,
  id?: string
): string {
  // Preserve valid, reachable URLs directly; fall back locally for missing or known-dead URLs
  if (isValidImageUrl(url)) {
    return url.trim();
  }

  const n = (name || id || "").toLowerCase();
  const c = (category || "").toLowerCase();

  // Model & Brand specific local offline mappings (only used if image is completely missing!)
  if (n.includes("aria")) return "/images/Headphone-Zone-Moondrop-Chu-II-02.jpg";
  if (n.includes("chu iii") || n.includes("chu 3")) return "/images/transparent/chu3-transparent.png";
  if (n.includes("chu")) return "/images/Headphone-Zone-Moondrop-Chu-II-01.jpg";
  if (n.includes("dusk")) return "/images/chu3-preview-1.webp";
  if (n.includes("sparxie")) return "/images/collab-sparxie-earbuds.png";
  if (n.includes("red lion") || n.includes("redlion")) return "/images/transparent/waner-redlion-transparent.png";
  if (n.includes("wan'er") || n.includes("waner")) return "/images/transparent/waner-sg-transparent.png";
  if (n.includes("cadenza")) return "/images/transparent/cadenza-transparent.png";
  if (n.includes("7hz") || n.includes("salnotes") || (n.includes("zero") && !n.includes("red"))) return "/images/transparent/7hz-zero-transparent.png";
  if (n.includes("zero:red") || n.includes("zero red")) return "/images/Headphone-Zone-Truthear-x-Crinacle-ZERO-BLUE2-Withmic-unboxing-grid-image-02.webp";
  if (n.includes("mimisbrunnr")) return "/figma/prod-mimisbrunnr.png";
  if (n.includes("g30") || n.includes("epz")) return "/figma/prod-epz-g30.png";
  if (n.includes("wukong")) return "/figma/prod-wukong.png";
  if (n.includes("sennheiser") || n.includes("ie 900") || n.includes("ie900") || n.includes("ie 600") || n.includes("ie600") || n.includes("hd 800") || n.includes("hd800")) {
    return "/figma/sennheiser-main.png";
  }
  if (n.includes("nora")) return "/images/tanchjim-nora.webp";
  if (n.includes("bunny")) return "/images/tanchjim-bunny.webp";
  if (n.includes("space travel") || n.includes("spacetravel")) return "/images/transparent/space-travel-transparent.png";

  // Category specific local mappings (only used if image is completely missing!)
  if (
    c.includes("wireless") ||
    c.includes("tws") ||
    n.includes("airpods") ||
    n.includes("buds") ||
    n.includes("wf-1000") ||
    n.includes("earfun") ||
    n.includes("golden ages") ||
    n.includes("ultrasonic")
  ) {
    return "/images/transparent/space-travel-transparent.png";
  }

  if (c.includes("headphone") || n.includes("wh-1000") || n.includes("bathys") || n.includes("max") || n.includes("arya") || n.includes("109 pro") || n.includes("m50x")) {
    return "/figma/sennheiser-sec.png";
  }

  if (c.includes("cable") || c.includes("accessories") || n.includes("ares s")) {
    return "/images/Headphone-Zone-Moondrop-Chu-II-06.jpg";
  }

  if (c.includes("dac") || c.includes("amp") || n.includes("mojo") || n.includes("btr") || n.includes("dawn") || n.includes("dx3") || n.includes("qudelix") || n.includes("go blu")) {
    return "/figma/prod-epz-g30.png";
  }

  // Universal clean fallback
  return "/images/fallback-product.svg";
}

/**
 * Resolves an array of product images: preserves all valid Supabase links and local URLs.
 * Only fills with fallbacks if no images exist.
 */
export function resolveOfflineImages(
  images: string[] | undefined,
  category?: string,
  name?: string,
  id?: string
): string[] {
  const result = parseImagesField(images);

  if (result.length > 0) {
    return result;
  }

  // Only if no valid images exist at all, provide a single clean fallback
  const primary = resolveOfflineImage(undefined, category, name, id);
  return [primary];
}

export function enhanceProductWithSpecs(product: CatalogProduct): CatalogProduct {
  const norm = product.id.toLowerCase().replace(/[^a-z0-9]/g, "");
  const norm3 = norm.replace(/iii/g, "3").replace(/ii/g, "2");
  let matchedSpecs = PRODUCT_SPECS_MAP[product.id];

  if (!matchedSpecs) {
    const key = Object.keys(PRODUCT_SPECS_MAP).find((k) => {
      const kNorm = k.toLowerCase().replace(/[^a-z0-9]/g, "");
      const kNorm3 = kNorm.replace(/iii/g, "3").replace(/ii/g, "2");
      const kWords = k.replace("prod-", "").replace(/-/g, " ");
      const pNameNorm = product.name.toLowerCase().replace(/\biii\b/g, "3").replace(/\bii\b/g, "2");
      return (
        k === product.id ||
        norm === kNorm ||
        norm3 === kNorm3 ||
        norm3.includes(kNorm3) ||
        kNorm3.includes(norm3) ||
        product.name.toLowerCase().includes(kWords) ||
        pNameNorm.includes(kWords)
      );
    });
    if (key) matchedSpecs = PRODUCT_SPECS_MAP[key];
  }

  // Fallback defaults based on acoustics
  const isWirelessProduct =
    product.category.includes("WIRELESS") ||
    product.category.includes("TWS") ||
    (product.name && product.name.toLowerCase().includes("tws")) ||
    (product.name && product.name.toLowerCase().includes("buds")) ||
    (product.cableTermination && (product.cableTermination.toLowerCase().includes("bluetooth") || product.cableTermination.toLowerCase().includes("wireless")));

  const defaultDriver = isWirelessProduct
    ? "High-Resolution Composite Dynamic Transducer"
    : product.category.includes("HEADPHONE")
    ? "Acoustically Optimized Dynamic Transducer"
    : product.category.includes("CABLE")
    ? "High-Purity Single-Crystal OCC Upgrade Cable"
    : product.category.includes("DAC")
    ? "Dual High-Performance Audio DAC Architecture"
    : "10mm High-Performance Dynamic Acoustic Driver";

  const defaultMaterial = isWirelessProduct
    ? "Ergonomic Acoustic Polymer (IPX4/IPX5 Water Resistant)"
    : product.category.includes("HEADPHONE")
    ? "Aircraft-Grade Aluminum & Memory Foam"
    : product.category.includes("CABLE")
    ? "Ultra-Flexible Braided PVC & Metal Splitter"
    : "Medical-Grade 3D Printed Resin / Anodized Aluminum";

  const defaultCableTermination = isWirelessProduct
    ? "Bluetooth 5.3 / AAC / SBC / LDAC Wireless"
    : product.category.includes("DAC")
    ? "USB Type-C Digital / 3.5mm SE & 4.4mm Balanced"
    : product.category.includes("HEADPHONE")
    ? "3.5mm SE with 6.35mm Adapter / Detachable Cable"
    : "3.5mm Single-Ended / 0.78mm 2-Pin";

  const defaultSquiglink = product.squiglinkUrl || (product.category.includes("IN-EAR") ? `https://squig.link/?share=${encodeURIComponent(product.name.replace(/\s+/g, "_"))}` : "https://squig.link");

  // Find fallback match if available to preserve badge, ratings, and gallery images
  const fallbackMatch = typeof findFallbackMatch === "function"
    ? findFallbackMatch(product.id, product.name)
    : FALLBACK_CATALOG?.find(
        (p) => p.id === product.id || p.name.toLowerCase() === product.name.toLowerCase()
      );

  const cleanedTitle = cleanProductName(product.name, product.id);
  const ratingOverride = productRatingOverrides.get(product.id.toLowerCase());
  const liveReviews = ratingOverride ? ratingOverride.reviews : (product.reviews !== undefined ? product.reviews : (fallbackMatch?.reviews ?? 0));
  const liveRating = ratingOverride ? ratingOverride.rating : (liveReviews === 0 ? 0 : (product.rating ?? fallbackMatch?.rating ?? 0));

  // Build robust deduplicated multi-image list
  let rawImages = Array.isArray(product.images) && product.images.length > 0
    ? product.images
    : [product.image].filter(Boolean);
  rawImages = Array.from(new Set(rawImages.filter((img) => typeof img === "string" && img.trim().length > 0)));

  // If product has no images at all, check if a known fallback match has authentic images
  if (rawImages.length === 0 && fallbackMatch?.images && fallbackMatch.images.length > 0) {
    rawImages = [...fallbackMatch.images];
  }

  // Preserve authentic image URLs (from Supabase or local assets)
  const productImages = resolveOfflineImages(rawImages, product.category, product.name, product.id);
  const primaryImage = product.image
    ? resolveOfflineImage(product.image, product.category, product.name, product.id)
    : (productImages[0] || resolveOfflineImage(undefined, product.category, product.name, product.id));

  // Ensure wireless products NEVER have cable terminations
  const finalCableTermination = isWirelessProduct
    ? (matchedSpecs?.cableTermination || (product.cableTermination && !product.cableTermination.toLowerCase().includes("pin") && !product.cableTermination.toLowerCase().includes("3.5mm") ? product.cableTermination : defaultCableTermination))
    : (product.cableTermination || matchedSpecs?.cableTermination || defaultCableTermination);

  return {
    ...product,
    name: cleanedTitle,
    images: productImages,
    image: primaryImage,
    badge: normalizeAllowedBadge(product.badge || fallbackMatch?.badge, liveRating, liveReviews),
    rating: liveRating,
    reviews: liveReviews,
    driverType: product.driverType || matchedSpecs?.driverType || defaultDriver,
    material: product.material || matchedSpecs?.material || defaultMaterial,
    tuning: product.tuning || matchedSpecs?.tuning || `${product.soundSignature ? product.soundSignature.replace(/_/g, " ") : "NEUTRAL"} Audiophile Target Curve`,
    impedance: product.impedance || matchedSpecs?.impedance || "16Ω - 32Ω (@1kHz)",
    sensitivity: product.sensitivity || matchedSpecs?.sensitivity || "108dB - 119dB SPL/mW",
    frequencyResponse: product.frequencyResponse || matchedSpecs?.frequencyResponse || "20Hz – 20kHz",
    cableTermination: finalCableTermination,
    squiglinkUrl: product.squiglinkUrl || matchedSpecs?.squiglinkUrl || defaultSquiglink,
  };
}

export const FALLBACK_CATALOG: CatalogProduct[] = [
  {
    id: "prod-chu3",
    name: "Moondrop CHU III",
    price: 24.99,
    stock: 120,
    experienceLevel: "BEGINNER",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Jakarta Pusat",
    description: "Next-generation 10mm high-performance composite diaphragm dynamic driver with alloy casting acoustic cavity, brass CNC acoustic nozzle, and interchangeable cable design. Delivers pure acoustic clarity and neutral reference sound.",
    images: [
      "/images/transparent/chu3-transparent.png",
      "/images/chu3-preview-1.webp",
      "/images/chu3-preview-2.webp",
      "/images/Headphone-Zone-Moondrop-Chu-III-Homepage-Desktop-Banner-02.webp",
      "/images/Headphone-Zone-Moondrop-Chu-II-01.jpg",
    ],
    image: "/images/transparent/chu3-transparent.png",
    rating: 0,
    reviews: 0,
    badge: "New Arrival",
    inStock: true,
    preOrder: false,
    driverType: "10mm Al-Mg Alloy Composite Diaphragm Dynamic Driver",
    material: "Zinc Alloy Die-Cast Cavity with Brass CNC Nozzle",
    tuning: "PopAvg-DF (JM-1) Harman Reference Curve",
    impedance: "16Ω ± 15% (@1kHz)",
    sensitivity: "119dB/Vrms (@1kHz)",
    frequencyResponse: "12Hz – 50kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Detachable",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Chu_II",
  },
  {
    id: "prod-aria2",
    name: "Moondrop Aria 2",
    price: 89.99,
    stock: 28,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Jakarta Pusat",
    description: "Generasi kedua dari seri legendaris Aria. Moondrop Aria 2 mengadopsi struktur dynamic driver paten terbaru dengan diafragma komposit kubah keramik TiN, housing CNC zinc alloy berkualiatas tinggi, nozzle kuningan yang dapat diganti, serta kabel hybrid modular 3.5mm dan 4.4mm seimbang bawaan.",
    images: [
      "https://cdn.shopify.com/s/files/1/0153/8863/files/Headphone-Zone-Moondrop-Aria2-Gallary-01.jpg",
      "https://www.linsoul.com/cdn/shop/files/PHI_5184.jpg",
    ],
    image: "https://cdn.shopify.com/s/files/1/0153/8863/files/Headphone-Zone-Moondrop-Aria2-Gallary-01.jpg",
    rating: 4.9,
    reviews: 184,
    badge: "Popular",
    inStock: true,
    preOrder: false,
    driverType: "10mm TiN Ceramic-Coated Spherical Dome Composite Diaphragm Dynamic Driver",
    material: "CNC-Milled Zinc Alloy Cavity + Replaceable Brass Acoustic Nozzle",
    tuning: "Moondrop VDSF Target Response (Warm-Neutral)",
    impedance: "33Ω ± 15% (@1kHz)",
    sensitivity: "122dB/Vrms (@1kHz)",
    frequencyResponse: "16Hz – 22kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "Modular 3.5mm Single-Ended & 4.4mm Balanced / 0.78mm 2-Pin",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IEF_Neutral_Target,Aria_2",
  },
  {
    id: "prod-dusk",
    name: "Moondrop x Crinacle Dusk",
    price: 359,
    stock: 24,
    experienceLevel: "ENTHUSIAST",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Jakarta Pusat",
    description: "Kolaborasi legendaris Moondrop dan Crinacle menghadirkan penerus Dusk terhebat. Mengusung konfigurasi 2DD HODDDUS (Horizontally Opposed Double Dynamic Driver) + 2 Balanced Armatures kustom + 2 Planar Micro-tweeters dalam arsitektur tribrid revolusioner dengan modul kabel USB-C FreeDSP.",
    images: [
      "/images/chu3-preview-1.webp",
      "/images/chu3-preview-2.webp",
      "/images/transparent/chu3-transparent.png",
      "/model-iem-untuk-hero.webp",
    ],
    image: "/images/chu3-preview-1.webp",
    rating: 5.0,
    reviews: 142,
    badge: "Hype Audiophile",
    inStock: true,
    preOrder: false,
    driverType: "2DD (HODDDUS) + 2BA + 2 Planar Micro-tweeters Tribrid Acoustic Architecture",
    material: "Medical-grade 3D Printed Resin Cavity with Matte Carbon-Fiber Faceplate",
    tuning: "Crinacle Dusky Target + Interactive DSP Profiles via FreeDSP USB-C",
    impedance: "14.5Ω ± 15% (@1kHz)",
    sensitivity: "119dB/Vrms (@1kHz)",
    frequencyResponse: "10Hz – 24kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "Modular 3.5mm SE, 4.4mm Balanced & Type-C DSP Cable / 0.78mm 2-Pin",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=IEF_Neutral_Target,Dusk_DSP",
  },
  {
    id: "prod-sparxie",
    name: "HONKAI: STAR RAIL × MOONDROP Sparxie RT-Adaptive ANC Mini Hi-Fi TWS",
    price: 89.99,
    stock: 45,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "NEUTRAL",
    category: "WIRELESS",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Jakarta Pusat",
    description: "Kolaborasi resmi HoYoverse Honkai: Star Rail bersama Moondrop menghadirkan TWS audiophile edisi karakter Sparkle. Ditenagai chip cerdas 22nm Moondrop TWS-2 dengan RT-Adaptive ANC, driver dinamis wood-dome 10mm bersuspensi redaman impedansi variabel, mode latensi rendah 60ms, DSP parametrik EQ 10-band, serta suara pemandu eksklusif karakter Sparkle.",
    images: [
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/1_588ae6a9-9f9c-4160-8013-ec97beac8304.jpg?v=1788923488",
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/2_1_7b581902-261e-4cca-bd6b-46748f5aeced.jpg?v=1788923488",
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/3_62fecbd2-4dd0-484b-bd8c-b8ba823fddd4.png?v=1788945301",
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/4_66b9f32c-4eab-4548-b25b-8023de73db1b.png?v=1788945301",
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/3_1.jpg?v=1788944736",
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/4_062093d4-8311-41b0-a342-e361763f6d48.jpg?v=1788944734",
      "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/5_391b222b-4ca9-421f-8f9d-1812f65175c6.jpg?v=1788945301",
    ],
    image: "https://cdn.shopify.com/s/files/1/0013/3896/6076/files/1_588ae6a9-9f9c-4160-8013-ec97beac8304.jpg?v=1788923488",
    rating: 5.0,
    reviews: 148,
    inStock: true,
    preOrder: true,
    driverType: "10mm Wood Dome Diaphragm Dynamic Driver (Variable-Impedance Damping)",
    material: "Lightweight Bean-Shaped Ergonomic Housing + Acrylic Stand & Accessories",
    tuning: "Moondrop VDSF Target Curve with 10-Band Online Interactive DSP",
    impedance: "32Ω ± 15%",
    sensitivity: "120dB/Vrms",
    frequencyResponse: "15Hz – 25kHz",
    cableTermination: "Bluetooth 6.0 (LHDC-V / LC3 / AAC / SBC Wireless)",
    squiglinkUrl: "https://shenzhenaudio.com/products/honkai-star-rail-x-moondrop-sparxie-rt-adaptive-anc-mini-hi-fi-tws",
  },
  {
    id: "prod-mimisbrunnr",
    name: "Mimisbrunnr Flagship",
    price: 899,
    stock: 15,
    experienceLevel: "FLAGSHIP",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "MIMISBRUNNR",
    storeName: "CSI Zone",
    storeCity: "Surabaya",
    description: "Ultra-high-end flagship acoustic monitor named after the mythical well of wisdom. Multi-driver electrostatic hybrid architecture in an artisan resin cavity for transcendent resolution, expansive 3D stage depth, and sublime tonal neutrality.",
    images: ["https://kineraaudio.com/cdn/shop/files/DSCF4788_shopify.jpg?v=1784182557&width=1400", "/figma/prod-mimisbrunnr.png"],
    image: "https://kineraaudio.com/cdn/shop/files/DSCF4788_shopify.jpg?v=1784182557&width=1400",
    rating: 5.0,
    reviews: 34,
    badge: "New Arrival",
    inStock: true,
    preOrder: false,
    driverType: "1 Dynamic Driver + 4 Balanced Armatures + 2 Sonion EST Tribrid",
    material: "German Medical-Grade 3D Resin with Stabilized Nebula Faceplate",
    tuning: "Reference Studio Mastering Neutral Curve",
    impedance: "22Ω (@1kHz)",
    sensitivity: "112dB/mW",
    frequencyResponse: "8Hz – 45kHz",
    cableTermination: "4.4mm Balanced 8-Core OCC Silver / 0.78mm 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-epz-g30",
    name: "EPZ G30",
    price: 92,
    stock: 60,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "V_SHAPE",
    category: "IN-EAR MONITORS",
    brand: "EPZ",
    storeName: "EPZ Official Store",
    storeCity: "Surabaya",
    description: "Engineered specifically for competitive esports positioning and high-impact dynamic audio with dual-cavity composite dynamic driver and balanced armature setup for pinpoint tactical soundscapes.",
    images: ["https://epzaudio.com/cdn/shop/files/G30-2.png?v=1772096974&width=2000", "/figma/prod-epz-g30.png"],
    image: "https://epzaudio.com/cdn/shop/files/G30-2.png?v=1772096974&width=2000",
    rating: 4.8,
    reviews: 86,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "10mm Dual-Cavity Dynamic + 1 Custom Balanced Armature",
    material: "Ergonomic 3D Resin Shell with Shock-Absorbing Inner Chamber",
    tuning: "Tactical Audio Spatial V-Shape Curve",
    impedance: "16Ω (@1kHz)",
    sensitivity: "115dB/Vrms (@1kHz)",
    frequencyResponse: "20Hz – 28kHz",
    cableTermination: "3.5mm SE with HD Detachable Boom Mic / 0.78mm 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-wukong",
    name: "Tangzu WuKong",
    price: 2150,
    stock: 8,
    experienceLevel: "FLAGSHIP",
    soundSignature: "WARM",
    category: "IN-EAR MONITORS",
    brand: "TANGZU",
    storeName: "TANGZU Audio Official Store",
    storeCity: "Yogyakarta",
    description: "Tangzu's pinnacle acoustic creation inspired by the legendary Sun Wukong. 1DD + 6BA + 2EST tribrid architecture in hand-carved gold-leaf artisan housing, offering regal midrange richness and effortless treble extension.",
    images: ["https://cdn.shopify.com/s/files/1/0983/2235/0396/files/8-Tangzu-The-King-Wukong.jpg?v=1737358784", "/figma/prod-wukong.png"],
    image: "https://cdn.shopify.com/s/files/1/0983/2235/0396/files/8-Tangzu-The-King-Wukong.jpg?v=1737358784",
    rating: 5.0,
    reviews: 29,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "1 LCP Dynamic Subwoofer + 6 Knowles/Sonion BA + 2 Sonion EST",
    material: "Hand-Crafted Gold-Leaf Inlay Resin with Titanium Acoustic Nozzle",
    tuning: "Mythic Reference Warm-Neutral Curve",
    impedance: "18Ω (@1kHz)",
    sensitivity: "110dB/mW",
    frequencyResponse: "5Hz – 50kHz",
    cableTermination: "Modular 3.5mm/4.4mm 8-Core Gold-Silver Alloy / 0.78mm 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-momentum4",
    name: "Sennheiser Momentum 4",
    price: 349.95,
    stock: 35,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "WARM",
    category: "HEADPHONES",
    brand: "SENNHEISER",
    storeName: "Sennheiser Official Store",
    storeCity: "Jakarta Selatan",
    description: "Signature Sennheiser audiophile transducer system with adaptive hybrid noise cancellation, crystal-clear calls, 60-hour battery life, and high-resolution sound with aptX Adaptive codec support.",
    images: ["/figma/sennheiser-sec.png"],
    image: "/figma/sennheiser-sec.png",
    rating: 4.8,
    reviews: 215,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "42mm Audiophile-Inspired Dynamic Transducer",
    material: "Premium Fabric Headband with Ultra-Soft Memory Foam Cushions",
    tuning: "Sennheiser Signature Audiophile Warm Curve",
    impedance: "Active: 470Ω / Passive: 60Ω",
    sensitivity: "106dB SPL (1kHz / 0 dB FS)",
    frequencyResponse: "6Hz – 22kHz",
    cableTermination: "Bluetooth 5.2 aptX Adaptive / 3.5mm Analog / USB-C Digital",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-hd600",
    name: "Sennheiser HD 600",
    price: 449.95,
    stock: 25,
    experienceLevel: "ENTHUSIAST",
    soundSignature: "NEUTRAL",
    category: "HEADPHONES",
    brand: "SENNHEISER",
    storeName: "Sennheiser Official Store",
    storeCity: "Jakarta Selatan",
    description: "The legendary benchmark of acoustic fidelity and midrange neutrality for mastering studios and discerning audiophiles worldwide. Open-back circumaural design with acoustically transparent metal mesh.",
    images: ["/figma/sennheiser-main.png"],
    image: "/figma/sennheiser-main.png",
    rating: 4.9,
    reviews: 340,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "Acoustically Optimized Dynamic Transducer with Aluminum Voice Coils",
    material: "Marble-Pattern Resilient Chassis with Velvet Ear Cushions",
    tuning: "Diffuse-Field Linear Reference Target",
    impedance: "300Ω",
    sensitivity: "97dB/1Vrms",
    frequencyResponse: "12Hz – 40.5kHz",
    cableTermination: "3.5mm SE with 6.35mm Screw-On Adapter / Dual 2-Pin",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-blessing3",
    name: "Moondrop Blessing 3",
    price: 319.99,
    stock: 30,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Bandung",
    description: "Horizontally opposed 2DD module (H.O.D.D.D.U.S) with 4 custom balanced armatures for clinical vocal reproduction, razor-sharp transient response, and expansive spatial imaging.",
    images: [
      "/figma/hero-bg.png",
      "/hero-blessing-3.jpg",
      "/hero-blessing-3-right.jpg",
    ],
    image: "/figma/hero-bg.png",
    rating: 4.9,
    reviews: 145,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "2DD (Horizontally Opposed 10mm) + 4 Custom Balanced Armatures",
    material: "HeyGears DLP 3D Medical Resin with CNC Stainless Steel Faceplate",
    tuning: "VDSF Target Reference Harman-Neutral",
    impedance: "14.8Ω ± 15% (@1kHz)",
    sensitivity: "120dB/Vrms (@1kHz)",
    frequencyResponse: "10Hz – 30kHz (Effective: 20Hz – 20kHz)",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Detachable",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Blessing_3",
  },
  {
    id: "prod-waner",
    name: "Tangzu Wan'er S.G",
    price: 22,
    stock: 40,
    experienceLevel: "BEGINNER",
    soundSignature: "WARM",
    category: "IN-EAR MONITORS",
    brand: "TANGZU",
    storeName: "TANGZU Audio Official Store",
    storeCity: "Jakarta Selatan",
    description: "10mm PET diaphragm dynamic driver tuned for pleasant vocal intimacy and effortless everyday listening.",
    images: ["/images/transparent/waner-sg-transparent.png"],
    image: "/images/transparent/waner-sg-transparent.png",
    rating: 4.7,
    reviews: 310,
    inStock: true,
    preOrder: false,
  },
  {
    id: "prod-wf1000xm5",
    name: "Sony WF-1000XM5",
    price: 299,
    stock: 25,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "WARM",
    category: "TWS / WIRELESS",
    brand: "SONY",
    storeName: "Sony Official Store",
    storeCity: "Jakarta Selatan",
    description: "Equipped with Dynamic Driver X, dual proprietary processors V2/QN2e, LDAC Hi-Res Audio Wireless, and class-leading noise cancellation.",
    images: [
      "https://sony.scene7.com/is/image/sonyglobalsolutions/Primary_image_1200-1?$S7Product$&fmt=png-alpha",
      "https://sony.scene7.com/is/image/sonyglobalsolutions/Primary_image_black?$categorypdpnav$&fmt=png-alpha",
      "https://sony.scene7.com/is/image/sonyglobalsolutions/00-19?$large360ViewerImage$"
    ],
    image: "https://sony.scene7.com/is/image/sonyglobalsolutions/Primary_image_1200-1?$S7Product$&fmt=png-alpha",
    rating: 4.9,
    reviews: 180,
    inStock: true,
    preOrder: false,
  },
  {
    id: "prod-space-travel",
    name: "Moondrop Space Travel",
    price: 25,
    stock: 45,
    experienceLevel: "BEGINNER",
    soundSignature: "NEUTRAL",
    category: "TWS / WIRELESS",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Bandung",
    description: "13mm Titanium dome dynamic driver with VDSF Target curve calibration, transparent mechanical case design, and 55ms low latency mode.",
    images: [
      "/images/transparent/space-travel-transparent.png",
      "/images/space-travel-raw.jpg"
    ],
    image: "/images/transparent/space-travel-transparent.png",
    rating: 4.7,
    reviews: 320,
    inStock: true,
    preOrder: false,
  },
  {
    id: "prod-airpods-pro2",
    name: "Apple AirPods Pro 2",
    price: 249,
    stock: 30,
    experienceLevel: "BEGINNER",
    soundSignature: "NEUTRAL",
    category: "TWS / WIRELESS",
    brand: "APPLE",
    storeName: "Apple Official Store",
    storeCity: "Jakarta Pusat",
    description: "Powered by Apple H2 headphone processor with 2x Active Noise Cancellation, Adaptive Transparency, and personalized Spatial Audio.",
    images: [
      "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/MTJV3?wid=1144&hei=1144&fmt=jpeg&qlt=90",
      "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/MTJV3_AV1?wid=1144&hei=1144&fmt=jpeg&qlt=90",
      "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/MTJV3_AV2?wid=1144&hei=1144&fmt=jpeg&qlt=90"
    ],
    image: "https://store.storeimages.cdn-apple.com/4982/as-images.apple.com/is/MTJV3?wid=1144&hei=1144&fmt=jpeg&qlt=90",
    rating: 4.8,
    reviews: 420,
    inStock: true,
    preOrder: false,
  },
  {
    id: "prod-7hz-zero",
    name: "7Hz Salnotes Zero",
    price: 20,
    stock: 50,
    experienceLevel: "BEGINNER",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "7HZ",
    storeName: "CSI Zone",
    storeCity: "Surabaya",
    description: "10mm dynamic driver with metal composite diaphragm, precision acoustic cavity, and detachable 0.78mm 2-pin silver-plated OFC cable.",
    images: ["/images/transparent/7hz-zero-transparent.png"],
    image: "/images/transparent/7hz-zero-transparent.png",
    rating: 4.7,
    reviews: 410,
    inStock: true,
    preOrder: false,
  },
  {
    id: "prod-kiwi-cadenza",
    name: "Kiwi Ears Cadenza",
    price: 35,
    stock: 28,
    experienceLevel: "BEGINNER",
    soundSignature: "WARM",
    category: "IN-EAR MONITORS",
    brand: "KIWI EARS",
    storeName: "CSI Zone",
    storeCity: "Surabaya",
    description: "Acclaimed 10mm beryllium-coated dynamic driver housed in an artisan medical-grade 3D printed resin shell, celebrated for punchy bass authority and natural musical timbre.",
    images: ["/images/transparent/cadenza-transparent.png", "/images/kiwi-ears-cadenza-gallery.webp"],
    image: "/images/transparent/cadenza-transparent.png",
    rating: 4.8,
    reviews: 260,
    inStock: true,
    preOrder: false,
    driverType: "10mm Beryllium-Coated Diaphragm Dynamic Driver",
    material: "Medical-Grade 3D-Printed Resin Acoustic Housing",
    tuning: "Harman-Inspired Warm-Balanced Audiophile Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "110dB SPL/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Braided Copper",
    squiglinkUrl: "https://squig.link/?share=Kiwi_Ears_Cadenza",
  },
  {
    id: "prod-waner-sg2",
    name: "Tangzu Wan'er SG 2",
    price: 20,
    stock: 85,
    experienceLevel: "BEGINNER",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "TANGZU",
    storeName: "TANGZU Audio Official Store",
    storeCity: "Jakarta Pusat",
    description: "The official sequel to the legendary Wan'er S.G. Upgraded 10mm PET dual-cavity dynamic driver with redesigned acoustic airflow damping, modern fish-scale wave faceplate, and silver-plated OFC cable with Tang Sancai tips.",
    images: ["/images/official-waner-sg2.jpg", "/images/official-waner-sg2-render.png"],
    image: "/images/official-waner-sg2.jpg",
    rating: 4.8,
    reviews: 96,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "10mm PET Diaphragm Dual-Cavity Dynamic Driver with N52 Neodymium Magnets",
    material: "Acoustic Resin Housing with Fish-Scale Geometric Wave Faceplate",
    tuning: "Tangzu Balanced-Linear Target Curve",
    impedance: "16Ω (@1kHz)",
    sensitivity: "107dB/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin Silver-Plated OFC Cable",
    squiglinkUrl: "https://squig.link/?share=Tangzu_Waner",
  },
  {
    id: "prod-waner-redlion",
    name: "Tangzu Wan'er SG 2 Red Lion",
    price: 23,
    stock: 60,
    experienceLevel: "BEGINNER",
    soundSignature: "WARM",
    category: "IN-EAR MONITORS",
    brand: "TANGZU",
    storeName: "TANGZU Audio Official Store",
    storeCity: "Jakarta Pusat",
    description: "Special cultural edition built on the Wan'er SG 2 dynamic acoustic platform. Features a 3D sculptural artisan relief faceplate depicting the traditional Lion Dance (Barongsai), cast in translucent ruby-red resin with CNC gold-plated brass nozzles.",
    images: ["/images/transparent/waner-redlion-transparent.webp", "/images/official-redlion.webp"],
    image: "/images/transparent/waner-redlion-transparent.webp",
    rating: 4.9,
    reviews: 142,
    badge: "Best Seller",
    inStock: true,
    preOrder: false,
    driverType: "10mm PET Diaphragm Dual-Cavity Dynamic Driver with Cultural Resonance Chamber",
    material: "Ruby Red Translucent Acoustic Resin with 3D Sculpted Lion Relief & CNC Gold Brass Nozzle",
    tuning: "Tangzu Warm-Musical Target with Expressive Vocal Presence",
    impedance: "16Ω (@1kHz)",
    sensitivity: "107dB/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "3.5mm SE / 0.78mm 2-Pin High-Purity OFC Detachable Cable",
    squiglinkUrl: "https://squig.link/?share=Tangzu_Waner",
  },
  {
    id: "prod-tanchjim-nora",
    name: "Tanchjim Nora",
    price: 109.99,
    stock: 45,
    experienceLevel: "ENTHUSIAST",
    soundSignature: "NEUTRAL",
    category: "IN-EAR MONITORS",
    brand: "TANCHJIM",
    storeName: "Tanchjim Official Store",
    storeCity: "Jakarta Utara",
    description: "Tanchjim Nora adalah IEM monitor studio Hi-Fi flagship yang dilengkapi DMT5 dual-magnetic dual-cavity dynamic driver dengan kubah DLC (Diamond-Like Carbon). Menghasilkan separasi instrumen yang luar biasa akurat, resolusi mikro detail tinggi, dan vokal natural yang jernih tanpa distorsi (THD <0.049%). Dilengkapi housing resin medis transparan berbalut sapphire glass dan modular plug 3.5mm/4.4mm balanced.",
    images: ["/images/tanchjim-nora-showcase.webp"],
    image: "/images/tanchjim-nora-showcase.webp",
    rating: 4.9,
    reviews: 94,
    badge: "New Arrival",
    inStock: true,
    preOrder: false,
    driverType: "DMT5-Architecture Dual-Magnetic Dual-Cavity Dynamic Driver with DLC Dome",
    material: "High-Transparency Medical Resin Cavity with Aerospace Metal Frame & Sapphire Glass",
    tuning: "Tanchjim Reference Hi-Fi Studio Monitoring Curve",
    impedance: "16Ω (±5% @1kHz)",
    sensitivity: "125dB/Vrms",
    frequencyResponse: "2Hz – 48kHz",
    cableTermination: "Modular 3.5mm SE & 4.4mm BAL / 0.78mm 2-Pin Silver-Plated Cable",
    squiglinkUrl: "https://squig.link/?share=Tanchjim_Nora",
  },
  {
    id: "prod-tanchjim-bunny",
    name: "Tanchjim Bunny",
    price: 21.99,
    stock: 65,
    experienceLevel: "BEGINNER",
    soundSignature: "WARM",
    category: "IN-EAR MONITORS",
    brand: "TANCHJIM",
    storeName: "Tanchjim Official Store",
    storeCity: "Jakarta Utara",
    description: "Tanchjim Bunny adalah in-ear monitor ultra-budget berdesain ergonomis compact dengan arsitektur DMT 4 Ultra dual-chamber dynamic driver. Mengusung diafragma komposit PU suspension dengan titanium dome, menghadirkan respon bass yang empuk bertenaga, vokal hangat intim, dan treble yang halus tanpa sibilance. Tersedia dalam varian 3.5mm SE dan Type-C DSP dengan built-in DAC/EQ.",
    images: ["/images/tanchjim-bunny.webp"],
    image: "/images/tanchjim-bunny.webp",
    rating: 4.8,
    reviews: 68,
    badge: "New Arrival",
    inStock: true,
    preOrder: false,
    driverType: "DMT 4 Ultra Dual-Chamber Dynamic Driver with Titanium Dome Composite Diaphragm",
    material: "Ultra-Lightweight Transparent Medical-Grade PC Cavity with Stainless Steel Faceplate",
    tuning: "Harman-Inspired Warm-Balanced Vocal Curve with Ultra-Low THD (<0.05%)",
    impedance: "30Ω (±10% @1kHz)",
    sensitivity: "123dB/Vrms",
    frequencyResponse: "8Hz – 48kHz",
    cableTermination: "3.5mm SE / Type-C DSP (0.78mm 2-Pin Detachable)",
    squiglinkUrl: "https://squig.link/?share=Tanchjim_Bunny",
  },
  {
    id: "prod-earfun-air-pro-4",
    name: "EarFun Air Pro 4",
    price: 89.99,
    stock: 45,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "WARM",
    category: "TRUE WIRELESS (TWS)",
    brand: "EARFUN",
    storeName: "EarFun Official Store",
    storeCity: "Jakarta Selatan",
    description: "EarFun flagship true wireless earphone featuring the Qualcomm QCC3091 SoC, aptX Lossless, LDAC Hi-Res Audio, and Snapdragon Sound certification. Equipped with QuietSmart 3.0 adaptive hybrid active noise cancellation up to -50dB and 52-hour combined battery endurance.",
    images: [
      "https://api.myearfun.com/image/product/0247bwk07mtkz0cjd4w.jpg",
      "https://api.myearfun.com/image/product/861padljs0ambbr52pd.jpg",
      "https://api.myearfun.com/image/product/808n42741rpoazs5gdu.png",
      "https://api.myearfun.com/image/product/361qt9inumh6ujgbegb.jpg"
    ],
    image: "https://api.myearfun.com/image/product/0247bwk07mtkz0cjd4w.jpg",
    rating: 4.9,
    reviews: 154,
    inStock: true,
    preOrder: false,
    driverType: "10mm Composite Dynamic Driver with Qualcomm QCC3091 SoC",
    material: "Ergonomic Matte Finish Shell with IPX5 Water Resistance",
    tuning: "Snapdragon Sound Audiophile Warm-Balanced Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "105dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC Hi-Res Audio)",
    cableTermination: "Bluetooth 5.4 / aptX Lossless / LDAC / LC3 / Auracast",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-redmi-buds-5-pro",
    name: "Redmi Buds 5 Pro",
    price: 69.99,
    stock: 55,
    experienceLevel: "BEGINNER",
    soundSignature: "V_SHAPE",
    category: "TRUE WIRELESS (TWS)",
    brand: "REDMI",
    storeName: "Xiaomi Official Store",
    storeCity: "Jakarta Barat",
    description: "High-resolution coaxial dual-driver TWS featuring an 11mm titanium bass diaphragm and a 10mm piezoelectric ceramic tweeter. Boasts 52dB deep active noise reduction with an ultra-wide 4kHz frequency coverage and LDAC 24-bit/96kHz transmission.",
    images: [
      "https://i02.appmifile.com/mi-com-product/fly-birds/redmi-buds-5-pro/M/928cee5c075c4871cff505ab9e6774a9.jpg",
      "https://i02.appmifile.com/mi-com-product/fly-birds/redmi-buds-5-pro/PC/d129b34af5f3bc641a22099949482ba4.png"
    ],
    image: "https://i02.appmifile.com/mi-com-product/fly-birds/redmi-buds-5-pro/M/928cee5c075c4871cff505ab9e6774a9.jpg",
    rating: 4.8,
    reviews: 210,
    inStock: true,
    preOrder: false,
    driverType: "Coaxial Dual Driver (11mm Titanium Dynamic + 10mm Ceramic Piezo Tweeter)",
    material: "High-Gloss Polycarbonate with Vegan Leather Texture Case (IP54)",
    tuning: "Hi-Res Audio Wireless Coaxial Hybrid Target",
    impedance: "16Ω (@1kHz)",
    sensitivity: "108dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC 24-bit/96kHz)",
    cableTermination: "Bluetooth 5.3 / LDAC / AAC / SBC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-earfun-free-pro-3",
    name: "EarFun Free Pro 3",
    price: 69.99,
    stock: 40,
    experienceLevel: "BEGINNER",
    soundSignature: "WARM",
    category: "TRUE WIRELESS (TWS)",
    brand: "EARFUN",
    storeName: "EarFun Official Store",
    storeCity: "Jakarta Selatan",
    description: "Ultra-compact audiophile TWS featuring 7mm wool composite dynamic drivers and Qualcomm QCC3072 chipset with aptX Adaptive audio, Snapdragon Sound, and -43dB QuietSmart 2.0 active noise cancellation.",
    images: [
      "https://api.myearfun.com/image/product/001pcwya4axkjjojwfk.jpg",
      "https://api.myearfun.com/image/product/704u76q7zrelagjp3ao.jpg",
      "https://api.myearfun.com/image/product/439quaq11cxdbtkhbto.jpg"
    ],
    image: "https://api.myearfun.com/image/product/001pcwya4axkjjojwfk.jpg",
    rating: 4.8,
    reviews: 120,
    inStock: true,
    preOrder: false,
    driverType: "7mm Wool Composite Dynamic Driver with Qualcomm QCC3072",
    material: "Lightweight Ergonomic Shell with Silicone Ear Hooks (IPX5)",
    tuning: "Snapdragon Sound Warm-Punchy Target",
    impedance: "16Ω (@1kHz)",
    sensitivity: "102dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (aptX Adaptive 96kHz)",
    cableTermination: "Bluetooth 5.3 / aptX Adaptive / LC3 / AAC / Wireless Qi",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-golden-ages",
    name: "Moondrop Golden Ages",
    price: 79.99,
    stock: 30,
    experienceLevel: "ENTHUSIAST",
    soundSignature: "NEUTRAL",
    category: "TRUE WIRELESS (TWS)",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Jakarta Pusat",
    description: "Audiophile-grade true wireless planar earphones powered by Moondrop's patented 13mm full-frequency annular planar magnetic transducer. Features LDAC & LC3 high-resolution codecs, 44dB hybrid ANC, and customizable bass tuning presets in the Moondrop Link app.",
    images: [
      "/images/transparent/space-travel-transparent.png",
      "/images/space-travel-raw.jpg"
    ],
    image: "/images/transparent/space-travel-transparent.png",
    rating: 5.0,
    reviews: 89,
    inStock: true,
    preOrder: false,
    driverType: "13mm Super Linear Full-Frequency Annular Planar Magnetic Driver",
    material: "Custom Retrospective Cassette-Player Aesthetic Shell",
    tuning: "Bionic Acoustic VDSF Reference Planar Target",
    impedance: "16Ω (@1kHz)",
    sensitivity: "110dB SPL/mW",
    frequencyResponse: "10Hz – 45kHz",
    cableTermination: "Bluetooth 5.3 / LDAC / LC3 / AAC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-redmi-buds-4-pro",
    name: "Redmi Buds 4 Pro",
    price: 59.99,
    stock: 50,
    experienceLevel: "BEGINNER",
    soundSignature: "V_SHAPE",
    category: "TRUE WIRELESS (TWS)",
    brand: "REDMI",
    storeName: "Xiaomi Official Store",
    storeCity: "Jakarta Barat",
    description: "Certified Hi-Res Audio Wireless dual dynamic driver system featuring a 10mm aluminum alloy diaphragm woofer and a 6mm titanium diaphragm tweeter. Features 43dB hybrid ANC, 36-hour total battery, and LDAC support.",
    images: [
      "https://i02.appmifile.com/mi-com-product/fly-birds/m/redmi-buds-4-pro/f23f62fcc3e7651b9c8c930f2a693a6e.jpg"
    ],
    image: "https://i02.appmifile.com/mi-com-product/fly-birds/m/redmi-buds-4-pro/f23f62fcc3e7651b9c8c930f2a693a6e.jpg",
    rating: 4.7,
    reviews: 185,
    inStock: true,
    preOrder: false,
    driverType: "Dual Dynamic (10mm Aluminum Woofer + 6mm Titanium Tweeter)",
    material: "Ergonomic Gloss Streamlined Housing (IP54)",
    tuning: "Xiaomi Sound Lab Hi-Res Acoustic Tuning",
    impedance: "24Ω (@1kHz)",
    sensitivity: "106dB SPL/mW",
    frequencyResponse: "20Hz – 40kHz (LDAC Hi-Res)",
    cableTermination: "Bluetooth 5.3 / LDAC / AAC / SBC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-moondrop-ultrasonic",
    name: "Moondrop Ultrasonic",
    price: 74.99,
    stock: 25,
    experienceLevel: "ENTHUSIAST",
    soundSignature: "NEUTRAL",
    category: "TRUE WIRELESS (TWS)",
    brand: "MOONDROP",
    storeName: "Moondrop Official Store",
    storeCity: "Jakarta Pusat",
    description: "Moondrop's reference hybrid TWS combining a 13mm sapphire-diaphragm dynamic driver with an FRA full-frequency balanced armature tweeter. Features LDAC & LC3 codec support, feedforward ANC, and Moondrop Link parametric EQ tuning.",
    images: [
      "/images/transparent/space-travel-transparent.png",
      "/images/space-travel-raw.jpg"
    ],
    image: "/images/transparent/space-travel-transparent.png",
    rating: 4.9,
    reviews: 62,
    inStock: true,
    preOrder: false,
    driverType: "13mm Sapphire Dynamic + FRA Balanced Armature Hybrid",
    material: "Precision Acoustic Cavity with Cyberpunk Charging Cradle",
    tuning: "VDSF Target Hybrid Reference Curve",
    impedance: "32Ω (@1kHz)",
    sensitivity: "108dB/Vrms",
    frequencyResponse: "15Hz – 40kHz",
    cableTermination: "Bluetooth 5.3 / LDAC / LC3 / AAC Wireless",
    squiglinkUrl: "https://squig.link",
  },
  {
    id: "prod-galaxy-buds2-pro",
    name: "Samsung Galaxy Buds2 Pro",
    price: 179.99,
    stock: 35,
    experienceLevel: "INTERMEDIATE",
    soundSignature: "NEUTRAL",
    category: "TRUE WIRELESS (TWS)",
    brand: "SAMSUNG",
    storeName: "Samsung Official Store",
    storeCity: "Surabaya",
    description: "Audiophile-tuned 2-way coaxial speaker setup delivering end-to-end 24-bit Hi-Fi audio via Samsung Seamless Codec. Features intelligent ANC with 3 high-SNR microphones that filter out ambient chatter, Voice Detect conversation mode, and 360 Audio with direct multi-channel support.",
    images: [
      "https://images.samsung.com/is/image/samsung/p6pim/id/2208/gallery/id-galaxy-buds2-pro-r510-sm-r510nzaaxse-533199915?$1164_776_PNG$",
      "https://images.samsung.com/is/image/samsung/p6pim/id/2208/gallery/id-galaxy-buds2-pro-r510-sm-r510nzaaxse-533199900?$1164_776_PNG$",
      "https://images.samsung.com/is/image/samsung/p6pim/id/2208/gallery/id-galaxy-buds2-pro-r510-sm-r510nzaaxse-533199901?$1164_776_PNG$",
      "https://images.samsung.com/id/galaxy-buds2-pro/feature/galaxy-buds2-pro-kv.jpg?imwidth=1080"
    ],
    image: "https://images.samsung.com/is/image/samsung/p6pim/id/2208/gallery/id-galaxy-buds2-pro-r510-sm-r510nzaaxse-533199915?$1164_776_PNG$",
    rating: 4.8,
    reviews: 275,
    inStock: true,
    preOrder: false,
    driverType: "Coaxial 2-Way Custom Speaker (10mm Woofer + 5.3mm Tweeter)",
    material: "Soft-Touch Matte Aerodynamic Finish with IPX7 Water Resistance",
    tuning: "Harman Target In-Ear Precision Tuning (AKG Acoustics)",
    impedance: "16Ω (@1kHz)",
    sensitivity: "107dB SPL/mW",
    frequencyResponse: "20Hz – 20kHz",
    cableTermination: "Bluetooth 5.3 / SSC (Samsung Seamless Codec) / AAC / SBC / Wireless Qi",
    squiglinkUrl: "https://crinacle.com/graphs/iems/graphtool/?share=Buds2_Pro",
  }
];

export const PRODUCTS_DB = FALLBACK_CATALOG;

export const ID_ALIASES: Record<string, string> = {
  // Aliases for placeholder/retired catalog IDs to authentic canonical products
  "prod-ier-z1r": "prod-mimisbrunnr",
  "prod-ier-m9": "prod-mimisbrunnr",
  "prod-monarch-mk3": "prod-mimisbrunnr",
  "prod-nanna-2": "prod-mimisbrunnr",
  "prod-ie600": "prod-hd600",
  "prod-ie900": "prod-hd600",
  "prod-variations": "prod-dusk",
  "prod-u12t": "prod-mimisbrunnr",
  "prod-ares-s": "prod-chu3",
  "prod-mojo2": "prod-dusk",
  "prod-solaris": "prod-mimisbrunnr",
  "prod-diva": "prod-mimisbrunnr",
  "prod-maestro-mini": "prod-wukong",
  "prod-quintet": "prod-kiwi-cadenza",
  "prod-ea1000": "prod-chu3",
  "prod-s12pro": "prod-epz-g30",
  "prod-nezha": "prod-wukong",
  "prod-zetian-wu": "prod-wukong",
  "prod-shimin-li": "prod-waner",
  "prod-arya": "prod-hd600",
  "prod-hd800s": "prod-hd600",
  "apple-airpods-max": "prod-airpods-pro2",
  "prod-airpods-max": "prod-airpods-pro2",
  "prod-eah-az80": "prod-wf1000xm5",
  "prod-wh1000xm5": "prod-momentum4",
  "prod-focal-bathys": "prod-momentum4",
  "prod-m50x-bt2": "prod-momentum4",
  "prod-meze-109pro": "prod-hd600",
  "prod-fiio-btr7": "prod-space-travel",
  "prod-ifi-goblu": "prod-space-travel",
  "prod-qudelix-5k": "prod-space-travel",
  "prod-dawn-pro": "prod-space-travel",
  "prod-dx3-pro-plus": "prod-space-travel",
  "prod-zero-red": "prod-7hz-zero",

  "waner-redlion": "prod-waner-redlion",
  "tangzu-waner-redlion": "prod-waner-redlion",
  "tangzu-waner-sg-2-redlion": "prod-waner-redlion",
  "waner-sg-2-redlion": "prod-waner-redlion",
  "prod-waner-red-lion": "prod-waner-redlion",
  "tangzu-red-lion": "prod-waner-redlion",
  "tangzu-waner-sg-2": "prod-waner-sg2",
  "waner-2": "prod-waner-sg2",
  "waner2": "prod-waner-sg2",
  "tanchjim-nora": "prod-tanchjim-nora",
  "nora": "prod-tanchjim-nora",
  "tanchjim-bunny": "prod-tanchjim-bunny",
  "bunny": "prod-tanchjim-bunny",
  "prod-bunny": "prod-tanchjim-bunny",
  "kiwi-cadenza": "prod-kiwi-cadenza",
  "cadenza": "prod-kiwi-cadenza",
  // Moondrop Chu Series (Arabic & Roman numeral variants)
  "chu3": "prod-chu3",
  "chu-3": "prod-chu3",
  "chu-iii": "prod-chu3",
  "chuiii": "prod-chu3",
  "prod-chu-3": "prod-chu3",
  "prod-chu-iii": "prod-chu3",
  "prod-chuiii": "prod-chu3",
  "moondrop-chu-3": "prod-chu3",
  "moondrop-chu-iii": "prod-chu3",
  "moondrop-chu3": "prod-chu3",
  "chu": "prod-chu-2",
  "chu2": "prod-chu-2",
  "chu-2": "prod-chu-2",
  "chu-ii": "prod-chu-2",
  "prod-chu-2": "prod-chu-2",
  "prod-chu2": "prod-chu-2",

  // Moondrop Aria 2 & Legacy Aliases
  "aria-2": "prod-aria2",
  "aria2": "prod-aria2",
  "prod-aria2": "prod-aria2",
  "prod-aria-2": "prod-aria2",
  "moondrop-aria-2": "prod-aria2",
  "moondrop-aria2": "prod-aria2",
  "aria": "prod-aria2",
  "dusk": "prod-dusk",
  "prod-dusk": "prod-dusk",
  "prod-dusk-2": "prod-dusk",
  "prod-blessing-dusk": "prod-dusk",
  "crinacle-dusk": "prod-dusk",
  "moondrop-dusk": "prod-dusk",
  "moondrop-x-crinacle-dusk": "prod-dusk",
  "blessing-3": "prod-blessing3",
  "prod-blessing-3": "prod-blessing3",
  "blessing3": "prod-blessing3",
  "moondrop-blessing-3": "prod-blessing3",

  // Honkai Star Rail x Moondrop Sparxie Collab
  "prod-sparxie": "prod-sparxie",
  "sparxie": "prod-sparxie",
  "moondrop-sparxie": "prod-sparxie",
  "honkai-sparxie": "prod-sparxie",
  "honkai-star-rail-sparxie": "prod-sparxie",
  "sparkle": "prod-sparxie",
  "sparkle-tws": "prod-sparxie",
  "honkai-star-rail-x-moondrop-sparxie-rt-adaptive-anc-mini-hi-fi-tws": "prod-sparxie",

  // Sennheiser Audiophile Models
  "sennheiser-sec": "prod-momentum4",
  "prod-sennheiser-sec": "prod-momentum4",
  "momentum4": "prod-momentum4",
  "momentum-4": "prod-momentum4",
  "sennheiser-momentum-4": "prod-momentum4",
  "sennheiser-main": "prod-hd600",
  "prod-sennheiser-main": "prod-hd600",
  "hd600": "prod-hd600",
  "hd-600": "prod-hd600",
  "sennheiser-hd600": "prod-hd600",

  // Other IEMs & Figmas
  "prod-waner-se": "prod-waner",
  "prod-waner-sg": "prod-waner",
  "waner": "prod-waner",
  "tangzu-waner": "prod-waner",
  "mimisbrunnr": "prod-mimisbrunnr",
  "epz-g30": "prod-epz-g30",
  "wukong": "prod-wukong",
  "sennheiser-hd560s": "prod-hd600",
  "sony-ier-m9": "prod-ier-m9",
  "thieaudio-monarch-mk3": "prod-monarch-mk3",
  "simgot-ea1000": "prod-chu3",
  "kiwi-orchestra-lite": "prod-blessing3",

  // TWS & True Wireless
  "earfun-air-pro-4": "prod-earfun-air-pro-4",
  "air-pro-4": "prod-earfun-air-pro-4",
  "earfun-airpro4": "prod-earfun-air-pro-4",
  "prod-earfun-airpro4": "prod-earfun-air-pro-4",
  "redmi-buds-5-pro": "prod-redmi-buds-5-pro",
  "buds-5-pro": "prod-redmi-buds-5-pro",
  "redmi-buds5-pro": "prod-redmi-buds-5-pro",
  "space-travel": "prod-space-travel",
  "moondrop-space-travel": "prod-space-travel",
  "prod-moondrop-space-travel": "prod-space-travel",
  "golden-ages": "prod-golden-ages",
  "moondrop-golden-ages": "prod-golden-ages",
  "prod-moondrop-golden-ages": "prod-golden-ages",
  "wf-1000xm5": "prod-wf1000xm5",
  "sony-wf-1000xm5": "prod-wf1000xm5",
  "sony-wf1000xm5": "prod-wf1000xm5",
  "wf1000xm5": "prod-wf1000xm5",
  "airpods-pro-2": "prod-airpods-pro2",
  "apple-airpods-pro-2": "prod-airpods-pro2",
  "prod-apple-airpods-pro-2": "prod-airpods-pro2",
  "airpods-pro2": "prod-airpods-pro2",
  "galaxy-buds2-pro": "prod-galaxy-buds2-pro",
  "samsung-galaxy-buds2-pro": "prod-galaxy-buds2-pro",
  "buds2-pro": "prod-galaxy-buds2-pro",
  "earfun-free-pro-3": "prod-earfun-free-pro-3",
  "free-pro-3": "prod-earfun-free-pro-3",
  "earfun-freepro3": "prod-earfun-free-pro-3",
  "redmi-buds-4-pro": "prod-redmi-buds-4-pro",
  "buds-4-pro": "prod-redmi-buds-4-pro",
  "redmi-buds4-pro": "prod-redmi-buds-4-pro",
  "ultrasonic": "prod-moondrop-ultrasonic",
  "moondrop-ultrasonic": "prod-moondrop-ultrasonic",
  "prod-ultrasonic": "prod-moondrop-ultrasonic",
};

/**
 * Resolves the best matching reference product from FALLBACK_CATALOG.
 * Handles exact IDs, canonical ID aliases, clean title matching, and token overlap.
 */
export function findFallbackMatch(id?: string, name?: string): CatalogProduct | undefined {
  if (!id && !name) return undefined;
  const cleanId = (id || "").trim().toLowerCase();
  const resolvedId = ID_ALIASES[cleanId] || cleanId;

  // 1. Direct ID match
  let match = FALLBACK_CATALOG.find((p) => p.id === id || p.id === cleanId || p.id === resolvedId);
  if (match) return match;

  if (!name) return undefined;
  const targetClean = cleanProductName(name, id).toLowerCase().replace(/[^a-z0-9]/g, "");
  const targetNorm = name.toLowerCase().replace(/[^a-z0-9]/g, "");
  const targetTokens = name.toLowerCase().split(/[\s\-_,()]+/).filter((t) => t.length > 2);

  // 2. Exact clean name match
  match = FALLBACK_CATALOG.find((p) => {
    const pClean = cleanProductName(p.name, p.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    return pClean === targetClean;
  });
  if (match) return match;

  // 3. Substring inclusion
  match = FALLBACK_CATALOG.find((p) => {
    const pNorm = p.name.toLowerCase().replace(/[^a-z0-9]/g, "");
    const pClean = cleanProductName(p.name, p.id).toLowerCase().replace(/[^a-z0-9]/g, "");
    return pNorm.includes(targetClean) || targetNorm.includes(pNorm) || targetClean.includes(pClean);
  });
  if (match) return match;

  // 4. Token overlap
  let bestItem: CatalogProduct | undefined = undefined;
  let bestScore = 0;
  for (const p of FALLBACK_CATALOG) {
    const pTokens = p.name.toLowerCase().split(/[\s\-_,()]+/).filter((t) => t.length > 2);
    const score = targetTokens.filter((t) => pTokens.includes(t)).length;
    if (score > bestScore) {
      bestScore = score;
      bestItem = p;
    }
  }

  if (bestScore >= 2) return bestItem;
  return undefined;
}

// In-memory catalog cache with request deduplication
let cachedCatalog: CatalogProduct[] | null = null;
let cacheTimestamp = 0;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5m memory cache with background revalidation
const CACHE_STORAGE_KEY = "tonalzone_cached_catalog_v5";
const LEGACY_CACHE_KEYS = ["tonalzone_cached_catalog", "tonalzone_cached_catalog_v4"];
let pendingCatalogPromise: Promise<CatalogProduct[]> | null = null;

// Multi-tab synchronization BroadcastChannel
const SYNC_CHANNEL_NAME = "tonalzone_catalog_sync";
let catalogBroadcastChannel: BroadcastChannel | null = null;

if (typeof window !== "undefined" && typeof BroadcastChannel !== "undefined") {
  try {
    catalogBroadcastChannel = new BroadcastChannel(SYNC_CHANNEL_NAME);
    catalogBroadcastChannel.onmessage = (event) => {
      invalidateCatalogCache();
      window.dispatchEvent(new CustomEvent("productsUpdated", { detail: event.data }));
    };
  } catch (e) {}
}

export function notifyCatalogUpdated(detail?: any): void {
  invalidateCatalogCache();
  if (typeof window !== "undefined") {
    try {
      localStorage.setItem("tonalzone_catalog_updated_at", Date.now().toString());
      if (catalogBroadcastChannel) {
        catalogBroadcastChannel.postMessage(detail || { type: "CATALOG_UPDATED", timestamp: Date.now() });
      }
      window.dispatchEvent(new CustomEvent("productsUpdated", { detail }));
      broadcastRealtime("CATALOG", detail || { type: "CATALOG_UPDATED", timestamp: Date.now() });
    } catch (e) {}
  }
}

export function invalidateCatalogCache(): void {
  cachedCatalog = null;
  cacheTimestamp = 0;
  pendingCatalogPromise = null;
  if (typeof window !== "undefined") {
    try {
      [CACHE_STORAGE_KEY, ...LEGACY_CACHE_KEYS].forEach((k) => {
        sessionStorage.removeItem(k);
        localStorage.removeItem(k);
      });
    } catch {}
  }
}

if (typeof window !== "undefined") {
  window.addEventListener("productsUpdated", () => invalidateCatalogCache());
  window.addEventListener("storage", (e) => {
    if (
      e.key === "tonalzone_catalog_updated_at" ||
      e.key === "tonalzone_custom_products"
    ) {
      invalidateCatalogCache();
      window.dispatchEvent(new CustomEvent("productsUpdated"));
    }
  });

  // Supabase Realtime Product changes listener
  try {
    supabase
      .channel("public:Product:realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "Product" },
        (payload) => {
          invalidateCatalogCache();
          window.dispatchEvent(new CustomEvent("productsUpdated", { detail: payload }));
        }
      )
      .subscribe();
  } catch (e) {}
}

/**
 * Normalizes product name and brand into a canonical model key
 * to deduplicate identical models across multiple sellers.
 */
export function normalizeProductModelKey(name: string, brand?: string): string {
  if (!name) return "";
  let norm = name.toLowerCase().trim();

  // Normalize Roman numerals: "iii" -> "3", "ii" -> "2", "iv" -> "4"
  norm = norm
    .replace(/\biii\b/g, "3")
    .replace(/\bii\b/g, "2")
    .replace(/\biv\b/g, "4");

  // Remove common generic suffix words
  norm = norm
    .replace(/\bgaming\s+iem\b/g, "")
    .replace(/\bin-?ear\s+monitors?\b/g, "")
    .replace(/\biems?\b/g, "")
    .replace(/\bearphones?\b/g, "")
    .replace(/\bearbuds?\b/g, "")
    .replace(/\baudiophile\b/g, "")
    .replace(/\bheadphones?\b/g, "");

  // Remove non-alphanumeric characters
  norm = norm.replace(/[^a-z0-9]/g, "");

  // If brand is provided and not already at start of norm, prepend brand
  if (brand) {
    const brandClean = brand.toLowerCase().replace(/[^a-z0-9]/g, "");
    if (brandClean && !norm.startsWith(brandClean)) {
      norm = `${brandClean}${norm}`;
    }
  }

  return norm;
}

/**
 * Deduplicates and groups identical models across multiple sellers into a single master product.
 * Each master product attaches `sellerOffers` array containing all participating sellers.
 */
export function groupProductsByModel(products: CatalogProduct[]): CatalogProduct[] {
  if (!Array.isArray(products) || products.length === 0) return [];

  const groups = new Map<string, CatalogProduct[]>();

  for (const p of products) {
    const key = normalizeProductModelKey(p.name, p.brand) || p.id.toLowerCase().replace(/[^a-z0-9]/g, "");
    const list = groups.get(key) || [];
    list.push(p);
    groups.set(key, list);
  }

  const result: CatalogProduct[] = [];

  for (const group of groups.values()) {
    if (group.length === 1) {
      const p = group[0];
      const isOfficial = (p.storeName || "").toLowerCase().includes("official") || p.storeId === "store-moondrop-official";
      const origPrice = Math.round(p.price * 1.15);
      const discount = Math.round(((origPrice - p.price) / origPrice) * 100);

      const parsedStock = Math.max(0, Number(p.stock) || 0);
      const isOutOfStock = parsedStock <= 0 || p.inStock === false || (p as any).status === "OUT_OF_STOCK";

      const singleOffer: SellerOffer = {
        id: `off-${p.id}`,
        productId: p.id,
        storeId: p.storeId || "",
        storeName: p.storeName || "TonalZone Partner",
        storeCity: p.storeCity || "Jakarta",
        storeLogo: p.storeLogo || p.storeAvatar,
        sellerType: isOfficial ? "OFFICIAL" : "AUTHORIZED",
        badgeLabel: isOfficial ? "OFFICIAL STORE" : "VERIFIED RETAILER",
        condition: p.condition || "Brand New Sealed",
        price: p.price,
        originalPrice: origPrice,
        discountPercent: discount > 0 ? discount : undefined,
        stock: parsedStock,
        inStock: !isOutOfStock,
        highlightTag: isOfficial ? "Official Store" : "Verified Retailer",
      };

      result.push({
        ...p,
        stock: parsedStock,
        inStock: !isOutOfStock,
        sellerOffers: [singleOffer],
        totalSellers: 1,
        siblingProductIds: [p.id],
      });
      continue;
    }

    // Deduplicate group by storeId or storeName so a store only appears once per model
    const uniqueStoreMap = new Map<string, CatalogProduct>();
    for (const item of group) {
      const storeKey = (item.storeId || item.storeName || "").toLowerCase();
      if (!uniqueStoreMap.has(storeKey)) {
        uniqueStoreMap.set(storeKey, item);
      } else {
        const existing = uniqueStoreMap.get(storeKey)!;
        const itemUpdated = (item as any).updatedAt ? new Date((item as any).updatedAt).getTime() : 0;
        const existingUpdated = (existing as any).updatedAt ? new Date((existing as any).updatedAt).getTime() : 0;
        // Prioritize newer update or explicit zero-stock status over old cached stock
        if (itemUpdated >= existingUpdated || Number(item.stock) === 0) {
          uniqueStoreMap.set(storeKey, item);
        }
      }
    }
    const deduplicatedGroup = Array.from(uniqueStoreMap.values());

    // Determine primary master product
    // 1. Official store listing
    // 2. Lowest price
    // 3. First item
    let primary = deduplicatedGroup.find((p) => {
      const sName = (p.storeName || "").toLowerCase();
      return sName.includes("official") || p.storeId === "store-moondrop-official";
    });

    if (!primary) {
      primary = [...deduplicatedGroup].sort((a, b) => a.price - b.price)[0];
    }

    // Build sellerOffers sorted: Official store first, then lowest price
    const offers: SellerOffer[] = deduplicatedGroup
      .map((item) => {
        const isOfficial = (item.storeName || "").toLowerCase().includes("official") || item.storeId === "store-moondrop-official";
        const origPrice = Math.round(item.price * 1.15);
        const discount = Math.round(((origPrice - item.price) / origPrice) * 100);
        const itemStock = Math.max(0, Number(item.stock) || 0);

        return {
          id: `off-${item.id}`,
          productId: item.id,
          storeId: item.storeId || "",
          storeName: item.storeName || "TonalZone Partner",
          storeCity: item.storeCity || "Jakarta",
          storeLogo: item.storeLogo || item.storeAvatar,
          sellerType: (isOfficial ? "OFFICIAL" : "AUTHORIZED") as "OFFICIAL" | "AUTHORIZED",
          badgeLabel: (isOfficial ? "OFFICIAL STORE" : "VERIFIED RETAILER") as "OFFICIAL STORE" | "VERIFIED RETAILER",
          condition: item.condition || "Brand New Sealed",
          price: item.price,
          originalPrice: origPrice,
          discountPercent: discount > 0 ? discount : undefined,
          stock: itemStock,
          inStock: itemStock > 0,
          highlightTag: isOfficial ? "Official Store" : "Verified Retailer",
        };
      })
      .sort((a, b) => {
        if (a.sellerType === "OFFICIAL" && b.sellerType !== "OFFICIAL") return -1;
        if (b.sellerType === "OFFICIAL" && a.sellerType !== "OFFICIAL") return 1;
        return a.price - b.price;
      });

    const prices = offers.map((o) => o.price);
    const totalStock = deduplicatedGroup.reduce((sum, item) => sum + Math.max(0, Number(item.stock) || 0), 0);

    // Merge all unique product images from the group
    const allImages: string[] = [];
    deduplicatedGroup.forEach((item) => {
      if (Array.isArray(item.images)) {
        item.images.forEach((img) => {
          if (img && !allImages.includes(img)) allImages.push(img);
        });
      } else if (item.image && !allImages.includes(item.image)) {
        allImages.push(item.image);
      }
    });

    const masterProduct: CatalogProduct = {
      ...primary,
      images: allImages.length >= 3 ? allImages : primary.images,
      image: primary.image || allImages[0],
      stock: totalStock,
      inStock: totalStock > 0,
      sellerOffers: offers,
      totalSellers: offers.length,
      siblingProductIds: group.map((g) => g.id),
      minPrice: Math.min(...prices),
      maxPrice: Math.max(...prices),
    };

    result.push(masterProduct);
  }

  return result;
}

let deterministicFallbackCatalog: CatalogProduct[] | null = null;

function getGroupedFallbackCatalog(): CatalogProduct[] {
  const raw = FALLBACK_CATALOG.map((p) => {
    const isMoondrop = isMoondropBrand(p.brand, p.name);
    return enhanceProductWithSpecs({
      ...p,
      storeId: isMoondrop ? "store-moondrop-official" : p.storeId || "store-bass-audio",
      storeName: isMoondrop ? "MOONDROP Official Flagship Store" : p.storeName,
    });
  });
  return groupProductsByModel(raw);
}

/**
 * Maps a raw database product record (Supabase or Prisma) into a normalized CatalogProduct.
 * Preserves authentic DB images first and cleans/falls back only when images are missing or dead.
 */
function mapDbRowToCatalogProduct(item: any, index: number = 0): CatalogProduct {
  const brandName = Array.isArray(item.brand) ? item.brand[0]?.name : item.brand?.name || "Audiophile";
  const fallbackMatch = findFallbackMatch(item.id, item.name);
  const storeRaw = Array.isArray(item.store) ? item.store[0] : item.store;
  const actualStoreName = storeRaw?.storeName || item.storeName;
  const isMoondrop = !actualStoreName && isMoondropBrand(brandName, item.name, fallbackMatch?.brand);

  const storeName = actualStoreName || (isMoondrop ? "MOONDROP Official Flagship Store" : "TonalZone Partner");
  const resolvedStoreId = item.storeId || storeRaw?.id || (isMoondrop ? "store-moondrop-official" : "store-bass-audio");
  const storeCity = storeRaw?.address || item.storeCity || "Jakarta";
  const storeLogo = storeRaw?.logo || storeRaw?.avatarUrl || undefined;
  const storeBanner = storeRaw?.banner || storeRaw?.bannerUrl || undefined;
  const catName = Array.isArray(item.category) ? item.category[0]?.name : item.category?.name || "IN-EAR MONITORS";

  const parsedDbImages = parseImagesField(item.images, item.image);
  const parsedFallbackImages = fallbackMatch ? parseImagesField(fallbackMatch.images, fallbackMatch.image) : [];
  const imgList =
    parsedDbImages.length > 0
      ? parsedDbImages
      : parsedFallbackImages.length > 0
      ? parsedFallbackImages
      : [resolveOfflineImage(undefined, catName, item.name, item.id)];

  const { cleanDescription, specs } = extractSpecsFromDescription(item.description);
  const rawStockVal = safeParseStock(item.stock, fallbackMatch?.stock ?? 10);
  const isExplicitlyOut = rawStockVal === 0 || item.status === "OUT_OF_STOCK";
  let parsedStock = isExplicitlyOut ? 0 : rawStockVal;

  let normalizedVariants = item.variants || item.variantOptions || item.variant_options;
  if (typeof normalizedVariants === "string") {
    try { normalizedVariants = JSON.parse(normalizedVariants); } catch {}
  }
  if (Array.isArray(normalizedVariants) && normalizedVariants.length > 0) {
    if (isExplicitlyOut) {
      normalizedVariants = normalizedVariants.map((v: any) => ({ ...v, stock: 0 }));
      parsedStock = 0;
    } else {
      const variantSum = normalizedVariants.reduce((sum: number, v: any) => sum + (Number(v.stock) || 0), 0);
      if (variantSum > 0) parsedStock = variantSum;
    }
  }

  let normalizedColors = item.colors || item.colorOptions || item.color_options;
  if (typeof normalizedColors === "string") {
    try { normalizedColors = JSON.parse(normalizedColors); } catch {}
  }

  const rawProduct: CatalogProduct = {
    ...item,
    id: item.id,
    name: item.name,
    price: Number(item.price) || fallbackMatch?.price || 99,
    stock: parsedStock,
    experienceLevel: item.experienceLevel || fallbackMatch?.experienceLevel || "INTERMEDIATE",
    soundSignature: item.soundSignature || fallbackMatch?.soundSignature || "NEUTRAL",
    category: catName,
    brand: isMoondrop ? "MOONDROP" : brandName,
    storeId: resolvedStoreId,
    storeName,
    storeCity,
    storeLogo,
    storeAvatar: storeLogo,
    storeBanner,
    description: cleanDescription || fallbackMatch?.description || "Audiophile Reference Gear",
    images: imgList,
    image: imgList[0],
    rating: fallbackMatch?.rating ?? (4.7 + (index % 4) * 0.1),
    reviews: fallbackMatch?.reviews ?? (24 + (index * 7) % 180),
    badge: fallbackMatch?.badge ?? (index < 6 ? "Best Seller" : index % 5 === 0 ? "New Arrival" : undefined),
    inStock: parsedStock > 0 && !isExplicitlyOut,
    preOrder: parsedStock > 0 && parsedStock <= 2 && !isExplicitlyOut,
    driverType: specs.driverType || item.driverType,
    impedance: specs.impedance || item.impedance,
    sensitivity: specs.sensitivity || item.sensitivity,
    frequencyResponse: specs.frequencyResponse || item.frequencyResponse,
    cableTermination: specs.cableTermination || item.cableTermination,
    material: specs.material || item.material,
    tuning: specs.tuning || item.tuning,
    warrantyMonths: specs.warrantyMonths || item.warrantyMonths,
    condition: specs.condition || item.condition,
    variants: normalizedVariants,
    colors: normalizedColors,
  };

  return enhanceProductWithSpecs(rawProduct);
}

export function getInstantCatalog(): CatalogProduct[] {
  if (cachedCatalog && cachedCatalog.length > 0) {
    return mergeWithAdminAndCustomProducts(cachedCatalog);
  }
  if (!deterministicFallbackCatalog) {
    deterministicFallbackCatalog = getGroupedFallbackCatalog();
  }
  return deterministicFallbackCatalog;
}

export async function fetchProductsFromDb(forceFresh: boolean = false): Promise<CatalogProduct[]> {
  const now = Date.now();
  if (!forceFresh && cachedCatalog && now - cacheTimestamp < CACHE_TTL_MS) {
    return mergeWithAdminAndCustomProducts(cachedCatalog);
  }

  // Fast-path: immediately return valid TTL-checked cache from storage and purge legacy v4 cache
  if (!forceFresh && !cachedCatalog && typeof window !== "undefined") {
    try {
      LEGACY_CACHE_KEYS.forEach((k) => {
        localStorage.removeItem(k);
        sessionStorage.removeItem(k);
      });

      const stored = sessionStorage.getItem(CACHE_STORAGE_KEY) || localStorage.getItem(CACHE_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        if (
          parsed &&
          !Array.isArray(parsed) &&
          typeof parsed.timestamp === "number" &&
          now - parsed.timestamp < CACHE_TTL_MS &&
          Array.isArray(parsed.items) &&
          parsed.items.length > 0
        ) {
          cachedCatalog = parsed.items;
          cacheTimestamp = parsed.timestamp;
          return mergeWithAdminAndCustomProducts(parsed.items);
        }
      }
    } catch {}
  }

  if (!forceFresh && pendingCatalogPromise) {
    const prods = await pendingCatalogPromise;
    return mergeWithAdminAndCustomProducts(prods);
  }

  pendingCatalogPromise = (async () => {
    try {
      const { data, error } = await supabase
        .from("Product")
        .select(`
          id,
          name,
          price,
          stock,
          description,
          images,
          experienceLevel,
          soundSignature,
          brandId,
          storeId,
          categoryId,
          status,
          updatedAt,
          variants,
          colors,
          brand:Brand(name),
          store:Store(id, storeName, address, logo, avatarUrl),
          category:Category(name)
        `)
        .order("price", { ascending: false });

      if (!error && data && data.length > 0) {
        // Strictly use database records without injecting unrelated FALLBACK_CATALOG items
        const dbProducts = data
          .filter((item: any) => !["PENDING", "REJECTED"].includes(String(item.status || "APPROVED").toUpperCase()))
          .map((item: any, index: number) => mapDbRowToCatalogProduct(item, index));

        const grouped = groupProductsByModel(dbProducts);
        cachedCatalog = grouped;
        cacheTimestamp = Date.now();
        if (typeof window !== "undefined") {
          try {
            const payload = JSON.stringify({ timestamp: cacheTimestamp, items: grouped });
            sessionStorage.setItem(CACHE_STORAGE_KEY, payload);
            localStorage.setItem(CACHE_STORAGE_KEY, payload);
          } catch {}
        }
        return grouped;
      }

      const groupedFallback = getGroupedFallbackCatalog();
      cachedCatalog = groupedFallback;
      cacheTimestamp = Date.now();
      return groupedFallback;
    } catch (err) {
      console.error("[Products DB] Exception while fetching:", err);
      return getGroupedFallbackCatalog();
    } finally {
      pendingCatalogPromise = null;
    }
  })();

  const prods = await pendingCatalogPromise;
  return mergeWithAdminAndCustomProducts(prods);
}

export function mergeWithAdminAndCustomProducts(baseList: CatalogProduct[]): CatalogProduct[] {
  if (typeof window === "undefined") return baseList;

  let result = [...baseList];

  try {
    const adminRaw = localStorage.getItem("tonalzone_admin_products");
    const adminList: any[] = adminRaw ? JSON.parse(adminRaw) : [];

    const customRaw = localStorage.getItem("tonalzone_custom_products");
    const customList: any[] = customRaw ? JSON.parse(customRaw) : [];

    // 1. Process custom seller products
    customList.forEach((cp: any) => {
      const existingInDb = result.find((r) => r.id === cp.id);
      const adminOverride = adminList.find((ap: any) => ap.id === cp.id);
      const isOfficialBrand = (cp.brand || "").toUpperCase().includes("MOONDROP") || (cp.storeId === "store-moondrop-official");
      const effectiveStatus = adminOverride?.status || (isOfficialBrand ? "APPROVED" : (existingInDb ? "APPROVED" : cp.status)) || "APPROVED";

      // If APPROVED by admin or official brand, inject or ensure in storefront
      if (effectiveStatus === "APPROVED") {
        const existingIdx = result.findIndex((r) => r.id === cp.id);
        const { cleanDescription, specs } = extractSpecsFromDescription(cp.description);
        const cpStock = safeParseStock(adminOverride?.stock ?? cp.stock, 0);
        const mappedProd: CatalogProduct = {
          id: cp.id,
          name: adminOverride?.name || cp.name,
          price: Number(adminOverride?.price ?? cp.priceUSD ?? cp.price) || 99,
          stock: cpStock,
          experienceLevel: cp.experienceLevel || "INTERMEDIATE",
          soundSignature: ((cp.soundSignature || "NEUTRAL") as string).toUpperCase().replace("-", "_") as any,
          category: adminOverride?.category || cp.category || "IN-EAR MONITORS",
          brand: cp.brand || "Custom Brand",
          storeId: cp.storeId || "store-seller",
          storeName: cp.storeName || "Seller Store",
          storeCity: cp.storeCity || "Jakarta",
          description: cleanDescription || cp.description || cp.specsSummary || "Audiophile Reference Gear",
          images: cp.images && cp.images.length > 0 ? cp.images : [cp.image || "/model-iem-untuk-hero.webp"],
          image: cp.image || cp.images?.[0] || "/model-iem-untuk-hero.webp",
          rating: 5.0,
          reviews: 1,
          inStock: cpStock > 0,
          preOrder: false,
          driverType: cp.driverType || specs.driverType,
          impedance: cp.impedance || specs.impedance,
          sensitivity: cp.sensitivity || specs.sensitivity,
          frequencyResponse: cp.frequencyResponse || specs.frequencyResponse,
          cableTermination: cp.cableTermination || specs.cableTermination,
          material: cp.material || specs.material,
          tuning: cp.tuning || specs.tuning,
          warrantyMonths: cp.warrantyMonths || specs.warrantyMonths,
          condition: cp.condition || specs.condition,
          variants: cp.variants,
        };

        if (existingIdx >= 0) {
          result[existingIdx] = enhanceProductWithSpecs({ ...result[existingIdx], ...mappedProd });
        } else {
          if (cpStock > 0) {
            result.unshift(enhanceProductWithSpecs(mappedProd));
          } else {
            result.push(enhanceProductWithSpecs(mappedProd));
          }
        }
      } else {
        // If explicitly REJECTED by admin, ensure it is NOT visible in storefront
        if (adminOverride?.status === "REJECTED") {
          result = result.filter((r) => r.id !== cp.id);
        }
      }
    });

    // 2. Apply admin overrides (price, stock, rejection) to any catalog product
    adminList.forEach((ap: any) => {
      const idx = result.findIndex((r) => r.id === ap.id);
      if (idx >= 0) {
        if (ap.status === "REJECTED" || ap.status === "PENDING") {
          result.splice(idx, 1);
        } else {
          const apStock = safeParseStock(ap.stock, result[idx].stock);
          result[idx] = {
            ...result[idx],
            name: ap.name || result[idx].name,
            price: Number(ap.price) || result[idx].price,
            stock: apStock,
            category: ap.category || result[idx].category,
            inStock: apStock > 0,
          };
        }
      }
    });

    // Always sort out of stock items to the absolute bottom of the merged catalog
    result.sort((a, b) => {
      const aOut = Number(a.stock) <= 0 || a.inStock === false || (a as any).status === "OUT_OF_STOCK";
      const bOut = Number(b.stock) <= 0 || b.inStock === false || (b as any).status === "OUT_OF_STOCK";
      if (aOut !== bOut) return aOut ? 1 : -1;
      return 0;
    });
  } catch (e) {
    console.warn("Error merging admin/custom products:", e);
  }

  return groupProductsByModel(result);
}

const pendingProductByIdPromises = new Map<string, Promise<CatalogProduct | null>>();

export async function fetchProductByIdFromDb(id: string, forceFresh: boolean = false): Promise<CatalogProduct | null> {
  const cleanId = (id || "").trim().toLowerCase();
  const resolvedId = ID_ALIASES[cleanId] || cleanId;
  const dedupKey = `${resolvedId}:${forceFresh ? "1" : "0"}`;

  const inflight = pendingProductByIdPromises.get(dedupKey);
  if (inflight) return inflight;

  const task = _fetchProductByIdInternal(cleanId, resolvedId, forceFresh).finally(() => {
    pendingProductByIdPromises.delete(dedupKey);
  });
  pendingProductByIdPromises.set(dedupKey, task);
  return task;
}

async function _fetchProductByIdInternal(
  cleanId: string,
  resolvedId: string,
  forceFresh: boolean
): Promise<CatalogProduct | null> {
  const norm = resolvedId.replace(/[^a-z0-9]/g, "");
  const norm3 = norm.replace(/iii/g, "3").replace(/ii/g, "2");

  // Check client custom / admin products first
  if (typeof window !== "undefined") {
    try {
      const customRaw = localStorage.getItem("tonalzone_custom_products");
      const adminRaw = localStorage.getItem("tonalzone_admin_products");
      const customList: any[] = customRaw ? JSON.parse(customRaw) : [];
      const adminList: any[] = adminRaw ? JSON.parse(adminRaw) : [];

      const customMatch = customList.find((c) => c.id === resolvedId || c.id === cleanId);
      if (customMatch) {
        const adminOverride = adminList.find((a) => a.id === customMatch.id);
        const effectiveStatus = adminOverride?.status || customMatch.status || "PENDING";
        if (effectiveStatus === "APPROVED") {
          const { cleanDescription, specs } = extractSpecsFromDescription(customMatch.description);
          const matchedStock = safeParseStock(adminOverride?.stock ?? customMatch.stock, 0);
          const customProd = enhanceProductWithSpecs({
            id: customMatch.id,
            name: adminOverride?.name || customMatch.name,
            price: Number(adminOverride?.price ?? customMatch.priceUSD ?? customMatch.price) || 99,
            stock: matchedStock,
            experienceLevel: customMatch.experienceLevel || "INTERMEDIATE",
            soundSignature: ((customMatch.soundSignature || "NEUTRAL") as string).toUpperCase().replace("-", "_") as any,
            category: adminOverride?.category || customMatch.category || "IN-EAR MONITORS",
            brand: customMatch.brand || "Custom Brand",
            storeId: customMatch.storeId || "store-seller",
            storeName: customMatch.storeName || "Seller Store",
            storeCity: customMatch.storeCity || "Jakarta",
            description: cleanDescription || customMatch.description || customMatch.specsSummary || "Audiophile Reference Gear",
            images: customMatch.images && customMatch.images.length > 0 ? customMatch.images : [customMatch.image || "/model-iem-untuk-hero.webp"],
            image: customMatch.image || customMatch.images?.[0] || "/model-iem-untuk-hero.webp",
            rating: 5.0,
            reviews: 1,
            inStock: matchedStock > 0,
            preOrder: false,
            driverType: customMatch.driverType || specs.driverType,
            impedance: customMatch.impedance || specs.impedance,
            sensitivity: customMatch.sensitivity || specs.sensitivity,
            frequencyResponse: customMatch.frequencyResponse || specs.frequencyResponse,
            cableTermination: customMatch.cableTermination || specs.cableTermination,
            material: customMatch.material || specs.material,
            tuning: customMatch.tuning || specs.tuning,
            warrantyMonths: customMatch.warrantyMonths || specs.warrantyMonths,
            condition: customMatch.condition || specs.condition,
            variants: customMatch.variants,
          });

          // Check if there is a parent grouped product with all sibling offers
          const allDb = await fetchProductsFromDb(forceFresh);
          const groupedParent = allDb.find((p) =>
            p.id === customProd.id ||
            p.siblingProductIds?.includes(customProd.id) ||
            p.sellerOffers?.some((o) => o.productId === customProd.id) ||
            normalizeProductModelKey(p.name, p.brand) === normalizeProductModelKey(customProd.name, customProd.brand)
          );
          return groupedParent ? enhanceProductWithSpecs(groupedParent) : customProd;
        }
      }
    } catch (e) {}
  }

  // Fast-path: Check in-memory cache before hitting Supabase network roundtrip (only when NOT forceFresh)
  if (!forceFresh && cachedCatalog && cachedCatalog.length > 0) {
    const cachedItem = cachedCatalog.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    if (cachedItem) {
      return enhanceProductWithSpecs(cachedItem);
    }
  }

  // If the full catalog fetch is already in-flight (e.g. from landing sections), wait for it instead of firing a duplicate query
  if (!forceFresh && pendingCatalogPromise) {
    const allInflight = await fetchProductsFromDb(false);
    const matched = allInflight.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    if (matched) {
      return enhanceProductWithSpecs(matched);
    }
  }

  try {
    let data: any = null;
    let error: any = null;

    if (typeof window === "undefined") {
      try {
        const { prisma } = await import("./prisma");
        const p = await prisma.product.findUnique({
          where: { id: resolvedId },
          include: { brand: true, store: true, category: true },
        });
        if (p) {
          data = {
            ...p,
            images: typeof p.images === "string" ? JSON.parse(p.images) : p.images,
            variants: typeof p.variants === "string" ? JSON.parse(p.variants) : p.variants,
            colors: typeof p.colors === "string" ? JSON.parse(p.colors) : p.colors,
            brand: p.brand ? { name: p.brand.name } : null,
            store: p.store ? { id: p.store.id, storeName: p.store.storeName, address: p.store.address, logo: p.store.logo, avatarUrl: p.store.avatarUrl } : null,
            category: p.category ? { name: p.category.name } : null,
          };
        }
      } catch {}
    }

    // Run single-product lookup and catalog fetch in parallel (no sequential waterfall!)
    const allDbPromise = fetchProductsFromDb(forceFresh);

    if (!data) {
      const res = await supabase
        .from("Product")
        .select(`
          id,
          name,
          price,
          stock,
          description,
          images,
          experienceLevel,
          soundSignature,
          brandId,
          storeId,
          categoryId,
          status,
          updatedAt,
          variants,
          colors,
          brand:Brand(name),
          store:Store(id, storeName, address, logo, avatarUrl),
          category:Category(name)
        `)
        .eq("id", resolvedId)
        .maybeSingle();
      data = res.data;
      error = res.error;
    }

    const allDb = await allDbPromise;

    if (!error && data) {
      const item: any = data;
      const brandName = Array.isArray(item.brand) ? item.brand[0]?.name : item.brand?.name || "Audiophile";

      const parentGrouped = allDb.find((p) =>
        p.id === data.id ||
        p.siblingProductIds?.includes(data.id) ||
        p.sellerOffers?.some((o) => o.productId === data.id) ||
        normalizeProductModelKey(p.name, p.brand) === normalizeProductModelKey(data.name, brandName)
      );

      if (parentGrouped) {
        // Guarantee that the live stock from Supabase overrides whatever offer was matched
        const dbStockVal = safeParseStock(data.stock, 0);
        const isDbOut = dbStockVal === 0 || (data as any).status === "OUT_OF_STOCK";
        if (parentGrouped.sellerOffers) {
          parentGrouped.sellerOffers = parentGrouped.sellerOffers.map((o) => {
            if (o.productId === data.id || o.id === `off-${data.id}`) {
              return { ...o, stock: isDbOut ? 0 : dbStockVal, inStock: !isDbOut && dbStockVal > 0 };
            }
            return o;
          });
        }
        if (parentGrouped.id === data.id) {
          parentGrouped.stock = isDbOut ? 0 : dbStockVal;
          parentGrouped.inStock = !isDbOut && dbStockVal > 0;
        }
        return enhanceProductWithSpecs(parentGrouped);
      }

      return mapDbRowToCatalogProduct(data);
    }

    const dbFound = allDb.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    if (dbFound) return enhanceProductWithSpecs(dbFound);

    // 3. Fallback to FALLBACK_CATALOG if not found in database
    const fallback = FALLBACK_CATALOG.find((p) => matchesProductIdentity(p, resolvedId, norm3));

    if (fallback) return enhanceProductWithSpecs(fallback);

    return null;
  } catch (err) {
    console.error("[Products DB] Exception while fetching by ID:", err);
    const fallback = FALLBACK_CATALOG.find((p) => matchesProductIdentity(p, resolvedId, norm3));
    return fallback ? enhanceProductWithSpecs(fallback) : null;
  }
}

/**
 * Unified audiophile-grade product search across catalog.
 * Matches keywords across title, brand, category, driver configuration,
 * materials, sound signature, tuning target, and descriptions with
 * Roman-numeral transliteration support (e.g. 'Chu 3' <-> 'Chu III').
 */
export function searchCatalog(products: CatalogProduct[], query: string): CatalogProduct[] {
  const q = (query || "").trim().toLowerCase();
  if (!q) return products;

  // Normalize Roman numerals: "iii" <-> "3", "ii" <-> "2", "iv" <-> "4"
  const qNormalized = q.replace(/\biii\b/g, "3").replace(/\bii\b/g, "2").replace(/\biv\b/g, "4");
  const qTerms = qNormalized.split(/\s+/).filter(Boolean);

  return products.filter((p) => {
    const pNameNorm = p.name.toLowerCase().replace(/\biii\b/g, "3").replace(/\bii\b/g, "2").replace(/\biv\b/g, "4");
    const searchableText = [
      p.id,
      p.name,
      pNameNorm,
      p.brand,
      p.category,
      p.storeName,
      p.soundSignature,
      p.description,
      p.driverType || "",
      p.material || "",
      p.tuning || "",
      p.badge || "",
    ].join(" ").toLowerCase();

    return qTerms.every((term) => searchableText.includes(term));
  });
}
