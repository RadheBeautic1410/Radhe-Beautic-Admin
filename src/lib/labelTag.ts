/**
 * The number printed at the top of a barcode label: the supplier's 4-digit code
 * followed by the purchase price divided by 10 (rounded down, at least 2 digits).
 *
 *   supplier 1245, price 700  -> "124570"
 *   supplier 1245, price 695  -> "124569"
 *   supplier 1245, price 1250 -> "1245125"
 *   supplier 1245, price 85   -> "124508"
 */

export const SUPPLIER_CODE_PATTERN = /^\d{4}$/;

export const isValidSupplierCode = (code: string): boolean => SUPPLIER_CODE_PATTERN.test(code);

/** Price part of the tag, or null when there is no usable price (missing, 0, under 10). */
export const priceDigits = (price: string | number | null | undefined): string | null => {
  const n = Number(String(price ?? "").trim());
  if (!Number.isFinite(n)) return null;
  const tens = Math.floor(n / 10);
  if (tens <= 0) return null;
  return String(tens).padStart(2, "0");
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
