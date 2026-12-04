import { NextResponse } from "next/server";
import { splitOrderForCheckout, createMidtransSnapTransaction, CartItemCheckoutInput, PaymentMethod } from "@/lib/escrow";
import { orderRepo, productRepo, voucherRepo } from "@/lib/supabase-db";
import { serverBroadcastRealtime } from "@/lib/server-realtime";
import { BASELINE_RATES } from "@/lib/currency/engine";
import { requireAuth } from "@/lib/auth/guard";
import { generateOrderItemId, generateUserId } from "@/lib/id-generator";

export async function POST(request: Request) {
  const auth = await requireAuth();
  if (auth.error) return auth.error;

  try {
    const body = await request.json();
    const {
      buyerId: requestedBuyerId,
      buyerName,
      buyerEmail: requestedBuyerEmail,
      buyerPhone,
      destinationAddress,
      destinationCity,
      destinationPostalCode,
      paymentMethod = "MIDTRANS_QRIS" as PaymentMethod,
      cartItems,
      storeCourierSelections,
    } = body;

    const buyerId = auth.user.role === "ADMIN" && requestedBuyerId ? requestedBuyerId : auth.user.id;
    const buyerEmail =
      auth.user.role === "ADMIN" && requestedBuyerEmail
        ? String(requestedBuyerEmail).trim().toLowerCase()
        : auth.user.email;

    // Validation
    if (!buyerEmail || !destinationAddress || !destinationCity) {
      return NextResponse.json(
        { success: false, error: "Buyer email, shipping address, and city are required." },
        { status: 400 }
      );
    }

    if (!cartItems || !Array.isArray(cartItems) || cartItems.length === 0) {
      return NextResponse.json(
        { success: false, error: "Cart is empty. Please select products to checkout." },
        { status: 400 }
      );
    }

    // --- REAL-TIME INVENTORY & STOCK VALIDATION ---
    for (const item of cartItems) {
      const pId = item.productId || item.id;
      const requestedQty = Number(item.quantity) || 1;
      const availableStock = await productRepo.getStock(pId);

      if (availableStock < requestedQty) {
        const prodName = item.name || item.productName || "Produk pilihan";
        return NextResponse.json(
          {
            success: false,
            error: `Stok produk "${prodName}" tidak mencukupi. Tersedia: ${availableStock} unit, diminta: ${requestedQty} unit.`,
          },
          { status: 400 }
        );
      }
    }

    // --- ATOMIC STOCK DEDUCTION WITH ROLLBACK ---
    const deductedItems: { productId: string; quantity: number }[] = [];
    for (const item of cartItems) {
      const pId = item.productId || item.id;
      const requestedQty = Number(item.quantity) || 1;
      const deductRes = await productRepo.deductStock(pId, requestedQty);
      if (!deductRes.success) {
        // Rollback all items previously deducted in this transaction
        for (const prev of deductedItems) {
          await productRepo.restoreStock(prev.productId, prev.quantity);
        }
        return NextResponse.json(
          {
            success: false,
            error: deductRes.error || "Gagal mengalokasikan stok barang.",
            code: "STOCK_INSUFFICIENT",
          },
          { status: 409 }
        );
      }
      deductedItems.push({ productId: pId, quantity: requestedQty });
    }

    // 1. Split order by Store & compute shipping + platform escrow fees
    const parentOrder = splitOrderForCheckout({
      buyerId: buyerId || generateUserId(),
      buyerName: buyerName || auth.user.name || "Audiophile Collector",
      buyerEmail,
      buyerPhone: buyerPhone || "08123456789",
      destinationAddress,
      destinationCity,
      destinationPostalCode: destinationPostalCode || "12190",
      paymentMethod,
      cartItems: cartItems as CartItemCheckoutInput[],
      storeCourierSelections,
    });

    const promoRaw = String(body.promoCode || "").trim().toUpperCase();
    const subtotalUSD = parentOrder.subOrders.reduce((s, sub) => s + sub.itemsSubtotalUSD, 0);
    let isDemoPromo = Boolean(body.isDemoRp1) || ["DEMO1RP", "RP1", "DEMO", "TONAL1RP"].includes(promoRaw);
    let discountUSD = 0;

    if (!isDemoPromo && promoRaw) {
      const voucherCheck = await voucherRepo.validate(promoRaw, subtotalUSD);
      if (voucherCheck.valid && voucherCheck.voucher?.discountType === "SPECIAL_RP1") {
        isDemoPromo = true;
      } else if (voucherCheck.valid && voucherCheck.discountUSD) {
        discountUSD = voucherCheck.discountUSD;
      } else if (promoRaw === "TONAL10") {
        discountUSD = Math.round(subtotalUSD * 0.1 * 100) / 100;
      } else if (promoRaw === "AUDIOPHILE") {
        discountUSD = Math.round(subtotalUSD * 0.15 * 100) / 100;
      } else if (promoRaw === "TONAL50") {
        discountUSD = Math.round(subtotalUSD * 0.5 * 100) / 100;
      }
    }

    const totalShippingUSD =
      body.shippingFee !== undefined && Number(body.shippingFee) >= 0
        ? Number(body.shippingFee)
        : parentOrder.subOrders.reduce((s, sub) => s + sub.shippingFeeUSD, 0);

    const totalInsuranceUSD =
      body.isInsured === false
        ? 0
        : body.insuranceFee !== undefined && Number(body.insuranceFee) >= 0
        ? Number(body.insuranceFee)
        : parentOrder.subOrders.reduce((s, sub) => s + sub.insuranceFeeUSD, 0);

    const totalPlatformFeeUSD =
      isDemoPromo
        ? 0
        : body.platformFee !== undefined && Number(body.platformFee) >= 0
        ? Number(body.platformFee)
        : 0.1;

    if (isDemoPromo) {
      parentOrder.totalGrossAmountIDR = 1;
      parentOrder.totalGrossAmountUSD = 0.0000625;
      parentOrder.paymentGatewayFeeIDR = 0;
      for (const sub of parentOrder.subOrders) {
        sub.grossAmountIDR = 1;
        sub.grossAmountUSD = 0.0000625;
      }
    } else {
      const grandTotalUSD = Math.max(
        0,
        subtotalUSD - discountUSD + totalShippingUSD + totalInsuranceUSD + totalPlatformFeeUSD
      );
      parentOrder.totalGrossAmountUSD = Math.round(grandTotalUSD * 100) / 100;
      parentOrder.totalGrossAmountIDR = Math.max(1000, Math.round(grandTotalUSD * BASELINE_RATES.IDR));
      parentOrder.paymentGatewayFeeIDR = Math.round(totalPlatformFeeUSD * BASELINE_RATES.IDR);
    }

    if (promoRaw) {
      voucherRepo.incrementUsage(promoRaw).catch(() => {});
    }

    // 2. Generate Midtrans Snap Token BEFORE saving so token is persisted with every sub-order
    const snapResult = await createMidtransSnapTransaction(parentOrder);
    parentOrder.midtransSnapToken = snapResult.snapToken;
    parentOrder.midtransRedirectUrl = snapResult.redirectUrl;

    // 3. Persist each subOrder in orderRepo
    const subCount = Math.max(1, parentOrder.subOrders.length);
    for (const sub of parentOrder.subOrders) {
      const shareRatio = subtotalUSD > 0 ? sub.itemsSubtotalUSD / subtotalUSD : 1 / subCount;
      const subShipping = isDemoPromo ? 0 : Math.round(totalShippingUSD * shareRatio * 100) / 100;
      const subInsurance = isDemoPromo ? 0 : Math.round(totalInsuranceUSD * shareRatio * 100) / 100;
      const subPlatformFee = isDemoPromo ? 0 : Math.round(totalPlatformFeeUSD * shareRatio * 100) / 100;
      const subDiscount = isDemoPromo ? 0 : Math.round(discountUSD * shareRatio * 100) / 100;
      const subTotalUSD = isDemoPromo
        ? 0.0000625
        : Math.max(0, Math.round((sub.itemsSubtotalUSD - subDiscount + subShipping + subInsurance + subPlatformFee) * 100) / 100);

      await orderRepo.create({
        id: sub.id,
        parentOrderId: parentOrder.id,
        buyerId: parentOrder.buyerId,
        buyerName: parentOrder.buyerName,
        buyerEmail: parentOrder.buyerEmail,
        buyerPhone: parentOrder.buyerPhone,
        destinationAddress: parentOrder.destinationAddress,
        destinationCity: parentOrder.destinationCity,
        destinationPostalCode: parentOrder.destinationPostalCode,
        storeId: sub.storeId,
        storeName: sub.storeName,
        items: sub.items.map((it) => ({
          id: generateOrderItemId(),
          orderId: sub.id,
          productId: it.productId,
          productName: it.productName,
          brand: it.brand,
          category: it.category,
          price: it.priceUSD,
          quantity: it.quantity,
          selectedVariant: it.selectedVariant,
          image: it.image,
          itemTotal: it.itemTotalUSD,
        })),
        itemsSubtotal: sub.itemsSubtotalUSD,
        shippingFee: subShipping,
        insuranceFee: subInsurance,
        isInsured: body.isInsured !== false && (Boolean(body.isInsured) || subInsurance > 0),
        platformFee: subPlatformFee,
        platformCommissionRate: 0.03,
        platformCommissionFee: Math.round(sub.itemsSubtotalUSD * 0.03 * 100) / 100,
        netSellerPayout: Math.round((subTotalUSD - sub.itemsSubtotalUSD * 0.03) * 100) / 100,
        totalAmount: subTotalUSD,
        courierCode: body.courierName || body.courierCode || sub.courierCode || "JNE Express",
        serviceTier: sub.serviceTier,
        paymentMethod: parentOrder.paymentMethod,
        paymentStatus: "PENDING",
        escrowStatus: "PAYMENT_PENDING",
        midtransSnapToken: snapResult.snapToken,
        midtransRedirectUrl: snapResult.redirectUrl,
      });
    }
    // Broadcast order created event to all connected browsers & devices via SSE
    try {
      serverBroadcastRealtime("ORDERS", {
        orderId: parentOrder.id,
        status: "PENDING",
      });
      serverBroadcastRealtime("NOTIFICATIONS", {
        type: "order",
        title: "Pesanan Baru Masuk",
        message: `Pesanan #${parentOrder.id} (${parentOrder.subOrders.length} paket toko) telah dibuat.`,
        actionLink: "/orders",
      });
    } catch {}

    return NextResponse.json({
      success: true,
      message: `Order created successfully! Split into ${parentOrder.subOrders.length} merchant package(s).`,
      order: parentOrder,
      orderId: parentOrder.id,
      subOrderId: parentOrder.subOrders[0]?.id || parentOrder.id,
      grossAmountIDR: parentOrder.totalGrossAmountIDR,
      snapToken: snapResult.snapToken,
      redirectUrl: snapResult.redirectUrl,
    });
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Failed to initiate multi-vendor checkout.";
    console.error("Create order checkout error:", error);
    return NextResponse.json(
      { success: false, error: errorMsg },
      { status: 500 }
    );
  }
}
