import axios from "axios";
import { getKurtiLabelTag } from "@/src/actions/party";

export interface BarcodeRow {
  size: string;
  quantity: number;
}

/**
 * Order the labels round by round (M, L, M, L ...) instead of all of one size
 * and then all of the next. One entry per label.
 */
export const interleaveBarcodeRows = (rows: BarcodeRow[]): BarcodeRow[] => {
  const withQty = rows
    .map((r) => ({ size: r.size, quantity: Number(r.quantity) || 0 }))
    .filter((r) => r.quantity > 0);
  const out: BarcodeRow[] = [];
  const maxQty = Math.max(0, ...withQty.map((r) => r.quantity));
  for (let round = 0; round < maxQty; round++) {
    for (const r of withQty) {
      if (round < r.quantity) out.push({ size: r.size, quantity: 1 });
    }
  }
  return out;
};

/** The supplier + price tag for the label top; a failed lookup just prints without it. */
const labelTagFor = async (code: string): Promise<string | null> => {
  try {
    return await getKurtiLabelTag(code);
  } catch (err) {
    console.error("Label tag lookup failed for", code, err);
    return null;
  }
};

/**
 * Fetch the label PDF for `rows`, printed in the order given. The kurti's
 * supplier + price tag (see src/lib/labelTag.ts) goes at the top of each label.
 */
export const fetchBarcodePdf = async (code: string, rows: unknown[]): Promise<Blob> => {
  const tag = await labelTagFor(code);
  const params = new URLSearchParams({ data: JSON.stringify(rows), id: code });
  if (tag) params.set("tag", tag);
  const res = await axios.get(`${process.env.NEXT_PUBLIC_SERVER_URL}/generate-pdf2?${params}`, {
    responseType: "blob",
  });
  return res.data;
};

/** Save a blob as a file in the browser. */
export const saveBlob = (blob: Blob, fileName: string) => {
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
};

/**
 * Generate the barcode PDF for `rows` (M, L, M, L order) and save it in the
 * browser. Returns false, without a request, when there is nothing to print.
 */
export const downloadBarcodePdf = async (
  code: string,
  rows: BarcodeRow[],
  fileName = `${code}.pdf`
): Promise<boolean> => {
  const toPrint = interleaveBarcodeRows(rows);
  if (toPrint.length === 0) return false;
  saveBlob(await fetchBarcodePdf(code, toPrint), fileName);
  return true;
};
