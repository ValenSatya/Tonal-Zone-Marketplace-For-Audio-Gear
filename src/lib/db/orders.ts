import { supabase } from "../supabase";
import { generateCheckpointId, generateOrderId, generateOrderItemId } from "../id-generator";
import type { DbOrder, DbTrackingCheckpoint, TrackingStatusCode } from "./types";
import {
  formatCheckpointTime,
  globalOrdersCache,
  globalReturnsCache,
  loadPersistentOrdersMeta,
  savePersistentOrdersMeta,
} from "./helpers";
import { userRepo } from "./users";
import { productRepo } from "./products";
import { notificationRepo } from "./notifications";

export const orderRepo = {
  async getAll(): Promise<DbOrder[]> {
    const metaStore = loadPersistentOrdersMeta();
    try {
      const { data: dbOrders, error } = await supabase
        .from("Order")
        .select("*, user:User(*), items:OrderItem(*, product:Product(*, store:Store(*)))")
        .order("createdAt", { ascending: false });

      if (!error && Array.isArray(dbOrders)) {
        for (const dbOrder of dbOrders) {
          const cached = globalOrdersCache.get(dbOrder.id);
          const meta = metaStore[dbOrder.id] || {};
          const firstItem = dbOrder.items?.[0];
          const resolvedStoreId =
            meta.storeId ||
            cached?.storeId ||
            firstItem?.product?.storeId ||
            (firstItem?.product?.name?.toUpperCase().includes("MOONDROP")
              ? "store-moondrop-official"
              : "store-moondrop-official");
          const resolvedStoreName =
            meta.storeName ||
            cached?.storeName ||
            firstItem?.product?.store?.storeName ||
            (resolvedStoreId === "store-moondrop-official"
              ? "MOONDROP Official Flagship Store"
              : "TonalZone Partner Merchant");

          // Determine escrowStatus with Single Source of Truth
          const dbStatus = (dbOrder.status || "").toUpperCase();
          let resolvedEscrowStatus: DbOrder["escrowStatus"] = "HELD_IN_ESCROW";

          if (
            meta.escrowStatus === "FUNDS_RELEASED_TO_SELLER" ||
            cached?.escrowStatus === "FUNDS_RELEASED_TO_SELLER" ||
            (meta.hasReviewed && (meta.escrowStatus === "DELIVERED" || dbStatus === "DELIVERED"))
          ) {
            resolvedEscrowStatus = "FUNDS_RELEASED_TO_SELLER";
          } else if (dbStatus === "DELIVERED" || meta.escrowStatus === "DELIVERED" || cached?.escrowStatus === "DELIVERED") {
            resolvedEscrowStatus = "DELIVERED";
          } else if (dbStatus === "SHIPPED" || dbStatus === "IN_TRANSIT" || meta.escrowStatus === "IN_TRANSIT" || cached?.escrowStatus === "IN_TRANSIT") {
            resolvedEscrowStatus = "IN_TRANSIT";
          } else if (dbStatus === "PAID") {
            resolvedEscrowStatus = "HELD_IN_ESCROW";
          } else if (dbStatus === "PENDING") {
            resolvedEscrowStatus = "PAYMENT_PENDING";
          } else {
            resolvedEscrowStatus = meta.escrowStatus || cached?.escrowStatus || "HELD_IN_ESCROW";
          }

          // DUAL-ASSURANCE 3-SECOND AUTO TRANSITION:
          // If order is IN_TRANSIT and at least 3 seconds have passed since shippedAt, promote to DELIVERED!
          const shippedAt = meta.shippedAt || (cached as any)?.shippedAt;
          if (resolvedEscrowStatus === "IN_TRANSIT" && shippedAt && Date.now() - shippedAt >= 3000) {
            resolvedEscrowStatus = "DELIVERED";
            meta.escrowStatus = "DELIVERED";
            meta.deliveredAt = meta.deliveredAt || new Date().toISOString();
            meta.inspectionExpiresAt = meta.inspectionExpiresAt || new Date(Date.now() + 48 * 3600 * 1000).toISOString();
            metaStore[dbOrder.id] = meta;
            savePersistentOrdersMeta(metaStore);

            // Persist to Supabase
            try {
              await supabase
                .from("Order")
                .update({ status: "DELIVERED", updatedAt: new Date().toISOString() })
                .eq("id", dbOrder.id);
            } catch (err: any) {
              console.error("[Auto-Deliver 3s] Supabase update error:", err);
            }
          }

          const waybill = meta.waybillNumber || cached?.waybillNumber;

          const mappedOrder: DbOrder = {
            id: dbOrder.id,
            parentOrderId: meta.parentOrderId || cached?.parentOrderId || dbOrder.id,
            buyerId: dbOrder.userId || cached?.buyerId || "usr-buyer",
            buyerName: meta.buyerName || cached?.buyerName || dbOrder.user?.name || "Pembeli Terverifikasi",
            buyerEmail: meta.buyerEmail || cached?.buyerEmail || dbOrder.user?.email || "valen@tonalzone.com",
            buyerPhone: meta.buyerPhone || cached?.buyerPhone || "08123456789",
            destinationAddress: meta.destinationAddress || cached?.destinationAddress || dbOrder.user?.location || "Alamat Pembeli",
            destinationCity: meta.destinationCity || cached?.destinationCity || "Jakarta Selatan",
            destinationPostalCode: meta.destinationPostalCode || cached?.destinationPostalCode || "12190",
            storeId: resolvedStoreId,
            storeName: resolvedStoreName,
            items: (dbOrder.items && dbOrder.items.length > 0)
              ? dbOrder.items.map((it: any) => ({
                  id: it.id,
                  orderId: dbOrder.id,
                  productId: it.productId,
                  productName: it.product?.name || meta.items?.find((ci: any) => ci.productId === it.productId)?.productName || cached?.items?.find((ci: any) => ci.productId === it.productId)?.productName || "Audiophile Product",
                  brand: it.product?.brand?.name || (it.product?.name?.toUpperCase().includes("MOONDROP") ? "MOONDROP" : "Audiophile"),
                  category: it.product?.categoryId || "IN-EAR MONITORS",
                  price: Number(it.price) || 0,
                  quantity: Number(it.quantity) || 1,
                  selectedVariant: meta.items?.find((ci: any) => ci.productId === it.productId)?.selectedVariant || cached?.items?.find((ci: any) => ci.productId === it.productId)?.selectedVariant || "Standard",
                  image: it.product?.images?.[0] || meta.items?.find((ci: any) => ci.productId === it.productId)?.image || cached?.items?.find((ci: any) => ci.productId === it.productId)?.image || "/model-iem-untuk-hero.webp",
                  itemTotal: (Number(it.price) || 0) * (Number(it.quantity) || 1),
                }))
              : (meta.items || cached?.items || []),
            itemsSubtotal: Number(dbOrder.totalAmount) || meta.itemsSubtotal || cached?.itemsSubtotal || 0,
            shippingFee: meta.shippingFee || cached?.shippingFee || 0,
            insuranceFee: meta.insuranceFee || cached?.insuranceFee || 0,
            isInsured: meta.isInsured ?? (cached?.isInsured || ((meta.insuranceFee || cached?.insuranceFee || 0) > 0)),
            deliveredAt: meta.deliveredAt || cached?.deliveredAt,
            inspectionExpiresAt: meta.inspectionExpiresAt || cached?.inspectionExpiresAt,
            autoSettled: Boolean(meta.autoSettled || cached?.autoSettled),
            totalAmount: (Number(dbOrder.totalAmount) > 0
              ? Number(dbOrder.totalAmount)
              : (meta.totalAmount > 0 ? meta.totalAmount : (meta.itemsSubtotal > 0 ? meta.itemsSubtotal : 0))),
            platformFee: meta.platformFee ?? cached?.platformFee ?? 0.1,
            platformCommissionRate: meta.platformCommissionRate ?? cached?.platformCommissionRate ?? 0.03,
            platformCommissionFee: (Number(dbOrder.totalAmount) > 0 || meta.totalAmount > 0 || meta.itemsSubtotal > 0)
              ? Math.round((Number(dbOrder.totalAmount) || meta.totalAmount || meta.itemsSubtotal || 0) * (meta.platformCommissionRate ?? 0.03) * 100) / 100
              : 0,
            netSellerPayout: (Number(dbOrder.totalAmount) > 0 || meta.totalAmount > 0 || meta.itemsSubtotal > 0)
              ? Math.round(((Number(dbOrder.totalAmount) || meta.totalAmount || meta.itemsSubtotal || 0) - (Math.round((Number(dbOrder.totalAmount) || meta.totalAmount || meta.itemsSubtotal || 0) * (meta.platformCommissionRate ?? 0.03) * 100) / 100)) * 100) / 100
              : 0,
            cancelReason: meta.cancelReason || cached?.cancelReason,
            cancelledBy: meta.cancelledBy || cached?.cancelledBy,
            cancelledAt: meta.cancelledAt || cached?.cancelledAt,
            courierCode: meta.courierCode || cached?.courierCode || "JNE Express",
            serviceTier: meta.serviceTier || cached?.serviceTier || "Regular",
            waybillNumber: waybill,
            paymentMethod: meta.paymentMethod || cached?.paymentMethod || "QRIS",
            paymentStatus: dbOrder.status === "PENDING" ? "PENDING" : (dbOrder.status === "CANCELLED" ? "FAILED" : "PAID"),
            escrowStatus: meta.cancelReason ? "REFUNDED" : resolvedEscrowStatus,
            midtransSnapToken: meta.midtransSnapToken || cached?.midtransSnapToken,
            midtransRedirectUrl: meta.midtransRedirectUrl || cached?.midtransRedirectUrl,
            trackingHistory: meta.trackingHistory || cached?.trackingHistory || [
              {
                id: `chk-${dbOrder.id}-created`,
                orderId: dbOrder.id,
                status: "ORDER_CREATED",
                title: "Pesanan Berhasil Dibuat",
                description: "Pesanan telah tersimpan di sistem TonalZone.",
                location: "Platform Escrow",
                timestamp: dbOrder.createdAt,
                timeFormatted: formatCheckpointTime(new Date(dbOrder.createdAt)),
                isCompleted: true,
              },
            ],
            estimatedDeliveryDays: meta.estimatedDeliveryDays || cached?.estimatedDeliveryDays || 3,
            hasReviewed: meta.hasReviewed ?? cached?.hasReviewed ?? false,
            returnId: meta.returnId || cached?.returnId,
            returnStatus: meta.returnStatus || cached?.returnStatus,
            createdAt: dbOrder.createdAt,
            updatedAt: dbOrder.updatedAt,
          };
          globalOrdersCache.set(dbOrder.id, mappedOrder);
        }
      }
    } catch (e) {
      console.error("[orderRepo.getAll] Error loading orders from Supabase:", e);
    }

    // Ingest persistent orders from metaStore that were not returned by Supabase or need field synchronization
    for (const [metaId, meta] of Object.entries(metaStore)) {
      if (!metaId) continue;
      if (globalOrdersCache.has(metaId)) {
        const existing = globalOrdersCache.get(metaId)!;
        if (meta.escrowStatus && meta.escrowStatus !== existing.escrowStatus) {
          existing.escrowStatus = meta.escrowStatus;
        }
        if (meta.hasReviewed !== undefined) {
          existing.hasReviewed = meta.hasReviewed;
        }
        if (meta.netSellerPayout !== undefined) {
          existing.netSellerPayout = meta.netSellerPayout;
        }
        if (meta.platformCommissionFee !== undefined) {
          existing.platformCommissionFee = meta.platformCommissionFee;
        }
        if (meta.deliveredAt) existing.deliveredAt = meta.deliveredAt;
        if (meta.inspectionExpiresAt) existing.inspectionExpiresAt = meta.inspectionExpiresAt;
        if (meta.trackingHistory && meta.trackingHistory.length > (existing.trackingHistory?.length || 0)) {
          existing.trackingHistory = meta.trackingHistory;
        }
        continue;
      }

      // If not present in globalOrdersCache, construct DbOrder from metaStore
      const resolvedStoreId = meta.storeId || "store-moondrop-official";
      const resolvedStoreName =
        meta.storeName ||
        (resolvedStoreId === "store-moondrop-official"
          ? "MOONDROP Official Flagship Store"
          : "TonalZone Partner Merchant");

      const orderAmount = Number(meta.totalAmount) || Number(meta.itemsSubtotal) || 0;
      const commFee =
        meta.platformCommissionFee ??
        (Math.round(orderAmount * (meta.platformCommissionRate ?? 0.03) * 100) / 100);
      const netPayout =
        meta.netSellerPayout ??
        (Math.round((orderAmount - commFee) * 100) / 100);

      const mappedOrder: DbOrder = {
        id: metaId,
        parentOrderId: meta.parentOrderId || metaId,
        buyerId: meta.buyerId || "usr-buyer",
        buyerName: meta.buyerName || "Valen Satya",
        buyerEmail: meta.buyerEmail || "valen@tonalzone.com",
        buyerPhone: meta.buyerPhone || "08123456789",
        destinationAddress: meta.destinationAddress || "Alamat Pembeli",
        destinationCity: meta.destinationCity || "Jakarta Selatan",
        destinationPostalCode: meta.destinationPostalCode || "12190",
        storeId: resolvedStoreId,
        storeName: resolvedStoreName,
        items: meta.items || [],
        itemsSubtotal: Number(meta.itemsSubtotal) || orderAmount,
        shippingFee: Number(meta.shippingFee) || 0,
        insuranceFee: Number(meta.insuranceFee) || 0,
        isInsured: Boolean(meta.isInsured),
        deliveredAt: meta.deliveredAt,
        inspectionExpiresAt: meta.inspectionExpiresAt,
        autoSettled: Boolean(meta.autoSettled),
        totalAmount: orderAmount,
        platformFee: meta.platformFee ?? 0.1,
        platformCommissionRate: meta.platformCommissionRate ?? 0.03,
        platformCommissionFee: commFee,
        netSellerPayout: netPayout,
        cancelReason: meta.cancelReason,
        cancelledBy: meta.cancelledBy,
        cancelledAt: meta.cancelledAt,
        courierCode: meta.courierCode || "JNE Express",
        serviceTier: meta.serviceTier || "Regular",
        waybillNumber: meta.waybillNumber,
        paymentMethod: meta.paymentMethod || "QRIS",
        paymentStatus: (meta.escrowStatus === "PAYMENT_PENDING" || !meta.escrowStatus) ? "PENDING" : "PAID",
        escrowStatus: meta.escrowStatus || "HELD_IN_ESCROW",
        midtransSnapToken: meta.midtransSnapToken,
        midtransRedirectUrl: meta.midtransRedirectUrl,
        trackingHistory: meta.trackingHistory || [],
        estimatedDeliveryDays: meta.estimatedDeliveryDays || 3,
        hasReviewed: Boolean(meta.hasReviewed),
        returnId: meta.returnId,
        returnStatus: meta.returnStatus,
        createdAt: meta.createdAt || new Date().toISOString(),
        updatedAt: meta.deliveredAt || meta.createdAt || new Date().toISOString(),
      };

      globalOrdersCache.set(metaId, mappedOrder);
    }

    // Automatically check and settle eligible 48h expired orders
    await this.checkAndProcessAutoSettlements();

    return Array.from(globalOrdersCache.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findById(id: string): Promise<DbOrder | null> {
    const trimmedId = id.trim();
    if (globalOrdersCache.has(trimmedId)) {
      return globalOrdersCache.get(trimmedId)!;
    }
    await this.getAll();
    if (globalOrdersCache.has(trimmedId)) {
      return globalOrdersCache.get(trimmedId)!;
    }

    // Direct key match
    for (const [key, order] of globalOrdersCache.entries()) {
      if (key.toLowerCase() === trimmedId.toLowerCase()) return order;
    }

    // Match by parentOrderId: collect all sub-orders under this parent
    const matchingSubOrders: DbOrder[] = [];
    for (const order of globalOrdersCache.values()) {
      if (order.parentOrderId && order.parentOrderId.toLowerCase() === trimmedId.toLowerCase()) {
        matchingSubOrders.push(order);
      }
    }

    if (matchingSubOrders.length > 0) {
      if (matchingSubOrders.length === 1) {
        return matchingSubOrders[0];
      }
      // Merge multiple sub-orders into single consolidated order for unified payment view
      const allItems = matchingSubOrders.flatMap((sub) => sub.items || []);
      const totalAmount = matchingSubOrders.reduce((sum, sub) => sum + (Number(sub.totalAmount) || 0), 0);
      const itemsSubtotal = matchingSubOrders.reduce((sum, sub) => sum + (Number(sub.itemsSubtotal) || 0), 0);
      const shippingFee = matchingSubOrders.reduce((sum, sub) => sum + (Number(sub.shippingFee) || 0), 0);
      const insuranceFee = matchingSubOrders.reduce((sum, sub) => sum + (Number(sub.insuranceFee) || 0), 0);
      return {
        ...matchingSubOrders[0],
        id: trimmedId,
        parentOrderId: trimmedId,
        items: allItems,
        totalAmount,
        itemsSubtotal,
        shippingFee,
        insuranceFee,
      };
    }

    // Check persistent metadata store directly
    const metaStore = loadPersistentOrdersMeta();
    if (metaStore[trimmedId]) {
      return metaStore[trimmedId];
    }
    const metaSubOrders = Object.values(metaStore).filter(
      (m: any) => m.parentOrderId && m.parentOrderId.toLowerCase() === trimmedId.toLowerCase()
    );
    if (metaSubOrders.length > 0) {
      const allItems = metaSubOrders.flatMap((sub: any) => sub.items || []);
      const totalAmount = metaSubOrders.reduce((sum: number, sub: any) => sum + (Number(sub.totalAmount) || 0), 0);
      return {
        ...(metaSubOrders[0] as any),
        id: trimmedId,
        parentOrderId: trimmedId,
        items: allItems,
        totalAmount,
      };
    }

    return null;
  },

  async findByBuyerEmail(email: string): Promise<DbOrder[]> {
    if (!email) return [];
    const cleanEmail = email.trim().toLowerCase();
    const all = await this.getAll();
    return all.filter((o) => {
      const bEmail = (o.buyerEmail || "").trim().toLowerCase();
      if (bEmail === cleanEmail) return true;
      if (
        (cleanEmail.includes("valen") || cleanEmail.includes("tonalzone")) &&
        (bEmail.includes("valen") || bEmail.includes("tonalzone"))
      ) {
        return true;
      }
      return false;
    });
  },

  /**
   * Scoped to storeId strictly with intelligent Moondrop Brand resolution
   */
  async findByStoreId(storeId: string): Promise<DbOrder[]> {
    const all = await this.getAll();
    const cleanStoreId = (storeId || "").trim().toLowerCase();
    const isBassAudio = cleanStoreId === "04595ba3-8657-4aa6-95da-941f6e1717f8" || cleanStoreId === "store-bass-audio" || cleanStoreId.includes("bass");
    const isCsiZone = cleanStoreId === "store-csi-zone" || cleanStoreId.includes("csi");

    return all.filter((o) => {
      const orderStore = (o.storeId || "").trim().toLowerCase();
      if (!cleanStoreId) return true;
      if (orderStore === cleanStoreId) return true;
      if (isBassAudio && (orderStore === "04595ba3-8657-4aa6-95da-941f6e1717f8" || orderStore === "store-bass-audio" || (o.storeName && o.storeName.toLowerCase().includes("bass")))) {
        return true;
      }
      if (isCsiZone && (orderStore === "store-csi-zone" || (o.storeName && o.storeName.toLowerCase().includes("csi")))) {
        return true;
      }
      if (cleanStoreId === "store-moondrop-official") {
        const hasMoondropItem = o.items?.some((it) =>
          (it.brand || "").toUpperCase().includes("MOONDROP") ||
          (it.productName || "").toUpperCase().includes("MOONDROP") ||
          (it.productId || "").includes("blessing3") ||
          (it.productId || "").includes("chu") ||
          (it.productId || "").includes("dusk") ||
          (it.productId || "").includes("variations") ||
          (it.productId || "").includes("kato") ||
          (it.productId || "").includes("sparxie") ||
          (it.productId || "").includes("dawn")
        );
        return orderStore === "store-moondrop-official" || hasMoondropItem;
      }
      return false;
    });
  },

  async create(order: Omit<DbOrder, "createdAt" | "updatedAt">): Promise<DbOrder> {
    const now = new Date();
    const nowIso = now.toISOString();
    const orderId = order.id || generateOrderId();
    const initialCheckpoints: DbTrackingCheckpoint[] = order.trackingHistory || [
      {
        id: generateCheckpointId(),
        orderId: orderId,
        status: "ORDER_CREATED",
        title: "Pesanan Berhasil Dibuat",
        description: "Pesanan telah dibuat dan menunggu pembayaran dari pembeli.",
        location: "Platform Escrow",
        timestamp: nowIso,
        timeFormatted: formatCheckpointTime(now),
        isCompleted: true,
      },
    ];

    const platformCommissionRate = order.platformCommissionRate ?? 0.03; // 3.0% platform commission fee
    const platformCommissionFee =
      order.platformCommissionFee ??
      (Math.round((order.itemsSubtotal || order.totalAmount || 0) * platformCommissionRate * 100) / 100);
    const netSellerPayout =
      order.netSellerPayout ??
      (Math.round(((order.totalAmount || 0) - platformCommissionFee) * 100) / 100);

    const newOrder: DbOrder = {
      ...order,
      id: orderId,
      platformFee: order.platformFee ?? 0.1,
      platformCommissionRate,
      platformCommissionFee,
      netSellerPayout,
      trackingHistory: initialCheckpoints,
      estimatedDeliveryDays: order.estimatedDeliveryDays || 3,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    globalOrdersCache.set(newOrder.id, newOrder);

    // Save to metadata persistent store as well
    const metaStore = loadPersistentOrdersMeta();
    metaStore[newOrder.id] = {
      ...(metaStore[newOrder.id] || {}),
      id: newOrder.id,
      parentOrderId: newOrder.parentOrderId,
      buyerId: newOrder.buyerId,
      buyerName: newOrder.buyerName,
      buyerEmail: newOrder.buyerEmail,
      buyerPhone: newOrder.buyerPhone,
      destinationAddress: newOrder.destinationAddress,
      destinationCity: newOrder.destinationCity,
      destinationPostalCode: newOrder.destinationPostalCode,
      storeId: newOrder.storeId,
      storeName: newOrder.storeName,
      items: newOrder.items,
      itemsSubtotal: newOrder.itemsSubtotal,
      shippingFee: newOrder.shippingFee,
      insuranceFee: newOrder.insuranceFee,
      platformFee: newOrder.platformFee,
      platformCommissionRate,
      platformCommissionFee,
      netSellerPayout,
      totalAmount: newOrder.totalAmount,
      courierCode: newOrder.courierCode,
      serviceTier: newOrder.serviceTier,
      waybillNumber: newOrder.waybillNumber,
      paymentMethod: newOrder.paymentMethod,
      escrowStatus: newOrder.escrowStatus,
      midtransSnapToken: newOrder.midtransSnapToken,
      midtransRedirectUrl: newOrder.midtransRedirectUrl,
      trackingHistory: newOrder.trackingHistory,
      estimatedDeliveryDays: newOrder.estimatedDeliveryDays,
      createdAt: nowIso,
    };
    savePersistentOrdersMeta(metaStore);

    // Persist strictly to genuine Supabase 'Order' and 'OrderItem' tables
    try {
      let resolvedUserId = newOrder.buyerId;
      if (newOrder.buyerEmail) {
        const dbUser = await userRepo.findByEmail(newOrder.buyerEmail);
        if (dbUser?.id) {
          resolvedUserId = dbUser.id;
        }
      }
      if (!resolvedUserId || resolvedUserId.startsWith("usr-")) {
        const dbUser = await userRepo.upsert({
          email: newOrder.buyerEmail || "valen@tonalzone.com",
          name: newOrder.buyerName || "Valen Satya",
        });
        resolvedUserId = dbUser.id;
      }

      await supabase.from("Order").upsert({
        id: newOrder.id,
        userId: resolvedUserId,
        totalAmount: Number(newOrder.totalAmount) || 0,
        status: newOrder.paymentStatus || "PENDING",
        createdAt: nowIso,
        updatedAt: nowIso,
      });

      if (newOrder.items && newOrder.items.length > 0) {
        for (const it of newOrder.items) {
          await supabase.from("OrderItem").upsert({
            id: it.id || generateOrderItemId(),
            orderId: newOrder.id,
            productId: it.productId,
            quantity: Number(it.quantity) || 1,
            price: Number(it.price) || 0,
          });
        }
      }
    } catch (dbErr) {
      console.error("[orderRepo.create] Supabase insert error:", dbErr);
    }

    // Notify buyer
    notificationRepo.create({
      recipientEmail: newOrder.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Pesanan Berhasil Dibuat",
      message: `Pesanan #${newOrder.id} berhasil dibuat dan menunggu pembayaran.`,
      actionLink: "/orders",
      unread: true,
      meta: {
        orderId: newOrder.id,
        productName: newOrder.items[0]?.productName,
        storeName: newOrder.storeName,
        image: newOrder.items[0]?.image,
      },
    }).catch(() => {});

    // Notify store seller
    if (newOrder.storeId) {
      notificationRepo.create({
        recipientEmail: "seller",
        recipientRole: "seller",
        storeId: newOrder.storeId,
        type: "order",
        title: "Pesanan Baru Masuk",
        message: `Ada pesanan baru #${newOrder.id} (${newOrder.items[0]?.productName || "Audiophile Gear"}) dari ${newOrder.buyerName}.`,
        actionLink: "/seller/orders",
        unread: true,
        meta: {
          orderId: newOrder.id,
          productName: newOrder.items[0]?.productName,
          storeName: newOrder.storeName,
          image: newOrder.items[0]?.image,
        },
      }).catch(() => {});
    }

    return newOrder;
  },

  async markAsPaid(id: string): Promise<DbOrder | null> {
    if (!id) return null;
    await this.getAll();
    const trimmedId = id.trim();
    const now = new Date();
    const nowIso = now.toISOString();
    let updatedOrder: DbOrder | null = null;

    for (const [key, order] of globalOrdersCache.entries()) {
      if (
        key.toLowerCase() === trimmedId.toLowerCase() ||
        (order.parentOrderId && order.parentOrderId.toLowerCase() === trimmedId.toLowerCase())
      ) {
        order.paymentStatus = "PAID";
        order.escrowStatus = "HELD_IN_ESCROW";
        order.hasReviewed = false;
        order.updatedAt = nowIso;

        const metaStore = loadPersistentOrdersMeta();
        metaStore[order.id] = {
          ...(metaStore[order.id] || {}),
          escrowStatus: "HELD_IN_ESCROW",
          trackingHistory: order.trackingHistory,
          storeId: order.storeId,
          storeName: order.storeName,
          buyerEmail: order.buyerEmail,
          buyerName: order.buyerName,
          hasReviewed: false,
        };
        savePersistentOrdersMeta(metaStore);

        // Persist status change to Supabase Order table (AWAITED!)
        try {
          await supabase
            .from("Order")
            .update({
              status: "PAID",
              updatedAt: nowIso,
            })
            .eq("id", order.id);
        } catch (err: any) {
          console.error("[orderRepo.markAsPaid] Supabase error:", err);
        }

        if (!order.trackingHistory) order.trackingHistory = [];
        if (!order.trackingHistory.some((c) => c.status === "PAYMENT_CONFIRMED")) {
          order.trackingHistory.push({
            id: generateCheckpointId(),
            orderId: order.id,
            status: "PAYMENT_CONFIRMED",
            title: "Pembayaran Terverifikasi (Escrow Holding)",
            description: "Pembayaran telah diamankan di TonalZone Escrow. Menunggu konfirmasi pengiriman dari toko penjual.",
            location: "Escrow Holding Vault",
            timestamp: nowIso,
            timeFormatted: formatCheckpointTime(now),
            isCompleted: true,
          });
        }

        // Notify buyer
        notificationRepo.create({
          recipientEmail: order.buyerEmail,
          recipientRole: "buyer",
          type: "order",
          title: "Pembayaran Terverifikasi (Escrow Holding)",
          message: `Pembayaran untuk pesanan #${order.id} berhasil diamankan di TonalZone Escrow. Toko akan segera memproses barang.`,
          actionLink: "/orders",
          unread: true,
          meta: {
            orderId: order.id,
            productName: order.items[0]?.productName,
            storeName: order.storeName,
            image: order.items[0]?.image,
          },
        }).catch(() => {});

        // Notify store seller
        if (order.storeId) {
          notificationRepo.create({
            recipientEmail: "seller",
            recipientRole: "seller",
            storeId: order.storeId,
            type: "order",
            title: "Pesanan Siap Dikirim",
            message: `Pembeli telah membayar pesanan #${order.id}. Silakan segera kemas dan kirimkan barang.`,
            actionLink: "/seller/orders",
            unread: true,
            meta: {
              orderId: order.id,
              productName: order.items[0]?.productName,
              storeName: order.storeName,
              image: order.items[0]?.image,
            },
          }).catch(() => {});
        }

        globalOrdersCache.set(order.id, order);
        if (!updatedOrder) updatedOrder = order;
      }
    }

    return updatedOrder || (await this.findById(trimmedId));
  },

  async updateShipment(id: string, waybillNumber: string, courierCode?: string): Promise<DbOrder | null> {
    await this.getAll();
    const order = await this.findById(id);
    if (!order) return null;

    const now = new Date();
    const nowIso = now.toISOString();
    const packedTime = new Date(now.getTime() - 2 * 60 * 60 * 1000);

    const cleanWaybill = waybillNumber.trim().toUpperCase();
    order.waybillNumber = cleanWaybill;
    if (courierCode) order.courierCode = courierCode;
    order.escrowStatus = "IN_TRANSIT";
    order.updatedAt = nowIso;
    (order as any).shippedAt = now.getTime();

    if (!order.trackingHistory) order.trackingHistory = [];

    // 1. Checkpoint PACKED
    if (!order.trackingHistory.some((c) => c.status === "PACKED")) {
      order.trackingHistory.push({
        id: generateCheckpointId(),
        orderId: order.id,
        status: "PACKED",
        title: "Paket Sedang Di Kemas",
        description: "Penjual sedang menyiapkan dan mengemas barang sesuai standar audiophile.",
        location: order.storeName || "Toko Penjual",
        timestamp: packedTime.toISOString(),
        timeFormatted: formatCheckpointTime(packedTime),
        isCompleted: true,
      });
    }

    // 2. Checkpoint PICKED_UP
    if (!order.trackingHistory.some((c) => c.status === "PICKED_UP")) {
      order.trackingHistory.push({
        id: generateCheckpointId(),
        orderId: order.id,
        status: "PICKED_UP",
        title: "Paket Telah Di jemput",
        description: `Kurir ${order.courierCode || "JNE Express"} telah mengambil paket dan dalam proses pengiriman ke kota tujuan.`,
        location: "Drop Point Hub Origin",
        timestamp: nowIso,
        timeFormatted: formatCheckpointTime(now),
        isCompleted: true,
      });
    }

    // Notify buyer of shipment
    notificationRepo.create({
      recipientEmail: order.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Pesanan Sedang Dikirim",
      message: `Toko ${order.storeName} telah mengirim pesanan #${order.id} dengan nomor resi ${order.waybillNumber} via ${order.courierCode || "JNE Express"}.`,
      actionLink: "/orders",
      unread: true,
      meta: {
        orderId: order.id,
        productName: order.items[0]?.productName,
        storeName: order.storeName,
        image: order.items[0]?.image,
      },
    }).catch(() => {});

    order.hasReviewed = false;
    globalOrdersCache.set(order.id, order);

    const metaStore = loadPersistentOrdersMeta();
    metaStore[order.id] = {
      ...(metaStore[order.id] || {}),
      waybillNumber: cleanWaybill,
      courierCode: order.courierCode,
      escrowStatus: "IN_TRANSIT",
      trackingHistory: order.trackingHistory,
      shippedAt: now.getTime(),
      storeId: order.storeId,
      storeName: order.storeName,
      buyerEmail: order.buyerEmail,
      buyerName: order.buyerName,
      hasReviewed: false,
    };
    savePersistentOrdersMeta(metaStore);

    // Persist status change to Supabase Order table (AWAITED!)
    try {
      await supabase
        .from("Order")
        .update({ status: "SHIPPED", updatedAt: nowIso })
        .eq("id", order.id);
    } catch (err: any) {
      console.error("[orderRepo.updateShipment] Supabase error:", err);
    }

    // Automatically trigger advanceTracking to DELIVERED after 3 seconds!
    setTimeout(async () => {
      try {
        await orderRepo.advanceTracking(order.id, "DELIVERED");
      } catch (err) {
        console.error("[updateShipment 3s auto-deliver] Error:", err);
      }
    }, 3000);

    return order;
  },

  async getTracking(orderId: string) {
    const order = await this.findById(orderId);
    if (!order) return null;

    return {
      orderId: order.id,
      parentOrderId: order.parentOrderId,
      waybillNumber: order.waybillNumber || null,
      courierCode: order.courierCode || "JNE Express",
      serviceTier: order.serviceTier || "REGULAR",
      status: order.escrowStatus,
      originCity: "Jakarta Selatan",
      destinationCity: order.destinationCity,
      destinationAddress: order.destinationAddress,
      estimatedDeliveryDays: order.estimatedDeliveryDays || 3,
      checkpoints: order.trackingHistory || [],
      currentCheckpoint:
        order.trackingHistory && order.trackingHistory.length > 0
          ? order.trackingHistory[order.trackingHistory.length - 1]
          : null,
    };
  },

  async advanceTracking(orderId: string, customStatus?: TrackingStatusCode): Promise<DbOrder | null> {
    const order = await this.findById(orderId);
    if (!order) return null;

    if (!order.trackingHistory) order.trackingHistory = [];
    const existingStatuses = new Set(order.trackingHistory.map((c) => c.status));
    const now = new Date();
    const nowIso = now.toISOString();

    let nextStatus: TrackingStatusCode = customStatus || "SORTING_HUB_ORIGIN";
    if (!customStatus) {
      if (!existingStatuses.has("PACKED")) nextStatus = "PACKED";
      else if (!existingStatuses.has("PICKED_UP")) nextStatus = "PICKED_UP";
      else if (!existingStatuses.has("SORTING_HUB_ORIGIN")) nextStatus = "SORTING_HUB_ORIGIN";
      else if (!existingStatuses.has("IN_TRANSIT")) nextStatus = "IN_TRANSIT";
      else if (!existingStatuses.has("OUT_FOR_DELIVERY")) nextStatus = "OUT_FOR_DELIVERY";
      else if (!existingStatuses.has("DELIVERED")) nextStatus = "DELIVERED";
      else return order; // already delivered
    }

    const titleMap: Record<TrackingStatusCode, { title: string; desc: string; loc: string }> = {
      ORDER_CREATED: {
        title: "Pesanan Berhasil Dibuat",
        desc: "Pesanan telah dibuat dan menunggu pembayaran dari pembeli.",
        loc: "Platform Escrow",
      },
      PAYMENT_CONFIRMED: {
        title: "Pembayaran Terverifikasi (Escrow Holding)",
        desc: "Pembayaran telah diamankan di TonalZone Escrow. Menunggu konfirmasi toko.",
        loc: "Escrow Holding Vault",
      },
      PACKED: {
        title: "Paket Sedang Di Kemas",
        desc: "Penjual sedang menyiapkan dan mengemas barang sesuai standar audiophile.",
        loc: order.storeName || "Toko Penjual",
      },
      PICKED_UP: {
        title: "Paket Telah Di jemput",
        desc: `Kurir ${order.courierCode || "JNE Express"} telah mengambil paket dari toko.`,
        loc: "Drop Point Hub Origin",
      },
      SORTING_HUB_ORIGIN: {
        title: "Tiba di Fasilitas Sortir Logistik",
        desc: "Paket telah tiba di fasilitas sortir logistik kota asal dan dipersiapkan untuk pemberangkatan.",
        loc: "Central Sorting Facility",
      },
      IN_TRANSIT: {
        title: "Dalam Perjalanan Menuju Kota Tujuan",
        desc: `Paket sedang diberangkatkan via jalur logistik express menuju ${order.destinationCity}.`,
        loc: "Linehaul Transport",
      },
      OUT_FOR_DELIVERY: {
        title: "Paket Dibawa Kurir Menuju Alamat Tujuan",
        desc: "Kurir pengantaran sedang dalam perjalanan menuju alamat penerima.",
        loc: `${order.destinationCity} Delivery Hub`,
      },
      DELIVERED: {
        title: "Paket Berhasil Diterima",
        desc: `Paket telah berhasil diterima oleh ${order.buyerName} di alamat tujuan.`,
        loc: order.destinationAddress,
      },
    };

    const details = titleMap[nextStatus];
    order.trackingHistory.push({
      id: generateCheckpointId(),
      orderId: order.id,
      status: nextStatus,
      title: details.title,
      description: details.desc,
      location: details.loc,
      timestamp: nowIso,
      timeFormatted: formatCheckpointTime(now),
      isCompleted: true,
    });

    if (nextStatus === "DELIVERED") {
      order.escrowStatus = "DELIVERED";
      order.deliveredAt = order.deliveredAt || nowIso;
      order.inspectionExpiresAt = order.inspectionExpiresAt || new Date(now.getTime() + 48 * 3600 * 1000).toISOString();

      // Persist status change to Supabase Order table (AWAITED!)
      try {
        await supabase
          .from("Order")
          .update({ status: "DELIVERED", updatedAt: nowIso })
          .eq("id", order.id);
      } catch (err: any) {
        console.error("[advanceTracking DELIVERED] Supabase error:", err);
      }

      // Notify buyer that package arrived
      notificationRepo.create({
        recipientEmail: order.buyerEmail,
        recipientRole: "buyer",
        type: "order",
        title: "Paket Telah Tiba di Tujuan!",
        message: `Pesanan #${order.id} telah tiba di alamat pengiriman. Silakan konfirmasi penerimaan dalam 48 jam atau sistem otomatis menyelesaikan pesanan.`,
        actionLink: "/orders",
        unread: true,
        meta: {
          orderId: order.id,
          productName: order.items[0]?.productName,
          storeName: order.storeName,
          image: order.items[0]?.image,
        },
      }).catch(() => {});
    } else if (
      order.escrowStatus === "HELD_IN_ESCROW" &&
      (nextStatus === "PACKED" || nextStatus === "PICKED_UP" || nextStatus === "SORTING_HUB_ORIGIN" || nextStatus === "IN_TRANSIT")
    ) {
      order.escrowStatus = "IN_TRANSIT";
    }

    order.updatedAt = nowIso;
    globalOrdersCache.set(order.id, order);

    const metaStore = loadPersistentOrdersMeta();
    metaStore[order.id] = {
      ...(metaStore[order.id] || {}),
      escrowStatus: order.escrowStatus,
      trackingHistory: order.trackingHistory,
      waybillNumber: order.waybillNumber,
      courierCode: order.courierCode,
      deliveredAt: order.deliveredAt,
      inspectionExpiresAt: order.inspectionExpiresAt,
    };
    savePersistentOrdersMeta(metaStore);

    return order;
  },

  async confirmDeliveryAndReleaseFunds(id: string): Promise<DbOrder | null> {
    const order = await this.findById(id);
    if (!order) return null;

    const now = new Date();
    const nowIso = now.toISOString();

    if (!order.trackingHistory) order.trackingHistory = [];
    if (!order.trackingHistory.some((c) => c.status === "DELIVERED")) {
      order.trackingHistory.push({
        id: generateCheckpointId(),
        orderId: order.id,
        status: "DELIVERED",
        title: "Paket Berhasil Diterima",
        description: `Paket telah berhasil diterima oleh ${order.buyerName} dan dana diteruskan ke penjual.`,
        location: order.destinationAddress,
        timestamp: nowIso,
        timeFormatted: formatCheckpointTime(now),
        isCompleted: true,
      });
    }

    order.escrowStatus = "FUNDS_RELEASED_TO_SELLER";
    if (order.returnStatus === "REPLACED") {
      order.returnStatus = "COMPLETED";
      if (order.returnId) {
        const ret = globalReturnsCache.get(order.returnId);
        if (ret) {
          ret.status = "COMPLETED";
          ret.updatedAt = nowIso;
          globalReturnsCache.set(ret.id, ret);
          try {
            supabase
              .from("ReturnRequest")
              .update({ status: "COMPLETED", updatedAt: nowIso })
              .eq("id", ret.id)
              .then(() => {});
          } catch (e) {
            console.error("[confirmDeliveryAndReleaseFunds] ReturnRequest update error:", e);
          }

          notificationRepo.create({
            recipientEmail: "seller@tonalzone.id",
            storeId: ret.storeId,
            recipientRole: "seller",
            type: "order",
            title: "Tukar Unit Selesai - Dana Diteruskan",
            message: `Pembeli telah mengonfirmasi penerimaan unit pengganti pesanan #${order.id}. Transaksi retur selesai dan dana telah diteruskan ke saldo toko Anda.`,
            actionLink: "/seller/returns",
            unread: true,
            meta: {
              orderId: order.id,
              productName: ret.productName,
              storeName: ret.storeName,
            },
          }).catch(() => {});
        }
      }
    }
    order.updatedAt = nowIso;
    globalOrdersCache.set(order.id, order);

    const metaStore = loadPersistentOrdersMeta();
    metaStore[order.id] = {
      ...(metaStore[order.id] || {}),
      escrowStatus: "FUNDS_RELEASED_TO_SELLER",
      returnStatus: order.returnStatus,
      trackingHistory: order.trackingHistory,
      waybillNumber: order.waybillNumber,
      hasReviewed: true,
    };
    savePersistentOrdersMeta(metaStore);

    // Persist to Supabase (AWAITED!)
    try {
      await supabase
        .from("Order")
        .update({ status: "DELIVERED", updatedAt: nowIso })
        .eq("id", order.id);
    } catch (err: any) {
      console.error("[orderRepo.confirmDeliveryAndReleaseFunds] Supabase error:", err);
    }

    // Notify seller that escrow funds are released
    if (order.storeId) {
      notificationRepo.create({
        recipientEmail: "seller",
        recipientRole: "seller",
        storeId: order.storeId,
        type: "order",
        title: "Dana Escrow Berhasil Dicairkan!",
        message: `Pembeli telah mengonfirmasi penerimaan pesanan #${order.id}. Dana sebesar $${order.totalAmount} telah dicairkan ke saldo toko Anda.`,
        actionLink: "/seller/payouts",
        unread: true,
        meta: {
          orderId: order.id,
          productName: order.items[0]?.productName,
          storeName: order.storeName,
          image: order.items[0]?.image,
        },
      }).catch(() => {});
    }

    return order;
  },

  /**
   * Scans and automatically settles any orders delivered > 48 hours ago
   */
  async checkAndProcessAutoSettlements(): Promise<number> {
    const metaStore = loadPersistentOrdersMeta();
    const now = Date.now();
    let count = 0;

    for (const [orderId, meta] of Object.entries(metaStore)) {
      if (
        meta.escrowStatus === "DELIVERED" &&
        !meta.returnId &&
        meta.inspectionExpiresAt &&
        now >= new Date(meta.inspectionExpiresAt).getTime()
      ) {
        try {
          const updated = await this.confirmDeliveryAndReleaseFunds(orderId);
          if (updated) {
            meta.autoSettled = true;
            meta.escrowStatus = "FUNDS_RELEASED_TO_SELLER";
            metaStore[orderId] = meta;
            count++;
          }
        } catch (e) {
          console.error(`[Auto-Settle Error for ${orderId}]:`, e);
        }
      }
    }

    if (count > 0) {
      savePersistentOrdersMeta(metaStore);
    }
    return count;
  },

  /**
   * Fast-forward simulation for PJBL demo: auto-settles an order immediately
   */
  async simulateAutoSettle(orderId: string): Promise<DbOrder | null> {
    const order = await this.findById(orderId);
    if (!order) return null;
    order.autoSettled = true;
    const res = await this.confirmDeliveryAndReleaseFunds(orderId);
    if (res) res.autoSettled = true;
    return res;
  },

  async disputeOrder(id: string, reason: string): Promise<DbOrder | null> {
    const order = await this.findById(id);
    if (!order) return null;

    order.escrowStatus = "DISPUTED";
    order.disputeReason = reason;
    order.updatedAt = new Date().toISOString();
    globalOrdersCache.set(order.id, order);

    const metaStore = loadPersistentOrdersMeta();
    metaStore[order.id] = {
      ...(metaStore[order.id] || {}),
      escrowStatus: "DISPUTED",
    };
    savePersistentOrdersMeta(metaStore);

    return order;
  },

  async cancelOrder(
    id: string,
    reason: string = "Dibatalkan oleh pembeli",
    cancelledBy: "BUYER" | "SELLER" = "BUYER"
  ): Promise<{ success: boolean; order?: DbOrder; error?: string }> {
    const trimmedId = id.trim();
    const allOrders = await this.getAll();
    const matchingSubOrders = allOrders.filter(
      (o) =>
        o.id.toLowerCase() === trimmedId.toLowerCase() ||
        (o.parentOrderId && o.parentOrderId.toLowerCase() === trimmedId.toLowerCase())
    );

    const targets = matchingSubOrders.length > 0
      ? matchingSubOrders
      : (() => {
          return [];
        })();

    const resolvedTargets = targets.length > 0 ? targets : await (async () => {
      const single = await this.findById(trimmedId);
      return single ? [single] : [];
    })();

    if (resolvedTargets.length === 0) {
      return { success: false, error: "Pesanan tidak ditemukan." };
    }

    // Validation across all sub-orders: cannot cancel if any sub-order is already shipped/settled
    for (const target of resolvedTargets) {
      if (target.escrowStatus === "IN_TRANSIT" || target.escrowStatus === "DELIVERED") {
        return {
          success: false,
          error: "Pesanan sudah dalam pengiriman kurir. Pembatalan tidak dapat dilakukan langsung, silakan ajukan retur saat paket tiba.",
        };
      }
      if (target.escrowStatus === "FUNDS_RELEASED_TO_SELLER") {
        return {
          success: false,
          error: "Pesanan sudah selesai dan dana telah dicairkan ke penjual.",
        };
      }
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const metaStore = loadPersistentOrdersMeta();

    for (const target of resolvedTargets) {
      if (target.escrowStatus === "REFUNDED" && target.cancelReason) {
        continue;
      }

      target.paymentStatus = "FAILED";
      target.escrowStatus = "REFUNDED";
      target.cancelReason = reason;
      target.cancelledBy = cancelledBy;
      target.cancelledAt = nowIso;
      target.updatedAt = nowIso;

      const cancelCheckpoint: DbTrackingCheckpoint = {
        id: `chk-${target.id}-cancelled`,
        orderId: target.id,
        status: "ORDER_CREATED",
        title: cancelledBy === "BUYER" ? "Pesanan Dibatalkan Pembeli" : "Pesanan Dibatalkan Penjual",
        description: `Alasan: ${reason}. Dana escrow telah dikembalikan 100% ke rekening/saldo asal.`,
        location: "Platform Escrow",
        timestamp: nowIso,
        timeFormatted: formatCheckpointTime(now),
        isCompleted: true,
      };
      target.trackingHistory = [...(target.trackingHistory || []), cancelCheckpoint];

      globalOrdersCache.set(target.id, target);

      metaStore[target.id] = {
        ...(metaStore[target.id] || {}),
        paymentStatus: "FAILED",
        escrowStatus: "REFUNDED",
        cancelReason: reason,
        cancelledBy,
        cancelledAt: nowIso,
        trackingHistory: target.trackingHistory,
        updatedAt: nowIso,
      };

      // Auto-restock items per sub-order
      if (target.items && Array.isArray(target.items)) {
        for (const it of target.items) {
          if (it.productId && it.quantity > 0) {
            await productRepo.restoreStock(it.productId, it.quantity);
          }
        }
      }

      // Persist to Supabase Order table
      try {
        await supabase
          .from("Order")
          .update({ status: "CANCELLED", updatedAt: nowIso })
          .eq("id", target.id);
      } catch (e) {
        console.warn("[cancelOrder] Supabase update warning:", e);
      }
    }

    savePersistentOrdersMeta(metaStore);
    const order = (await this.findById(trimmedId)) || resolvedTargets[0];

    // Dispatch cancellation notification to buyer
    notificationRepo.create({
      recipientEmail: order.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Pesanan Dibatalkan - Dana Dikembalikan",
      message: `Pesanan #${order.id} telah berhasil dibatalkan (${reason}). Dana escrow sebesar $${order.totalAmount} telah dikembalikan 100%.`,
      actionLink: "/orders",
      unread: true,
      meta: {
        orderId: order.id,
        productName: order.items[0]?.productName,
        storeName: order.storeName,
        image: order.items[0]?.image,
      },
    }).catch(() => {});

    // Dispatch cancellation notification to seller
    if (order.storeId) {
      notificationRepo.create({
        recipientEmail: "seller",
        recipientRole: "seller",
        storeId: order.storeId,
        type: "order",
        title: "Pesanan Dibatalkan",
        message: `Pesanan #${order.id} (${order.items[0]?.productName || "Audiophile Gear"}) dibatalkan (${cancelledBy === "BUYER" ? "oleh pembeli" : "oleh toko"}). Stok otomatis dipulihkan.`,
        actionLink: "/seller/orders",
        unread: true,
        meta: {
          orderId: order.id,
          productName: order.items[0]?.productName,
          storeName: order.storeName,
          image: order.items[0]?.image,
        },
      }).catch(() => {});
    }

    return { success: true, order };
  },

  async markAsReviewed(id: string): Promise<DbOrder | null> {
    const order = await this.findById(id);
    if (!order) return null;

    order.hasReviewed = true;
    const metaStore = loadPersistentOrdersMeta();
    metaStore[order.id] = {
      ...(metaStore[order.id] || {}),
      hasReviewed: true,
    };
    savePersistentOrdersMeta(metaStore);

    if (order.escrowStatus === "DELIVERED" || order.escrowStatus === "IN_TRANSIT") {
      await this.confirmDeliveryAndReleaseFunds(id);
    }
    order.updatedAt = new Date().toISOString();
    globalOrdersCache.set(order.id, order);
    return order;
  },
};
