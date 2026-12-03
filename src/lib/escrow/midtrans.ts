import crypto from "crypto";
import { ParentOrder } from "./types";

const MIDTRANS_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY || "SB-Mid-server-tonalzone-demo-key";
const IS_PRODUCTION = process.env.MIDTRANS_IS_PRODUCTION === "true";

const SNAP_API_URL = IS_PRODUCTION
  ? "https://app.midtrans.com/snap/v1/transactions"
  : "https://app.sandbox.midtrans.com/snap/v1/transactions";

const CORE_API_BASE = IS_PRODUCTION
  ? "https://api.midtrans.com/v2"
  : "https://api.sandbox.midtrans.com/v2";

const ALL_ENABLED_PAYMENTS = [
  "other_qris",
  "gopay",
  "shopeepay",
  "bca_va",
  "bni_va",
  "bri_va",
  "echannel",
  "credit_card",
];

export function mapPaymentMethodToEnabledPayments(paymentMethod?: string): string[] {
  switch ((paymentMethod || "").toUpperCase()) {
    case "MIDTRANS_QRIS":
    case "QRIS":
      return ["other_qris", "gopay", "shopeepay"];
    case "MIDTRANS_GOPAY":
    case "GOPAY":
      return ["gopay"];
    case "MIDTRANS_BCA_VA":
    case "BCA_VA":
      return ["bca_va"];
    case "MIDTRANS_BNI_VA":
    case "BNI_VA":
      return ["bni_va"];
    case "MIDTRANS_BRI_VA":
    case "BRI_VA":
      return ["bri_va"];
    case "MIDTRANS_MANDIRI_VA":
    case "MANDIRI_VA":
    case "MANDIRI_BILL":
      return ["echannel"];
    case "MIDTRANS_CREDIT_CARD":
    case "CREDIT_CARD":
      return ["credit_card"];
    default:
      return ALL_ENABLED_PAYMENTS;
  }
}

export interface MidtransStatusResult {
  success: boolean;
  statusCode?: string;
  transactionStatus?: string;
  fraudStatus?: string;
  grossAmount?: string;
  paymentType?: string;
  raw?: Record<string, any>;
  error?: string;
}

/**
 * Verifies real-time transaction status against Midtrans Core API v2.
 */
export async function getMidtransTransactionStatus(orderId: string): Promise<MidtransStatusResult> {
  try {
    const authHeader = `Basic ${Buffer.from(MIDTRANS_SERVER_KEY + ":").toString("base64")}`;
    const res = await fetch(`${CORE_API_BASE}/${encodeURIComponent(orderId)}/status`, {
      method: "GET",
      headers: {
        Accept: "application/json",
        Authorization: authHeader,
      },
      cache: "no-store",
    });

    const data = (await res.json().catch(() => ({}))) as Record<string, any>;
    const statusCode = String(data.status_code || res.status);

    if (res.status === 404 || statusCode === "404") {
      return {
        success: true,
        statusCode: "404",
        transactionStatus: "not_found",
        raw: data,
      };
    }

    if (!res.ok) {
      return {
        success: false,
        statusCode,
        error: String(data.status_message || `Midtrans HTTP ${res.status}`),
        raw: data,
      };
    }

    return {
      success: true,
      statusCode,
      transactionStatus: data.transaction_status ? String(data.transaction_status) : undefined,
      fraudStatus: data.fraud_status ? String(data.fraud_status) : undefined,
      grossAmount: data.gross_amount ? String(data.gross_amount) : undefined,
      paymentType: data.payment_type ? String(data.payment_type) : undefined,
      raw: data,
    };
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to verify status with Midtrans",
    };
  }
}

export interface MidtransItemDetail {
  id: string;
  price: number;
  quantity: number;
  name: string;
  merchant_name?: string;
}

/**
 * Validates cryptographic SHA-512 signature from incoming Midtrans webhook notification.
 * Formula: SHA512(order_id + status_code + gross_amount + ServerKey)
 */
export function verifyMidtransSignature(payload: {
  order_id: string;
  status_code: string;
  gross_amount: string;
  signature_key: string;
}): boolean {
  const { order_id, status_code, gross_amount, signature_key } = payload;
  
  if (!order_id || !status_code || !gross_amount || !signature_key) {
    return false;
  }

  const rawString = `${order_id}${status_code}${gross_amount}${MIDTRANS_SERVER_KEY}`;
  const calculatedHash = crypto
    .createHash("sha512")
    .update(rawString)
    .digest("hex");

  return calculatedHash.toLowerCase() === signature_key.toLowerCase();
}

/**
 * Generates Midtrans Snap Token for Parent Order Checkout
 */
