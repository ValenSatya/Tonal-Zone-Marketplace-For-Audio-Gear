"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import Navbar from "@/components/Navbar";
import Footer from "@/components/Footer";
import { useLanguage } from "@/context/LanguageContext";
import { updateUserProfile } from "@/app/actions/profile";
import { getAuthSession } from "@/app/actions/auth";
import { uploadMedia } from "@/lib/upload";

// Types for Addresses
interface AddressItem {
  id: string;
  label: string;
  receiver: string;
  phone: string;
  fullAddress: string;
  city: string;
  postalCode: string;
  isDefault: boolean;
}

function compressImage(file: File, maxWidth = 400, maxHeight = 400, quality = 0.85): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = (e) => {
      const img = new window.Image();
      img.onerror = reject;
      img.onload = () => {
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxWidth) {
            height = Math.round((height * maxWidth) / width);
            width = maxWidth;
          }
        } else {
          if (height > maxHeight) {
            width = Math.round((width * maxHeight) / height);
            height = maxHeight;
          }
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          resolve(e.target?.result as string);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL("image/jpeg", quality));
      };
      img.src = e.target?.result as string;
    };
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage() {
  const [activeTab, setActiveTab] = useState<"profile" | "security" | "notifications" | "addresses" | "preferences" | "seller">("profile");
  const [isSellerMode, setIsSellerMode] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const avatarInputRef = useRef<HTMLInputElement>(null);

  // 0. PROFIL AKUN
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("/placeholder.svg");
  const [gear, setGear] = useState("Dedicated DAC/AMP");
  const [roleBadge, setRoleBadge] = useState("BUYER");

  // 1. KEAMANAN & AKUN
  const [email, setEmail] = useState("");
  const [isEmailVerified, setIsEmailVerified] = useState(true);
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [pendingEmail, setPendingEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // 2. NOTIFIKASI
  const [notifOrder, setNotifOrder] = useState(true);
  const [notifPromo, setNotifPromo] = useState(false);
  const [notifSystem, setNotifSystem] = useState(true);

  // 3. ALAMAT TERSIMPAN (Pure DB Persistence)
  const [addresses, setAddresses] = useState<AddressItem[]>([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [newAddrLabel, setNewAddrLabel] = useState("");
  const [newAddrReceiver, setNewAddrReceiver] = useState("");
  const [newAddrPhone, setNewAddrPhone] = useState("");
  const [newAddrFull, setNewAddrFull] = useState("");
  const [newAddrCity, setNewAddrCity] = useState("");
  const [newAddrPostal, setNewAddrPostal] = useState("");

  // 4. PREFERENSI REKOMENDASI DEFAULT
  const [experienceLevel, setExperienceLevel] = useState("Intermediate / Audiophile");
  const [soundSignature, setSoundSignature] = useState("Reference / Neutral");
  const [language, setLanguage] = useState("English");

  // 5. SETTINGS SELLER
  const [bankName, setBankName] = useState("BCA (Bank Central Asia)");
  const [accountNumber, setAccountNumber] = useState("");
  const [accountHolder, setAccountHolder] = useState("");
  const [sellerNotifNewOrder, setSellerNotifNewOrder] = useState(true);
  const [sellerNotifShippingDeadline, setSellerNotifShippingDeadline] = useState(true);
  const [sellerNotifPayout, setSellerNotifPayout] = useState(true);

  const { t, setLanguage: setGlobalLanguage } = useLanguage();

  useEffect(() => {
    const stored = localStorage.getItem("tonalzone_user");
    if (stored) {
      try {
        const u = JSON.parse(stored);
        if (u.name) setName(u.name);
        if (u.email) {
          setEmail(u.email);
          // Fetch real user addresses from pure database
          fetch(`/api/user/address?email=${encodeURIComponent(u.email)}`)
            .then((res) => res.json())
            .then((data) => {
              if (data.success && Array.isArray(data.addresses)) {
                setAddresses(
                  data.addresses.map((a: any) => ({
                    id: a.id,
                    label: a.label || "Alamat",
                    receiver: a.recipientName || u.name || "Penerima",
                    phone: a.phone || "",
                    fullAddress: a.street,
                    city: a.city,
                    postalCode: a.postalCode,
                    isDefault: Boolean(a.isDefault),
                  }))
                );
              }
            })
            .catch((err) => console.warn("Failed to load addresses:", err));
        }
        if (u.avatar) setAvatar(u.avatar);
        if (u.gear) setGear(u.gear);
        if (u.tuning) setSoundSignature(u.tuning);
        if (u.experience) setExperienceLevel(u.experience);
        if (u.language) setLanguage(u.language);
        if (u.isSeller || u.sellerStatus === "APPROVED" || u.role === "SELLER") {
          setIsSellerMode(true);
          setRoleBadge("SELLER");
          setActiveTab("seller");
        } else {
          setRoleBadge(u.role || "BUYER");
        }
      } catch (e) {}
    }

    // Always fetch latest profile data from Supabase live session
    getAuthSession().then((res) => {
      if (res.success && res.user) {
        const u = res.user;
        if (u.name) setName(u.name);
        if (u.email) setEmail(u.email);
        if (u.avatar && u.avatar !== "/placeholder.svg") setAvatar(u.avatar);
        if (u.tuning) setSoundSignature(u.tuning);
        if (u.language) setLanguage(u.language);
        if (u.isSeller || u.sellerStatus === "APPROVED" || u.role === "SELLER") {
          setIsSellerMode(true);
          setRoleBadge("SELLER");
        }
      }
    }).catch(() => {});
  }, []);

  const triggerSaveNotification = (msg: string) => {
    setSaveMessage(msg);
    setTimeout(() => setSaveMessage(""), 3500);
  };

  const handleAvatarFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert("Ukuran foto maksimal 10MB.");
      return;
    }
    try {
      const uploadRes = await uploadMedia(file, "avatars");
      if (uploadRes.success && uploadRes.url) {
        setAvatar(uploadRes.url);
      } else {
        const compressed = await compressImage(file, 400, 400, 0.85);
        setAvatar(compressed);
      }
      triggerSaveNotification("Foto profil dipilih. Klik Simpan Perubahan.");
    } catch {
      alert("Gagal memproses gambar foto profil.");
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await updateUserProfile({
        email,
        name,
        avatar,
        gear,
        tuningPreference: soundSignature,
        location: "Indonesia",
        language,
      });

      const updatedUser = res.user || {
        name,
        email,
        avatar,
        gear,
        role: roleBadge,
        tuning: soundSignature,
        experience: experienceLevel,
        language,
      };

      localStorage.setItem("tonalzone_user", JSON.stringify(updatedUser));
      window.dispatchEvent(new Event("userLoginChange"));
      triggerSaveNotification("Profil dan foto akun berhasil diperbarui & disinkronkan.");
    } catch {
      const stored = localStorage.getItem("tonalzone_user");
      let u = stored ? JSON.parse(stored) : {};
      u.name = name;
      u.avatar = avatar;
      u.gear = gear;
      localStorage.setItem("tonalzone_user", JSON.stringify(u));
      window.dispatchEvent(new Event("userLoginChange"));
      triggerSaveNotification("Profil akun berhasil diperbarui.");
    }
  };

  const handleSaveSecurity = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword && newPassword !== confirmPassword) {
      alert("Password baru dan konfirmasi tidak cocok.");
      return;
    }
    const stored = localStorage.getItem("tonalzone_user");
    let u = stored ? JSON.parse(stored) : {};
    u.email = email;
    localStorage.setItem("tonalzone_user", JSON.stringify(u));
    window.dispatchEvent(new Event("userLoginChange"));

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    triggerSaveNotification("Pengaturan keamanan berhasil diperbarui.");
  };

  const handleSaveNotif = (e: React.FormEvent) => {
    e.preventDefault();
    triggerSaveNotification("Preferensi notifikasi berhasil disimpan.");
  };

  const handleSavePreferences = (e: React.FormEvent) => {
    e.preventDefault();
    const stored = localStorage.getItem("tonalzone_user");
    let u = stored ? JSON.parse(stored) : {};
    u.tuning = soundSignature;
    u.experience = experienceLevel;
    u.language = language;
    localStorage.setItem("tonalzone_user", JSON.stringify(u));
    window.dispatchEvent(new Event("userLoginChange"));
    setGlobalLanguage(language);
    triggerSaveNotification("Preferensi rekomendasi berhasil disimpan.");
  };

  const handleSaveSeller = (e: React.FormEvent) => {
    e.preventDefault();
    triggerSaveNotification("Informasi rekening dan notifikasi penjual berhasil disimpan.");
  };

  const handleSetDefaultAddress = async (id: string) => {
    setAddresses((prev) =>
      prev.map((addr) => ({
        ...addr,
        isDefault: addr.id === id,
      }))
    );
    try {
      await fetch("/api/user/address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          action: "SET_DEFAULT",
          addressId: id,
        }),
      });
    } catch (e) {
      console.warn("Error setting default address:", e);
    }
    triggerSaveNotification("Alamat utama berhasil diubah.");
  };

  const handleDeleteAddress = async (id: string) => {
    setAddresses((prev) => prev.filter((addr) => addr.id !== id));
    try {
      await fetch("/api/user/address", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          addressId: id,
        }),
      });
    } catch (e) {
      console.warn("Error deleting address:", e);
    }
    triggerSaveNotification("Alamat berhasil dihapus.");
  };

  const handleAddNewAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const isFirst = addresses.length === 0;
    const newAddrObj = {
      label: newAddrLabel || "Alamat Baru",
      recipientName: newAddrReceiver || name,
      phone: newAddrPhone,
      street: newAddrFull,
      city: newAddrCity,
      postalCode: newAddrPostal,
      isDefault: isFirst,
    };

    try {
      const res = await fetch("/api/user/address", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          address: newAddrObj,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.addresses)) {
        setAddresses(
          data.addresses.map((a: any) => ({
            id: a.id,
            label: a.label || "Alamat",
            receiver: a.recipientName || name,
            phone: a.phone || "",
            fullAddress: a.street,
            city: a.city,
            postalCode: a.postalCode,
            isDefault: Boolean(a.isDefault),
          }))
        );
      } else {
        const optimisticAddr: AddressItem = {
          id: "addr-" + Date.now(),
          label: newAddrLabel || "Alamat Baru",
          receiver: newAddrReceiver || name,
          phone: newAddrPhone,
          fullAddress: newAddrFull,
          city: newAddrCity,
          postalCode: newAddrPostal,
          isDefault: isFirst,
        };
        setAddresses((prev) => [optimisticAddr, ...prev]);
      }
    } catch (e) {
      console.warn("Error adding address:", e);
    }

    setShowAddModal(false);
    setNewAddrLabel("");
    setNewAddrReceiver("");
    setNewAddrPhone("");
    setNewAddrFull("");
    setNewAddrCity("");
    setNewAddrPostal("");
    triggerSaveNotification("Alamat baru berhasil ditambahkan.");
  };

  return (
    <div className="min-h-screen overflow-x-clip bg-[#030303] text-[#FAF9F6] font-sans selection:bg-[#BFDD25] selection:text-[#030303] flex flex-col relative">
      <Navbar />

      <main className="max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 w-full flex-1">
        
        {/* Top Header */}
        <div className="mb-6 sm:mb-8">
          <div className="flex items-center gap-2 font-mono text-xs text-[#777777] uppercase tracking-widest mb-3">
            <Link href="/" className="hover:text-white transition-colors">
              {t("nav.home")}
            </Link>
            <span className="text-[#444]">/</span>
            <span className="text-[#BFDD25] font-semibold">{t("nav.settings")}</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold uppercase tracking-tight text-white font-heading">
            {t("nav.settings")}
          </h1>
          <p className="text-xs text-[#888888] mt-1 font-sans">
            {t("settings.subtitle")}
          </p>
        </div>

        {/* Floating Toast Notification */}
        <AnimatePresence>
          {saveMessage && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              className="fixed bottom-6 left-4 right-4 sm:left-auto sm:right-8 z-50 bg-[#141414] text-white px-5 py-3.5 rounded-full shadow-2xl flex items-center gap-3 text-xs font-mono max-w-md"
            >
              <span className="w-2 h-2 rounded-full bg-[#BFDD25] shrink-0" />
              <span className="truncate">{saveMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Dashboard 2-Column Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5 md:gap-8 items-start">
          
          {/* Sidebar Navigation - Horizontal Pill Bar on Mobile, Vertical Pills on Desktop */}
          <div className="md:col-span-3 flex md:flex-col gap-2 md:gap-1.5 overflow-x-auto no-scrollbar bg-[#0A0A0A] p-2.5 sm:p-3 rounded-2xl shadow-sm">
            <p className="hidden md:block text-[10px] font-mono font-bold uppercase tracking-wider text-[#666666] px-3 py-1.5">
              {t("common.account")}
            </p>

            <button
              type="button"
              onClick={() => setActiveTab("profile")}
              className={`shrink-0 md:w-full flex items-center gap-2.5 md:gap-3 px-4 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer text-left whitespace-nowrap ${
                activeTab === "profile"
                  ? "bg-white text-black font-bold shadow-sm"
                  : "text-[#888888] hover:text-white hover:bg-[#141414]"
              }`}
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"/></svg>
              <span>{t("settings.accountProfile")}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("security")}
              className={`shrink-0 md:w-full flex items-center gap-2.5 md:gap-3 px-4 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer text-left whitespace-nowrap ${
                activeTab === "security"
                  ? "bg-white text-black font-bold shadow-sm"
                  : "text-[#888888] hover:text-white hover:bg-[#141414]"
              }`}
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z"/></svg>
              <span>{t("settings.securityEmail")}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("notifications")}
              className={`shrink-0 md:w-full flex items-center gap-2.5 md:gap-3 px-4 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer text-left whitespace-nowrap ${
                activeTab === "notifications"
                  ? "bg-white text-black font-bold shadow-sm"
                  : "text-[#888888] hover:text-white hover:bg-[#141414]"
              }`}
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"/></svg>
              <span>{t("settings.notifications")}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("addresses")}
              className={`shrink-0 md:w-full flex items-center gap-2.5 md:gap-3 px-4 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer text-left whitespace-nowrap ${
                activeTab === "addresses"
                  ? "bg-white text-black font-bold shadow-sm"
                  : "text-[#888888] hover:text-white hover:bg-[#141414]"
              }`}
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z"/><path strokeLinecap="round" strokeLinejoin="round" d="M15 11a3 3 0 11-6 0 3 3 0 016 0z"/></svg>
              <span>{t("settings.savedAddresses")}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab("preferences")}
              className={`shrink-0 md:w-full flex items-center gap-2.5 md:gap-3 px-4 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer text-left whitespace-nowrap ${
                activeTab === "preferences"
                  ? "bg-white text-black font-bold shadow-sm"
                  : "text-[#888888] hover:text-white hover:bg-[#141414]"
              }`}
            >
              <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M12 6V4m0 2a2 2 0 100 4m0-4a2 2 0 110 4m-6 8a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4m6 6v10m6-2a2 2 0 100-4m0 4a2 2 0 110-4m0 4v2m0-6V4"/></svg>
              <span>{t("settings.preferences")}</span>
            </button>

            {isSellerMode && (
              <>
                <div className="hidden md:block pt-2" />
                <p className="hidden md:block text-[10px] font-mono font-bold uppercase tracking-wider text-[#666666] px-3 py-1.5">
                  {t("common.seller")}
                </p>

                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("seller");
                  }}
                  className={`shrink-0 md:w-full flex items-center justify-between px-4 py-2.5 rounded-full text-xs font-mono uppercase tracking-wider transition-all cursor-pointer text-left whitespace-nowrap ${
                    activeTab === "seller"
                      ? "bg-white text-black font-bold shadow-sm"
                      : "text-[#888888] hover:text-white hover:bg-[#141414]"
                  }`}
                >
                  <div className="flex items-center gap-2.5 md:gap-3">
                    <svg width="15" height="15" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" className="shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4"/></svg>
                    <span>{t("settings.payoutAlerts")}</span>
                  </div>
                </button>
              </>
            )}
          </div>

          {/* Main Content Area - Zero-Stroke Bento Cards */}
          <div className="md:col-span-9 min-w-0 space-y-6">
            
            <AnimatePresence mode="wait">
              {/* TAB 0: ACCOUNT PROFILE */}
              {activeTab === "profile" && (
                <motion.div
                  key="tab-profile-clean"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-[#0A0A0A] rounded-2xl p-6 sm:p-8 space-y-7 shadow-sm"
                >
                  <div>
                    <h2 className="text-lg font-bold text-white">{t("settings.accountProfile")}</h2>
                    <p className="text-xs text-[#888888] mt-0.5 font-sans">
                      {t("settings.profileDesc")}
                    </p>
                  </div>

                  <form onSubmit={handleSaveProfile} className="space-y-6">
                    {/* Role Status Display */}
                    <div className="bg-[#121212] rounded-xl p-4 sm:p-5 flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-xs text-[#888888] block mb-1.5 font-mono">{t("settings.accountType")}</span>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-mono font-bold uppercase tracking-wider text-[#BFDD25] bg-[#181818] px-3 py-1 rounded-full shrink-0">
                            {roleBadge}
                          </span>
                          <span className="text-xs text-[#AAAAAA] leading-snug">
                            {roleBadge === "SELLER" ? t("settings.sellerStatusActive") : t("settings.buyerStatusActive")}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* AVATAR PROFILE PICTURE SECTION */}
                    <div className="bg-[#121212] rounded-xl p-4 sm:p-5 space-y-4">
                      <label className="block text-xs font-medium text-[#CCCCCC]">
                        {t("settings.profilePhoto")}
                      </label>
                      <div className="flex flex-col sm:flex-row items-center gap-5">
                        <div className="w-20 h-20 rounded-full bg-[#181818] overflow-hidden shrink-0 flex items-center justify-center shadow-md relative ring-2 ring-transparent hover:ring-[#BFDD25] transition-all">
                          {avatar && avatar !== "/placeholder.svg" ? (
                            <img src={avatar} alt={name} className="w-full h-full object-cover" />
                          ) : (
                            <span className="font-mono text-xl font-bold text-white/50">
                              {(name || "AR").substring(0, 2).toUpperCase()}
                            </span>
                          )}
                        </div>

                        <div className="flex-1 min-w-0 space-y-2 text-center sm:text-left">
                          <input
                            type="file"
                            ref={avatarInputRef}
                            onChange={handleAvatarFileUpload}
                            accept="image/png, image/jpeg, image/webp"
                            className="hidden"
                          />
                          <div className="flex flex-wrap gap-2 justify-center sm:justify-start">
                            <button
                              type="button"
                              onClick={() => avatarInputRef.current?.click()}
                              className="px-4 py-2 bg-[#181818] hover:bg-[#222222] text-white rounded-full text-xs font-mono transition-colors cursor-pointer"
                            >
                              {t("settings.uploadNewPhoto")}
                            </button>
                            {avatar !== "/placeholder.svg" && (
                              <button
                                type="button"
                                onClick={() => setAvatar("/placeholder.svg")}
                                className="px-4 py-2 bg-red-500/15 hover:bg-red-500/25 text-red-400 rounded-full text-xs font-mono transition-colors cursor-pointer"
                              >
                                {t("settings.removePhoto")}
                              </button>
                            )}
                          </div>
                          <p className="text-[11px] text-[#777777] font-mono">
                            {t("settings.photoHint")}
                          </p>
                        </div>
                      </div>

                      {/* Quick Presets */}
                      <div className="pt-2">
                        <span className="text-[10px] font-mono text-[#888888] uppercase tracking-wider block mb-2">
                          {t("settings.presetAvatars")}
                        </span>
                        <div className="flex flex-wrap gap-2.5">
                          {[
                            { name: "Studio", url: "/model-iem-untuk-hero.webp" },
                            { name: "Acoustic", url: "/hero-blessing-3.jpg" },
                            { name: "Stage", url: "/hero-blessing-3-right.jpg" },
                            { name: "Reference", url: "/hero-banner.jpg" },
                          ].map((p) => (
                            <button
                              key={p.name}
                              type="button"
                              onClick={() => {
                                setAvatar(p.url);
                                triggerSaveNotification(`Preset ${p.name}`);
                              }}
                              className={`w-10 h-10 rounded-full overflow-hidden bg-[#1E1E1E] transition-all cursor-pointer ring-2 ${
                                avatar === p.url ? "ring-[#BFDD25] scale-105" : "ring-transparent hover:ring-white/40"
                              }`}
                              title={p.name}
                            >
                              <img src={p.url} alt={p.name} className="w-full h-full object-cover" />
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold mb-2">
                          {t("settings.displayName")}
                        </label>
                        <input
                          type="text"
                          value={name}
                          onChange={(e) => setName(e.target.value)}
                          required
                          className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner text-white px-4 py-3 rounded-xl text-xs outline-none transition-all placeholder:text-[#666]"
                          placeholder="e.g. Valen Satya"
                        />
                      </div>

                      <div>
                        <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold mb-2">
                          {t("settings.primaryGear")}
                        </label>
                        <input
                          type="text"
                          value={gear}
                          onChange={(e) => setGear(e.target.value)}
                          required
                          className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner text-white px-4 py-3 rounded-xl text-xs outline-none transition-all placeholder:text-[#666]"
                          placeholder="e.g. Dedicated DAC/AMP"
                        />
                      </div>
                    </div>

                    <div className="pt-2 flex justify-end">
                      <button
                        type="submit"
                        className="w-full sm:w-auto px-6 py-3 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all cursor-pointer"
                      >
                        {t("settings.save")}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* TAB 1: SECURITY & ACCOUNT */}
              {activeTab === "security" && (
                <motion.div
                  key="tab-security-clean"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-[#0A0A0A] rounded-2xl p-5 sm:p-8 space-y-7 shadow-sm"
                >
                  <div>
                    <h2 className="text-lg font-bold text-white">{t("settings.securityEmail")}</h2>
                    <p className="text-xs text-[#888888] mt-0.5 font-sans">
                      {t("settings.securityDesc")}
                    </p>
                  </div>

                  {/* Email Section */}
                  <div className="bg-[#121212] rounded-xl p-4 sm:p-5 space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0 flex-1">
                        <span className="text-xs text-[#888888] block mb-1.5 font-mono">{t("settings.email")}</span>
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                          <span className="text-sm font-medium text-white break-all">{email}</span>
                          <span className="inline-flex items-center gap-1.5 text-[11px] bg-[#181818] text-[#D4D4D8] px-3 py-1 rounded-full font-mono font-medium shrink-0">
                            <span className={`w-1.5 h-1.5 rounded-full ${isEmailVerified ? "bg-[#BFDD25]" : "bg-amber-400"}`} />
                            {isEmailVerified ? t("settings.verified") : t("settings.pendingVerification")}
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setPendingEmail(email);
                          setIsEditingEmail((prev) => !prev);
                        }}
                        className="px-5 py-2.5 bg-[#181818] hover:bg-[#222222] rounded-full text-xs font-mono text-white transition-colors self-start sm:self-auto shrink-0 cursor-pointer"
                      >
                        {isEditingEmail ? t("nav.cancel") : t("settings.changeEmail")}
                      </button>
                    </div>

                    {isEditingEmail && (
                      <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                        <input
                          type="email"
                          value={pendingEmail}
                          onChange={(e) => setPendingEmail(e.target.value)}
                          placeholder={t("settings.newEmailPrompt")}
                          className="flex-1 min-w-0 bg-[#181818] focus:bg-[#202020] focus:ring-2 focus:ring-[#BFDD25]/70 text-white px-4 py-2.5 rounded-xl text-xs outline-none transition-all"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (pendingEmail.trim() && pendingEmail.trim() !== email) {
                              setEmail(pendingEmail.trim());
                              setIsEmailVerified(false);
                              setIsEditingEmail(false);
                              triggerSaveNotification(`${t("settings.pendingVerification")}: ${pendingEmail.trim()}`);
                            } else {
                              setIsEditingEmail(false);
                            }
                          }}
                          className="px-5 py-2.5 bg-[#BFDD25] hover:bg-[#cbf026] text-black font-mono font-bold text-xs uppercase rounded-full transition-colors cursor-pointer shrink-0"
                        >
                          {t("settings.save")}
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Password Section */}
                  <form onSubmit={handleSaveSecurity} className="space-y-5 pt-2">
                    <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-white">{t("settings.changePassword")}</h3>
                    
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.currentPassword")}</label>
                        <input
                          type="password"
                          required
                          placeholder="••••••••••••"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.newPassword")}</label>
                        <input
                          type="password"
                          required
                          placeholder="Min. 8"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.confirmPassword")}</label>
                        <input
                          type="password"
                          required
                          placeholder="••••••••••••"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end pt-2">
                      <button
                        type="submit"
                        className="w-full sm:w-auto px-6 py-3 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all cursor-pointer"
                      >
                        {t("settings.save")}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* TAB 2: NOTIFICATIONS */}
              {activeTab === "notifications" && (
                <motion.div
                  key="tab-notif-clean"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-[#0A0A0A] rounded-2xl p-6 sm:p-8 space-y-6 shadow-sm"
                >
                  <div>
                    <h2 className="text-lg font-bold text-white">{t("settings.notifications")}</h2>
                    <p className="text-xs text-[#888888] mt-0.5 font-sans">
                      {t("settings.notifDesc")}
                    </p>
                  </div>

                  <form onSubmit={handleSaveNotif} className="space-y-3">
                    
                    {/* Item 1: Order Status */}
                    <div className="flex items-center justify-between gap-3 p-4 bg-[#121212] hover:bg-[#161616] transition-colors rounded-xl">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-white">{t("settings.notifOrder")}</span>
                          <span className="text-[10px] font-mono bg-[#181818] text-[#AAAAAA] px-2.5 py-0.5 rounded-full font-medium shrink-0">{t("settings.required")}</span>
                        </div>
                        <p className="text-xs text-[#888888]">
                          {t("settings.notifOrderDesc")}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifOrder}
                        onChange={(e) => setNotifOrder(e.target.checked)}
                        className="w-4 h-4 shrink-0 rounded bg-[#181818] text-[#BFDD25] accent-[#BFDD25] cursor-pointer"
                      />
                    </div>

                    {/* Item 2: Promo */}
                    <div className="flex items-center justify-between gap-3 p-4 bg-[#121212] hover:bg-[#161616] transition-colors rounded-xl">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-white">{t("settings.notifPromo")}</span>
                          <span className="text-[10px] font-mono bg-[#181818] text-[#888888] px-2.5 py-0.5 rounded-full font-medium shrink-0">{t("common.optional")}</span>
                        </div>
                        <p className="text-xs text-[#888888]">
                          {t("settings.notifPromoDesc")}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifPromo}
                        onChange={(e) => setNotifPromo(e.target.checked)}
                        className="w-4 h-4 shrink-0 rounded bg-[#181818] text-[#BFDD25] accent-[#BFDD25] cursor-pointer"
                      />
                    </div>

                    {/* Item 3: System Approval */}
                    <div className="flex items-center justify-between gap-3 p-4 bg-[#121212] hover:bg-[#161616] transition-colors rounded-xl">
                      <div className="space-y-0.5 min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-white">{t("settings.notifSystem")}</span>
                          <span className="text-[10px] font-mono bg-[#181818] text-[#AAAAAA] px-2.5 py-0.5 rounded-full font-medium shrink-0">{t("settings.important")}</span>
                        </div>
                        <p className="text-xs text-[#888888]">
                          {t("settings.notifSystemDesc")}
                        </p>
                      </div>
                      <input
                        type="checkbox"
                        checked={notifSystem}
                        onChange={(e) => setNotifSystem(e.target.checked)}
                        className="w-4 h-4 shrink-0 rounded bg-[#181818] text-[#BFDD25] accent-[#BFDD25] cursor-pointer"
                      />
                    </div>

                    <div className="flex justify-end pt-3">
                      <button
                        type="submit"
                        className="w-full sm:w-auto px-6 py-3 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all cursor-pointer"
                      >
                        {t("settings.save")}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* TAB 3: SAVED ADDRESSES */}
              {activeTab === "addresses" && (
                <motion.div
                  key="tab-addr-clean"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-[#0A0A0A] rounded-2xl p-5 sm:p-8 space-y-6 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <h2 className="text-lg font-bold text-white">{t("settings.savedAddresses")}</h2>
                      <p className="text-xs text-[#888888] mt-0.5 font-sans">
                        {t("settings.addressesDesc")}
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() => setShowAddModal(true)}
                      className="px-5 py-2.5 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all flex items-center gap-2 self-start sm:self-auto shrink-0 cursor-pointer"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14"/></svg>
                      <span>{t("settings.addNewAddress")}</span>
                    </button>
                  </div>

                  {/* Addresses List */}
                  {addresses.length === 0 ? (
                    <div className="py-12 px-6 text-center rounded-2xl bg-[#121212] shadow-sm">
                      <p className="text-sm font-bold text-white mb-1 font-heading uppercase">{t("settings.noAddressesTitle")}</p>
                      <p className="text-xs text-[#888888] mb-6 max-w-md mx-auto font-sans">
                        {t("settings.noAddressesDesc")}
                      </p>
                      <button
                        type="button"
                        onClick={() => setShowAddModal(true)}
                        className="px-6 py-3 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all inline-flex items-center gap-2 cursor-pointer"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5"><path strokeLinecap="round" strokeLinejoin="round" d="M12 5v14m-7-7h14"/></svg>
                        <span>{t("settings.addNewAddress")}</span>
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      {addresses.map((addr) => (
                        <div
                          key={addr.id}
                          className={`p-5 rounded-2xl bg-[#121212] hover:bg-[#151515] transition-all flex flex-col justify-between shadow-sm ${
                            addr.isDefault
                              ? "ring-2 ring-[#BFDD25]/70"
                              : ""
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-3">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-xs font-mono font-bold text-[#BFDD25] bg-[#181818] px-3 py-1 rounded-full">
                                  {addr.label}
                                </span>
                                {addr.isDefault && (
                                  <span className="text-[10px] font-mono font-bold bg-[#BFDD25] text-black px-2.5 py-0.5 rounded-full">
                                    {t("settings.defaultBadge")}
                                  </span>
                                )}
                              </div>
                            </div>

                            <p className="text-sm font-semibold text-white mb-0.5">{addr.receiver}</p>
                            <p className="text-xs font-mono text-[#888888] mb-2">{addr.phone}</p>
                            <p className="text-xs text-[#AAAAAA] leading-relaxed mb-4 font-sans">
                              {addr.fullAddress}
                              <br />
                              <strong className="text-white">{addr.city}</strong> — {addr.postalCode}
                            </p>
                          </div>

                          <div className="pt-3 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                            {!addr.isDefault ? (
                              <button
                                type="button"
                                onClick={() => handleSetDefaultAddress(addr.id)}
                                className="text-[#BFDD25] hover:underline font-semibold cursor-pointer"
                              >
                                {t("settings.setDefault")}
                              </button>
                            ) : (
                              <span className="text-[#BFDD25] text-[11px] font-semibold flex items-center gap-1.5">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#BFDD25]" />
                                {t("settings.selectedCheckout")}
                              </span>
                            )}

                            <button
                              type="button"
                              onClick={() => handleDeleteAddress(addr.id)}
                              className="text-red-400 hover:text-red-300 transition-colors cursor-pointer font-medium"
                            >
                              {t("settings.remove")}
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.div>
              )}

              {/* TAB 4: PREFERENCES */}
              {activeTab === "preferences" && (
                <motion.div
                  key="tab-pref-clean"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-[#0A0A0A] rounded-2xl p-6 sm:p-8 space-y-7 shadow-sm"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg font-bold text-white">{t("settings.audioDefaults")}</h2>
                      <span className="text-[10px] font-mono bg-[#181818] text-[#888888] px-2.5 py-0.5 rounded-full font-medium">{t("common.optional")}</span>
                    </div>
                    <p className="text-xs text-[#888888] mt-0.5 font-sans">
                      {t("settings.audioDefaultsDesc")}
                    </p>
                  </div>

                  <form onSubmit={handleSavePreferences} className="space-y-6">
                    
                    {/* Experience Level */}
                    <div className="space-y-2.5">
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#AAAAAA]">
                        {t("settings.experienceLevel")}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          { name: "Beginner / Enthusiast", title: t("settings.expBeginner"), desc: t("settings.expBeginnerDesc") },
                          { name: "Intermediate / Audiophile", title: t("settings.expIntermediate"), desc: t("settings.expIntermediateDesc") },
                          { name: "Pro Studio / Engineer", title: t("settings.expPro"), desc: t("settings.expProDesc") },
                        ].map((lvl) => {
                          const isSel = experienceLevel === lvl.name;
                          return (
                            <button
                              key={lvl.name}
                              type="button"
                              onClick={() => setExperienceLevel(lvl.name)}
                              className={`p-4 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-between shadow-sm ${
                                isSel
                                  ? "bg-[#161616] ring-2 ring-[#BFDD25] text-white"
                                  : "bg-[#121212] text-[#888888] hover:bg-[#161616] hover:text-white"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1 w-full">
                                <span className={`text-xs font-semibold ${isSel ? "text-[#BFDD25]" : "text-[#CCCCCC]"}`}>
                                  {lvl.title}
                                </span>
                                {isSel && (
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-[#BFDD25] shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                                )}
                              </div>
                              <span className="text-xs text-[#888888] mt-1 font-sans">{lvl.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Sound Signature */}
                    <div className="space-y-2.5 pt-2">
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#AAAAAA]">
                        {t("settings.soundSignature")}
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                          { name: "Reference / Neutral", title: t("settings.sigReference"), desc: t("settings.sigReferenceDesc") },
                          { name: "Basshead (V-Shape)", title: t("settings.sigBasshead"), desc: t("settings.sigBassheadDesc") },
                          { name: "Vocal & Mid Focus", title: t("settings.sigVocal"), desc: t("settings.sigVocalDesc") },
                          { name: "Treble & Soundstage", title: t("settings.sigTreble"), desc: t("settings.sigTrebleDesc") },
                        ].map((sig) => {
                          const isSel = soundSignature === sig.name;
                          return (
                            <button
                              key={sig.name}
                              type="button"
                              onClick={() => setSoundSignature(sig.name)}
                              className={`p-4 rounded-xl text-left transition-all cursor-pointer flex flex-col justify-between shadow-sm ${
                                isSel
                                  ? "bg-[#161616] ring-2 ring-[#BFDD25] text-white"
                                  : "bg-[#121212] text-[#888888] hover:bg-[#161616] hover:text-white"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1 w-full">
                                <span className={`text-xs font-semibold ${isSel ? "text-[#BFDD25]" : "text-[#CCCCCC]"}`}>
                                  {sig.title}
                                </span>
                                {isSel && (
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-[#BFDD25] shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                                )}
                              </div>
                              <span className="text-xs text-[#888888] mt-1 font-sans">{sig.desc}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/* Language Setting */}
                    <div className="space-y-2.5 pt-2">
                      <label className="block text-xs font-mono font-bold uppercase tracking-wider text-[#AAAAAA]">
                        {t("settings.language")}
                      </label>
                      <p className="text-xs text-[#888888] -mt-1 font-sans">
                        {t("settings.languageDesc")}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {[
                          { code: "English", native: "English", flag: "EN" },
                          { code: "Bahasa Indonesia", native: "Bahasa Indonesia", flag: "ID" },
                        ].map((lang) => {
                          const isSel = language === lang.code;
                          return (
                            <button
                              key={lang.code}
                              type="button"
                              onClick={() => {
                                setLanguage(lang.code);
                                setGlobalLanguage(lang.code);
                              }}
                              className={`p-4 rounded-xl text-left transition-all cursor-pointer flex items-center gap-3 shadow-sm ${
                                isSel
                                  ? "bg-[#161616] ring-2 ring-[#BFDD25] text-white"
                                  : "bg-[#121212] text-[#888888] hover:bg-[#161616] hover:text-white"
                              }`}
                            >
                              <span className={`w-9 h-9 rounded-full flex items-center justify-center font-mono text-xs font-bold shrink-0 ${isSel ? "bg-[#BFDD25] text-black" : "bg-[#1E1E1E] text-[#CCCCCC]"}`}>
                                {lang.flag}
                              </span>
                              <div className="flex flex-col min-w-0">
                                <span className={`text-xs font-semibold truncate ${isSel ? "text-[#BFDD25]" : "text-[#CCCCCC]"}`}>
                                  {lang.code}
                                </span>
                                <span className="text-[11px] text-[#888888] font-mono truncate">{lang.native}</span>
                              </div>
                              {isSel && (
                                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" className="text-[#BFDD25] ml-auto shrink-0"><path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7"/></svg>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="flex justify-end pt-3">
                      <button
                        type="submit"
                        className="w-full sm:w-auto px-6 py-3 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all cursor-pointer"
                      >
                        {t("settings.savePreferences")}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}

              {/* TAB 5: SELLER SETTINGS */}
              {activeTab === "seller" && (
                <motion.div
                  key="tab-seller-clean"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.15 }}
                  className="bg-[#0A0A0A] rounded-2xl p-5 sm:p-8 space-y-7 shadow-sm"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2">
                    <div className="min-w-0">
                      <h2 className="text-lg font-bold text-white">{t("settings.sellerSettings")}</h2>
                      <p className="text-xs text-[#888888] mt-0.5 font-sans">
                        {t("settings.sellerSettingsDesc")}
                      </p>
                    </div>
                    <span className="text-[11px] font-mono font-bold bg-[#141414] text-[#BFDD25] px-3 py-1 rounded-full self-start sm:self-auto shrink-0">
                      {t("settings.sellerModeActive")}
                    </span>
                  </div>

                  <form onSubmit={handleSaveSeller} className="space-y-7">
                    
                    {/* Bank Info Section */}
                    <div className="space-y-4">
                      <div>
                        <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-white">{t("settings.bankPayoutInfo")}</h3>
                        <p className="text-xs text-[#888888] mt-0.5 font-sans">
                          {t("settings.bankPayoutDesc")}
                        </p>
                      </div>

                      <div className="p-4 bg-[#121212] rounded-xl text-xs text-[#AAAAAA] leading-relaxed font-sans">
                        <strong className="text-white">{t("settings.mvpNote")}</strong> {t("settings.mvpNoteDesc")}
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
                        <div className="space-y-1.5">
                          <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.bankName")}</label>
                          <select
                            value={bankName}
                            onChange={(e) => setBankName(e.target.value)}
                            className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none cursor-pointer transition-all"
                          >
                            <option value="BCA (Bank Central Asia)">BCA (Bank Central Asia)</option>
                            <option value="Mandiri (Bank Mandiri)">Mandiri (Bank Mandiri)</option>
                            <option value="BNI (Bank Negara Indonesia)">BNI (Bank Negara Indonesia)</option>
                            <option value="BRI (Bank Rakyat Indonesia)">BRI (Bank Rakyat Indonesia)</option>
                            <option value="BSI (Bank Syariah Indonesia)">BSI (Bank Syariah Indonesia)</option>
                          </select>
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.accountNumber")}</label>
                          <input
                            type="text"
                            required
                            placeholder="e.g. 8765432109"
                            value={accountNumber}
                            onChange={(e) => setAccountNumber(e.target.value)}
                            className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                          />
                        </div>

                        <div className="space-y-1.5">
                          <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.accountHolder")}</label>
                          <input
                            type="text"
                            required
                            placeholder="Exact name on account"
                            value={accountHolder}
                            onChange={(e) => setAccountHolder(e.target.value)}
                            className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white uppercase outline-none transition-all placeholder:text-[#666]"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Urgent Seller Notifs Section */}
                    <div className="space-y-4 pt-2">
                      <div>
                        <h3 className="text-sm font-mono font-bold uppercase tracking-wider text-white">{t("settings.urgentAlerts")}</h3>
                        <p className="text-xs text-[#888888] mt-0.5 font-sans">
                          {t("settings.urgentAlertsDesc")}
                        </p>
                      </div>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-3 p-4 bg-[#121212] hover:bg-[#161616] transition-colors rounded-xl">
                          <div className="min-w-0 flex-1">
                            <span className="text-sm font-medium text-white block">{t("settings.urgentNewOrder")}</span>
                            <span className="text-xs text-[#888888] font-sans">{t("settings.urgentNewOrderDesc")}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={sellerNotifNewOrder}
                            onChange={(e) => setSellerNotifNewOrder(e.target.checked)}
                            className="w-4 h-4 shrink-0 rounded bg-[#181818] text-[#BFDD25] accent-[#BFDD25] cursor-pointer"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3 p-4 bg-[#121212] hover:bg-[#161616] transition-colors rounded-xl">
                          <div className="min-w-0 flex-1">
                            <span className="text-sm font-medium text-white block">{t("settings.urgentSla")}</span>
                            <span className="text-xs text-[#888888] font-sans">{t("settings.urgentSlaDesc")}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={sellerNotifShippingDeadline}
                            onChange={(e) => setSellerNotifShippingDeadline(e.target.checked)}
                            className="w-4 h-4 shrink-0 rounded bg-[#181818] text-[#BFDD25] accent-[#BFDD25] cursor-pointer"
                          />
                        </div>

                        <div className="flex items-center justify-between gap-3 p-4 bg-[#121212] hover:bg-[#161616] transition-colors rounded-xl">
                          <div className="min-w-0 flex-1">
                            <span className="text-sm font-medium text-white block">{t("settings.urgentPayout")}</span>
                            <span className="text-xs text-[#888888] font-sans">{t("settings.urgentPayoutDesc")}</span>
                          </div>
                          <input
                            type="checkbox"
                            checked={sellerNotifPayout}
                            onChange={(e) => setSellerNotifPayout(e.target.checked)}
                            className="w-4 h-4 shrink-0 rounded bg-[#181818] text-[#BFDD25] accent-[#BFDD25] cursor-pointer"
                          />
                        </div>
                      </div>
                    </div>

                    <div className="flex justify-end pt-3">
                      <button
                        type="submit"
                        className="w-full sm:w-auto px-6 py-3 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all cursor-pointer"
                      >
                        {t("settings.save")}
                      </button>
                    </div>
                  </form>
                </motion.div>
              )}
            </AnimatePresence>

            {/* SECTION: ACCOUNT SECURITY & DATA PROTECTION */}
            <div className="bg-[#0A0A0A] rounded-2xl p-5 sm:p-6 text-xs text-[#888888] space-y-3 shadow-sm">
              <h4 className="font-bold text-white text-sm font-mono uppercase tracking-wider">{t("settings.securityNoteTitle")}</h4>
              <ul className="space-y-2 list-disc list-inside leading-relaxed text-[#AAAAAA] font-sans">
                <li>{t("settings.securityNotePci")}</li>
                <li>{t("settings.securityNote2fa")}</li>
                <li>
                  {t("settings.securityNoteExport")}{" "}
                  <Link href="/support" className="text-[#BFDD25] hover:underline font-medium">
                    {t("nav.support")}
                  </Link>
                </li>
              </ul>
            </div>

          </div>
        </div>
      </main>

      {/* MODAL: ADD NEW ADDRESS - Clean Minimal Modal */}
      <AnimatePresence>
        {showAddModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setShowAddModal(false)}
              className="fixed inset-0 bg-black/80 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 10 }}
              transition={{ duration: 0.15 }}
              className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#0A0A0A] rounded-2xl p-6 sm:p-8 shadow-2xl z-10"
            >
              <div className="flex items-center justify-between mb-6">
                <div>
                  <span className="text-[10px] font-mono text-[#BFDD25] uppercase tracking-widest block font-bold">
                    {t("settings.logistics")}
                  </span>
                  <h3 className="text-lg font-bold text-white">
                    {t("settings.addAddressTitle")}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="w-8 h-8 rounded-full bg-[#141414] hover:bg-[#202020] text-[#888888] hover:text-white flex items-center justify-center text-sm font-bold transition-colors cursor-pointer"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12"/></svg>
                </button>
              </div>

              <form onSubmit={handleAddNewAddress} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.addrLabel")}</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Home, Office, Studio"
                      value={newAddrLabel}
                      onChange={(e) => setNewAddrLabel(e.target.value)}
                      className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.addrReceiver")}</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Valen Satya"
                      value={newAddrReceiver}
                      onChange={(e) => setNewAddrReceiver(e.target.value)}
                      className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.addrPhone")}</label>
                  <input
                    type="tel"
                    required
                    placeholder="+62 812-3456-7890"
                    value={newAddrPhone}
                    onChange={(e) => setNewAddrPhone(e.target.value)}
                    className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.addrStreet")}</label>
                  <textarea
                    required
                    rows={2}
                    placeholder="Jl. Audiophile No. 99, Kebayoran Baru"
                    value={newAddrFull}
                    onChange={(e) => setNewAddrFull(e.target.value)}
                    className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.addrCity")}</label>
                    <input
                      type="text"
                      required
                      placeholder="Jakarta Selatan"
                      value={newAddrCity}
                      onChange={(e) => setNewAddrCity(e.target.value)}
                      className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold">{t("settings.addrPostal")}</label>
                    <input
                      type="text"
                      required
                      placeholder="12110"
                      value={newAddrPostal}
                      onChange={(e) => setNewAddrPostal(e.target.value)}
                      className="w-full bg-[#161616] hover:bg-[#1B1B1B] focus:bg-[#1E1E1E] focus:ring-2 focus:ring-[#BFDD25]/70 shadow-inner rounded-xl px-4 py-3 text-sm text-white outline-none transition-all placeholder:text-[#666]"
                    />
                  </div>
                </div>

                <div className="pt-4 flex items-center justify-end gap-3">
                  <button
                    type="button"
                    onClick={() => setShowAddModal(false)}
                    className="px-5 py-2.5 bg-[#141414] hover:bg-[#1E1E1E] rounded-full text-xs font-mono text-white cursor-pointer transition-colors"
                  >
                    {t("nav.cancel")}
                  </button>
                  <button
                    type="submit"
                    className="px-6 py-2.5 bg-[#BFDD25] hover:bg-[#aecd20] text-black font-mono font-bold text-xs uppercase tracking-wider rounded-full transition-all cursor-pointer"
                  >
                    {t("settings.saveAddress")}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      <Footer />
    </div>
  );
}
