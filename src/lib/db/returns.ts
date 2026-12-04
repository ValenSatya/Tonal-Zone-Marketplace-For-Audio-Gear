import { supabase } from "../supabase";
import { generateCheckpointId, generateReturnId } from "../id-generator";
import type { DbReturnRequest } from "./types";
import {
  formatCheckpointTime,
  globalOrdersCache,
  globalReturnsCache,
  loadPersistentOrdersMeta,
  savePersistentOrdersMeta,
} from "./helpers";
import { orderRepo } from "./orders";
import { notificationRepo } from "./notifications";

// Sync pre-seeded return with order
const initialOrder9935 = globalOrdersCache.get("ORD-9935");
if (initialOrder9935) {
  initialOrder9935.returnId = "RET-2026-0816-01";
  initialOrder9935.returnStatus = "REQUESTED";
  initialOrder9935.escrowStatus = "DISPUTED";
  initialOrder9935.disputeReason = "Cacat Suara / Driver Imbalance";
}

export const returnRepo = {
  async getAll(): Promise<DbReturnRequest[]> {
    try {
      const { data, error } = await supabase
        .from("ReturnRequest")
        .select("*")
        .order("createdAt", { ascending: false });

      if (!error && data && data.length > 0) {
        return data as DbReturnRequest[];
      }
    } catch (e) {
      console.warn("[returnRepo] Error fetching from Supabase:", e);
    }

    return Array.from(globalReturnsCache.values()).sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );
  },

  async findById(id: string): Promise<DbReturnRequest | null> {
    const cleanId = id.trim();
    try {
      const { data, error } = await supabase
        .from("ReturnRequest")
        .select("*")
        .eq("id", cleanId)
        .maybeSingle();

      if (!error && data) {
        return data as DbReturnRequest;
      }
    } catch (e) {
      console.warn("[returnRepo] Error fetching by id from Supabase:", e);
    }

    const cleanLower = cleanId.toLowerCase();
    for (const [key, item] of globalReturnsCache.entries()) {
      if (key.toLowerCase() === cleanLower) return item;
    }
    return null;
  },

  async findByOrderId(orderId: string): Promise<DbReturnRequest | null> {
    const cleanOrderId = orderId.trim();
    try {
      const { data, error } = await supabase
        .from("ReturnRequest")
        .select("*")
        .eq("orderId", cleanOrderId)
        .maybeSingle();

      if (!error && data) {
        return data as DbReturnRequest;
      }
    } catch (e) {
      console.warn("[returnRepo] Error fetching by orderId from Supabase:", e);
    }

    const cleanLower = cleanOrderId.toLowerCase();
    for (const item of globalReturnsCache.values()) {
      if (item.orderId.toLowerCase() === cleanLower) return item;
    }
    return null;
  },

  async findByBuyerEmail(email: string): Promise<DbReturnRequest[]> {
    if (!email) return [];
    const cleanEmail = email.trim().toLowerCase();

    try {
      const { data, error } = await supabase
        .from("ReturnRequest")
        .select("*")
        .ilike("buyerEmail", cleanEmail)
        .order("createdAt", { ascending: false });

      if (!error && data && data.length > 0) {
        return data as DbReturnRequest[];
      }
    } catch (e) {
      console.warn("[returnRepo] Error fetching by buyerEmail from Supabase:", e);
    }

    const all = await this.getAll();
    return all.filter((r) => r.buyerEmail.toLowerCase() === cleanEmail);
  },

  async findByStoreId(storeId: string): Promise<DbReturnRequest[]> {
    if (!storeId) return [];
    const cleanStoreId = storeId.trim();

    try {
      const query = supabase.from("ReturnRequest").select("*");
      if (cleanStoreId !== "store-moondrop-official") {
        query.eq("storeId", cleanStoreId);
      }
      const { data, error } = await query.order("createdAt", { ascending: false });

      if (!error && data && data.length > 0) {
        return data as DbReturnRequest[];
      }
    } catch (e) {
      console.warn("[returnRepo] Error fetching by storeId from Supabase:", e);
    }

    const all = await this.getAll();
    return all.filter((r) => r.storeId === cleanStoreId || cleanStoreId === "store-moondrop-official");
  },

  async create(data: Omit<DbReturnRequest, "id" | "createdAt" | "updatedAt" | "status">): Promise<DbReturnRequest> {
    const now = new Date().toISOString();
    const id = generateReturnId();

    const isBuyerPreference = data.reason?.includes("Berubah Pikiran") || data.reason?.includes("Salah Pilih");
    const shippingFeeBearer = isBuyerPreference ? "BUYER" : "SELLER";
    const returnShippingCost = isBuyerPreference ? 15 : 0;

    const newReturn: DbReturnRequest = {
      ...data,
      id,
      shippingFeeBearer: data.shippingFeeBearer || shippingFeeBearer,
      returnShippingCost: data.returnShippingCost !== undefined ? data.returnShippingCost : returnShippingCost,
      qcStage: "STAGE_1_INITIAL_REVIEW",
      qcStatus: "PENDING",
      status: "REQUESTED",
      createdAt: now,
      updatedAt: now,
    };

    try {
      const { error } = await supabase.from("ReturnRequest").insert({
        id: newReturn.id,
        orderId: newReturn.orderId,
        buyerId: newReturn.buyerId,
        buyerName: newReturn.buyerName,
        buyerEmail: newReturn.buyerEmail,
        buyerPhone: newReturn.buyerPhone || null,
        storeId: newReturn.storeId,
        storeName: newReturn.storeName,
        productId: newReturn.productId,
        productName: newReturn.productName,
        productImage: newReturn.productImage || null,
        productPrice: newReturn.productPrice,
        quantity: newReturn.quantity,
        selectedVariant: newReturn.selectedVariant || null,
        reason: newReturn.reason,
        description: newReturn.description,
        evidenceImages: newReturn.evidenceImages || [],
        unboxingVideoUrl: newReturn.unboxingVideoUrl || null,
        unboxingVideoType: newReturn.unboxingVideoType || null,
        requestedSolution: newReturn.requestedSolution || null,
        resolutionType: newReturn.resolutionType || null,
        replacementWaybillNumber: newReturn.replacementWaybillNumber || null,
        replacementCourier: newReturn.replacementCourier || null,
        shippingFeeBearer: newReturn.shippingFeeBearer || null,
        returnShippingCost: newReturn.returnShippingCost || 0,
        qcStage: newReturn.qcStage || null,
        qcStatus: newReturn.qcStatus || null,
        qcNotes: newReturn.qcNotes || null,
        status: newReturn.status,
        storeReturnAddress: newReturn.storeReturnAddress || null,
        returnWaybillNumber: newReturn.returnWaybillNumber || null,
        returnCourier: newReturn.returnCourier || null,
        sellerRejectReason: newReturn.sellerRejectReason || null,
        refundAmount: newReturn.refundAmount || 0,
        createdAt: newReturn.createdAt,
        updatedAt: newReturn.updatedAt,
      });
      if (error) {
        console.warn("[returnRepo] Supabase insert error:", error);
      }
    } catch (e) {
      console.warn("[returnRepo] Error inserting to Supabase:", e);
    }

    globalReturnsCache.set(id, newReturn);

    // Synchronize target order
    const order = globalOrdersCache.get(data.orderId);
    if (order) {
      order.returnId = id;
      order.returnStatus = "REQUESTED";
      order.escrowStatus = "DISPUTED";
      order.disputeReason = data.reason;
      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);
    }

    // Trigger notification to seller
    await notificationRepo.create({
      recipientEmail: "seller@tonalzone.id",
      recipientRole: "seller",
      storeId: data.storeId,
      type: "order",
      title: "Pengajuan Retur & Komplain Baru",
      message: `Pembeli ${data.buyerName} mengajukan retur untuk pesanan #${data.orderId} (${data.productName}). Alasan: ${data.reason}.`,
      actionLink: "/seller/returns",
      unread: true,
      meta: {
        orderId: data.orderId,
        productName: data.productName,
        storeName: data.storeName,
        image: data.productImage,
      },
    });

    // Trigger confirmation notification to buyer
    await notificationRepo.create({
      recipientEmail: data.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Pengajuan Retur Diterima",
      message: `Pengajuan retur #${data.orderId} berhasil dikirim ke ${data.storeName}. Dana escrow ditahan aman menunggu tanggapan penjual.`,
      actionLink: `/orders/return/${data.orderId}`,
      unread: true,
      meta: {
        orderId: data.orderId,
        productName: data.productName,
        storeName: data.storeName,
        image: data.productImage,
      },
    });

    return newReturn;
  },

  async approveBySeller(returnId: string, storeReturnAddress: string): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.status = "APPROVED_WAITING_SHIPMENT";
    ret.storeReturnAddress = storeReturnAddress;
    ret.qcStage = "STAGE_2_ACOUSTIC_PHYSICAL_QC";

    // Auto-generate Return Waybill / Booking Code for cashless drop-off
    if (!ret.returnWaybillNumber) {
      const courierCode = "JNE";
      const randomDigits = Math.floor(1000000000 + Math.random() * 9000000000);
      ret.returnWaybillNumber = `RTN-${courierCode}-${randomDigits}`;
      ret.returnCourier = "JNE Express";
    }

    ret.updatedAt = now;
    globalReturnsCache.set(ret.id, ret);

    const order = globalOrdersCache.get(ret.orderId);
    if (order) {
      order.returnStatus = "APPROVED_WAITING_SHIPMENT";
      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);

      const metaStore = loadPersistentOrdersMeta();
      metaStore[order.id] = {
        ...(metaStore[order.id] || {}),
        returnStatus: "APPROVED_WAITING_SHIPMENT",
      };
      savePersistentOrdersMeta(metaStore);
    }

    try {
      const { error: sbErr } = await supabase
        .from("ReturnRequest")
        .update({
          status: ret.status,
          storeReturnAddress: ret.storeReturnAddress,
          qcStage: ret.qcStage,
          returnWaybillNumber: ret.returnWaybillNumber,
          returnCourier: ret.returnCourier,
          updatedAt: now,
        })
        .eq("id", ret.id);
      if (sbErr) {
        console.error("[returnRepo.approveBySeller] Supabase update error:", sbErr);
      }
    } catch (err) {
      console.error("[returnRepo.approveBySeller] ReturnRequest update exception:", err);
    }

    try {
      await supabase
        .from("Order")
        .update({
          returnStatus: "APPROVED_WAITING_SHIPMENT",
          updatedAt: now,
        })
        .eq("id", ret.orderId);
    } catch (err) {}

    // Send notification to buyer
    await notificationRepo.create({
      recipientEmail: ret.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Retur Disetujui Penjual",
      message: `Toko ${ret.storeName} telah menyetujui retur pesanan #${ret.orderId}. Silakan kirimkan unit IEM ke alamat toko yang tertera.`,
      actionLink: `/orders/return/${ret.orderId}`,
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    return ret;
  },

  async rejectBySeller(returnId: string, sellerRejectReason: string): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.status = "REJECTED";
    ret.sellerRejectReason = sellerRejectReason;
    ret.updatedAt = now;
    globalReturnsCache.set(ret.id, ret);

    const order = globalOrdersCache.get(ret.orderId);
    if (order) {
      order.returnStatus = "REJECTED";
      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);

      const metaStore = loadPersistentOrdersMeta();
      metaStore[order.id] = {
        ...(metaStore[order.id] || {}),
        returnStatus: "REJECTED",
      };
      savePersistentOrdersMeta(metaStore);
    }

    try {
      const { error: sbErr } = await supabase
        .from("ReturnRequest")
        .update({
          status: "REJECTED",
          sellerRejectReason: ret.sellerRejectReason,
          updatedAt: now,
        })
        .eq("id", ret.id);
      if (sbErr) {
        console.error("[returnRepo.rejectBySeller] Supabase update error:", sbErr);
      }
    } catch (err) {
      console.error("[returnRepo.rejectBySeller] ReturnRequest update exception:", err);
    }

    try {
      await supabase
        .from("Order")
        .update({
          returnStatus: "REJECTED",
          updatedAt: now,
        })
        .eq("id", ret.orderId);
    } catch (err) {}

    // Send notification to buyer
    await notificationRepo.create({
      recipientEmail: ret.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Retur Ditolak Penjual",
      message: `Pengajuan retur #${ret.orderId} ditolak oleh ${ret.storeName}. Alasan: ${sellerRejectReason}`,
      actionLink: `/orders/return/${ret.orderId}`,
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    return ret;
  },

  async submitReturnShipment(
    returnId: string,
    returnWaybillNumber: string,
    returnCourier: string
  ): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.status = "IN_TRANSIT_TO_SELLER";
    ret.returnWaybillNumber = returnWaybillNumber.trim().toUpperCase();
    ret.returnCourier = returnCourier;
    ret.updatedAt = now;
    globalReturnsCache.set(ret.id, ret);

    const order = globalOrdersCache.get(ret.orderId);
    if (order) {
      order.returnStatus = "IN_TRANSIT_TO_SELLER";
      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);

      const metaStore = loadPersistentOrdersMeta();
      metaStore[order.id] = {
        ...(metaStore[order.id] || {}),
        returnStatus: "IN_TRANSIT_TO_SELLER",
      };
      savePersistentOrdersMeta(metaStore);
    }

    try {
      const { error: sbErr } = await supabase
        .from("ReturnRequest")
        .update({
          status: "IN_TRANSIT_TO_SELLER",
          returnWaybillNumber: ret.returnWaybillNumber,
          returnCourier: ret.returnCourier,
          updatedAt: now,
        })
        .eq("id", ret.id);
      if (sbErr) {
        console.error("[returnRepo.submitReturnShipment] Supabase update error:", sbErr);
      }
    } catch (err) {
      console.error("[returnRepo.submitReturnShipment] ReturnRequest update exception:", err);
    }

    try {
      await supabase
        .from("Order")
        .update({
          returnStatus: "IN_TRANSIT_TO_SELLER",
          updatedAt: now,
        })
        .eq("id", ret.orderId);
    } catch (err) {}

    // Send notification to seller
    await notificationRepo.create({
      recipientEmail: "seller@tonalzone.id",
      recipientRole: "seller",
      storeId: ret.storeId,
      type: "order",
      title: "Unit Retur Sedang Dikirim Pembeli",
      message: `Pembeli telah mengirim unit retur #${ret.orderId} via ${returnCourier} dengan resi: ${returnWaybillNumber}.`,
      actionLink: "/seller/returns",
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    return ret;
  },

  async confirmReceipt(returnId: string): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.status = "RECEIVED_INSPECTING";
    ret.updatedAt = now;
    globalReturnsCache.set(ret.id, ret);

    const order = globalOrdersCache.get(ret.orderId);
    if (order) {
      order.returnStatus = "RECEIVED_INSPECTING";
      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);

      const metaStore = loadPersistentOrdersMeta();
      metaStore[order.id] = {
        ...(metaStore[order.id] || {}),
        returnStatus: "RECEIVED_INSPECTING",
      };
      savePersistentOrdersMeta(metaStore);
    }

    try {
      const { error: sbErr } = await supabase
        .from("ReturnRequest")
        .update({
          status: "RECEIVED_INSPECTING",
          updatedAt: now,
        })
        .eq("id", ret.id);
      if (sbErr) {
        console.error("[returnRepo.confirmReceipt] Supabase update error:", sbErr);
      }
    } catch (err) {
      console.error("[returnRepo.confirmReceipt] ReturnRequest update exception:", err);
    }

    try {
      await supabase
        .from("Order")
        .update({
          returnStatus: "RECEIVED_INSPECTING",
          updatedAt: now,
        })
        .eq("id", ret.orderId);
    } catch (err) {}

    // Send notification to buyer
    await notificationRepo.create({
      recipientEmail: ret.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Paket Retur Telah Tiba di Toko",
      message: `Unit retur #${ret.orderId} (${ret.productName}) telah sampai di bengkel ${ret.storeName} dan sedang dalam proses inspeksi teknis & pengujian audio.`,
      actionLink: `/orders/return/${ret.orderId}`,
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    // Send notification to seller
    await notificationRepo.create({
      recipientEmail: "seller@tonalzone.id",
      storeId: ret.storeId,
      recipientRole: "seller",
      type: "order",
      title: "Paket Retur Tiba di Toko",
      message: `Unit retur pesanan #${ret.orderId} (${ret.productName}) telah diterima di toko Anda. Silakan lanjutkan ke pengujian Two-Step QC.`,
      actionLink: "/seller/returns",
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    return ret;
  },

  async issueRefund(returnId: string): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.status = "REFUNDED";
    ret.qcStage = "COMPLETED";
    ret.updatedAt = now;
    globalReturnsCache.set(ret.id, ret);

    const order = globalOrdersCache.get(ret.orderId);
    if (order) {
      order.returnStatus = "REFUNDED";
      order.escrowStatus = "REFUNDED";
      order.cancelReason = order.cancelReason || `Retur Disetujui: Pengembalian dana ($${ret.refundAmount || order.totalAmount})`;
      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);

      const metaStore = loadPersistentOrdersMeta();
      metaStore[order.id] = {
        ...(metaStore[order.id] || {}),
        escrowStatus: "REFUNDED",
        returnStatus: "REFUNDED",
        cancelReason: order.cancelReason,
      };
      savePersistentOrdersMeta(metaStore);

      try {
        supabase
          .from("Order")
          .update({
            status: "REFUNDED",
            updatedAt: now,
          })
          .eq("id", order.id)
          .then(() => {});
      } catch (err) {
        console.error("[returnRepo.issueRefund] Order update error:", err);
      }
    }

    try {
      supabase
        .from("ReturnRequest")
        .update({
          status: "REFUNDED",
          qcStage: "COMPLETED",
          updatedAt: now,
        })
        .eq("id", ret.id)
        .then(() => {});
    } catch (err) {
      console.error("[returnRepo.issueRefund] ReturnRequest update error:", err);
    }

    // Send notification to buyer
    await notificationRepo.create({
      recipientEmail: ret.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Pengembalian Dana Berhasil",
      message: `Dana retur sebesar $${ret.refundAmount} untuk pesanan #${ret.orderId} telah berhasil dikembalikan ke rekening/saldo Anda.`,
      actionLink: `/orders/return/${ret.orderId}`,
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    return ret;
  },

  async submitQcInspection(
    returnId: string,
    passed: boolean,
    notes: string,
    report: {
      channelBalancePassed: boolean;
      frequencyResponsePassed: boolean;
      shellIntegrityPassed: boolean;
      inspectorName?: string;
    }
  ): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.qcStatus = passed ? "PASSED" : "FAILED";
    ret.qcNotes = notes;
    ret.qcAcousticReport = {
      ...report,
      inspectedAt: now,
    };
    ret.updatedAt = now;

    if (!passed) {
      ret.status = "REJECTED";
      ret.qcStage = "COMPLETED";
      ret.sellerRejectReason = `[Hasil Uji Lab QC] ${notes}`;
      const order = globalOrdersCache.get(ret.orderId);
      if (order) {
        order.returnStatus = "REJECTED";
        order.updatedAt = now;
        globalOrdersCache.set(order.id, order);

        const metaStore = loadPersistentOrdersMeta();
        metaStore[order.id] = {
          ...(metaStore[order.id] || {}),
          returnStatus: "REJECTED",
        };
        savePersistentOrdersMeta(metaStore);
      }
    }

    globalReturnsCache.set(ret.id, ret);

    try {
      supabase
        .from("ReturnRequest")
        .update({
          qcStatus: ret.qcStatus,
          qcNotes: ret.qcNotes,
          status: ret.status,
          qcStage: ret.qcStage || null,
          sellerRejectReason: ret.sellerRejectReason || null,
          updatedAt: now,
        })
        .eq("id", ret.id)
        .then(() => {});
    } catch (err) {
      console.error("[returnRepo.submitQcInspection] ReturnRequest update error:", err);
    }

    await notificationRepo.create({
      recipientEmail: ret.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: passed ? "Hasil Uji QC Lab: Cacat Pabrik Terverifikasi" : "Hasil Uji QC Lab: Retur Ditolak",
      message: passed
        ? `Unit IEM #${ret.orderId} lolos uji teknis & akustik lab QC (${notes}). Solusi retur segera diselesaikan.`
        : `Hasil uji lab teknisi toko menunjukkan unit #${ret.orderId} mengalami kerusakan fisik kelalaian pengguna.`,
      actionLink: `/orders/return/${ret.orderId}`,
      unread: true,
    });

    return ret;
  },

  async issueReplacement(
    returnId: string,
    replacementWaybillNumber: string,
    replacementCourier: string
  ): Promise<DbReturnRequest | null> {
    const ret = await this.findById(returnId);
    if (!ret) return null;

    const now = new Date().toISOString();
    ret.status = "REPLACED";
    ret.resolutionType = "REPLACEMENT";
    ret.replacementWaybillNumber = replacementWaybillNumber;
    ret.replacementCourier = replacementCourier;
    ret.qcStage = "COMPLETED";
    ret.updatedAt = now;
    globalReturnsCache.set(ret.id, ret);

    const order = globalOrdersCache.get(ret.orderId);
    if (order) {
      order.returnStatus = "REPLACED";
      order.escrowStatus = "IN_TRANSIT";
      order.waybillNumber = replacementWaybillNumber;
      order.courierCode = replacementCourier;

      if (!order.trackingHistory) order.trackingHistory = [];
      order.trackingHistory.push({
        id: generateCheckpointId(),
        orderId: order.id,
        status: "IN_TRANSIT",
        title: "Unit Pengganti Dikirim oleh Toko",
        description: `Toko telah mengirimkan 1 unit baru pengganti tersegel via ${replacementCourier} dengan resi ${replacementWaybillNumber}.`,
        location: "Pusat Distribusi Toko",
        timestamp: now,
        timeFormatted: formatCheckpointTime(new Date()),
        isCompleted: true,
      });

      order.updatedAt = now;
      globalOrdersCache.set(order.id, order);

      const metaStore = loadPersistentOrdersMeta();
      metaStore[order.id] = {
        ...(metaStore[order.id] || {}),
        escrowStatus: "IN_TRANSIT",
        returnStatus: "REPLACED",
        waybillNumber: replacementWaybillNumber,
        courierCode: replacementCourier,
        trackingHistory: order.trackingHistory,
      };
      savePersistentOrdersMeta(metaStore);

      try {
        await supabase
          .from("Order")
          .update({
            status: "IN_TRANSIT",
            updatedAt: now,
          })
          .eq("id", order.id);
      } catch (err: any) {
        console.error("[returnRepo.issueReplacement] Order update error:", err);
      }

      // Automatically simulate delivery after 3 seconds for seamless demo
      setTimeout(async () => {
        try {
          await orderRepo.advanceTracking(order.id, "DELIVERED");
          await notificationRepo.create({
            recipientEmail: ret.buyerEmail,
            recipientRole: "buyer",
            type: "order",
            title: "Unit Pengganti Telah Tiba",
            message: `Paket unit baru pengganti pesanan #${order.id} (${ret.productName}) telah tiba di alamat Anda. Silakan periksa dan konfirmasi penerimaan barang.`,
            actionLink: `/orders?tab=DELIVERED`,
            unread: true,
            meta: {
              orderId: order.id,
              productName: ret.productName,
              storeName: ret.storeName,
              image: ret.productImage,
            },
          });
          await notificationRepo.create({
            recipientEmail: "seller@tonalzone.id",
            storeId: ret.storeId,
            recipientRole: "seller",
            type: "order",
            title: "Unit Pengganti Sampai di Pembeli",
            message: `Paket unit pengganti pesanan #${order.id} telah tiba di alamat pembeli. Menunggu konfirmasi akhir pembeli.`,
            actionLink: "/seller/returns",
            unread: true,
            meta: {
              orderId: order.id,
              productName: ret.productName,
              storeName: ret.storeName,
              image: ret.productImage,
            },
          });
        } catch (err) {
          console.error("[issueReplacement 3s auto-deliver] Error:", err);
        }
      }, 3000);
    }

    try {
      await supabase
        .from("ReturnRequest")
        .update({
          status: "REPLACED",
          resolutionType: "REPLACEMENT",
          replacementWaybillNumber: ret.replacementWaybillNumber,
          replacementCourier: ret.replacementCourier,
          qcStage: "COMPLETED",
          updatedAt: now,
        })
        .eq("id", ret.id);
    } catch (err: any) {
      console.error("[returnRepo.issueReplacement] ReturnRequest update error:", err);
    }

    await notificationRepo.create({
      recipientEmail: ret.buyerEmail,
      recipientRole: "buyer",
      type: "order",
      title: "Unit Pengganti Sedang Dikirim",
      message: `Toko ${ret.storeName} telah mengirim unit baru pengganti via ${replacementCourier} dengan resi: ${replacementWaybillNumber}.`,
      actionLink: `/orders/return/${ret.orderId}`,
      unread: true,
      meta: {
        orderId: ret.orderId,
        productName: ret.productName,
        storeName: ret.storeName,
        image: ret.productImage,
      },
    });

    return ret;
  },
};
