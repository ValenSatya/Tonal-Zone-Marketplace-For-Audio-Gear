export interface MidtransSnapResult {
  status_code?: string;
  status_message?: string;
  transaction_id?: string;
  order_id?: string;
  gross_amount?: string;
  payment_type?: string;
  transaction_time?: string;
  transaction_status?: string;
  fraud_status?: string;
  finish_redirect_url?: string;
}

export interface MidtransSnapCallbacks {
  onSuccess?: (result: MidtransSnapResult) => void;
  onPending?: (result: MidtransSnapResult) => void;
  onError?: (result: MidtransSnapResult) => void;
  onClose?: () => void;
  language?: "id" | "en";
}

export interface MidtransSnapInstance {
  pay: (snapToken: string, callbacks?: MidtransSnapCallbacks) => void;
  hide?: () => void;
  show?: () => void;
}

declare global {
  interface Window {
    snap?: MidtransSnapInstance;
  }
}

export {};
