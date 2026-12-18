/**
 * The number printed at the top of a barcode label: the supplier's 4-digit code
 * followed by (purchase price + 100) divided by 10, rounded down.
 *
 *   supplier 1245, price 700  -> "124580"
 *   supplier 1245, price 695  -> "124579"
 *   supplier 1245, price 1250 -> "1245135"
 *   supplier 1245, price 85   -> "124518"
 */

/** Added to the purchase price before it is printed, so the label does not show the real cost. */
export const LABEL_PRICE_MARKUP = 100;

export const SUPPLIER_CODE_PATTERN = /^\d{4}$/;

export const isValidSupplierCode = (code: string): boolean => SUPPLIER_CODE_PATTERN.test(code);

/** Price part of the tag, or null when there is no usable price (missing, 0, under 10). */
export const priceDigits = (price: string | number | null | undefined): string | null => {
  const n = Number(String(price ?? "").trim());
  if (!Number.isFinite(n)) return null;
  if (n < 10) return null;
  return String(Math.floor((n + LABEL_PRICE_MARKUP) / 10));
};

/** The full tag, or null when the supplier has no valid code or the price is missing. */
export const buildLabelTag = (
  supplierCode: string | null | undefined,
  price: string | number | null | undefined
): string | null => {
  const code = String(supplierCode ?? "").trim();
  if (!isValidSupplierCode(code)) return null;
  const digits = priceDigits(price);
  return digits ? `${code}${digits}` : null;
};
