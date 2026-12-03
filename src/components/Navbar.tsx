"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter, usePathname } from "next/navigation";
import MotionButton from "./MotionButton";
import CartDrawer from "./CartDrawer";
import { useLanguage } from "@/context/LanguageContext";
import { useLocation } from "@/context/LocationContext";
import { useCart } from "@/context/CartContext";
import { useNotifications, formatRelativeTime } from "@/context/NotificationContext";
import { motion, AnimatePresence } from "framer-motion";
import { getAuthSession, signOutUser } from "@/app/actions/auth";
import { fetchProductsFromDb, CatalogProduct } from "@/lib/products-db";
import SearchDrawer from "@/components/SearchDrawer";
import { KeyboardArrowRight, KeyboardArrowDown } from "@/components/ui/keyboard-arrow";
import { broadcastRealtime } from "@/lib/realtime-bus";

const SEARCH_CATEGORIES = [
  "IN-EAR MONITORS",
  "HEADPHONES",
  "WIRELESS & TWS",
  "DAC / AMPS",
  "ACCESSORIES & CABLES",
];

export default function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { language, setLanguage, t } = useLanguage();
  const { formatPrice, currency, setCurrency } = useLocation();
  const { isCartOpen, setIsCartOpen, totalCount } = useCart();
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const unreadChatCount = useMemo(() => (notifications || []).filter((n) => n.unread && n.type === "chat").length, [notifications]);

  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("ALL");
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [isCurrencyOpen, setIsCurrencyOpen] = useState(false);
  const [isNotifOpen, setIsNotifOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [userSession, setUserSession] = useState<{ name: string; email: string; avatar?: string; role?: string; isSeller?: boolean; sellerStatus?: string; tuning?: string } | null>(null);
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [dbProducts, setDbProducts] = useState<CatalogProduct[]>([]);
  const [isCartBouncing, setIsCartBouncing] = useState(false);
  const prevCartCountRef = React.useRef(totalCount);

  React.useEffect(() => {
    if (mounted && totalCount > prevCartCountRef.current) {
      setIsCartBouncing(true);
      const timer = setTimeout(() => setIsCartBouncing(false), 900);
      return () => clearTimeout(timer);
    }
    prevCartCountRef.current = totalCount;
  }, [totalCount, mounted]);

  // Lazy-load catalog only when search drawer or mobile menu is opened by user
  React.useEffect(() => {
    if ((!isSearchOpen && !isMobileMenuOpen) || dbProducts.length > 0) return;
    let cancelled = false;
    fetchProductsFromDb()
      .then((live) => {
        if (!cancelled && live && live.length > 0) {
          setDbProducts(live);
        }
      })
      .catch((e) => console.error("Failed to load live products for navbar:", e));
    return () => {
      cancelled = true;
    };
  }, [isSearchOpen, isMobileMenuOpen, dbProducts.length]);

  React.useEffect(() => {
    setMounted(true);
    const checkUser = async () => {
      try {
        const stored = localStorage.getItem("tonalzone_user");
        if (stored) {
          try {
            setUserSession(JSON.parse(stored));
          } catch {}
        }

        // Always sync with live server session and Supabase database in background
        const sessionRes = await getAuthSession();
        if (sessionRes.success && sessionRes.user) {
          localStorage.setItem("tonalzone_user", JSON.stringify(sessionRes.user));
          setUserSession(sessionRes.user);
        } else if (!stored) {
          setUserSession(null);
        }
      } catch (e) {
        setUserSession(null);
      }
    };
    checkUser();
    const handleAuthStorage = (e: StorageEvent) => {
      if (!e.key || e.key === "tonalzone_user" || e.key === "tonalzone_logout_timestamp" || e.key === "tonalzone_auth_sync_event") {
        checkUser();
      }
    };
    window.addEventListener("storage", handleAuthStorage);
    window.addEventListener("userLoginChange", checkUser);
    return () => {
      window.removeEventListener("storage", handleAuthStorage);
      window.removeEventListener("userLoginChange", checkUser);
    };
  }, []);

  const handleConfirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await signOutUser();
    } catch (err) {
      console.error("Sign out error:", err);
    }
    localStorage.removeItem("tonalzone_user");
    localStorage.setItem("tonalzone_logout_timestamp", Date.now().toString());
    setUserSession(null);
    broadcastRealtime("AUTH", { action: "LOGOUT", role: "user", timestamp: Date.now() });
    window.dispatchEvent(new Event("userLoginChange"));
    setIsLoggingOut(false);
    setIsLogoutModalOpen(false);
    setIsMobileMenuOpen(false);
    router.push("/");
  };

  const [isScrolled, setIsScrolled] = useState(false);
  const [isHidden, setIsHidden] = useState(false);
  const isHomePage = pathname === "/";
  const isDarkNav = true;

  React.useEffect(() => {
    let ticking = false;
    let lastScrollY = window.scrollY;

    const handleScroll = () => {
      if (!ticking) {
        window.requestAnimationFrame(() => {
          const currentScrollY = window.scrollY;
          setIsScrolled(currentScrollY > 50);
          
          if (currentScrollY > lastScrollY && currentScrollY > 200) {
            setIsHidden(true);
          } else {
            setIsHidden(false);
          }
          
          lastScrollY = currentScrollY > 0 ? currentScrollY : 0;
          ticking = false;
        });
        ticking = true;
      }
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSearchOpen(false);
      }
    };
    if (isSearchOpen) {
      document.body.style.overflow = "hidden";
      window.addEventListener("keydown", handleKeyDown);
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isSearchOpen]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (searchQuery.trim()) {
      setIsSearchOpen(false);
      router.push(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
    }
  };

  const getNavClass = (isActive: boolean) => {
    if (isActive) {
      return "text-white border-b-2 border-white font-semibold";
    }
    return "text-[#cccccc] hover:text-white border-b-2 border-transparent";
  };

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 w-full transition-all duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] transform-gpu ${
          isScrolled
            ? "bg-[#090808]/95 backdrop-blur-md shadow-[0_12px_32px_rgba(0,0,0,0.65)]"
            : "bg-transparent backdrop-blur-none shadow-none"
        } ${isHidden && !isSearchOpen ? "-translate-y-full" : "translate-y-0"}`}
      >
      <div className="flex h-20 items-center justify-between px-5 sm:px-8 lg:px-12 max-w-[1360px] mx-auto">
        {/* Logo & Brand */}
        <Link href="/" className="flex items-center gap-3.5 group">
          <div className="relative w-10 h-10 flex items-center justify-center">
            <Image
              src="/logo.svg"
              alt="Tonal Zone Logo"
              width={40}
              height={40}
              className="w-full h-full object-contain group-hover:rotate-180 transition-all duration-700 ease-in-out"
            />
          </div>
          <span className="hidden sm:inline font-heading text-2xl font-bold tracking-tight mt-0.5 text-white transition-colors duration-300">
            Tonalzone
          </span>
        </Link>

        {/* Center Navigation Capsule */}
        <nav className="hidden md:flex items-center gap-8 h-full">
          {/* HOME Dropdown */}
          <div className="relative group h-full flex items-center">
            <Link
              href="/"
              prefetch={false}
              className={`relative text-[10px] uppercase tracking-[0.2em] font-extrabold py-1 transition-colors ${getNavClass(pathname === "/")}`}
            >
              {t("nav.home")}
            </Link>

            {/* Dropdown Box */}
            <div className="absolute top-full left-0 pt-3 w-[560px] opacity-0 -translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-200 z-50">
              <div className="grid grid-cols-2 gap-1.5 p-2 bg-[#121212] rounded-[24px] shadow-2xl shadow-black/90">
                <Link
                  href="/#bestseller"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 18.75h-9m9 0a3 3 0 013 3h-15a3 3 0 013-3m9 0v-3.375c0-.621-.503-1.125-1.125-1.125h-.871M7.5 18.75v-3.375c0-.621.504-1.125 1.125-1.125h.872m5.004 0A5.25 5.25 0 0012 9.75a5.25 5.25 0 00-2.5 4.5m5.004 0h-5.004" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.homeBestSellers")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.homeBestSellersDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/#collab"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.813 15.904L9 18.75l-.813-2.846a4.5 4.5 0 00-3.09-3.09L2.25 12l2.846-.813a4.5 4.5 0 003.09-3.09L9 5.25l.813 2.846a4.5 4.5 0 003.09 3.09L15.75 12l-2.846.813a4.5 4.5 0 00-3.09 3.09zM18.259 8.715L18 9.75l-.259-1.035a3.375 3.375 0 00-2.455-2.456L14.25 6l1.036-.259a3.375 3.375 0 002.455-2.456L18 2.25l.259 1.035a3.375 3.375 0 002.456 2.456L21.75 6l-1.035.259a3.375 3.375 0 00-2.456 2.456z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.homeCollab")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.homeCollabDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/#new-arrival"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item col-span-2"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.homeNewArrivals")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.homeNewArrivalsDesc")}
                    </p>
                  </div>
                </Link>
              </div>
            </div>
          </div>

          {/* COLLECTION Mega Menu */}
          <div className="relative group h-full flex items-center">
            <Link
              href="/collection"
              prefetch={false}
              className={`relative text-[10px] uppercase tracking-[0.2em] font-extrabold py-1 transition-colors ${getNavClass(pathname.startsWith("/collection"))}`}
            >
              {t("nav.collection")}
            </Link>

            {/* Floating Mega Menu Container */}
            <div className="fixed top-[76px] left-1/2 -translate-x-1/2 w-[94vw] max-w-[1240px] opacity-0 -translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-300 z-50">
              <div className="bg-[#121212]/98 backdrop-blur-2xl rounded-[24px] p-8 lg:p-9 shadow-[0_25px_70px_rgba(0,0,0,0.95)]">
                <div className="grid grid-cols-12 gap-8 items-start">
                  
                  {/* Left Column 1: By Category */}
                  <div className="col-span-12 md:col-span-3">
                    <span className="text-[12px] font-sans font-medium text-[#888888] block mb-4">
                      {t("nav.byCategory")}
                    </span>
                    <div className="space-y-3">
                      <Link
                        href="/collection"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.inEarMonitors")}
                      </Link>
                      <Link
                        href="/collection?category=WIRELESS"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.catWireless")}
                      </Link>
                      <Link
                        href="/collection?category=DAC"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.catDacAmp")}
                      </Link>
                      <Link
                        href="/collection?category=DAP"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.catDap")}
                      </Link>
                      <Link
                        href="/collection?category=CABLES"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.catCables")}
                      </Link>
                      <Link
                        href="/collection?category=ACCESSORIES"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.catTips")}
                      </Link>
                    </div>
                  </div>

                  {/* Left Column 2: By Sound Signature */}
                  <div className="col-span-12 md:col-span-3">
                    <span className="text-[12px] font-sans font-medium text-[#888888] block mb-4">
                      {t("nav.bySignature")}
                    </span>
                    <div className="space-y-3">
                      <Link
                        href="/collection?signature=WARM"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.sigWarm")}
                      </Link>
                      <Link
                        href="/collection?signature=HARMAN"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.sigHarman")}
                      </Link>
                      <Link
                        href="/collection?signature=NEUTRAL"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.sigNeutral")}
                      </Link>
                      <Link
                        href="/collection?signature=V_SHAPE"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.sigVShape")}
                      </Link>
                      <Link
                        href="/collection?signature=BRIGHT"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.sigBright")}
                      </Link>
                      <Link
                        href="/graph"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.squigGraph")}
                      </Link>
                      <Link
                        href="/collection"
                        className="block text-[15px] font-medium text-white hover:text-zinc-300 transition-colors"
                      >
                        {t("nav.customIem")}
                      </Link>
                    </div>
                  </div>

                  {/* Right Column: 3 Showcase Visual Images */}
                  <div className="col-span-12 md:col-span-6 flex items-center gap-3.5">
                    {/* Vertical Pill Card 1 */}
                    <Link
                      href="/product/prod-blessing-3"
                      className="relative w-[110px] lg:w-[130px] h-[270px] rounded-2xl overflow-hidden group/img shrink-0 bg-[#181818] block"
                    >
                      <Image
                        src="/hero-blessing-3.jpg"
                        alt="Audiophile IEM"
                        fill
                        className="object-cover object-center group-hover/img:scale-105 transition-transform duration-500 ease-out"
                      />
                    </Link>

                    {/* Vertical Pill Card 2 */}
                    <Link
                      href="/collection"
                      className="relative w-[145px] lg:w-[165px] h-[270px] rounded-2xl overflow-hidden group/img shrink-0 bg-[#181818] block"
                    >
                      <Image
                        src="/model-iem-untuk-hero.webp"
                        alt="Audiophile Lifestyle"
                        fill
                        className="object-cover object-center group-hover/img:scale-105 transition-transform duration-500 ease-out"
                      />
                    </Link>

                    {/* Wide Landscape Card 3 */}
                    <Link
                      href="/collection"
                      className="relative flex-1 min-w-[200px] h-[270px] rounded-2xl overflow-hidden group/img bg-[#181818] block"
                    >
                      <Image
                        src="/images/Headphone-Zone-Moondrop-Chu-III-Homepage-Desktop-Banner-02.webp"
                        alt="Audiophile Collection"
                        fill
                        className="object-cover object-center group-hover/img:scale-105 transition-transform duration-500 ease-out"
                      />
                      <div className="absolute top-4 left-4 z-10">
                        <span className="px-3.5 py-1.5 rounded-full bg-[#181818]/90 backdrop-blur-sm text-white font-sans font-bold text-[10px] tracking-wider uppercase shadow-md inline-block leading-none">
                          {t("nav.bestSellerBadge")}
                        </span>
                      </div>
                    </Link>
                  </div>

                </div>
              </div>
            </div>
          </div>

          {/* GRAPH Dropdown */}
          <div className="relative group h-full flex items-center">
            <Link
              href="/graph"
              prefetch={false}
              className={`relative text-[10px] uppercase tracking-[0.2em] font-extrabold py-1 transition-colors ${getNavClass(pathname.startsWith("/graph"))}`}
            >
              {t("nav.graph")}
            </Link>

            {/* Dropdown Box */}
            <div className="absolute top-full left-0 pt-3 w-[560px] opacity-0 -translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-200 z-50">
              <div className="grid grid-cols-2 gap-1.5 p-2 bg-[#121212] rounded-[24px] shadow-2xl shadow-black/90">
                <Link
                  href="/graph"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 3v11.25A2.25 2.25 0 006 16.5h2.25M3.75 3h-1.5m1.5 0h16.5m0 0h1.5m-1.5 0v11.25A2.25 2.25 0 0118 16.5h-2.25m-7.5 0h7.5m-7.5 0l-1 3m8.5-3l1 3m0 0l.5 1.5m-.5-1.5h-9.5m0 0l-.5 1.5M9 11.25l1.5-1.5 2.25 2.25 3.75-3.75" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.graphFreq")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.graphFreqDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/graph"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M10.5 6h9.75M10.5 6a1.5 1.5 0 11-3 0m3 0a1.5 1.5 0 10-3 0M3.75 6H7.5m3 12h9.75m-9.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-3.75 0H7.5m9-6h3.75m-3.75 0a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m-9.75 0h9.75" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.graphTarget")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.graphTargetDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/graph"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-5.197-5.197m0 0A7.5 7.5 0 105.196 5.196a7.5 7.5 0 0010.607 10.607zM10.5 7.5v6m3-3h-6" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.graphEq")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.graphEqDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/graph"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M7.5 14.25v2.25m3-4.5v4.5m3-6.75v6.75m3-9v9M6 20.25h12A2.25 2.25 0 0020.25 18V6A2.25 2.25 0 0018 3.75H6A2.25 2.25 0 003.75 6v12A2.25 2.25 0 006 20.25z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.graphCommunity")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.graphCommunityDesc")}
                    </p>
                  </div>
                </Link>
              </div>
            </div>
          </div>

          {/* SUPPORT Dropdown */}
          <div className="relative group h-full flex items-center">
            <Link
              href="/support"
              prefetch={false}
              className={`relative text-[10px] uppercase tracking-[0.2em] font-extrabold py-1 transition-colors ${getNavClass(pathname.startsWith("/support"))}`}
            >
              {t("nav.support")}
            </Link>

            {/* Dropdown Box */}
            <div className="absolute top-full right-0 pt-3 w-[560px] opacity-0 -translate-y-2 pointer-events-none group-hover:opacity-100 group-hover:translate-y-0 group-hover:pointer-events-auto transition-all duration-200 z-50">
              <div className="grid grid-cols-2 gap-1.5 p-2 bg-[#121212] rounded-[24px] shadow-2xl shadow-black/90">
                <Link
                  href="/support#faq"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9.879 7.519c1.171-1.025 3.071-1.025 4.242 0 1.172 1.025 1.172 2.687 0 3.712-.203.179-.43.326-.67.442-.745.361-1.45.999-1.45 1.827v.75M12 18h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.supportKb")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.supportKbDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/support#shipping"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 01-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 01-3 0m3 0a1.5 1.5 0 00-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 00-3.213-9.193 2.056 2.056 0 00-1.58-.86H14.25M16.5 18.75h-2.25m0-11.175V3.375c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v11.25c0 .621.504 1.125 1.125 1.125h9.75" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.supportTrack")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.supportTrackDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/support#warranty"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.supportWarranty")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.supportWarrantyDesc")}
                    </p>
                  </div>
                </Link>

                <Link
                  href="/support#contact"
                  className="flex items-start gap-3.5 p-3.5 rounded-[16px] hover:bg-[#1c1c1c] transition-colors group/item"
                >
                  <div className="w-9 h-9 rounded-full bg-[#1a1a1a] group-hover/item:bg-white group-hover/item:text-black text-zinc-300 flex items-center justify-center transition-colors shrink-0 mt-0.5">
                    <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M8.625 12a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H8.25m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0H12m4.125 0a.375.375 0 11-.75 0 .375.375 0 01.75 0zm0 0h-.375M21 12c0 4.556-4.03 8.25-9 8.25a9.764 9.764 0 01-2.555-.337A5.972 5.972 0 015.41 20.97a.75.75 0 01-.818-.836 5.86 5.86 0 01.99-2.73C4.062 16.035 3 14.12 3 12c0-4.556 4.03-8.25 9-8.25s9 3.694 9 8.25z" />
                    </svg>
                  </div>
                  <div className="min-w-0">
                    <h4 className="text-sm font-semibold text-white tracking-wide group-hover/item:text-white transition-colors">
                      {t("nav.supportChat")}
                    </h4>
                    <p className="text-xs text-zinc-400 leading-relaxed mt-0.5 group-hover/item:text-zinc-300 transition-colors">
                      {t("nav.supportChatDesc")}
                    </p>
                  </div>
                </Link>
              </div>
            </div>
          </div>
        </nav>

        {/* Right Actions */}
        <div className="flex items-center gap-5">
          <button
            onClick={() => setIsSearchOpen(!isSearchOpen)}
            className={`hover:scale-110 active:scale-95 transition-all duration-300 cursor-pointer ${
              isSearchOpen ? "text-white scale-110" : isDarkNav ? "text-[#FAF9F6] hover:text-white" : "text-[#0e0e0e] hover:text-black"
            }`}
          >
            <span className="sr-only">Search</span>
            <svg
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
              ></path>
            </svg>
          </button>

          {/* Chat / Inbox & Notifications (Desktop Only - Mobile accesses via Drawer) */}
          {mounted && userSession && (
            <div className="hidden md:flex items-center gap-6 h-full">
              <Link
                href="/messages"
                className={`hover:scale-110 active:scale-95 transition-all duration-300 relative cursor-pointer flex items-center ${
                  isDarkNav ? "text-[#FAF9F6] hover:text-white" : "text-[#0e0e0e] hover:text-black"
                }`}
              >
                <span className="sr-only">Messages</span>
                <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/>
                </svg>
                {unreadChatCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#ef4444] text-[9px] font-bold text-white border border-[#0e0e0e] shadow-sm">
                    {unreadChatCount > 9 ? "9+" : unreadChatCount}
                  </span>
                )}
              </Link>
              {/* Notifications Dropdown Toggle */}
              <div className="relative flex items-center h-full">
                {/* Click outside overlay */}
                {isNotifOpen && (
                  <div
                    className="fixed inset-0 z-40 bg-transparent"
                    onClick={() => setIsNotifOpen(false)}
                  />
                )}

                <button
                  type="button"
                  onClick={() => setIsNotifOpen(!isNotifOpen)}
                  className={`hover:scale-110 active:scale-95 transition-all duration-300 relative cursor-pointer flex items-center ${
                    isDarkNav ? "text-[#FAF9F6] hover:text-white" : "text-[#0e0e0e] hover:text-black"
                  }`}
                >
                  <span className="sr-only">Notifications</span>
                  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/>
                  </svg>
                  {unreadCount > 0 && (
                    <span className="absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full bg-[#ef4444] text-[9px] font-bold text-white border border-[#0e0e0e] shadow-sm">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </button>

                {/* Notification Dropdown Container */}
                <div 
                  className={`absolute top-full right-0 mt-4 w-[min(92vw,380px)] bg-[#141414] rounded-2xl shadow-[0_25px_60px_rgba(0,0,0,0.95)] overflow-hidden transition-all duration-300 z-50 origin-top-right ${
                    isNotifOpen ? "opacity-100 scale-100 pointer-events-auto" : "opacity-0 scale-95 pointer-events-none"
                  }`}
                >
                  {/* Header */}
                  <div className="px-5 py-3.5 flex items-center justify-between bg-[#101010]">
                    <div className="flex items-center gap-2">
                      <h3 className="font-heading font-medium text-sm text-[#FAF9F6] tracking-wide">{t("nav.notifications")}</h3>
                      {unreadCount > 0 && (
                        <span className="text-[10px] font-mono bg-red-500/20 text-red-400 px-2 py-0.5 rounded-full font-bold">
                          {unreadCount} {t("nav.newCount")}
                        </span>
                      )}
                    </div>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllAsRead}
                        className="text-[11px] font-mono text-white/80 hover:text-white hover:underline cursor-pointer transition-colors"
                      >
                        {t("nav.markAllRead")}
                      </button>
                    )}
                  </div>

                  {/* Notification List */}
                  <div className="max-h-[380px] overflow-y-auto custom-scrollbar space-y-0.5 p-1.5">
                    {notifications.length === 0 ? (
                      <div className="p-8 text-center text-[#777] text-xs font-mono">
                        {t("nav.noNotifications")}
                      </div>
                    ) : (
                      notifications.slice(0, 6).map((notif) => (
                        <div
                          key={notif.id}
                          onClick={() => {
                            markAsRead(notif.id);
                            setIsNotifOpen(false);
                            router.push(notif.actionLink);
                          }}
                          className={`flex gap-3 px-3.5 py-3 rounded-xl hover:bg-[#1f1f1f] transition-colors cursor-pointer relative group ${
                            notif.unread ? "bg-[#1a1a1a]" : "bg-transparent opacity-80 hover:opacity-100"
                          }`}
                        >
                          {notif.unread && (
                            <div className="absolute left-1.5 top-1/2 -translate-y-1/2 w-1.5 h-1.5 bg-[#ef4444] rounded-full" />
                          )}

                          {/* Icon based on type */}
                          <div className="w-9 h-9 rounded-full bg-[#222222] shrink-0 overflow-hidden flex items-center justify-center text-white">
                            {notif.type === "order" && (
                              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4"/></svg>
                            )}
                            {notif.type === "chat" && (
                              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z"/></svg>
                            )}
                            {notif.type === "system" && (
                              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z"/></svg>
                            )}
                            {notif.type === "promo" && (
                              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M7 7h.01M7 3h5c.512 0 1.024.195 1.414.586l7 7a2 2 0 010 2.828l-7 7a2 2 0 01-2.828 0l-7-7A1.994 1.994 0 013 12V7a4 4 0 014-4z"/></svg>
                            )}
                          </div>

                          <div className="flex-1 min-w-0">
                            <h4 className={`text-xs font-semibold leading-snug truncate ${notif.unread ? "text-white" : "text-[#ddd]"}`}>
                              {notif.title}
                            </h4>
                            <p className="text-[11px] text-[#888] leading-relaxed line-clamp-2 mt-0.5">
                              {notif.message}
                            </p>
                            <span className="text-[10px] font-mono text-[#666] mt-1 block">
                              {formatRelativeTime(notif.createdAt)}
                            </span>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* Dropdown Footer */}
                  <div className="p-3 bg-[#101010] text-center">
                    <Link
                      href="/notifications"
                      onClick={() => setIsNotifOpen(false)}
                      className="text-xs font-mono font-bold uppercase tracking-wider text-[#FAF9F6] hover:text-white transition-colors inline-flex items-center gap-1.5 group"
                    >
                      <span>{t("nav.viewAllNotifications")}</span>
                      <span>({notifications.length})</span>
                      <KeyboardArrowRight className="w-3.5 h-3.5 stroke-[2.5] group-hover:translate-x-0.5 transition-transform" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          )}

          <button
            onClick={() => setIsCartOpen(true)}
            className={`transition-all duration-300 relative cursor-pointer ${
              isCartBouncing
                ? "scale-125 text-white"
                : "hover:scale-110 active:scale-95"
            } ${
              isDarkNav ? "text-[#FAF9F6] hover:text-white" : "text-[#0e0e0e] hover:text-black"
            }`}
          >
            <span className="sr-only">Cart</span>
            <svg
              width="20"
              height="20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              viewBox="0 0 24 24"
              className={`transition-transform duration-300 ${isCartBouncing ? "rotate-[-12deg] scale-110" : ""}`}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
              ></path>
            </svg>
            {totalCount > 0 && (
              <span
                className={`absolute -top-1.5 -right-1.5 flex h-4 min-w-4 px-1 items-center justify-center rounded-full text-[9px] font-bold transition-all duration-300 ${
                  isCartBouncing
                    ? "scale-125 bg-[#BFDD25] text-black"
                    : "scale-100 bg-[#ef4444] text-white"
                }`}
              >
                {totalCount > 99 ? "99+" : totalCount}
              </span>
            )}
          </button>
          <div className="hidden md:block">
            {!mounted ? (
              <div className="w-24 h-8 bg-[#161616] rounded-full animate-pulse ml-3" />
            ) : userSession ? (
              <div className="relative group/user ml-3 py-2">
                {/* Trigger Button */}
                <div className="flex items-center gap-2.5 cursor-pointer bg-[#141414] hover:bg-[#1f1f1f] p-1.5 px-3 rounded-full transition-all duration-200 shadow-sm">
                  <div className="w-6 h-6 rounded-full bg-[#222] flex items-center justify-center text-[#bbb] shrink-0 overflow-hidden">
                    {userSession.avatar && userSession.avatar !== "/placeholder.svg" ? (
                      <img src={userSession.avatar} alt="Avatar" className="w-full h-full object-cover" />
                    ) : (
                      <svg width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span className="font-sans text-xs font-medium text-white max-w-[100px] truncate">
                      {(userSession.name || userSession.email || "User").split(" ")[0]}
                    </span>
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="text-[#888] group-hover/user:rotate-180 transition-transform duration-200"><path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7"/></svg>
                  </div>
                </div>

                {/* Desktop Account Dropdown Menu */}
                <div className="absolute top-full right-0 pt-1.5 w-64 opacity-0 translate-y-1 pointer-events-none group-hover/user:opacity-100 group-hover/user:translate-y-0 group-hover/user:pointer-events-auto transition-all duration-150 z-50">
                  <div className="bg-[#0f0f0f]/98 backdrop-blur-xl rounded-2xl shadow-[0_20px_60px_-10px_rgba(0,0,0,0.9)] p-1.5 text-left overflow-hidden">
                    
                    {/* DropdownMenuLabel */}
                    <div className="px-3.5 py-3 mb-1.5 bg-[#161616] rounded-xl space-y-2">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-[#242424] overflow-hidden shrink-0 flex items-center justify-center text-xs font-mono text-white">
                          {userSession.avatar && userSession.avatar !== "/placeholder.svg" ? (
                            <img src={userSession.avatar} alt="Avatar" className="w-full h-full object-cover" />
                          ) : (
                            (userSession.name || userSession.email || "U").substring(0, 2).toUpperCase()
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="font-sans text-xs font-semibold text-white truncate">{userSession.name || userSession.email || "User"}</span>
                            <span className="text-[9px] font-mono font-semibold uppercase tracking-wider text-white bg-[#242424] px-1.5 py-0.5 rounded-full shrink-0">
                              {userSession.isSeller || userSession.sellerStatus === "APPROVED" || (userSession as any).role === "SELLER" || (userSession as any).role === "seller" ? t("common.seller") : t("common.buyer")}
                            </span>
                          </div>
                          <p className="font-mono text-[10px] text-[#888] truncate">{userSession.email}</p>
                        </div>
                      </div>
                    </div>

                    {/* DropdownMenuItems */}
                    <div className="space-y-0.5 py-0.5">
                      <Link
                        href="/settings"
                        className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#FAF9F6]/80 hover:text-white hover:bg-[#1f1f1f] transition-all duration-150 group/item"
                      >
                        <div className="flex items-center gap-2.5">
                          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="text-[#FAF9F6]/50 group-hover/item:text-white transition-colors"><path strokeLinecap="round" strokeLinejoin="round" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
                          <span>{t("nav.settings")}</span>
                        </div>
                      </Link>

                      {/* ADMIN STATE MENU ITEM (Valen Satya / Admin Exclusive) */}
                      {(userSession.email?.toLowerCase().includes("valenandrasatya") || userSession.role === "ADMIN" || (userSession as any).role === "admin") && (
                        <Link
                          href="/admin"
                          prefetch={false}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-amber-400 hover:text-amber-300 hover:bg-[#1f1f1f] transition-all duration-150 group/item"
                        >
                          <div className="flex items-center gap-2.5">
                            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="text-amber-400 group-hover/item:text-amber-300 transition-colors">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                            </svg>
                            <span>{t("nav.adminDashboard")}</span>
                          </div>
                          <span className="text-[10px] font-mono text-amber-400/90 bg-amber-400/10 px-1.5 py-0.5 rounded-full tracking-widest font-semibold">ADMIN</span>
                        </Link>
                      )}

                      {/* SELLER STATE MENU ITEM */}
                      {userSession.isSeller || userSession.sellerStatus === "APPROVED" || userSession.role === "SELLER" || (userSession as any).role === "seller" ? (
                        <Link
                          href="/seller"
                          prefetch={false}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-emerald-400 hover:bg-[#1f1f1f] transition-all duration-150 group/item"
                        >
                          <div className="flex items-center gap-2.5">
                            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
                            <span>{t("nav.sellerVault")}</span>
                          </div>
                          <span className="text-[10px] font-mono text-emerald-400/80 tracking-widest font-semibold">{t("common.seller")}</span>
                        </Link>
                      ) : userSession.sellerStatus === "PENDING_APPROVAL" || userSession.sellerStatus === "PENDING" ? (
                        <Link
                          href="/seller"
                          prefetch={false}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-amber-400 hover:bg-[#1f1f1f] transition-all duration-150 group/item"
                        >
                          <div className="flex items-center gap-2.5">
                            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z"/></svg>
                            <span>{t("nav.storeReview")}</span>
                          </div>
                          <span className="text-[10px] font-mono text-amber-400/80 tracking-widest font-semibold">{t("nav.wait")}</span>
                        </Link>
                      ) : (
                        <Link
                          href="/sell"
                          prefetch={false}
                          className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#FAF9F6] bg-[#161616] hover:bg-[#1f1f1f] transition-all duration-150 group/item my-0.5"
                        >
                          <div className="flex items-center gap-2.5">
                            <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="text-[#BFDD25]"><path strokeLinecap="round" strokeLinejoin="round" d="M13.5 21v-7.5a.75.75 0 01.75-.75h3a.75.75 0 01.75.75V21m-4.5 0H2.36m11.14 0H18m0 0h3.64m-1.39 0V9.349m-16.5 11.65V9.35m0 0a3.001 3.001 0 003.75-.615A2.993 2.993 0 009.75 9.75c.896 0 1.7-.393 2.25-1.016a2.993 2.993 0 002.25 1.016c.896 0 1.7-.393 2.25-1.016a3.001 3.001 0 003.75.614m-16.5 0a3.004 3.004 0 01-.621-4.72L4.318 3.44A1.5 1.5 0 015.378 3h13.243a1.5 1.5 0 011.06.44l1.19 1.189a3 3 0 01-.621 4.72m-13.5 8.65h3.75a.75.75 0 00.75-.75V13.5a.75.75 0 00-.75-.75H6.75a.75.75 0 00-.75.75v3.75c0 .415.336.75.75.75z"/></svg>
                            <span>{t("nav.openStore")}</span>
                          </div>
                          <span className="text-[10px] font-mono bg-[#BFDD25]/15 text-[#BFDD25] px-1.5 py-0.5 rounded-full tracking-wider font-semibold uppercase">{t("nav.new")}</span>
                        </Link>
                      )}

                      <Link
                        href="/orders"
                        prefetch={false}
                        className="flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#FAF9F6]/80 hover:text-white hover:bg-[#1f1f1f] transition-all duration-150 group/item"
                      >
                        <div className="flex items-center gap-2.5">
                          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="text-[#FAF9F6]/50 group-hover/item:text-white transition-colors"><path strokeLinecap="round" strokeLinejoin="round" d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10"/></svg>
                          <span>{t("nav.orders")}</span>
                        </div>
                      </Link>
                    </div>

                    {/* DropdownMenuItem - Logout */}
                    <div className="mt-1 pt-1 bg-[#141414]/60 rounded-xl">
                      <button
                        type="button"
                        onClick={() => setIsLogoutModalOpen(true)}
                        className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium text-[#A1A1AA] hover:text-white hover:bg-[#1F1F1F] transition-all duration-150 cursor-pointer text-left group/logout"
                      >
                        <div className="flex items-center gap-2.5">
                          <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="text-[#71717A] group-hover/logout:text-white transition-colors"><path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/></svg>
                          <span>{t("nav.logout")}</span>
                        </div>
                      </button>
                    </div>

                  </div>
                </div>
              </div>
            ) : (
              <Link
                href={pathname === "/signup" ? "/login" : "/signup"}
                className="px-5 py-2.5 ml-2 rounded-full bg-[#BFDD25] hover:bg-[#cbf026] text-black font-mono font-bold text-xs uppercase tracking-wider transition-all duration-200 shadow-sm inline-flex items-center justify-center cursor-pointer"
              >
                {pathname === "/signup" ? t("nav.signIn") : t("nav.signUp")}
              </Link>
            )}
          </div>

          <button 
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            className={`md:hidden p-2 -mr-2 transition-colors cursor-pointer ${isDarkNav ? "text-[#FAF9F6] hover:text-white" : "text-[#0e0e0e] hover:text-black"}`}
          >
            <span className="sr-only">Toggle Menu</span>
            <svg width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24">
              {isMobileMenuOpen ? (
                 <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                 <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16m-7 6h7" />
              )}
            </svg>
          </button>
        </div>
      </div>
    </header>

      {/* 3. Side Bar Search Drawer */}
      <SearchDrawer
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        products={dbProducts}
      />

      {/* 3.5 Modern Mobile Menu Drawer (Inspired by Hims clean sheet, tailored to Tonal Zone) */}
      <AnimatePresence>
        {isMobileMenuOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
              onClick={() => setIsMobileMenuOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-sm"
            />

            {/* Slide-in Drawer Container */}
            <motion.div
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={{ type: "spring", damping: 30, stiffness: 320 }}
              className="absolute top-0 right-0 bottom-0 w-[86vw] max-w-[380px] bg-[#0A0A0A] shadow-[-20px_0_50px_rgba(0,0,0,0.9)] flex flex-col z-10 overflow-hidden font-sans"
            >
              {/* Top Action Header */}
              <div className="h-20 px-6 flex items-center justify-between shrink-0 bg-[#111111]">
                <span className="font-heading font-extrabold text-xl tracking-tight text-white uppercase">
                  {t("nav.menu")}
                </span>
                
                <div className="flex items-center gap-2">
                  {/* Account Action */}
                  <Link
                    href={userSession ? "/settings" : "/login"}
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-label={t("nav.settings")}
                    className="w-10 h-10 rounded-full bg-[#181818] hover:bg-[#222222] flex items-center justify-center text-zinc-300 hover:text-white transition-colors"
                  >
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                  </Link>

                  {/* Cart Action */}
                  <button
                    type="button"
                    onClick={() => {
                      setIsMobileMenuOpen(false);
                      setIsCartOpen(true);
                    }}
                    aria-label={t("nav.cart")}
                    className="relative w-10 h-10 rounded-full bg-[#181818] hover:bg-[#222222] flex items-center justify-center text-zinc-300 hover:text-white transition-colors cursor-pointer"
                  >
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                    </svg>
                    {totalCount > 0 && (
                      <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#BFDD25] text-black text-[10px] font-bold flex items-center justify-center">
                        {totalCount}
                      </span>
                    )}
                  </button>

                  {/* Close Circle Button */}
                  <button
                    type="button"
                    onClick={() => setIsMobileMenuOpen(false)}
                    aria-label="Close menu"
                    className="w-10 h-10 rounded-full bg-[#1F1F1F] hover:bg-[#292929] flex items-center justify-center text-white transition-all ml-1 cursor-pointer"
                  >
                    <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                    </svg>
                  </button>
                </div>
              </div>

              {/* Scrollable Content */}
              <div className="flex-1 overflow-y-auto px-6 py-6 scrollbar-none flex flex-col gap-6">
                {/* 1. Explore Section (Home, Collection, Graph, Support) */}
                <div>
                  <span className="block font-mono text-[11px] font-bold tracking-[2px] uppercase text-zinc-500 mb-3">
                    {t("nav.explore")}
                  </span>

                  <div className="flex flex-col gap-1.5">
                    {[
                      { label: t("nav.home"), href: "/" },
                      { label: t("nav.collection"), href: "/collection" },
                      { label: t("nav.graph"), href: "/graph" },
                      { label: t("nav.support"), href: "/support" },
                    ].map((item, idx) => (
                      <Link
                        key={idx}
                        href={item.href}
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="flex items-center justify-between px-4 py-3.5 rounded-2xl bg-[#111111] hover:bg-[#191919] transition-colors group cursor-pointer"
                      >
                        <span className="font-sans font-semibold text-[16px] text-zinc-200 group-hover:text-white transition-colors">
                          {item.label}
                        </span>
                        <svg
                          width="18"
                          height="18"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          className="text-zinc-600 group-hover:text-[#BFDD25] group-hover:translate-x-1 transition-all"
                        >
                          <path d="M9 18l6-6-6-6" />
                        </svg>
                      </Link>
                    ))}
                  </div>
                </div>

                {/* 3. Account / Portal Area */}
                <div className="pt-2 pb-6">
                  {userSession ? (
                    <div className="flex flex-col gap-3">
                      <Link
                        href="/profile"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="flex items-center gap-3 p-3.5 rounded-2xl bg-[#141414] hover:bg-[#1C1C1C] transition-colors"
                      >
                        <div className="w-10 h-10 rounded-full bg-[#222222] flex items-center justify-center text-white shrink-0 font-mono text-sm font-bold">
                          {userSession.name?.[0]?.toUpperCase() || userSession.email?.[0]?.toUpperCase() || "U"}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-sans font-bold text-sm text-white truncate">
                            {userSession.name || "Audiophile Member"}
                          </p>
                          <p className="font-mono text-[11px] text-zinc-400 truncate">
                            {userSession.email}
                          </p>
                        </div>
                      </Link>

                      <div className="grid grid-cols-2 gap-2">
                        <Link
                          href="/orders"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="px-3.5 py-2.5 rounded-xl bg-[#141414] hover:bg-[#1F1F1F] text-center font-sans font-semibold text-xs text-zinc-200 transition-colors"
                        >
                          {t("nav.orders")}
                        </Link>
                        <Link
                          href="/settings"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="px-3.5 py-2.5 rounded-xl bg-[#141414] hover:bg-[#1F1F1F] text-center font-sans font-semibold text-xs text-zinc-200 transition-colors"
                        >
                          {t("nav.settings")}
                        </Link>
                        <Link
                          href="/notifications"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="px-3.5 py-2.5 rounded-xl bg-[#141414] hover:bg-[#1F1F1F] text-center font-sans font-semibold text-xs text-zinc-200 flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <span>{t("nav.notifications")}</span>
                          {unreadCount > 0 && (
                            <span className="w-2 h-2 rounded-full bg-[#ef4444]" />
                          )}
                        </Link>
                        <Link
                          href="/profile"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="px-3.5 py-2.5 rounded-xl bg-[#141414] hover:bg-[#1F1F1F] text-center font-sans font-semibold text-xs text-zinc-200 transition-colors"
                        >
                          {t("nav.profile")}
                        </Link>
                      </div>

                      {(userSession.email?.toLowerCase().includes("valenandrasatya") || userSession.role === "ADMIN" || (userSession as any).role === "admin") && (
                        <Link
                          href="/admin"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="w-full py-3 px-4 rounded-xl bg-[#181818] hover:bg-[#222222] text-amber-400 hover:text-amber-300 font-sans font-bold text-xs flex items-center justify-between transition-colors"
                        >
                          <span>{t("nav.adminDashboard")}</span>
                          <span className="text-[10px] uppercase tracking-wider font-mono">{t("nav.panelAction")} &rarr;</span>
                        </Link>
                      )}

                      {(userSession.isSeller || userSession.sellerStatus === "APPROVED" || userSession.role === "SELLER" || (userSession as any).role === "seller") ? (
                        <Link
                          href="/seller"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="w-full py-3 px-4 rounded-xl bg-[#141414] hover:bg-[#1F1F1F] text-emerald-400 hover:text-emerald-300 font-sans font-bold text-xs flex items-center justify-between transition-colors"
                        >
                          <span>{t("nav.sellerVault")}</span>
                          <span className="text-[10px] uppercase tracking-wider font-mono">{t("nav.storeAction")} &rarr;</span>
                        </Link>
                      ) : (
                        <Link
                          href="/sell"
                          onClick={() => setIsMobileMenuOpen(false)}
                          className="w-full py-3 px-4 rounded-xl bg-[#141414] hover:bg-[#1F1F1F] text-[#FAF9F6] font-sans font-bold text-xs flex items-center justify-between transition-colors"
                        >
                          <span className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-[#BFDD25] shrink-0" />
                            <span>{t("nav.openStore")}</span>
                          </span>
                          <span className="text-[10px] uppercase tracking-wider font-mono text-[#BFDD25]">{t("nav.openStoreAction")} &rarr;</span>
                        </Link>
                      )}

                      <button
                        type="button"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          setIsLogoutModalOpen(true);
                        }}
                        className="w-full py-2.5 text-center text-xs font-sans font-semibold text-red-400 hover:text-red-300 transition-colors cursor-pointer mt-1"
                      >
                        {t("nav.logout")}
                      </button>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-2.5">
                      <Link
                        href="/signup"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="w-full py-3.5 rounded-full bg-[#BFDD25] hover:bg-[#cbf026] text-black font-sans font-bold text-xs tracking-wider uppercase text-center transition-all"
                      >
                        {t("nav.signUp")}
                      </Link>
                      <Link
                        href="/login"
                        onClick={() => setIsMobileMenuOpen(false)}
                        className="w-full py-3 rounded-full bg-[#181818] hover:bg-[#222222] text-white font-sans font-semibold text-xs tracking-wider uppercase text-center transition-all"
                      >
                        {t("nav.signIn")}
                      </Link>
                    </div>
                  )}
                </div>

              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {!isHomePage && <div className="h-20 w-full shrink-0 pointer-events-none" />}
      
      {/* 4. Off-Canvas Slide-over Cart Drawer */}
      <CartDrawer isOpen={isCartOpen} onClose={() => setIsCartOpen(false)} />

      {/* 5. Sleek Minimalist Logout Confirmation Modal */}
      <AnimatePresence>
        {isLogoutModalOpen && (
          <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
            {/* Backdrop */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => !isLoggingOut && setIsLogoutModalOpen(false)}
              className="absolute inset-0 bg-black/80 backdrop-blur-md"
            />

            {/* Modal Dialog Box */}
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ duration: 0.18, ease: "easeOut" }}
              className="relative w-full max-w-[420px] bg-[#101010] rounded-2xl p-6 sm:p-7 shadow-[0_25px_60px_rgba(0,0,0,0.9)] z-10 font-sans"
            >
              {/* Header Icon + Title */}
              <div className="flex items-start gap-4">
                <div className="w-10 h-10 shrink-0 rounded-xl bg-red-500/15 flex items-center justify-center text-red-400">
                  <svg width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                  </svg>
                </div>
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-heading font-bold uppercase tracking-wider text-white">
                    {t("nav.logoutConfirmTitle")}
                  </h3>
                  <p className="text-xs text-[#A1A1AA] leading-relaxed mt-2">
                    {t("nav.logoutConfirmDesc")}
                  </p>
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 mt-6 pt-2">
                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={() => setIsLogoutModalOpen(false)}
                  className="px-5 py-2.5 text-xs font-mono uppercase tracking-wider text-[#A1A1AA] hover:text-white bg-[#181818] hover:bg-[#222222] rounded-full transition-colors cursor-pointer disabled:opacity-50"
                >
                  {t("nav.cancel")}
                </button>
                <button
                  type="button"
                  disabled={isLoggingOut}
                  onClick={handleConfirmLogout}
                  className="px-5 py-2.5 text-xs font-mono uppercase tracking-wider text-white bg-red-600 hover:bg-red-500 font-bold rounded-full transition-all cursor-pointer flex items-center gap-2 shadow-lg disabled:opacity-50"
                >
                  {isLoggingOut ? (
                    <>
                      <span className="w-3 h-3 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      <span>{t("nav.loggingOut")}</span>
                    </>
                  ) : (
                    <span>{t("nav.confirmLogout")}</span>
                  )}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </>
  );
}
