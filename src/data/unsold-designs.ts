import { db } from "@/src/lib/db";
import { collectRows } from "@/src/data/sales-by-location";
import { STOCK_LOCATIONS, StockLocation, getLocationQty, getTotalQty } from "@/src/lib/godown";
import { istDayStart } from "@/src/lib/ist";

/**
 * Designs that are in stock now but had no sale between two IST days.
 * Sales come from `collectRows` (scans, shop bills, order bills, accepted customer
 * orders), so this agrees with Sales by Location and Analytics. See UNSOLD_DESIGNS.md.
 */

export interface UnsoldDesign {
  code: string;
  category: string;
  party: string;
  image: string | null;
  pieces: number;
  perLocation: Record<StockLocation, number>;
  price: number;
  /** When the design was uploaded (null on very old records). */
  addedAt: Date | null;
  /** Uploaded, or given this code by a category move, after the period began. */
  isNew: boolean;
}

const firstImage = (images: unknown): string | null => {
  const list = (images ?? []) as { url?: string; is_hidden?: boolean }[];
  return (list.find((i) => i?.url && !i.is_hidden) ?? list.find((i) => i?.url))?.url || null;
};

export const getUnsoldDesigns = async (from: string, to: string): Promise<UnsoldDesign[]> => {
  const start = istDayStart(from);
  const [sales, kurtis, moves] = await Promise.all([
    collectRows({ from, to }),
    db.kurti.findMany({
      where: { isDeleted: false, code: { not: { startsWith: "TES" } } },
      select: {
        code: true,
        category: true,
        party: true,
        images: true,
        sizes: true,
        sellingPrice: true,
        createdAt: true,
      },
    }),
    // A category move gives the pieces a new code but keeps the old upload date.
    db.movedKurtiHistory.findMany({
      where: { date: { gte: start } },
      select: { newKurtiCode: true },
    }),
  ]);

  const sold = new Set(sales.map((r) => r.code.toUpperCase()));
  const moved = new Set(moves.map((m) => m.newKurtiCode.toUpperCase()));

  const designs: UnsoldDesign[] = [];
  for (const k of kurtis) {
    const code = k.code.toUpperCase();
    if (sold.has(code)) continue;
    const sizes = (k.sizes || []) as any[];
    const pieces = sizes.reduce((sum, s) => sum + getTotalQty(s), 0);
    if (pieces <= 0) continue;
    designs.push({
      code: k.code,
      category: String(k.category || "").trim().toUpperCase() || "UNKNOWN",
      party: k.party,
      image: firstImage(k.images),
      pieces,
      perLocation: Object.fromEntries(
        STOCK_LOCATIONS.map((loc) => [loc, sizes.reduce((sum, s) => sum + getLocationQty(s, loc), 0)])
      ) as Record<StockLocation, number>,
      price: parseInt(k.sellingPrice) || 0,
      addedAt: k.createdAt,
      isNew: moved.has(code) || (!!k.createdAt && k.createdAt >= start),
    });
  }
  return designs;
};

/**
 * Last sale of each given design, at any time. Asked for one page of designs at a
 * time: reading it for every design would scan the whole sales history.
 */
export const getLastSold = async (codes: string[]): Promise<Record<string, Date>> => {
  const where = { code: { in: codes } };
  const [scans, shop, online, orders] = await Promise.all([
    db.sell.groupBy({ by: ["code"], where, _max: { sellTime: true } }),
    db.offlineSell.groupBy({ by: ["code"], where, _max: { sellTime: true } }),
    db.onlineSell.groupBy({ by: ["code"], where, _max: { sellTime: true } }),
    db.cartProduct.findMany({
      where: { kurti: { is: { code: { in: codes } } } },
      select: {
        adminSideSizes: true,
        kurti: { select: { code: true } },
        Cart: { select: { customerOrders: { select: { acceptedAt: true, status: true } } } },
      },
    }),
  ]);

  const last: Record<string, Date> = {};
  const note = (code: string, at: Date | null | undefined) => {
    if (at && (!last[code] || at > last[code])) last[code] = at;
  };
  for (const g of [...scans, ...shop, ...online]) note(g.code, g._max.sellTime);
  for (const cp of orders) {
    // Same rule as collectRows: only accepted pieces, and returned parcels are not sales.
    if (!((cp.adminSideSizes || []) as any[]).some((s) => s?.size && s.quantity > 0)) continue;
    for (const o of cp.Cart?.customerOrders || []) {
      if (o.status !== "RTO") note(cp.kurti.code, o.acceptedAt);
    }
  }
  return last;
};
