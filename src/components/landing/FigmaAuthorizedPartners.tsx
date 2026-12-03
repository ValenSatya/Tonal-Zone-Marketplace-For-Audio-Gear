"use client";

import React from "react";
import Link from "next/link";
import { useLanguage } from "@/context/LanguageContext";

const PARTNERS = [
  "SENNHEISER",
  "SONY",
  "MOONDROP",
  "TANGZU",
  "FIIO",
  "64 AUDIO",
  "EPZ",
  "THIEAUDIO",
];

export default function FigmaAuthorizedPartners() {
  const { t } = useLanguage();

  return (
    <section className="w-full bg-[#030303] py-16 sm:py-24 lg:py-32">
      <div className="w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12 text-center">
        
        {/* Title: "OUR AUTHORIZED PARTNERS" */}
        <div className="max-w-[845px] mx-auto mb-10 sm:mb-14 lg:mb-16">
          <h2 className="font-sans font-bold text-3xl sm:text-5xl lg:text-[64px] leading-tight sm:leading-[1.15] tracking-wider sm:tracking-[2px] text-white uppercase text-center">
            {t("landing.authorizedPartners")}
          </h2>
        </div>

        {/* Partners Grid - Zero-Stroke Rounded Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5 sm:gap-5 lg:gap-6 max-w-5xl mx-auto">
          {PARTNERS.map((partner) => (
            <Link
              key={partner}
              href={`/collection?search=${encodeURIComponent(partner)}`}
              prefetch={false}
              className="h-[88px] sm:h-[100px] rounded-2xl bg-[#111111] hover:bg-[#191919] flex items-center justify-center p-4 sm:p-6 transition-colors group cursor-pointer"
            >
              <span className="font-sans font-bold text-sm sm:text-lg text-[#c4c7c8] group-hover:text-[#BFDD25] transition-colors tracking-widest uppercase">
                {partner}
              </span>
            </Link>
          ))}
        </div>

      </div>
    </section>
  );
}