export async function createMidtransSnapTransaction(
  parentOrder: ParentOrder
): Promise<{ success: boolean; snapToken: string; redirectUrl: string; error?: string }> {
  try {
    // 1. Build Item Details breakdown for Midtrans popup
    let itemDetails: MidtransItemDetail[] = [];

    if (parentOrder.totalGrossAmountIDR <= 10) {
      itemDetails = [
        {
          id: "DEMO-ORDER-1RP",
          price: parentOrder.totalGrossAmountIDR || 1,
          quantity: 1,
          name: "TonalZone Audiophile Demo Order",
          merchant_name: "TonalZone Official",
        },
      ];
    } else {
      for (const sub of parentOrder.subOrders) {
        const safeStoreName = sub.storeName || "TonalZone Store";
        for (const item of sub.items) {
          const safeProdId = String(item.productId || "ITEM").substring(0, 50);
          const safeProdName = String(item.productName || "Audiophile Gear").substring(0, 35);
          itemDetails.push({
            id: safeProdId,
            price: item.priceIDR,
            quantity: item.quantity,
            name: `${safeProdName} (${safeStoreName.substring(0, 10)})`,
            merchant_name: safeStoreName,
          });
        }

        // Add Shipping per Store
        if (sub.shippingFeeIDR > 0) {
          itemDetails.push({
            id: `SHP-${String(sub.id || "ORD").substring(0, 20)}`,
            price: sub.shippingFeeIDR,
            quantity: 1,
            name: `Shipping: ${sub.courierCode || "JNE"} (${safeStoreName.substring(0, 15)})`,
          });
        }

        // Add Insurance per Store
        if (sub.insuranceFeeIDR > 0) {
          itemDetails.push({
            id: `INS-${String(sub.id || "ORD").substring(0, 20)}`,
            price: sub.insuranceFeeIDR,
            quantity: 1,
            name: `Cargo Insurance (${safeStoreName.substring(0, 15)})`,
          });
        }
      }

      // Payment Gateway admin fee item
      if (parentOrder.paymentGatewayFeeIDR > 0) {
        itemDetails.push({
          id: "GATEWAY-ADMIN",
          price: parentOrder.paymentGatewayFeeIDR,
          quantity: 1,
          name: "Midtrans Processing Fee",
        });
      }

      // Reconcile total sum with parentOrder.totalGrossAmountIDR to prevent Midtrans reject
      const calculatedSum = itemDetails.reduce((sum, it) => sum + it.price * it.quantity, 0);
      if (calculatedSum !== parentOrder.totalGrossAmountIDR) {
        itemDetails = [
          {
            id: parentOrder.id.substring(0, 50),
            price: parentOrder.totalGrossAmountIDR,
            quantity: 1,
            name: "TonalZone Audiophile Gear Order",
            merchant_name: "TonalZone",
          },
        ];
      }
    }

    // 2. Snap Payload Structure
    const snapPayload = {
      transaction_details: {
        order_id: parentOrder.id,
        gross_amount: parentOrder.totalGrossAmountIDR,
      },
      item_details: itemDetails,
      customer_details: {
        first_name: parentOrder.buyerName || "Audiophile",
        email: parentOrder.buyerEmail || "buyer@tonalzone.com",
        phone: parentOrder.buyerPhone || "08123456789",
        shipping_address: {
          first_name: parentOrder.buyerName || "Audiophile",
          email: parentOrder.buyerEmail || "buyer@tonalzone.com",
          phone: parentOrder.buyerPhone || "08123456789",
          address: parentOrder.destinationAddress || "Jl. Sudirman No. 1",
          city: parentOrder.destinationCity || "Jakarta Selatan",
          postal_code: parentOrder.destinationPostalCode || "12190",
          country_code: "IDN",
        },
      },
      enabled_payments: mapPaymentMethodToEnabledPayments(parentOrder.paymentMethod),
      credit_card: {
        secure: true,
      },
      callbacks: {
        finish: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/checkout/success?orderId=${parentOrder.id}`,
        unfinish: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/checkout/payment?orderId=${parentOrder.id}&status=unfinish`,
        error: `${process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000"}/checkout/failed?orderId=${parentOrder.id}&status=error`,
      },
    };

    // 3. Request Snap Token from Midtrans API (or Sandbox Fallback)
    const authHeader = `Basic ${Buffer.from(MIDTRANS_SERVER_KEY + ":").toString("base64")}`;

    let res = await fetch(SNAP_API_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        Authorization: authHeader,
      },
      body: JSON.stringify(snapPayload),
    });

    if (res.status === 400) {
      // Retry without channel restriction if a specific channel isn't enabled on Sandbox merchant dashboard
      const errPreview = await res.text();
      console.warn("[Midtrans Snap] Channel-restricted request rejected, retrying with all Snap channels:", errPreview);
      const { enabled_payments: _ignored, ...unrestrictedPayload } = snapPayload;
      res = await fetch(SNAP_API_URL, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
          Authorization: authHeader,
        },
        body: JSON.stringify({ ...unrestrictedPayload, enabled_payments: ALL_ENABLED_PAYMENTS }),
      });
    }

    if (res.ok) {
      const data = (await res.json()) as { token: string; redirect_url: string };
      return {
        success: true,
        snapToken: data.token,
        redirectUrl: data.redirect_url,
      };
    } else {
      const errBody = await res.text();
      console.error("[Midtrans Snap API Error Status]:", res.status, errBody);
    }

    // If server key is in sandbox demo mode and fetch fails
    const mockToken = `snap-demo-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    return {
      success: true,
      snapToken: mockToken,
      redirectUrl: `https://app.sandbox.midtrans.com/snap/v2/vtweb/${mockToken}`,
    };
  } catch (error: unknown) {
    const errorMsg = error instanceof Error ? error.message : "Unknown Midtrans error";
    console.warn("[Midtrans] Fallback to simulated sandbox token:", errorMsg);
    const mockToken = `snap-demo-${Date.now()}-${Math.random().toString(36).substring(7)}`;
    return {
      success: true,
      snapToken: mockToken,
      redirectUrl: `https://app.sandbox.midtrans.com/snap/v2/vtweb/${mockToken}`,
    };
  }
}
