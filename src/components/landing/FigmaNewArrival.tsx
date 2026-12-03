"use client";

import React, { useState, useEffect, useMemo } from "react";
import Link from "next/link";
import { fetchProductsFromDb, getInstantCatalog, CatalogProduct, resolveOfflineImage } from "@/lib/products-db";
import { getInstantLandingConfig, fetchLandingConfigFromDb } from "@/lib/landing-config";
import { useLocation } from "@/context/LocationContext";
import { useLanguage } from "@/context/LanguageContext";

const CATEGORIES = ["EAR PHONES", "TWS", "CABLE", "HEADPHONES"] as const;

export default function FigmaNewArrival() {
  const { t } = useLanguage();
  const [activeCategory, setActiveCategory] = useState<typeof CATEGORIES[number]>("EAR PHONES");
  const [allProducts, setAllProducts] = useState<CatalogProduct[]>(() => getInstantCatalog());
  const [isLoading, setIsLoading] = useState(false);
  const { formatPrice } = useLocation();

  const getCategoryLabel = (cat: typeof CATEGORIES[number]) => {
    switch (cat) {
      case "EAR PHONES": return t("landing.catEarphones");
      case "TWS": return t("landing.catTws");
      case "CABLE": return t("landing.catCable");
      case "HEADPHONES": return t("landing.catHeadphones");
      default: return cat;
    }
  };

  const [customArrivals, setCustomArrivals] = useState<any>(() => getInstantLandingConfig().new_arrivals || null);

  useEffect(() => {
    let isMounted = true;
    async function loadData() {
      try {
        const [data, config] = await Promise.all([
          fetchProductsFromDb(),
          fetchLandingConfigFromDb(),
        ]);
        if (isMounted) {
          setAllProducts(data);
          if (config?.new_arrivals) {
            setCustomArrivals(config.new_arrivals);
          }
          setIsLoading(false);
        }
      } catch (err) {
        console.error("Failed to load new arrivals:", err);
        if (isMounted) setIsLoading(false);
      }
    }
    loadData();

    const handleUpdate = () => loadData();
    window.addEventListener("tonalzone_landing_updated", handleUpdate);
    return () => {
      isMounted = false;
      window.removeEventListener("tonalzone_landing_updated", handleUpdate);
    };
  }, []);

  const displayedProducts = useMemo(() => {
    if (allProducts.length === 0) return [];

    let filtered: CatalogProduct[] = [];
    if (activeCategory === "EAR PHONES") {
      filtered = allProducts.filter((p) => p.category.toUpperCase().includes("IN-EAR"));
      const priorityOrder = customArrivals?.earphones || ["prod-mimisbrunnr", "prod-epz-g30", "prod-wukong", "prod-chu3"];
      filtered.sort((a, b) => {
        const aIdx = priorityOrder.indexOf(a.id);
        const bIdx = priorityOrder.indexOf(b.id);
        if (aIdx !== -1 && bIdx !== -1) return aIdx - bIdx;
        if (aIdx !== -1) return -1;
        if (bIdx !== -1) return 1;
        return 0;
      });
    } else if (activeCategory === "TWS") {
      filtered = allProducts.filter(
        (p) =>
          p.category.toUpperCase().includes("WIRELESS") ||
          p.category.toUpperCase().includes("TWS") ||
          p.name.toUpperCase().includes("TWS") ||
          p.id === "prod-sparxie"
      );
      if (filtered.length === 0) {
        filtered = allProducts.filter((p) => p.id === "prod-sparxie");
      }
    } else if (activeCategory === "CABLE") {
      filtered = allProducts.filter(
        (p) => p.category.toUpperCase().includes("CABLE") || p.category.toUpperCase().includes("ACCESSORIES")
      );
    } else if (activeCategory === "HEADPHONES") {
      filtered = allProducts.filter((p) => p.category.toUpperCase().includes("HEADPHONE"));
    }

    return filtered.slice(0, 3);
  }, [allProducts, activeCategory, customArrivals]);

  return (
    <section className="w-full bg-[#030303] py-16 sm:py-24 lg:py-32">
      <div className="w-full max-w-[1360px] mx-auto px-5 sm:px-8 lg:px-12">
        {/* Top Header Row */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 sm:gap-6 mb-10 sm:mb-14 lg:mb-16">
          {/* Heading 2: "NEW ARRIVAL" */}
          <h2 className="font-sans font-medium text-4xl sm:text-5xl lg:text-6xl text-[#e5e2e1] tracking-tight sm:tracking-[-2.4px] leading-none uppercase">
            {t("landing.newArrival")}
          </h2>

          {/* Category Tabs: Ear Phones, TWS, Cable, Headphones */}
          <div className="flex items-center gap-4 sm:gap-6 overflow-x-auto no-scrollbar pb-1 md:pb-0">
            {CATEGORIES.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setActiveCategory(cat)}
                  className={`font-sans font-medium text-[11px] sm:text-[12px] leading-[14px] tracking-[2px] sm:tracking-[2.4px] uppercase py-1.5 px-2.5 sm:px-3 transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    isActive
                      ? "text-[#BFDD25] border-b-2 border-[#BFDD25]"
                      : "text-[#c4c7c8] hover:text-white"
                  }`}
                >
                  {getCategoryLabel(cat)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Products Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5 sm:gap-6 lg:gap-8">
          {isLoading && displayedProducts.length === 0 ? (
            [...Array(3)].map((_, i) => (
              <div key={i} className="w-full flex flex-col animate-pulse">
                <div className="w-full aspect-square sm:aspect-[4/5] lg:aspect-[3/4] rounded-2xl bg-[#101010]" />
                <div className="pt-4 space-y-2">
                  <div className="h-6 w-3/4 rounded-lg bg-[#141414]" />
                  <div className="h-4 w-1/2 rounded-lg bg-[#141414]" />
                </div>
              </div>
            ))
          ) : (
            displayedProducts.map((prod) => (
              <Link
                key={prod.id}
                href={`/product/${prod.id}`}
                prefetch={false}
                className="w-full flex flex-col group cursor-pointer"
              >
                {/* Product Image Box */}
                <div className="relative w-full aspect-square sm:aspect-[4/5] lg:aspect-[3/4] rounded-2xl overflow-hidden bg-[#101010]">
                  <img
                    src={resolveOfflineImage(prod.image, prod.category, prod.name, prod.id)}
                    alt={prod.name}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      const target = e.currentTarget;
                      if (!target.src.includes("fallback-product.svg")) {
                        target.src = "/images/fallback-product.svg";
                      }
                    }}
                    className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-700"
                  />
                  {prod.badge && (
                    <div className="absolute top-3.5 left-3.5 bg-[#181818]/90 backdrop-blur-sm px-3.5 py-1.5 text-[10px] font-sans font-bold text-white rounded-full uppercase tracking-wider shadow-md leading-none">
                      {prod.badge}
                    </div>
                  )}
                </div>

                {/* Direct Text Below Image */}
                <div className="pt-3.5 sm:pt-4 flex flex-col items-start">
                  <h4 className="font-sans font-medium text-lg sm:text-xl lg:text-[24px] leading-snug text-[#e5e2e1] group-hover:text-white transition-colors truncate w-full">
                    {prod.name}
                  </h4>
                  <p className="font-sans font-normal text-sm sm:text-base leading-relaxed tracking-[1.5px] text-[#c4c7c8] mt-1">
                    {formatPrice(prod.price)}
                  </p>
                </div>
              </Link>
            ))
          )}
        </div>
      </div>
    </section>
  );
}
