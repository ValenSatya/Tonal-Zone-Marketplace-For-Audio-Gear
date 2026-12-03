"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import gsap from "gsap";
import { CustomEase } from "gsap/CustomEase";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Maximize2,
  Video,
  Settings2,
  Search,
  MessageSquare,
  MapPin,
  Truck,
  ShieldCheck,
  ArrowRight,
  Check,
  Download,
} from "lucide-react";

// Register GSAP CustomEase plugin
if (typeof window !== "undefined") {
  gsap.registerPlugin(CustomEase);

  // Apple & High-End Motion Curves
  CustomEase.create("appleFluid", "M0,0 C0.16, 1, 0.3, 1 1,1");
  CustomEase.create("appleElastic", "M0,0 C0.175, 0.885, 0.32, 1.1 1,1");
  CustomEase.create("appleCamera", "M0,0 C0.65, 0, 0.35, 1 1,1");
}

interface ProductTile {
  id: string;
  name: string;
  image: string;
}

// 18 Radiating micro-particles for GoPay-style celebratory burst
// STRICTLY NO outlines, NO glow, pure crisp geometry
const SUCCESS_PARTICLES = [
  { id: 1, angle: 0, dist: 68, size: 5, color: "#BFDD25", shape: "circle" },
  { id: 2, angle: 20, dist: 82, size: 4, color: "#FFFFFF", shape: "circle" },
  { id: 3, angle: 40, dist: 62, size: 6, color: "#71717A", shape: "pill", rot: 45 },
  { id: 4, angle: 60, dist: 78, size: 5, color: "#BFDD25", shape: "circle" },
  { id: 5, angle: 80, dist: 88, size: 4, color: "#FFFFFF", shape: "circle" },
  { id: 6, angle: 100, dist: 65, size: 5, color: "#71717A", shape: "circle" },
  { id: 7, angle: 120, dist: 84, size: 6, color: "#BFDD25", shape: "pill", rot: -30 },
  { id: 8, angle: 140, dist: 70, size: 4, color: "#FFFFFF", shape: "circle" },
  { id: 9, angle: 160, dist: 82, size: 5, color: "#BFDD25", shape: "circle" },
  { id: 10, angle: 180, dist: 66, size: 5, color: "#71717A", shape: "circle" },
  { id: 11, angle: 200, dist: 85, size: 4, color: "#FFFFFF", shape: "circle" },
  { id: 12, angle: 220, dist: 64, size: 6, color: "#BFDD25", shape: "pill", rot: 60 },
  { id: 13, angle: 240, dist: 80, size: 4, color: "#FFFFFF", shape: "circle" },
  { id: 14, angle: 260, dist: 72, size: 5, color: "#BFDD25", shape: "circle" },
  { id: 15, angle: 280, dist: 86, size: 5, color: "#71717A", shape: "circle" },
  { id: 16, angle: 300, dist: 65, size: 4, color: "#FFFFFF", shape: "circle" },
  { id: 17, angle: 320, dist: 82, size: 6, color: "#BFDD25", shape: "pill", rot: -45 },
  { id: 18, angle: 340, dist: 74, size: 4, color: "#FFFFFF", shape: "circle" },
];

