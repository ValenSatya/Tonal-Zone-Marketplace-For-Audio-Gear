"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";
import { TranslationKey } from "@/lib/translations";

const COLUMNS: {
  titleKey: TranslationKey;
  links: { labelKey: TranslationKey; href: string }[];
}[] = [
  {
    titleKey: "nav.home",
    links: [
      { labelKey: "nav.homeBestSellers", href: "/#bestseller" },
      { labelKey: "nav.homeCollab", href: "/#collab" },
      { labelKey: "nav.homeNewArrivals", href: "/#new-arrival" },
    ],
  },
  {
    titleKey: "nav.collection",
    links: [
      { labelKey: "nav.allProducts", href: "/collection" },
      { labelKey: "nav.inEarMonitors", href: "/collection?category=IEM" },
      { labelKey: "nav.dacAmps", href: "/collection?category=DAC" },
      { labelKey: "nav.accessories", href: "/collection?category=ACCESSORIES" },
    ],
  },
  {
    titleKey: "nav.graph",
    links: [
      { labelKey: "nav.graphFreq", href: "/graph" },
      { labelKey: "nav.graphTarget", href: "/graph" },
      { labelKey: "footer.sigGuide", href: "/graph" },
      { labelKey: "footer.squiglink", href: "/graph" },
    ],
  },
  {
    titleKey: "nav.support",
    links: [
      { labelKey: "nav.supportChat", href: "/support#contact" },
      { labelKey: "nav.supportWarranty", href: "/support#warranty" },
      { labelKey: "nav.supportTrack", href: "/support#shipping" },
      { labelKey: "nav.supportKb", href: "/support#faq" },
    ],
  },
];

const BRAND_LETTERS = [
  { char: "T", color: "text-[#2a2a2a] hover:text-[#333] transition-colors duration-500" },
  { char: "O", color: "text-[#2a2a2a] hover:text-[#333] transition-colors duration-500" },
  { char: "N", color: "text-[#2a2a2a] hover:text-[#333] transition-colors duration-500" },
  { char: "A", color: "text-[#2a2a2a] hover:text-[#333] transition-colors duration-500" },
  { char: "L", color: "text-[#2a2a2a] hover:text-[#333] transition-colors duration-500" },
];

export default function Footer() {
  const { t } = useLanguage();

  return (
    <footer className="w-full bg-[#060606] text-[#FAF9F6] pt-12 md:pt-20 pb-8 md:pb-12 overflow-x-clip selection:bg-[#BFDD25] selection:text-[#030303] relative z-10">
      <div className="max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12">
        
        {/* TOP 4 COLUMNS WITH TONAL DEPTH SEPARATION */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 lg:gap-12 pb-12 md:pb-20">
          {COLUMNS.map((col, idx) => (
            <div key={idx} className="flex flex-col">
              <div className="mb-5">
                <span className="font-mono text-[11px] uppercase tracking-[0.22em] font-bold text-[#FAF9F6]/90 block">
                  {t(col.titleKey)}
                </span>
              </div>

              {/* Links */}
              <div className="flex flex-col gap-3">
                {col.links.map((link, lIdx) => (
                  <Link
                    key={lIdx}
                    href={link.href}
                    className="text-xs sm:text-[13px] font-sans text-[#FAF9F6]/60 hover:text-[#BFDD25] hover:translate-x-1 transition-all duration-200"
                  >
                    {t(link.labelKey)}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>

        {/* MIDDLE INFO & SOCIAL ICONS */}
        <div className="py-7 px-5 sm:px-6 rounded-2xl bg-[#0D0D0D] flex flex-col sm:flex-row justify-between items-start sm:items-center gap-5 text-xs font-mono text-[#FAF9F6]/50 uppercase tracking-widest">
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-6">
            <span className="text-[#FAF9F6]">{t("footer.tagline")}</span>
            <span className="hidden sm:inline-block w-1.5 h-1.5 rounded-full bg-[#242424]"></span>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4">
              <a href="mailto:hello@tonalzone.com" className="hover:text-white transition-colors">hello@tonalzone.com</a>
              <span className="w-1.5 h-1.5 rounded-full bg-[#242424]"></span>
              <a href="tel:+6281234567890" className="hover:text-white transition-colors">+62 812-3456-7890</a>
            </div>
          </div>

          <div className="flex items-center gap-6 text-[#FAF9F6]/80">
            <Link href="/support#contact" className="hover:text-[#BFDD25] transition-colors flex items-center gap-1.5">
              <span>LN</span>
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M19 3a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h14m-.5 15.5V13.2a3.26 3.26 0 0 0-3.26-3.26c-.85 0-1.84.52-2.28 1.3v-1.11h-2.79v8.37h2.79v-4.93c0-.77.62-1.4 1.39-1.4a1.4 1.4 0 0 1 1.4 1.4v4.93h2.75M6.46 10.9v8.37H9.2v-8.37H6.46M7.83 6.67a1.64 1.64 0 0 0-1.65 1.65 1.65 1.65 0 0 0 1.65 1.65 1.65 1.65 0 0 0 1.65-1.65 1.65 1.65 0 0 0-1.65-1.65Z"/>
              </svg>
            </Link>
            <Link href="/support#contact" className="hover:text-[#BFDD25] transition-colors flex items-center gap-1.5">
              <span>X</span>
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
              </svg>
            </Link>
            <Link href="/support#contact" className="hover:text-[#BFDD25] transition-colors flex items-center gap-1.5">
              <span>TG</span>
              <svg className="w-3.5 h-3.5" fill="currentColor" viewBox="0 0 24 24">
                <path d="M21.68 3.25a1.2 1.2 0 0 0-1.19-.21L2.5 9.77a1.2 1.2 0 0 0-.12 2.27l4.78 1.83 1.8 5.67a1.2 1.2 0 0 0 1.8.69l2.76-2.25 5.76 4.25c.66.49 1.6.01 1.74-.78l3.15-16.96a1.2 1.2 0 0 0-.49-1.24zM8.38 13.31l9.92-6.28-7.75 6.98-.37 3.96-1.8-5.66z"/>
              </svg>
            </Link>
          </div>
        </div>

        {/* BOTTOM GIANT BRAND TITLE */}
        <div className="pt-10 pb-4 relative select-none">
          <div
            className="relative z-10 w-full flex justify-between items-center font-heading text-[18vw] sm:text-[17vw] leading-[0.75] font-bold tracking-tighter overflow-visible py-4"
          >
            {BRAND_LETTERS.map((item, index) => (
              <div
                key={index}
                className={`relative ${item.color}`}
              >
                <span className="block select-none">{item.char}</span>
              </div>
            ))}
          </div>
          
          {/* Standard Copyright Bar */}
          <div className="mt-10 pt-6 flex flex-col md:flex-row justify-between items-center gap-4 text-xs font-sans text-[#FAF9F6]/45">
            <p>© {new Date().getFullYear()} Tonal Zone Inc. {t("footer.rights")}</p>
            <div className="flex items-center gap-6">
              <Link href="/support#faq" className="hover:text-[#FAF9F6] transition-colors">{t("footer.privacy")}</Link>
              <Link href="/support#faq" className="hover:text-[#FAF9F6] transition-colors">{t("footer.terms")}</Link>
              <Link href="/support#faq" className="hover:text-[#FAF9F6] transition-colors">{t("footer.cookies")}</Link>
            </div>
          </div>
        </div>

      </div>
    </footer>
  );
}
