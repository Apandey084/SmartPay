/**
 * NPCI-Compliant Direct-to-Owner UPI URI Builder & VPA Validator.
 * Zero third-party payment gateway (Zero-MDR) implementation.
 *
 * Spec: upi://pay?pa=<OWNER_VPA>&pn=<ENCODED_OWNER_NAME>&am=<EXACT_BALANCE_DUE>&cu=INR&tr=<UNIQUE_INVOICE_REF>&tn=<ENCODED_RENT_NOTE>
 */

export const UPI_VPA_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export interface UPIPaymentDetails {
  payeeVpa: string;
  payeeName: string;
  amount: number;
  transactionRef: string;
  transactionNote: string;
}

export interface UPIIntentResult {
  upiUri: string;
  qrPayload: string;
  payeeVpa: string;
  payeeName: string;
  amountFormatted: string;
  transactionRef: string;
  appLinks: {
    googlePay: string;
    phonePe: string;
    paytm: string;
  };
}

/**
 * Validates that a UPI VPA adheres to NPCI handle syntax (e.g. name@okhdfcbank).
 */
export function isValidUpiVpa(vpa?: string | null): boolean {
  if (!vpa || typeof vpa !== "string") return false;
  return UPI_VPA_REGEX.test(vpa.trim());
}

/**
 * Generates an NPCI-compliant UPI Intent URI and app-specific deep links.
 */
export function buildUpiPaymentUri(details: UPIPaymentDetails): UPIIntentResult {
  const cleanVpa = details.payeeVpa.trim().toLowerCase();
  if (!isValidUpiVpa(cleanVpa)) {
    throw new Error(`Invalid Owner UPI VPA format: '${details.payeeVpa}'`);
  }

  const payeeName = (details.payeeName || "SmartPay Property Owner").trim();
  const amountFormatted = Math.max(0, Number(details.amount || 0)).toFixed(2);
  const transactionRef = details.transactionRef.trim();
  const transactionNote = details.transactionNote.trim();

  const query = [
    `pa=${encodeURIComponent(cleanVpa)}`,
    `pn=${encodeURIComponent(payeeName)}`,
    `am=${amountFormatted}`,
    `cu=INR`,
    `tr=${encodeURIComponent(transactionRef)}`,
    `tn=${encodeURIComponent(transactionNote)}`,
  ].join("&");

  const upiUri = `upi://pay?${query}`;

  return {
    upiUri,
    qrPayload: upiUri,
    payeeVpa: cleanVpa,
    payeeName,
    amountFormatted,
    transactionRef,
    appLinks: {
      googlePay: `tez://upi/pay?${query}`,
      phonePe: `phonepe://pay?${query}`,
      paytm: `paytmmp://pay?${query}`,
    },
  };
}