export default function PromoMotionStudio() {
  const containerRef = useRef<HTMLDivElement>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const timelineRef = useRef<gsap.core.Timeline | null>(null);

  // Studio states
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [totalDuration, setTotalDuration] = useState(46);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [isRecordingMode, setIsRecordingMode] = useState(false);
  const [showControls, setShowControls] = useState(true);

  // In-Browser Auto Recording states (Option 2)
  const [isBrowserRecording, setIsBrowserRecording] = useState(false);
  const [recordToast, setRecordToast] = useState<string | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const screenStreamRef = useRef<MediaStream | null>(null);
  const isRecordingRef = useRef(false);
  const stopRecordingRef = useRef<() => void>(() => {});

  // Typed text state in search bar
  const [typedText, setTypedText] = useState("");

  // Selected options state in Scene 3
  const [selectedVariant, setSelectedVariant] = useState("3.5mm With Mic");
  const [selectedColor, setSelectedColor] = useState("Black");

  // 8 REAL studio product photography images (Golden Rule)
  const products: ProductTile[] = [
    {
      id: "chu2-studio",
      name: "Moondrop CHU II Studio",
      image: "/images/Headphone-Zone-Moondrop-Chu-II-01.jpg",
    },
    {
      id: "cadenza-raw",
      name: "Kiwi Ears Cadenza Raw",
      image: "/images/cadenza-raw.jpg",
    },
    {
      id: "waner-sg2",
      name: "TANGZU WAN'ER SG 2",
      image: "/images/official-waner-sg2.jpg",
    },
    {
      id: "7hz-raw",
      name: "7Hz Salnotes Zero Studio",
      image: "/images/7hz-zero-raw.jpg",
    },
    {
      id: "chu2-detail",
      name: "Moondrop CHU II Detail",
      image: "/images/Headphone-Zone-Moondrop-Chu-II-05.jpg",
    },
    {
      id: "space-travel-raw",
      name: "Moondrop Space Travel Raw",
      image: "/images/space-travel-raw.jpg",
    },
    {
      id: "waner-raw",
      name: "Tangzu Wan'er Raw",
      image: "/images/waner-raw.jpg",
    },
    {
      id: "cadenza-rock",
      name: "Kiwi Ears Cadenza Rock",
      image: "/images/kiwi-ears-cadenza.webp",
    },
  ];

  // Setup GSAP Master Timeline
  const buildTimeline = useCallback(() => {
    if (timelineRef.current) {
      timelineRef.current.kill();
    }

    const masterTl = gsap.timeline({
      paused: true,
      onUpdate: () => {
        if (masterTl) {
          setProgress(Math.round(masterTl.progress() * 100));
        }
      },
      onComplete: () => {
        setIsPlaying(false);
        setShowControls(true);
        if (stopRecordingRef.current) {
          stopRecordingRef.current();
        }
      },
    });

    // -------------------------------------------------------------
    // INITIAL HIDDEN STATES
    // -------------------------------------------------------------
    gsap.set(".motion-line-1", {
      opacity: 0,
      x: 160,
      filter: "blur(28px)",
      pointerEvents: "none",
    });

    gsap.set(".motion-line-2", {
      opacity: 0,
      x: 160,
      filter: "blur(28px)",
      scale: 1,
      pointerEvents: "none",
    });

    gsap.set(".search-bar-morph", {
      opacity: 0,
      scale: 0.7,
      width: 140,
      filter: "blur(14px)",
      pointerEvents: "none",
    });

    gsap.set(".camera-stage", {
      scale: 1,
      x: 0,
      y: 0,
      opacity: 1,
    });

    gsap.set(".product-grid-container", {
      opacity: 0,
      pointerEvents: "none",
    });

    gsap.set(".product-grid-tile", {
      opacity: 0,
      y: 30,
      scale: 0.92,
      filter: "blur(10px)",
    });

    // Cursors
    gsap.set(".scene-cursor", {
      opacity: 0,
      x: 320,
      y: 180,
      scale: 1,
      pointerEvents: "none",
    });

    // Scene 3 Detail View initial state
    gsap.set(".scene3-detail-view", {
      opacity: 0,
      pointerEvents: "none",
      display: "none",
    });

    gsap.set(".scene3-detail-img", {
      x: 350,
      y: -95,
      scale: 0.44,
      opacity: 0,
      filter: "blur(0px)",
    });

    gsap.set([
      ".detail-el-badge",
      ".detail-el-title",
      ".detail-el-variants",
      ".detail-el-colors",
      ".detail-el-price",
      ".detail-el-store",
      ".detail-el-buttons",
    ], {
      opacity: 0,
      x: 35,
      filter: "blur(8px)",
    });

    // Scene 4 Checkout View initial state
    gsap.set(".scene4-checkout-view", {
      opacity: 0,
      display: "none",
      pointerEvents: "none",
    });

    gsap.set([
      ".checkout-el-header",
      ".checkout-el-address",
      ".checkout-el-summary",
      ".checkout-el-escrow",
      ".checkout-el-button",
    ], {
      opacity: 0,
      y: 30,
      filter: "blur(10px)",
    });

    // Scene 5 Success View initial state
    gsap.set(".scene5-success-view", {
      opacity: 0,
      display: "none",
      pointerEvents: "none",
    });

    gsap.set(".success-el-badge", {
      opacity: 0,
      scale: 0,
      filter: "blur(6px)",
    });

    gsap.set(".success-check-icon", {
      scale: 0.1,
      opacity: 0,
    });

    gsap.set(".success-check-path", {
      strokeDasharray: 50,
      strokeDashoffset: 50,
    });

    gsap.set(".success-particle", {
      x: 0,
      y: 0,
      scale: 0,
      opacity: 0,
    });

    gsap.set([
      ".success-el-title",
      ".success-el-receipt",
      ".success-el-escrow",
    ], {
      opacity: 0,
      y: 24,
      filter: "blur(10px)",
    });

    // Scene 6 Shipping View initial state
    gsap.set(".scene6-shipping-view", {
      opacity: 0,
      display: "none",
      pointerEvents: "none",
    });

    gsap.set(".scene6-truck-wrapper", {
      x: 0,
      y: 0,
      scale: 0.6,
      rotation: 0,
      opacity: 0,
      filter: "blur(10px)",
    });

    gsap.set(".scene6-truck-icon", {
      color: "#FFFFFF",
    });

    gsap.set(".scene6-truck-tag", {
      opacity: 0,
      x: 160,
      filter: "blur(28px)",
      pointerEvents: "none",
    });

    gsap.set(".speed-line", {
      scaleX: 0,
      opacity: 0,
      x: 0,
    });

    // Scene 7 Landing Page Showcase initial state
    gsap.set(".scene7-landing-view", {
      opacity: 0,
      display: "none",
      pointerEvents: "none",
    });

    gsap.set(".landing-headline", {
      opacity: 0,
      x: 120,
      filter: "blur(24px)",
      pointerEvents: "none",
    });

    gsap.set(".landing-browser-window", {
      opacity: 0,
      scale: 0.9,
      y: 25,
      rotateX: 4,
      filter: "blur(14px)",
    });

    gsap.set(".landing-scroll-track", {
      y: 0,
    });

    // Scene 8 Grand Outro initial state
    gsap.set(".scene8-outro-view", {
      opacity: 0,
      display: "none",
      pointerEvents: "none",
    });

    gsap.set(".scene8-outro-brand", {
      opacity: 0,
      scale: 0.92,
      filter: "blur(14px)",
    });

    // =============================================================
    // ACT 1: SCENE 1 - PROLOGUE (0s - ~5.8s)
    // =============================================================

    // Line 1: "Want to get your gear?"
    masterTl
      .to(".motion-line-1", {
        opacity: 1,
        x: 0,
        filter: "blur(0px)",
        duration: 1.1,
        ease: "appleFluid",
      }, "+=0.3")
      .to(".motion-line-1", {
        x: -35,
        duration: 1.8,
        ease: "sine.inOut",
      }, "-=0.2")
      .to(".motion-line-1", {
        opacity: 0,
        x: -160,
        filter: "blur(30px)",
        duration: 0.8,
        ease: "power3.in",
      }, "-=0.1")

      // Line 2: "Search here"
      .to(".motion-line-2", {
        opacity: 1,
        x: 0,
        filter: "blur(0px)",
        duration: 1.05,
        ease: "appleFluid",
      }, "+=0.15")
      .to(".motion-line-2", {
        x: -15,
        duration: 1.0,
        ease: "sine.inOut",
      }, "-=0.2")

    // =============================================================
    // ACT 2: SCENE 2 - MORPHING SEARCH BAR & TYPING "iem"
    // =============================================================
      .to(".motion-line-2", {
        opacity: 0,
        scale: 0.85,
        filter: "blur(10px)",
        duration: 0.4,
        ease: "power2.in",
      })
      .to(".search-bar-morph", {
        opacity: 1,
        scale: 1,
        width: 440,
        filter: "blur(0px)",
        duration: 0.85,
        ease: "appleElastic",
      }, "-=0.3")

      // Typewriter effect: "i" -> "ie" -> "iem"
      .call(() => setTypedText(""), [], "+=0.1")
      .call(() => setTypedText("i"), [], "+=0.25")
      .call(() => setTypedText("ie"), [], "+=0.22")
      .call(() => setTypedText("iem"), [], "+=0.22")

      .to({}, { duration: 0.35 })

    // =============================================================
    // ACT 3: SCENE 2 - CAMERA ZOOM OUT & GRID REVEAL
    // =============================================================
      .to(".camera-stage", {
        scale: 0.88,
        duration: 1.1,
        ease: "appleCamera",
      })

      .set(".product-grid-container", {
        opacity: 1,
        pointerEvents: "auto",
      }, "-=0.5")

      .to(".product-grid-tile", {
        opacity: 1,
        y: 0,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.5,
        stagger: 0.15,
        ease: "appleFluid",
      }, "-=0.4")

      .to({}, { duration: 0.5 })

    // =============================================================
    // ACT 4: SCENE 3 - CURSOR CLICKS TILE #3
    // =============================================================
      .to(".scene-cursor", {
        opacity: 1,
        x: 105,
        y: -45,
        duration: 0.95,
        ease: "appleFluid",
      })
      .to(".scene-cursor", {
        scale: 0.82,
        duration: 0.12,
        ease: "power2.in",
      })
      .to(".tile-waner-target", {
        scale: 0.94,
        duration: 0.12,
        ease: "power2.in",
      }, "-=0.12")
      .to(".scene-cursor", {
        scale: 1,
        opacity: 0,
        duration: 0.22,
        ease: "power2.out",
      })
      .to(".tile-waner-target", {
        scale: 1.05,
        duration: 0.22,
        ease: "power2.out",
      }, "-=0.22")

    // =============================================================
    // ACT 5: SCENE 3 - TRUE FLUID MORPH TO PRODUCT DETAIL
    // =============================================================
      .to([".search-bar-morph", ".product-grid-tile:not(.tile-waner-target)"], {
        opacity: 0,
        scale: 0.8,
        filter: "blur(18px)",
        stagger: 0.04,
        duration: 0.65,
        ease: "appleFluid",
      })

      .set(".scene3-detail-view", { display: "flex", opacity: 1, pointerEvents: "auto" }, "-=0.45")
      .set(".scene3-detail-img", { opacity: 1 }, "-=0.45")
      .to(".tile-waner-target", { opacity: 0, duration: 0.1 }, "-=0.45")

      .to(".scene3-detail-img", {
        x: 0,
        y: 0,
        scale: 1,
        duration: 1.15,
        ease: "appleFluid",
      }, "-=0.35")

    // =============================================================
    // ACT 6: SCENE 3 - STAGGERED CASCADE OF PRODUCT DETAIL ELEMENTS
    // =============================================================
      .to(".detail-el-badge", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.45, ease: "appleFluid" }, "-=0.7")
      .to(".detail-el-title", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.45, ease: "appleFluid" }, "-=0.35")
      .to(".detail-el-variants", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.45, ease: "appleFluid" }, "-=0.35")
      .to(".detail-el-colors", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.45, ease: "appleFluid" }, "-=0.35")
      .to(".detail-el-price", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.45, ease: "appleFluid" }, "-=0.35")
      .to(".detail-el-store", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.45, ease: "appleFluid" }, "-=0.35")
      .to(".detail-el-buttons", { opacity: 1, x: 0, filter: "blur(0px)", duration: 0.5, ease: "appleFluid" }, "-=0.35")

      // Settle pause before camera follows cursor to Buy Now
      .to({}, { duration: 0.8 })

    // =============================================================
    // ACT 7: SCENE 4 - CAMERA FOLLOWS CURSOR & CLICKS "BUY NOW"
    // =============================================================
      // Dynamic camera zoom-in & pan right towards the Buy Now button
      .to(".camera-stage", {
        scale: 1.05,
        x: -90,
        y: -40,
        duration: 1.1,
        ease: "appleCamera",
      })

      // Cursor glides towards the Buy Now button with natural inertia
      .to(".scene-cursor", {
        opacity: 1,
        x: 180,
        y: 190,
        duration: 1.1,
        ease: "appleFluid",
      }, "-=1.1")

      // Tactile button press on Buy Now
      .to(".scene-cursor", {
        scale: 0.82,
        duration: 0.12,
        ease: "power2.in",
      })
      .to(".btn-buy-now-target", {
        scale: 0.94,
        duration: 0.12,
        ease: "power2.in",
      }, "-=0.12")
      .to(".scene-cursor", {
        scale: 1,
        opacity: 0,
        duration: 0.2,
        ease: "power2.out",
      })
      .to(".btn-buy-now-target", {
        scale: 1,
        duration: 0.2,
        ease: "power2.out",
      }, "-=0.2")

    // =============================================================
    // ACT 8: SCENE 4 - TRANSITION INTO CHECKOUT VIEW
    // =============================================================
      // Product detail dissolves away smoothly
      .to(".scene3-detail-view", {
        opacity: 0,
        scale: 0.92,
        filter: "blur(16px)",
        duration: 0.7,
        ease: "appleFluid",
      }, "+=0.1")

      // Camera smoothly resets to neutral center
      .to(".camera-stage", {
        scale: 0.92,
        x: 0,
        y: 0,
        duration: 0.9,
        ease: "appleCamera",
      }, "-=0.6")

      // Seamlessly switch to Scene 4 Checkout view container
      .set(".scene3-detail-view", { display: "none" })
      .set(".scene4-checkout-view", { display: "flex", opacity: 1, pointerEvents: "auto" }, "-=0.3")

    // =============================================================
    // ACT 9: SCENE 4 - STAGGERED FADE-IN OF CHECKOUT COMPONENTS
    // (Selected real elements from /checkout - Zero outlines, Pure Noir)
    // =============================================================
      // 1. Header / Breadcrumb
      .to(".checkout-el-header", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.5,
        ease: "appleFluid",
      })

      // 2. Shipping Address & Courier Card (from Left)
      .to(".checkout-el-address", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.6,
        ease: "appleFluid",
      }, "-=0.3")

      // 3. Order Summary & Items Card (from Right)
      .to(".checkout-el-summary", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.6,
        ease: "appleFluid",
      }, "-=0.4")

      // 4. Escrow 48-Hour Guarantee Card
      .to(".checkout-el-escrow", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.55,
        ease: "appleFluid",
      }, "-=0.35")

      // 5. Final "Buat Pesanan" Button
      .to(".checkout-el-button", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.55,
        ease: "appleFluid",
      }, "-=0.35")

    // =============================================================
    // ACT 10: SCENE 5 - CAMERA FOLLOWS CURSOR & CLICKS "BUAT PESANAN"
    // =============================================================
      // Brief pause to admire the checkout confirmation screen
      .to({}, { duration: 0.9 })

      // Dynamic camera zoom-in & pan right-down towards the "Buat Pesanan" button
      .to(".camera-stage", {
        scale: 1.06,
        x: -130,
        y: -85,
        duration: 1.1,
        ease: "appleCamera",
      })

      // Cursor glides towards the "Buat Pesanan" button
      .to(".scene-cursor", {
        opacity: 1,
        x: 245,
        y: 195,
        duration: 1.1,
        ease: "appleFluid",
      }, "-=1.1")

      // Tactile button press on "Buat Pesanan"
      .to(".scene-cursor", {
        scale: 0.82,
        duration: 0.12,
        ease: "power2.in",
      })
      .to(".btn-order-target", {
        scale: 0.94,
        duration: 0.12,
        ease: "power2.in",
      }, "-=0.12")
      .to(".scene-cursor", {
        scale: 1,
        opacity: 0,
        duration: 0.2,
        ease: "power2.out",
      })
      .to(".btn-order-target", {
        scale: 1,
        duration: 0.2,
        ease: "power2.out",
      }, "-=0.2")

    // =============================================================
    // ACT 11: SCENE 5 - TRANSITION INTO PAYMENT SUCCESS VIEW
    // =============================================================
      // Checkout view smoothly dissolves with blur
      .to(".scene4-checkout-view", {
        opacity: 0,
        scale: 0.94,
        filter: "blur(18px)",
        duration: 0.7,
        ease: "appleFluid",
      }, "+=0.15")

      // Camera smoothly resets to centered view
      .to(".camera-stage", {
        scale: 1,
        x: 0,
        y: 0,
        duration: 0.9,
        ease: "appleCamera",
      }, "-=0.5")

      .set(".scene4-checkout-view", { display: "none" })
      .set(".scene5-success-view", { display: "flex", opacity: 1, pointerEvents: "auto" }, "-=0.3")

    // =============================================================
    // ACT 12: SCENE 5 - GOPAY-STYLE BADGE POP & PARTICLE BURST
    // =============================================================
      // 1. Solid circular badge pops with explosive elastic spring (scale 0 -> 1.25 -> 1.0)
      .to(".success-el-badge", {
        opacity: 1,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.65,
        ease: "appleElastic",
      })

      // 2. Micro-particles burst outward simultaneously from the center
      .set(".success-particle", {
        opacity: 1,
        scale: 1,
        x: 0,
        y: 0,
      }, "-=0.55")
      .to(".success-particle", {
        x: (i, el) => parseFloat(el.getAttribute("data-tx") || "0"),
        y: (i, el) => parseFloat(el.getAttribute("data-ty") || "0"),
        scale: 0,
        opacity: 0,
        duration: 0.75,
        ease: "power3.out",
        stagger: 0.008,
      }, "-=0.55")

      // 3. Inside the circle: check icon pops & draws its stroke
      .to(".success-check-icon", {
        opacity: 1,
        scale: 1,
        duration: 0.45,
        ease: "appleElastic",
      }, "-=0.55")
      .to(".success-check-path", {
        strokeDashoffset: 0,
        duration: 0.45,
        ease: "power2.out",
      }, "-=0.45")

      // 4. Staggered reveal of title & confirmation
      .to(".success-el-title", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.5,
        ease: "appleFluid",
      }, "-=0.15")

      // 5. Staggered reveal of receipt detail card
      .to(".success-el-receipt", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.55,
        ease: "appleFluid",
      }, "-=0.3")

      // 5. Staggered reveal of Escrow protection badge
      .to(".success-el-escrow", {
        opacity: 1,
        y: 0,
        filter: "blur(0px)",
        duration: 0.5,
        ease: "appleFluid",
      }, "-=0.3")

      // Settle pause on Scene 5 (viewer absorbs the payment confirmation)
      .to({}, { duration: 1.8 })

    // =============================================================
    // ACT 13: SCENE 6 - TRANSITION TO DELIVERY DISPATCH VIEW
    // =============================================================
      // Scene 5 dissolves out smoothly with blur
      .to(".scene5-success-view", {
        opacity: 0,
        scale: 0.94,
        filter: "blur(18px)",
        duration: 0.65,
        ease: "appleFluid",
      })

      // Camera returns to 1.0 centered
      .to(".camera-stage", {
        scale: 1,
        x: 0,
        y: 0,
        duration: 0.6,
        ease: "appleCamera",
      }, "-=0.4")

      .set(".scene5-success-view", { display: "none" })
      .set(".scene6-shipping-view", { display: "flex", opacity: 1, pointerEvents: "auto" }, "-=0.2")

    // =============================================================
    // ACT 14: SCENE 6 - TRUCK ENTRANCE, WOBBLE & ACCENT COLOR SHIFT
    // =============================================================
      // 1. Truck enters center screen with crisp spring
      .to(".scene6-truck-wrapper", {
        opacity: 1,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.6,
        ease: "appleElastic",
      })
      .to(".scene6-truck-tag", {
        opacity: 1,
        x: 0,
        filter: "blur(0px)",
        duration: 0.95,
        ease: "appleFluid",
      }, "-=0.4")
      .to(".scene6-truck-tag", {
        x: -25,
        duration: 1.2,
        ease: "sine.inOut",
      }, "-=0.2")

      // 2. Mechanical wobble / suspension revving:
      .to(".scene6-truck-wrapper", {
        y: -7,
        rotation: 3,
        duration: 0.1,
        ease: "power1.inOut",
      })
      .to(".scene6-truck-wrapper", {
        y: 5,
        rotation: -3,
        duration: 0.1,
        ease: "power1.inOut",
      })

      // 3. Color transforms into vibrant green accent #BFDD25
      .to(".scene6-truck-icon", {
        color: "#BFDD25",
        duration: 0.35,
        ease: "power2.out",
      }, "-=0.15")

      .to(".scene6-truck-wrapper", {
        y: -5,
        rotation: 2,
        duration: 0.1,
        ease: "power1.inOut",
      })
      .to(".scene6-truck-wrapper", {
        y: 3,
        rotation: -1,
        duration: 0.1,
        ease: "power1.inOut",
      })
      .to(".scene6-truck-wrapper", {
        y: 0,
        rotation: 0,
        duration: 0.15,
        ease: "appleFluid",
      })

      // Settle beat before launch
      .to({}, { duration: 0.25 })

    // =============================================================
    // ACT 15: SCENE 6 - ANTICIPATION & LAUNCH DASH OFF-SCREEN
    // =============================================================
      // Anticipation: truck compresses back with rear torque
      .to(".scene6-truck-wrapper", {
        x: -45,
        rotation: -4,
        scaleX: 1.1,
        scaleY: 0.9,
        duration: 0.25,
        ease: "power2.in",
      })

      // Speed lines flash behind truck
      .to(".speed-line", {
        opacity: 1,
        scaleX: 1,
        duration: 0.1,
        stagger: 0.04,
      }, "-=0.08")

      // Rocket Launch across to the right side of the screen
      .to(".scene6-truck-wrapper", {
        x: 1400,
        rotation: 0,
        scaleX: 1.35,
        scaleY: 0.8,
        filter: "blur(2px)",
        duration: 0.55,
        ease: "power3.in",
      })

      // Speed lines dash & dissolve
      .to(".speed-line", {
        x: -120,
        opacity: 0,
        scaleX: 0.3,
        duration: 0.35,
        ease: "power2.out",
        stagger: 0.03,
      }, "-=0.45")

      // Swoosh text out to the left with blur and fade (matching Scene 1 motion)
      .to(".scene6-truck-tag", {
        opacity: 0,
        x: -160,
        filter: "blur(30px)",
        duration: 0.65,
        ease: "power3.in",
      }, "-=0.45")

      // Subtle camera jolt from the high-speed departure
      .to(".camera-stage", {
        x: -25,
        duration: 0.15,
        ease: "power2.out",
      }, "-=0.5")
      .to(".camera-stage", {
        x: 0,
        duration: 0.45,
        ease: "appleElastic",
      }, "-=0.35")

    // =============================================================
    // ACT 16: SCENE 7 - FLOATING BROWSER LANDING PAGE SHOWCASE
    // (Real Chu III Flagship Banner + Curated Audio Gear Row)
    // =============================================================
      // Scene 6 truck view dissolves smoothly with blur
      .to(".scene6-shipping-view", {
        opacity: 0,
        scale: 0.94,
        filter: "blur(14px)",
        duration: 0.55,
        ease: "appleFluid",
      }, "+=0.1")
      .set(".scene6-shipping-view", { display: "none" })
      .set(".scene7-landing-view", { display: "flex", opacity: 1, pointerEvents: "auto" }, "-=0.15")

      // 1. Floating Headline slides in from right with blur (matching Scene 1 motion)
      .to(".landing-headline", {
        opacity: 1,
        x: 0,
        filter: "blur(0px)",
        duration: 0.85,
        ease: "appleFluid",
      })
      .to(".landing-headline", {
        x: -25,
        duration: 2.6,
        ease: "sine.inOut",
      }, "-=0.2")

      // 2. Floating Browser Mockup surfaces with 3D perspective glide
      .to(".landing-browser-window", {
        opacity: 1,
        scale: 1,
        y: 0,
        rotateX: 0,
        filter: "blur(0px)",
        duration: 1.0,
        ease: "appleFluid",
      }, "-=2.8")

      // Brief settle to appreciate the flagship CHU III Hero banner
      .to({}, { duration: 1.0 })

      // 3. Buttery smooth auto-scroll inside the browser window
      // Revealing the authentic New Arrival and Curated sections
      .to(".landing-scroll-track", {
        y: -380,
        duration: 2.2,
        ease: "power2.inOut",
      })

      // Settle beat to appreciate the full marketplace catalog depth
      .to({}, { duration: 1.5 })

      // 4. Headline smoothly fades out to left
      .to(".landing-headline", {
        opacity: 0,
        x: -80,
        filter: "blur(20px)",
        duration: 0.5,
        ease: "power2.in",
      }, "-=0.4")

    // =============================================================
    // ACT 17: SCENE 8 - CAMERA ZOOM-IN & GRAND BRAND OUTRO
    // =============================================================
      // Camera zooms in dramatically into the browser navbar
      .to(".camera-stage", {
        scale: 1.25,
        y: 50,
        duration: 0.9,
        ease: "appleCamera",
      })

      // Browser window dissolves with high-end motion blur
      .to(".landing-browser-window", {
        opacity: 0,
        scale: 1.08,
        filter: "blur(20px)",
        duration: 0.75,
        ease: "appleFluid",
      }, "-=0.75")

      .set(".scene7-landing-view", { display: "none" })
      .set(".scene8-outro-view", { display: "flex", opacity: 1, pointerEvents: "auto" }, "-=0.2")

      // Camera returns to 1.0 center
      .to(".camera-stage", {
        scale: 1,
        y: 0,
        x: 0,
        duration: 0.65,
        ease: "appleCamera",
      }, "-=0.3")

      // Official Logo & Wordmark resolve cleanly in center on pure black
      .to(".scene8-outro-brand", {
        opacity: 1,
        scale: 1,
        filter: "blur(0px)",
        duration: 0.85,
        ease: "appleFluid",
      }, "-=0.2")

      // Final cinematic brand hold for high-res screen recording
      .to(".camera-stage", {
        scale: 1.03,
        duration: 3.2,
        ease: "sine.inOut",
      })
      .to({}, { duration: 0.8 });

    timelineRef.current = masterTl;
    setTotalDuration(Math.round(masterTl.duration()) || 46);
  }, []);

  useEffect(() => {
    buildTimeline();
    return () => {
      if (timelineRef.current) timelineRef.current.kill();
    };
  }, [buildTimeline]);

  // Audio Handler
  const startAudio = () => {
    if (audioRef.current && !isMuted) {
      audioRef.current.currentTime = 0;
      audioRef.current.play().catch(() => {});
    }
  };

  const stopAudio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
  };

  // Play / Pause Logic
  const handleTogglePlay = () => {
    if (!timelineRef.current) return;

    if (isPlaying) {
      timelineRef.current.pause();
      stopAudio();
      setIsPlaying(false);
    } else {
      timelineRef.current.play();
      if (audioRef.current && !isMuted) audioRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
  };

  // Restart Logic
  const handleRestart = () => {
    if (!timelineRef.current) return;
    setTypedText("");
    timelineRef.current.restart();
    startAudio();
    setIsPlaying(true);
  };

  // 3s Recording Countdown Mode
  const startRecordingFlow = () => {
    setIsRecordingMode(true);
    setShowControls(false);
    setCountdown(3);

    let count = 3;
    const interval = setInterval(() => {
      count -= 1;
      if (count > 0) {
        setCountdown(count);
      } else {
        clearInterval(interval);
        setCountdown(null);
        setTypedText("");
        if (timelineRef.current) {
          timelineRef.current.restart();
          startAudio();
          setIsPlaying(true);
        }
      }
    }, 1000);
  };

  // Stop & Save Video Recording (Option 2 - Browser Native)
  const stopAndSaveRecording = useCallback(() => {
    if (!isRecordingRef.current) return;
    isRecordingRef.current = false;
    setIsBrowserRecording(false);
    setShowControls(true);

    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((track) => track.stop());
      screenStreamRef.current = null;
    }

    setTimeout(() => {
      if (recordedChunksRef.current.length > 0) {
        const mimeType = mediaRecorderRef.current?.mimeType || "video/webm";
        const blob = new Blob(recordedChunksRef.current, { type: mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.style.display = "none";
        a.href = url;
        a.download = `TonalZone_Promo_60FPS.webm`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
          document.body.removeChild(a);
          URL.revokeObjectURL(url);
        }, 500);

        setRecordToast("Rekaman selesai! Video (.webm 60 FPS) berhasil diunduh.");
        setTimeout(() => setRecordToast(null), 6000);
      }
    }, 250);
  }, []);

  useEffect(() => {
    stopRecordingRef.current = stopAndSaveRecording;
  }, [stopAndSaveRecording]);

  // Start In-Browser Tab Recording (Option 2)
  const startBrowserRecording = async () => {
    try {
      recordedChunksRef.current = [];

      // Open tab capture dialog with 60 FPS request (Explicitly allow & prioritize current tab)
      const displayMediaOptions: any = {
        video: {
          frameRate: 60,
        },
        audio: true,
        preferCurrentTab: true,
        selfBrowserSurface: "include",
        surfaceSwitching: "include",
        systemAudio: "include",
      };
      const stream = await (navigator.mediaDevices as any).getDisplayMedia(displayMediaOptions);

      screenStreamRef.current = stream;

      // Handle user stopping share from browser floating toolbar
      stream.getVideoTracks()[0].onended = () => {
        stopAndSaveRecording();
      };

      const preferredMimes = [
        "video/webm;codecs=vp9,opus",
        "video/webm;codecs=vp8,opus",
        "video/webm",
        "video/mp4",
      ];
      const selectedMime = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || "";

      const recorder = new MediaRecorder(stream, {
        mimeType: selectedMime || undefined,
        videoBitsPerSecond: 12000000, // 12 Mbps crystal clear
      });

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          recordedChunksRef.current.push(event.data);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start(400);

      isRecordingRef.current = true;
      setIsBrowserRecording(true);
      setShowControls(false);

      // Start timeline immediately from second 0
      setTypedText("");
      if (timelineRef.current) {
        timelineRef.current.restart();
        startAudio();
        setIsPlaying(true);
      }
    } catch (err) {
      console.log("Record canceled or not allowed:", err);
      isRecordingRef.current = false;
      setIsBrowserRecording(false);
      setShowControls(true);
    }
  };

  // Keyboard Shortcuts
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) {
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === "f" || e.key === "F") {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      } else if (e.key === "r" || e.key === "R") {
        e.preventDefault();
        handleRestart();
      } else if (e.key === "Escape") {
        setShowControls(true);
        setIsRecordingMode(false);
        if (isRecordingRef.current) {
          stopAndSaveRecording();
        }
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isPlaying]);

  return (
    <div
      ref={containerRef}
      className="relative w-screen h-screen bg-[#000000] text-white font-sans overflow-hidden select-none"
    >
      {/* Background Audio */}
      <audio ref={audioRef} src="/audio/promo-beat.wav" preload="auto" />

      {/* ========================================================= */}
      {/* PURE MONOCHROME AMBIENT (Zero Glow, Subtle Lighting)       */}
      {/* ========================================================= */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <div
          className="absolute w-[800px] h-[500px] rounded-full -translate-x-1/2 -translate-y-1/2 blur-[160px]"
          style={{
            background:
              "radial-gradient(circle, rgba(255,255,255,0.035) 0%, rgba(255,255,255,0.005) 50%, rgba(0,0,0,0) 80%)",
            top: "50%",
            left: "50%",
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              "radial-gradient(ellipse 70% 65% at 50% 50%, transparent 0%, #000000 100%)",
          }}
        />
      </div>

      {/* ========================================================= */}
      {/* 3-SECOND COUNTDOWN OVERLAY FOR CLEAN RECORDING            */}
      {/* ========================================================= */}
      {countdown !== null && (
        <div className="absolute inset-0 z-50 flex flex-col items-center justify-center bg-black/95">
          <div className="text-zinc-500 font-mono text-sm tracking-widest uppercase mb-4">
            Recording Starts In
          </div>
          <div className="text-8xl md:text-9xl font-black text-white font-mono animate-pulse">
            {countdown}
          </div>
          <p className="text-xs text-zinc-500 mt-6 font-mono">
            Pastikan perekam layar (OBS / Game Bar) aktif. Semua kontrol disembunyikan.
          </p>
        </div>
      )}

      {/* ========================================================= */}
      {/* MAIN MOTION STAGE: CAMERA FOLLOW & ZOOM CONTAINER         */}
      {/* ========================================================= */}
      <main className="camera-stage relative w-full h-full flex flex-col items-center justify-center px-6 md:px-16 z-10 will-change-transform">
        {/* ACT 1: Scene 1 - Statement 1 */}
        <div className="motion-line-1 absolute inset-0 flex items-center justify-center text-center px-6 pointer-events-none">
          <h1 className="whitespace-nowrap text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-[-0.04em] text-white leading-none">
            Want to get your gear?
          </h1>
        </div>

        {/* ACT 1: Scene 1 - Statement 2 */}
        <div className="motion-line-2 absolute inset-0 flex items-center justify-center text-center px-6 pointer-events-none">
          <h1 className="whitespace-nowrap text-3xl sm:text-5xl md:text-6xl lg:text-7xl font-extrabold tracking-[-0.04em] text-white leading-none">
            Search here
          </h1>
        </div>

        {/* ACT 2 & 3: Search Bar on TOP, Grid on BOTTOM */}
        <div className="w-full max-w-4xl flex flex-col items-center justify-center gap-7 md:gap-9">
          {/* Search Bar (Zero Outline, Zero Glow, Pure Tonal Shape) */}
          <div className="search-bar-morph flex items-center gap-3.5 px-6 py-3.5 rounded-full bg-[#141414] shadow-2xl z-20">
            <Search className="w-4 h-4 text-zinc-400 shrink-0" />
            <div className="flex-1 flex items-center font-mono text-sm md:text-base text-white font-medium tracking-wide">
              <span>{typedText}</span>
              <span className="w-1.5 h-4 bg-white ml-1 inline-block animate-pulse" />
            </div>
            <span className="text-[10px] font-mono text-zinc-500 uppercase tracking-widest hidden sm:inline">
              SEARCH
            </span>
          </div>

          {/* 4-Column Product Grid */}
          <div className="product-grid-container w-full">
            <div className="grid grid-cols-4 gap-4 md:gap-5 w-full relative">
              {products.map((prod) => (
                <div
                  key={prod.id}
                  className={`product-grid-tile ${
                    prod.id === "waner-sg2" ? "tile-waner-target" : ""
                  } aspect-square rounded-2xl bg-[#0e0e0e] overflow-hidden flex items-center justify-center relative shadow-xl`}
                >
                  <img
                    src={prod.image}
                    alt={prod.name}
                    className="w-full h-full object-cover"
                    loading="eager"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SCENE 3: REAL PRODUCT DETAIL MORPH VIEW (2-COLUMN)        */}
        {/* ========================================================= */}
        <div className="scene3-detail-view absolute inset-0 items-center justify-center max-w-5xl mx-auto gap-10 lg:gap-14 px-6 z-20">
          {/* Left Column: Morphed Large Product Image */}
          <div className="scene3-detail-img flex-1 max-w-[460px] aspect-square rounded-2xl bg-[#0e0e0e] overflow-hidden shadow-2xl shrink-0">
            <img
              src="/images/official-waner-sg2.jpg"
              alt="TANGZU WAN'ER SG 2"
              className="w-full h-full object-cover"
            />
          </div>

          {/* Right Column: Exact Elements from Real Product Detail */}
          <div className="flex-1 flex flex-col justify-center max-w-[480px]">
            {/* 1. BEST SELLER Badge */}
            <div className="detail-el-badge self-start mb-3">
              <span className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-full bg-[#1c1c1e] text-[#8e8e93] font-sans font-semibold text-[11px] tracking-wider uppercase">
                BEST SELLER
              </span>
            </div>

            {/* 2. Product Title (H1) */}
            <h1 className="detail-el-title font-bold text-white text-3xl sm:text-4xl lg:text-[42px] leading-[1.1] tracking-tight uppercase mb-5">
              TANGZU WAN&apos;ER SG 2
            </h1>

            {/* 3. Variants Options */}
            <div className="detail-el-variants mb-4">
              <span className="block font-sans font-normal text-[12px] text-[#9d9d9d] mb-2.5">
                Variants Options
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {["3.5mm With Mic", "Type-C With Mic", "3.5mm Without Mic"].map((variant) => {
                  const isSelected = selectedVariant === variant;
                  return (
                    <button
                      key={variant}
                      type="button"
                      onClick={() => setSelectedVariant(variant)}
                      className={`h-[36px] px-5 rounded-full font-sans font-semibold text-[12px] transition-all flex items-center justify-center ${
                        isSelected
                          ? "bg-[#f0f0f0] text-[#131313] shadow"
                          : "bg-[#1c1c1e] text-[#8e8e93] hover:text-white"
                      }`}
                    >
                      {variant}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 4. Color Options */}
            <div className="detail-el-colors mb-6">
              <span className="block font-sans font-normal text-[12px] text-[#9d9d9d] mb-2.5">
                Color Options
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {["Black", "White"].map((color) => {
                  const isSelected = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(color)}
                      className={`h-[36px] px-6 rounded-full font-sans font-semibold text-[12px] transition-all flex items-center justify-center ${
                        isSelected
                          ? "bg-[#f0f0f0] text-[#131313] shadow"
                          : "bg-[#1c1c1e] text-[#8e8e93] hover:text-white"
                      }`}
                    >
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 5. Price & Strikethrough Price */}
            <div className="detail-el-price flex items-baseline gap-3 mb-6">
              <span className="font-heading font-extrabold text-3xl sm:text-4xl text-white tracking-tight leading-none">
                Rp 320.000
              </span>
              <span className="font-sans font-medium text-xs text-[#cfc4c5] line-through tracking-wider">
                Rp 368.000
              </span>
            </div>

            {/* 6. Store Bar (TANGZU OFFICIAL + Chat Toko) */}
            <div className="detail-el-store flex items-center gap-3 mb-6">
              <div className="flex-1 bg-[#161616] rounded-xl px-5 py-3.5 flex items-center justify-between text-left">
                <span className="font-bold text-[11px] text-white tracking-[0.25em] uppercase truncate">
                  TANGZU OFFICIAL
                </span>
                <span className="font-bold text-[10px] text-zinc-400 tracking-wider shrink-0">
                  Stock : 84
                </span>
              </div>

              <div className="h-[46px] px-4 rounded-xl bg-[#161616] text-zinc-300 text-xs font-semibold flex items-center gap-2 shrink-0">
                <MessageSquare className="w-3.5 h-3.5" />
                <span className="text-[11px] uppercase tracking-wider">CHAT TOKO</span>
              </div>
            </div>

            {/* 7. Action Buttons (Buy Now + add to cart) */}
            <div className="detail-el-buttons flex items-stretch gap-3">
              <button
                type="button"
                className="btn-buy-now-target flex-1 h-[54px] rounded-xl bg-[#BFDD25] text-black font-extrabold text-sm sm:text-base transition-transform active:scale-[0.98] flex items-center justify-center cursor-pointer shadow-lg"
              >
                Buy Now
              </button>

              <button
                type="button"
                className="flex-1 h-[54px] rounded-xl bg-[#161616] text-[#f0f0f0] font-bold text-sm sm:text-base transition-colors hover:bg-[#202020] flex items-center justify-center cursor-pointer"
              >
                add to cart
              </button>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SCENE 4: REAL CHECKOUT VIEW (Selected Iconic Elements)    */}
        {/* Extracted directly from actual checkout page code!        */}
        {/* Golden Rule: Zero Outlines, Pure Dark Tone, Crisp Fonts  */}
        {/* ========================================================= */}
        <div className="scene4-checkout-view absolute inset-0 flex flex-col items-center justify-center max-w-5xl mx-auto px-6 z-20">
          {/* Checkout Header / Breadcrumb */}
          <div className="checkout-el-header w-full flex items-center justify-between pb-6 mb-2">
            <div>
              <span className="text-[10px] font-mono tracking-[0.3em] text-[#8E8E93] uppercase block font-semibold mb-1">
                INSTANT CHECKOUT
              </span>
              <h2 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight uppercase">
                Konfirmasi Pesanan
              </h2>
            </div>
            <div className="flex items-center gap-2 bg-[#161616] px-3.5 py-1.5 rounded-full text-xs text-zinc-400 font-mono">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Escrow Protected</span>
            </div>
          </div>

          {/* 2-Column Checkout Layout */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-6 w-full items-start">
            {/* Left Column: Alamat Pengiriman & Kurir Card */}
            <div className="checkout-el-address md:col-span-7 flex flex-col gap-4">
              {/* Shipping Destination Card */}
              <div className="rounded-2xl bg-[#0A0A0A] p-5 sm:p-6 space-y-4 shadow-xl">
                <div className="flex items-center gap-2 text-white">
                  <MapPin className="w-4 h-4 text-zinc-400" />
                  <h3 className="text-xs font-semibold uppercase tracking-wider font-mono">
                    Alamat Pengiriman
                  </h3>
                </div>

                <div className="p-4 rounded-xl bg-[#141414] space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-sm text-white">
                      Valenandra Satya
                    </span>
                    <span className="text-[10px] font-mono text-zinc-400 bg-white/5 px-2 py-0.5 rounded">
                      UTAMA
                    </span>
                  </div>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Jl. Senopati Raya No. 45, RT 02/RW 04, Kebayoran Baru, Jakarta Selatan, 12190
                  </p>
                  <p className="text-[11px] font-mono text-zinc-500 pt-1">
                    +62 812-3456-7890
                  </p>
                </div>

                {/* Selected Courier */}
                <div className="pt-1">
                  <span className="block text-[11px] font-mono uppercase tracking-wider text-[#A1A1AA] font-semibold mb-2 flex items-center gap-1.5">
                    <Truck className="w-3.5 h-3.5 text-zinc-400" />
                    <span>Layanan Pengiriman Terpilih</span>
                  </span>
                  <div className="p-3.5 rounded-xl bg-[#141414] flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-white">J&amp;T Cargo Express</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded bg-white/10 text-white font-mono uppercase">
                          REGULER
                        </span>
                      </div>
                      <span className="text-[11px] text-[#71717A] mt-0.5 block">
                        Estimasi tiba 1 - 2 hari kerja
                      </span>
                    </div>
                    <span className="text-xs font-mono font-bold text-white">
                      Rp 18.000
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Order Summary, Escrow Guarantee, & Buy Action */}
            <div className="md:col-span-5 flex flex-col gap-4">
              {/* Order Summary Card */}
              <div className="checkout-el-summary rounded-2xl bg-[#0A0A0A] p-5 sm:p-6 space-y-4 shadow-xl">
                <h3 className="text-xs font-semibold text-white uppercase tracking-wider font-mono">
                  Ringkasan Belanja
                </h3>

                {/* Single Item Thumbnail & Info */}
                <div className="flex items-center gap-3.5 pb-4 border-b border-white/5">
                  <div className="w-14 h-14 rounded-xl bg-[#141414] overflow-hidden shrink-0">
                    <img
                      src="/images/official-waner-sg2.jpg"
                      alt="Tangzu Wan'er SG 2"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h4 className="text-xs font-bold text-white truncate">
                      TANGZU WAN&apos;ER SG 2
                    </h4>
                    <p className="text-[10px] text-[#71717A] font-mono mt-0.5 truncate">
                      3.5mm With Mic • Black • 1x
                    </p>
                    <span className="text-xs font-mono font-bold text-white mt-1 block">
                      Rp 320.000
                    </span>
                  </div>
                </div>

                {/* Breakdown Costs */}
                <div className="space-y-2 text-xs">
                  <div className="flex justify-between text-[#8E8E93]">
                    <span>Subtotal Produk</span>
                    <span className="font-mono text-white">Rp 320.000</span>
                  </div>
                  <div className="flex justify-between text-[#8E8E93]">
                    <span>Ongkos Kirim</span>
                    <span className="font-mono text-white">Rp 18.000</span>
                  </div>
                  <div className="flex justify-between text-[#8E8E93]">
                    <span>Biaya Penanganan Escrow (1.5%)</span>
                    <span className="font-mono text-white">Rp 4.800</span>
                  </div>
                  <div className="h-px bg-white/5 my-2" />
                  <div className="flex justify-between items-center text-sm pt-1">
                    <span className="font-semibold text-white">Total Tagihan</span>
                    <span className="text-lg font-mono font-bold text-white">
                      Rp 342.800
                    </span>
                  </div>
                </div>
              </div>

              {/* Escrow Guarantee Box (from actual checkout) */}
              <div className="checkout-el-escrow p-4 rounded-xl bg-[#121212] flex items-start gap-3 text-xs text-[#A1A1AA] shadow-lg">
                <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                <p className="leading-relaxed text-[11px]">
                  <strong className="text-white font-medium">Garansi Rekber Escrow (48 Jam):</strong> Dana Anda ditahan aman. Toko penjual baru dapat mencairkan dana setelah Anda konfirmasi terima barang atau masa uji coba suara 48 jam selesai.
                </p>
              </div>

              {/* Final "Buat Pesanan" Action Button (from actual checkout) */}
              <div className="checkout-el-button">
                <button
                  type="button"
                  className="btn-order-target w-full py-4 rounded-full bg-white hover:bg-[#E4E4E7] text-black text-xs font-bold uppercase tracking-wider transition-all flex items-center justify-center gap-2 shadow-xl cursor-pointer"
                >
                  <span>Buat Pesanan</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SCENE 5: PAYMENT SUCCESS VIEW (Apple Minimalist / Noir)    */}
        {/* ========================================================= */}
        <div className="scene5-success-view absolute inset-0 flex items-center justify-center p-8 z-10 pointer-events-none">
          <div className="w-full max-w-md mx-auto flex flex-col items-center text-center">
            {/* 1. GoPay-Style Animated Success Badge + Particle Burst */}
            <div className="relative mb-6 flex items-center justify-center">
              {/* Radiating Particle Burst (Zero glow, pure geometric micro-shapes) */}
              <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                {SUCCESS_PARTICLES.map((p) => {
                  const rad = (p.angle * Math.PI) / 180;
                  const tx = Math.round(Math.cos(rad) * p.dist);
                  const ty = Math.round(Math.sin(rad) * p.dist);
                  const isPill = p.shape === "pill";
                  return (
                    <span
                      key={p.id}
                      className="success-particle absolute pointer-events-none"
                      data-tx={tx}
                      data-ty={ty}
                      data-rot={p.rot || 0}
                      style={{
                        width: isPill ? `${p.size * 1.8}px` : `${p.size}px`,
                        height: `${p.size}px`,
                        borderRadius: "9999px",
                        backgroundColor: p.color,
                        transform: `translate(0px, 0px) rotate(${p.rot || 0}deg) scale(0)`,
                      }}
                    />
                  );
                })}
              </div>

              {/* Main Circular Badge (Solid #BFDD25, No border, No outline, Tactile Shadow) */}
              <div className="success-el-badge relative w-20 h-20 rounded-full bg-[#BFDD25] flex items-center justify-center shadow-2xl">
                {/* SVG Checkmark with independent pop/draw animation */}
                <svg
                  width="38"
                  height="38"
                  viewBox="0 0 38 38"
                  fill="none"
                  className="success-check-icon overflow-visible"
                >
                  <path
                    className="success-check-path"
                    d="M10 19.5L16.5 26L28 12.5"
                    stroke="#000000"
                    strokeWidth="3.8"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>
            </div>

            {/* 2. Title & Status */}
            <div className="success-el-title flex flex-col items-center">
              <span className="text-[10px] font-mono tracking-widest text-zinc-500 uppercase mb-2 block font-semibold">
                PAYMENT COMPLETED // INSTANT VERIFICATION
              </span>
              <h2 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
                Pembayaran Berhasil
              </h2>
              <p className="text-xs text-zinc-400 mt-2 max-w-xs leading-relaxed">
                Pesanan Anda telah dikonfirmasi dan langsung diteruskan ke toko penjual.
              </p>
            </div>

            {/* 3. Sleek Receipt Breakdown Card (Zero outline, tonal bg-[#0A0A0A]) */}
            <div className="success-el-receipt w-full mt-6 p-5 rounded-2xl bg-[#0A0A0A] flex flex-col gap-4 text-left shadow-xl">
              <div className="flex items-center justify-between pb-3">
                {/* Product info snippet */}
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-xl bg-[#141414] overflow-hidden shrink-0">
                    <img
                      src="/images/official-waner-sg2.jpg"
                      alt="Wan'er SG 2"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div>
                    <h4 className="text-xs font-bold text-white tracking-tight">
                      TANGZU WAN'ER SG 2
                    </h4>
                    <p className="text-[11px] text-zinc-400 mt-0.5 font-mono">
                      {selectedVariant} • {selectedColor}
                    </p>
                  </div>
                </div>
                <span className="text-xs font-mono font-medium text-zinc-400">
                  x1
                </span>
              </div>

              {/* Transaction Meta */}
              <div className="pt-2 flex flex-col gap-2 text-xs">
                <div className="flex justify-between items-center text-zinc-400">
                  <span className="text-[11px]">No. Pesanan</span>
                  <span className="font-mono text-zinc-200">#TZ-89211</span>
                </div>
                <div className="flex justify-between items-center text-zinc-400">
                  <span className="text-[11px]">Metode Pembayaran</span>
                  <span className="text-zinc-200 font-medium">QRIS Instant</span>
                </div>
                <div className="flex justify-between items-center pt-2">
                  <span className="text-xs font-semibold text-white">Total Pembayaran</span>
                  <span className="text-sm font-mono font-bold text-white">
                    Rp 342.800
                  </span>
                </div>
              </div>
            </div>

            {/* 4. Escrow Protection Assurance Pill */}
            <div className="success-el-escrow mt-4 px-4 py-2.5 rounded-full bg-[#121212] flex items-center gap-2.5 shadow-md">
              <ShieldCheck className="w-4 h-4 text-[#BFDD25] shrink-0" />
              <span className="text-[11px] font-mono text-zinc-300">
                Escrow 48 Jam Aktif • Dana Dijamin 100% Aman
              </span>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SCENE 6: SHIPPING DISPATCH & GRAND OUTRO VIEW             */}
        {/* ========================================================= */}
        <div className="scene6-shipping-view absolute inset-0 flex flex-col items-center justify-center p-8 z-10 pointer-events-none overflow-hidden">
          {/* Approaching Motion Headline (Matching Scene 1 style) */}
          <div className="scene6-truck-tag whitespace-nowrap text-center mb-10 pointer-events-none">
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-[-0.04em] text-white leading-none">
              Your gear is on the way.
            </h2>
          </div>

          {/* Truck Stage & Speed Streaks */}
          <div className="relative flex items-center justify-center">
            {/* Speed lines / wind streaks behind the truck */}
            <div className="absolute right-full mr-5 flex flex-col gap-3 pointer-events-none">
              <span className="speed-line w-20 h-1 rounded-full bg-[#BFDD25] origin-right block" />
              <span className="speed-line w-32 h-1 rounded-full bg-white origin-right block" />
              <span className="speed-line w-16 h-1 rounded-full bg-[#BFDD25] origin-right block" />
            </div>

            {/* Animated Truck Wrapper */}
            <div className="scene6-truck-wrapper flex items-center justify-center">
              <Truck
                className="scene6-truck-icon w-32 h-32 text-white"
                strokeWidth={1.5}
              />
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SCENE 7: LANDING PAGE SHOWCASE (Option 1: Perspective)     */}
        {/* ========================================================= */}
        <div className="scene7-landing-view absolute inset-0 flex flex-col items-center justify-center p-4 sm:p-8 z-10 pointer-events-none overflow-hidden">
          {/* Floating Approaching Headline (Pure minimal, no arbitrary tags) */}
          <div className="landing-headline text-center mb-5 pointer-events-none">
            <h2 className="text-3xl sm:text-5xl md:text-6xl font-extrabold tracking-[-0.04em] text-white leading-none">
              Curated Sound. Protected Escrow.
            </h2>
          </div>

          {/* Floating Browser Mockup Window (Mirroring authentic tonalzone.id desktop experience) */}
          <div
            className="landing-browser-window w-full max-w-[1020px] h-[520px] sm:h-[580px] rounded-2xl bg-[#030303] shadow-[0_35px_120px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden pointer-events-none"
            style={{ perspective: "1000px" }}
          >
            {/* Minimalist Browser Chrome Bar */}
            <div className="h-10 bg-[#0e0e0e] px-4 flex items-center justify-between shrink-0 select-none">
              {/* Traffic light dots */}
              <div className="flex items-center gap-2">
                <span className="w-2.5 h-2.5 rounded-full bg-[#262626]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#262626]" />
                <span className="w-2.5 h-2.5 rounded-full bg-[#262626]" />
              </div>

              {/* Minimal URL pill */}
              <div className="px-5 py-1 rounded-full bg-[#161616] flex items-center justify-center shadow-inner">
                <span className="text-[11px] font-mono text-zinc-300 font-medium tracking-wide">
                  tonalzone.id
                </span>
              </div>

              {/* Minimal right indicator */}
              <div className="w-12 flex justify-end">
                <span className="text-[10px] font-mono text-zinc-600">SECURE</span>
              </div>
            </div>

            {/* Inner Scroll Body: 100% Authentic Landing Page Replica */}
            <div className="relative flex-1 bg-[#030303] overflow-hidden">
              <div className="landing-scroll-track absolute inset-x-0 top-0 flex flex-col">
                
                {/* 1. EXACT REAL NAVBAR (Mirroring src/components/Navbar.tsx) */}
                <header className="h-16 px-6 sm:px-10 bg-[#030303]/90 backdrop-blur-md flex items-center justify-between sticky top-0 z-20">
                  {/* Brand */}
                  <div className="flex items-center gap-3">
                    <img
                      src="/logo.svg"
                      alt="Tonalzone Logo"
                      className="w-7 h-7 object-contain"
                    />
                    <span className="font-heading text-lg font-bold tracking-tight text-white">
                      Tonalzone
                    </span>
                  </div>

                  {/* Center Navigation Capsule */}
                  <nav className="hidden md:flex items-center gap-7 h-full">
                    <span className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-white border-b-2 border-white pb-0.5">
                      HOME
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-[#cccccc]">
                      COLLECTION
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-[#cccccc]">
                      COMMUNITY
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-[#cccccc]">
                      CUSTOM TONE
                    </span>
                    <span className="text-[10px] uppercase tracking-[0.2em] font-extrabold text-[#cccccc]">
                      COLLABORATION
                    </span>
                  </nav>

                  {/* Right Actions */}
                  <div className="flex items-center gap-4">
                    <div className="p-1.5 text-white">
                      <Search className="w-4 h-4" />
                    </div>
                    <div className="relative p-1.5 text-white flex items-center justify-center">
                      <svg width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5V6a3.75 3.75 0 10-7.5 0v4.5m11.356-1.993l1.263 12c.07.665-.45 1.243-1.119 1.243H4.25a1.125 1.125 0 01-1.12-1.243l1.264-12A1.125 1.125 0 015.513 7.5h12.974c.576 0 1.059.435 1.119 1.007z" />
                      </svg>
                      <span className="absolute -top-1 -right-1 bg-white text-black text-[9px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                        1
                      </span>
                    </div>
                    <div className="w-7 h-7 rounded-full bg-[#1c1c1e] text-white flex items-center justify-center font-bold text-xs">
                      V
                    </div>
                  </div>
                </header>

                {/* 2. EXACT REAL HERO SECTION (Mirroring src/components/landing/FigmaHero.tsx) */}
                <section className="relative w-full h-[380px] sm:h-[420px] bg-[#030303] overflow-hidden flex flex-col justify-end p-6 sm:p-10 select-none">
                  {/* Background Studio Banner */}
                  <img
                    src="/images/Headphone-Zone-Moondrop-Chu-III-Homepage-Desktop-Banner-02.webp"
                    alt="CHU III"
                    className="absolute inset-0 w-full h-full object-cover object-[72%_center] sm:object-center contrast-[1.04] brightness-[1.02]"
                  />
                  {/* Figma Gradient Overlays */}
                  <div className="absolute inset-0 bg-gradient-to-t from-[#030303] via-[#030303]/40 to-transparent pointer-events-none" />
                  <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-transparent 65% to-[#030303]/40 pointer-events-none" />

                  {/* Hero Bottom Layout: Description + Title on Left, Action on Right */}
                  <div className="relative z-10 w-full flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                    <div className="flex flex-col items-start gap-3 sm:gap-5">
                      <p className="font-sans text-[11px] sm:text-[12px] leading-relaxed text-white/80 max-w-[340px] line-clamp-2">
                        Engineered with a high-performance 10mm dynamic driver featuring an Aluminum-Magnesium alloy dome composite diaphragm and brass CNC acoustic nozzle.
                      </p>
                      <h1 className="font-heading font-bold text-5xl sm:text-7xl lg:text-[84px] leading-none tracking-tight text-white uppercase">
                        CHU III
                      </h1>
                    </div>

                    {/* Exact Figma Action Button */}
                    <div className="relative flex items-center h-[46px] w-[210px] shrink-0">
                      <div className="w-full h-full bg-white rounded-full flex items-center justify-center shadow-lg">
                        <span className="font-sans font-bold text-[12px] tracking-[2.4px] text-black uppercase">
                          SHOP NOW
                        </span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 3. EXACT REAL NEW ARRIVAL SECTION (Mirroring src/components/landing/FigmaNewArrival.tsx) */}
                <section className="w-full bg-[#030303] px-6 sm:px-10 py-10 flex flex-col gap-6">
                  {/* Top Header Row */}
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <h2 className="font-sans font-medium text-3xl sm:text-4xl text-[#e5e2e1] tracking-[-2px] leading-none uppercase">
                      NEW ARRIVAL
                    </h2>

                    {/* Category Tabs */}
                    <div className="flex items-center gap-5">
                      <span className="font-sans font-medium text-[11px] leading-[14px] tracking-[2px] uppercase py-1 text-white border-b-2 border-white">
                        EAR PHONES
                      </span>
                      <span className="font-sans font-medium text-[11px] leading-[14px] tracking-[2px] uppercase py-1 text-[#888888]">
                        TWS
                      </span>
                      <span className="font-sans font-medium text-[11px] leading-[14px] tracking-[2px] uppercase py-1 text-[#888888]">
                        CABLE
                      </span>
                      <span className="font-sans font-medium text-[11px] leading-[14px] tracking-[2px] uppercase py-1 text-[#888888]">
                        HEADPHONES
                      </span>
                    </div>
                  </div>

                  {/* 3 Real Product Cards from Actual Catalog */}
                  <div className="grid grid-cols-3 gap-5">
                    {/* Card 1: Tangzu Wan'er SG 2 */}
                    <div className="w-full flex flex-col group">
                      <div className="relative w-full aspect-[4/5] overflow-hidden bg-[#050505] rounded-xl">
                        <img
                          src="/images/official-waner-sg2.jpg"
                          alt="TANGZU WAN'ER SG 2"
                          className="w-full h-full object-cover object-center"
                        />
                        <div className="absolute top-3 left-3 bg-[#2e2e2e] px-2.5 py-1 text-[9px] font-sans font-bold text-white rounded-full uppercase tracking-wider">
                          BEST SELLER
                        </div>
                      </div>
                      <div className="pt-3 flex flex-col items-start">
                        <h4 className="font-sans font-medium text-sm sm:text-base text-[#e5e2e1] truncate w-full">
                          TANGZU WAN&apos;ER SG 2
                        </h4>
                        <p className="font-sans font-normal text-xs tracking-[1.5px] text-[#c4c7c8] mt-0.5">
                          Rp 299.000
                        </p>
                      </div>
                    </div>

                    {/* Card 2: Moondrop CHU II */}
                    <div className="w-full flex flex-col group">
                      <div className="relative w-full aspect-[4/5] overflow-hidden bg-[#050505] rounded-xl">
                        <img
                          src="/images/Headphone-Zone-Moondrop-Chu-II-01.jpg"
                          alt="MOONDROP CHU II"
                          className="w-full h-full object-cover object-center"
                        />
                        <div className="absolute top-3 left-3 bg-[#2e2e2e] px-2.5 py-1 text-[9px] font-sans font-bold text-white rounded-full uppercase tracking-wider">
                          NEW
                        </div>
                      </div>
                      <div className="pt-3 flex flex-col items-start">
                        <h4 className="font-sans font-medium text-sm sm:text-base text-[#e5e2e1] truncate w-full">
                          MOONDROP CHU II
                        </h4>
                        <p className="font-sans font-normal text-xs tracking-[1.5px] text-[#c4c7c8] mt-0.5">
                          Rp 319.000
                        </p>
                      </div>
                    </div>

                    {/* Card 3: Kiwi Ears Cadenza */}
                    <div className="w-full flex flex-col group">
                      <div className="relative w-full aspect-[4/5] overflow-hidden bg-[#050505] rounded-xl">
                        <img
                          src="/images/cadenza-raw.jpg"
                          alt="KIWI EARS CADENZA"
                          className="w-full h-full object-cover object-center"
                        />
                        <div className="absolute top-3 left-3 bg-[#2e2e2e] px-2.5 py-1 text-[9px] font-sans font-bold text-white rounded-full uppercase tracking-wider">
                          POPULAR
                        </div>
                      </div>
                      <div className="pt-3 flex flex-col items-start">
                        <h4 className="font-sans font-medium text-sm sm:text-base text-[#e5e2e1] truncate w-full">
                          KIWI EARS CADENZA
                        </h4>
                        <p className="font-sans font-normal text-xs tracking-[1.5px] text-[#c4c7c8] mt-0.5">
                          Rp 499.000
                        </p>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 4. EXACT REAL BEST SELLERS TEASER (Mirroring src/components/landing/FigmaBestSellers.tsx) */}
                <section className="w-full bg-[#030303] px-6 sm:px-10 pb-12 flex flex-col gap-4">
                  <h3 className="font-sans font-medium text-2xl sm:text-3xl text-[#e5e2e1] tracking-[-1.5px] uppercase">
                    BEST SELLERS
                  </h3>
                  <div className="w-full h-40 rounded-xl bg-[#0e0e0e] overflow-hidden relative flex items-center px-8">
                    <img
                      src="/images/tangzu-waner-redlion-official.webp"
                      alt="Best Sellers"
                      className="absolute inset-0 w-full h-full object-cover opacity-40"
                    />
                    <div className="relative z-10">
                      <span className="text-[10px] font-mono text-zinc-400 uppercase tracking-widest block mb-1">
                        EDITORIAL SHOWCASE
                      </span>
                      <h4 className="text-xl font-bold text-white uppercase">
                        TANGZU Red Lion Special Edition
                      </h4>
                    </div>
                  </div>
                </section>

              </div>
            </div>
          </div>
        </div>

        {/* ========================================================= */}
        {/* SCENE 8: GRAND OUTRO BRAND LOCKUP (Pure Noir)             */}
        {/* ========================================================= */}
        <div className="scene8-outro-view absolute inset-0 flex flex-col items-center justify-center p-8 z-10 pointer-events-none">
          <div className="scene8-outro-brand flex flex-col items-center justify-center text-center">
            <div className="relative w-20 h-20 sm:w-28 sm:h-28 flex items-center justify-center mb-6">
              <img
                src="/logo.svg"
                alt="Tonalzone Logo"
                className="w-full h-full object-contain"
              />
            </div>
            <h1 className="text-4xl sm:text-6xl md:text-7xl font-black tracking-[-0.03em] text-white uppercase font-sans">
              TONALZONE
            </h1>
            <span className="text-xs font-mono tracking-[0.25em] text-zinc-500 uppercase mt-3">
              tonalzone.id
            </span>
          </div>
        </div>

        {/* VIRTUAL FLUID CURSOR (Shared across scenes) */}
        <div className="scene-cursor absolute z-30 pointer-events-none -translate-x-1/2 -translate-y-1/2">
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            className="filter drop-shadow-[0_4px_12px_rgba(0,0,0,0.9)]"
          >
            <path
              d="M3 3l7.5 18 3-7.5 7.5-3L3 3z"
              fill="#FFFFFF"
              stroke="#000000"
              strokeWidth="1.5"
              strokeLinejoin="round"
            />
          </svg>
        </div>
      </main>

      {/* ========================================================= */}
      {/* FLOATING RECORDING STUDIO CONTROL BAR                     */}
      {/* ========================================================= */}
      {showControls && (
        <>
          {/* Top Bar */}
          <header className="absolute top-6 left-8 right-8 z-40 flex items-center justify-between pointer-events-auto">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-white flex items-center justify-center text-black font-black text-sm">
                T
              </div>
              <div>
                <span className="text-xs font-mono tracking-widest text-white uppercase block font-semibold">
                  SCENE 1 - 7 • COMPLETE PROMO SHOWCASE
                </span>
                <span className="text-[11px] text-zinc-500 font-mono">
                  Search &rarr; Grid &rarr; Detail &rarr; Checkout &rarr; Payment &rarr; Delivery &rarr; Landing Page
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={startBrowserRecording}
                className="px-4 py-2 rounded-xl bg-[#BFDD25] hover:bg-[#aecd1e] text-black font-extrabold text-xs flex items-center gap-2 transition-all shadow-lg cursor-pointer"
                title="Merekam otomatis 60 FPS langsung di browser & unduh video saat selesai"
              >
                <Download className="w-3.5 h-3.5 text-black" />
                <span>Auto Record & Export</span>
              </button>

              <button
                onClick={startRecordingFlow}
                className="px-3.5 py-2 rounded-xl bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs flex items-center gap-2 transition-all cursor-pointer"
                title="Countdown 3 detik untuk merekam layar secara manual (Win+Alt+R / OBS)"
              >
                <Video className="w-3.5 h-3.5" />
                <span>Clean Screen (3s)</span>
              </button>
            </div>
          </header>

          {/* Bottom Floating Scrubber */}
          <footer className="absolute bottom-6 left-1/2 -translate-x-1/2 z-40 w-11/12 max-w-2xl bg-[#111111]/90 backdrop-blur-2xl rounded-2xl px-5 py-3 flex flex-col gap-2 shadow-2xl">
            {/* Progress Bar */}
            <div className="flex items-center gap-3">
              <span className="text-[11px] font-mono text-zinc-400 w-10">
                {Math.floor((progress / 100) * totalDuration)}s
              </span>
              <div className="flex-1 h-1 bg-zinc-800 rounded-full overflow-hidden">
                <div
                  className="h-full bg-white transition-all duration-75"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <span className="text-[11px] font-mono text-zinc-400 w-10 text-right">
                {totalDuration}s
              </span>
            </div>

            {/* Controls */}
            <div className="flex items-center justify-between pt-1">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleTogglePlay}
                  className="px-4 py-2 rounded-xl bg-white text-black font-extrabold text-xs flex items-center gap-2 hover:bg-zinc-200 transition-all"
                >
                  {isPlaying ? (
                    <Pause className="w-3.5 h-3.5" />
                  ) : (
                    <Play className="w-3.5 h-3.5 fill-black" />
                  )}
                  <span>{isPlaying ? "Pause" : "Play Full Flow (1-7)"}</span>
                </button>

                <button
                  onClick={handleRestart}
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-colors"
                  title="Restart (R)"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>

                <button
                  onClick={() => setIsMuted(!isMuted)}
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-colors"
                  title="Toggle Audio"
                >
                  {isMuted ? (
                    <VolumeX className="w-3.5 h-3.5 text-red-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-zinc-300" />
                  )}
                </button>
              </div>

              <div className="flex items-center gap-2 text-zinc-500 font-mono text-[11px]">
                <span className="hidden sm:inline">[Space: Play/Pause]</span>
                <span className="hidden sm:inline">[F: Fullscreen]</span>
                <button
                  onClick={() => {
                    if (!document.fullscreenElement) {
                      document.documentElement.requestFullscreen().catch(() => {});
                    } else {
                      document.exitFullscreen().catch(() => {});
                    }
                  }}
                  className="p-2 rounded-xl bg-zinc-900 hover:bg-zinc-800 text-zinc-300 transition-colors"
                  title="Fullscreen (F)"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </footer>
        </>
      )}


      {/* Toast Notification when video download begins */}
      {recordToast && (
        <div className="absolute top-6 left-1/2 -translate-x-1/2 z-50 bg-[#121212]/95 backdrop-blur-md text-white px-5 py-2.5 rounded-full text-xs font-mono flex items-center gap-2.5 shadow-2xl">
          <Check className="w-4 h-4 text-[#BFDD25]" />
          <span>{recordToast}</span>
        </div>
      )}

      {/* Floating Reveal Button when in Clean / Record Mode */}
      {!showControls && !isBrowserRecording && (
        <button
          onClick={() => setShowControls(true)}
          className="absolute bottom-4 right-4 z-50 p-2.5 rounded-full bg-black/60 hover:bg-black/90 text-zinc-400 hover:text-white backdrop-blur-md transition-all text-xs flex items-center gap-2"
          title="Tampilkan Kontrol (ESC)"
        >
          <Settings2 className="w-3.5 h-3.5 text-white" />
          <span className="text-[11px] font-mono">Exit Clean Mode</span>
        </button>
      )}
    </div>
  );
}
