"use server";

import { db } from "@/src/lib/db";
import { currentUser } from "@/src/lib/auth";
import { permissionError } from "@/src/lib/permissions/server";
import {
  STOCK_LOCATIONS,
  StockLocation,
  addToLocation,
  deductFromLocation,
  getLocationQty,
  getTotalQty,
  isStockLocation,
  isValidSize,
  normalizeSizesLocations,
} from "@/src/lib/godown";

// Stock returned to a supplier (Party). Saving a return takes the pieces out of
// Kurti.sizes at the location each line names, lowers the category count, and
// logs every size in StockMovement with toLocation "RETURNED". Cancelling puts
// the pieces back where they came from and keeps the record as CANCELLED.

export type StockReturnItemInput = {
  code: string;
  size: string;
  quantity: number;
  location: StockLocation;
  /** Rate per piece; defaults to the design's actualPrice. */
  price?: number;
};

export type StockReturnInput = {
  partyName: string;
  reason?: string;
  note?: string;
  items: StockReturnItemInput[];
};

export type StockReturnFilter = {
  /** YYYY-MM-DD (India date), inclusive */
  from?: string;
  to?: string;
  partyId?: string;
  status?: "RETURNED" | "CANCELLED";
};

/** A refusal shown to the user as is (thrown to roll back the transaction). */
class ReturnError extends Error {}

/** Marks a StockMovement row as pieces sent back to the supplier. */
const RETURNED = "RETURNED";

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const istStart = (d: string) => new Date(`${d}T00:00:00.000+05:30`);
const istEnd = (d: string) => new Date(`${d}T23:59:59.999+05:30`);
const round2 = (n: number) => Math.round(n * 100) / 100;
const toPrice = (v: any) => {
  const n = parseFloat(String(v ?? ""));
  return Number.isFinite(n) && n >= 0 ? round2(n) : 0;
};

/** "JR41223XL" / "jr41223" -> "JR41223" (CK0 codes are 6 characters). */
const designCode = (raw: string) => {
  const input = String(raw || "").trim().toUpperCase();
  return input.startsWith("CK0") ? input.substring(0, 6) : input.substring(0, 7);
};

const reservedQty = (kurti: any, size: string): number => {
  const row = ((kurti.reservedSizes as any[]) || []).find(
    (r: any) => String(r?.size || "").toUpperCase() === size
  );
  return Math.max(0, parseInt(String(row?.quantity ?? 0), 10) || 0);
};

/**
 * A design as the return screen needs it: its supplier, cost price and the
 * pieces of every size at every location (minus pieces reserved for orders).
 */
export const getReturnKurti = async (rawCode: string) => {
  const denied = await permissionError("stockReturns.create");
  if (denied) return { error: denied.error };
  const code = designCode(rawCode);
  if (code.length < 6) return { error: "Enter a design code, e.g. JR41223" };
  try {
    const kurti = await db.kurti.findFirst({
      where: { code, isDeleted: false },
      select: {
        id: true,
        code: true,
        party: true,
        category: true,
        actualPrice: true,
        sellingPrice: true,
        images: true,
        sizes: true,
        reservedSizes: true,
      },
    });
    if (!kurti) return { error: `No product found for code ${code}` };
    const image = Array.isArray(kurti.images) ? (kurti.images[0] as any)?.url ?? null : null;
    const sizes = ((kurti.sizes as any[]) || [])
      .filter((s: any) => s && getTotalQty(s) > 0)
      .map((s: any) => {
        const size = String(s.size).toUpperCase();
        return {
          size,
          total: getTotalQty(s),
          reserved: reservedQty(kurti, size),
          counts: Object.fromEntries(STOCK_LOCATIONS.map((l) => [l, getLocationQty(s, l)])) as Record<
            StockLocation,
            number
          >,
        };
      });
    return {
      kurti: {
        id: kurti.id,
        code: kurti.code,
        party: kurti.party,
        category: kurti.category,
        price: toPrice(kurti.actualPrice),
        sellingPrice: kurti.sellingPrice,
        image,
        sizes,
      },
    };
  } catch (e: any) {
    console.error("getReturnKurti:", e);
    return { error: "Could not load the product" };
  }
};

export const getReturnParties = async () => {
  const denied = await permissionError("stockReturns.view");
  if (denied) return { error: denied.error, parties: [] };
  const parties = await db.party.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
  return { parties };
};

export const getStockReturns = async (filter: StockReturnFilter = {}) => {
  const denied = await permissionError("stockReturns.view");
  if (denied) return { error: denied.error };
  const where: any = {};
  if (filter.from && DATE_RE.test(filter.from)) where.createdAt = { ...where.createdAt, gte: istStart(filter.from) };
  if (filter.to && DATE_RE.test(filter.to)) where.createdAt = { ...where.createdAt, lte: istEnd(filter.to) };
  if (filter.partyId) where.partyId = filter.partyId;
  if (filter.status) where.status = filter.status;
  const returns = await db.stockReturn.findMany({ where, orderBy: { createdAt: "desc" } });
  return { returns };
};

/** Merges lines for the same code + size + location and checks each one. */
const cleanItems = (items: StockReturnItemInput[]) => {
  if (!Array.isArray(items) || items.length === 0) return { error: "Scan at least one piece" };
  const merged = new Map<string, { code: string; size: string; quantity: number; location: StockLocation; price?: number }>();
  for (const raw of items) {
    const code = designCode(raw?.code);
    const size = String(raw?.size || "").trim().toUpperCase();
    const quantity = Number(raw?.quantity);
    const location = raw?.location;
    if (code.length < 6 || !isValidSize(size)) return { error: `Invalid line ${raw?.code} ${raw?.size}` };
    if (!Number.isInteger(quantity) || quantity < 1) return { error: `${code}-${size}: quantity must be 1 or more` };
    if (!isStockLocation(location)) return { error: `${code}-${size}: choose where the pieces are taken from` };
    const key = `${code}|${size}|${location}`;
    const prev = merged.get(key);
    const price = raw?.price === undefined || raw?.price === null ? undefined : toPrice(raw.price);
    merged.set(key, {
      code,
      size,
      location,
      quantity: (prev?.quantity || 0) + quantity,
      price: price ?? prev?.price,
    });
  }
  return { items: Array.from(merged.values()) };
};

/** Finds the party by name (case-insensitive), adding it to the Party list when new. */
const resolveParty = async (name: string) => {
  const normalizedLowerCase = name.toLowerCase();
  const existing = await db.party.findUnique({ where: { normalizedLowerCase } });
  if (existing) return existing;
  return db.party.create({ data: { normalizedLowerCase, name } });
};

/** Changes each category's stock count by `delta` per piece. */
const adjustCategoryCounts = async (tx: any, byCategory: Map<string, number>, sign: 1 | -1) => {
  for (const [category, pieces] of byCategory) {
    if (!category || !pieces) continue;
    await tx.category.updateMany({
      where: { code: category },
      data: { countTotal: { increment: sign * pieces } },
    });
  }
};

export const createStockReturn = async (input: StockReturnInput) => {
  const denied = await permissionError("stockReturns.create");
  if (denied) return { error: denied.error };

  const partyName = String(input?.partyName ?? "").trim();
  if (!partyName) return { error: "Select the supplier you are returning to" };
  const cleaned = cleanItems(input?.items);
  if ("error" in cleaned) return { error: cleaned.error };
  const wanted = cleaned.items;

  try {
    const user = await currentUser();
    const party = await resolveParty(partyName);
    const codes = Array.from(new Set(wanted.map((i) => i.code)));

    const saved = await db.$transaction(
      async (tx) => {
        // Read inside the transaction: a sale of the same design meanwhile makes
        // the write conflict instead of silently overwriting it.
        const kurtis = await tx.kurti.findMany({ where: { code: { in: codes }, isDeleted: false } });
        const byCode = new Map(kurtis.map((k) => [k.code, k]));
        const errors: string[] = [];
        const lines: any[] = [];
        const byCategory = new Map<string, number>();

        for (const code of codes) {
          const kurti = byCode.get(code);
          if (!kurti) {
            errors.push(`No product found for code ${code}`);
            continue;
          }
          let sizes = normalizeSizesLocations(((kurti.sizes as any[]) || []).filter(Boolean));
          let pieces = 0;
          for (const item of wanted.filter((i) => i.code === code)) {
            const idx = sizes.findIndex((s: any) => String(s.size).toUpperCase() === item.size);
            if (idx === -1) {
              errors.push(`${code}-${item.size}: no stock`);
              continue;
            }
            try {
              sizes[idx] = deductFromLocation(sizes[idx], item.quantity, item.location, `${code}-${item.size}`);
            } catch (e: any) {
              errors.push(e.message);
              continue;
            }
            const reserved = reservedQty(kurti, item.size);
            if (reserved > 0 && getTotalQty(sizes[idx]) < reserved) {
              errors.push(`${code}-${item.size}: ${reserved} piece(s) are reserved for orders`);
              continue;
            }
            pieces += item.quantity;
            lines.push({
              kurtiId: kurti.id,
              code,
              size: item.size,
              quantity: item.quantity,
              location: item.location,
              price: item.price ?? toPrice(kurti.actualPrice),
              party: kurti.party || null,
              image: Array.isArray(kurti.images) ? (kurti.images[0] as any)?.url ?? null : null,
            });
          }
          if (!pieces) continue;
          sizes = sizes.filter((s: any) => getTotalQty(s) > 0);
          await tx.kurti.update({
            where: { id: kurti.id },
            data: {
              sizes,
              countOfPiece: Math.max(0, (kurti.countOfPiece || 0) - pieces),
              lastUpdatedTime: new Date(),
            },
          });
          const cat = String(kurti.category || "").toUpperCase();
          byCategory.set(cat, (byCategory.get(cat) || 0) + pieces);
        }

        if (errors.length) throw new ReturnError(`Nothing was returned. ${errors.join("; ")}`);

        await adjustCategoryCounts(tx, byCategory, -1);

        const last = await tx.stockReturn.findFirst({ orderBy: { returnNo: "desc" }, select: { returnNo: true } });
        const returnNo = (last?.returnNo || 0) + 1;
        const record = await tx.stockReturn.create({
          data: {
            returnNo,
            partyId: party.id,
            partyName: party.name,
            reason: input.reason?.trim() || null,
            note: input.note?.trim() || null,
            items: lines,
            totalPieces: lines.reduce((s, l) => s + l.quantity, 0),
            totalAmount: round2(lines.reduce((s, l) => s + l.quantity * l.price, 0)),
            createdById: user?.id ?? null,
            createdByName: user?.name ?? null,
          },
        });

        await tx.stockMovement.createMany({
          data: lines.map((l) => ({
            code: l.code,
            size: l.size,
            quantity: l.quantity,
            fromLocation: l.location,
            toLocation: RETURNED,
            movedBy: `${user?.name || "unknown"} (return #${returnNo} to ${party.name})`,
            kurtiId: l.kurtiId,
          })),
        });
        return record;
      },
      { maxWait: 10000, timeout: 60000 }
    );

    return {
      success: `Return #${saved.returnNo} saved: ${saved.totalPieces} piece(s) to ${saved.partyName}.`,
      stockReturn: saved,
    };
  } catch (e: any) {
    if (e instanceof ReturnError) return { error: e.message };
    console.error("createStockReturn:", e);
    if (String(e?.message || "").match(/write ?conflict|P2034/i)) {
      return { error: "Stock changed while saving (a sale at the same time). Please save again." };
    }
    return { error: "Failed to save the return" };
  }
};

/** Cancels a return: every piece goes back to the location it was taken from. */
export const cancelStockReturn = async (id: string) => {
  const denied = await permissionError("stockReturns.cancel");
  if (denied) return { error: denied.error };
  try {
    const user = await currentUser();
    const result = await db.$transaction(
      async (tx) => {
        const ret = await tx.stockReturn.findUnique({ where: { id } });
        if (!ret) throw new ReturnError("Return not found");
        if (ret.status === "CANCELLED") throw new ReturnError("This return is already cancelled");

        const codes = Array.from(new Set(ret.items.map((i) => i.code)));
        const kurtis = await tx.kurti.findMany({ where: { code: { in: codes } } });
        const byCode = new Map(kurtis.map((k) => [k.code, k]));
        const byCategory = new Map<string, number>();
        const missing: string[] = [];

        for (const code of codes) {
          const kurti = byCode.get(code);
          if (!kurti) {
            missing.push(code);
            continue;
          }
          const sizes = normalizeSizesLocations(((kurti.sizes as any[]) || []).filter(Boolean));
          let pieces = 0;
          for (const item of ret.items.filter((i) => i.code === code)) {
            const location = isStockLocation(item.location) ? item.location : "GODOWN";
            const idx = sizes.findIndex((s: any) => String(s.size).toUpperCase() === item.size);
            if (idx === -1) sizes.push(addToLocation({ size: item.size, quantity: 0 }, item.quantity, location));
            else sizes[idx] = addToLocation(sizes[idx], item.quantity, location);
            pieces += item.quantity;
          }
          await tx.kurti.update({
            where: { id: kurti.id },
            data: {
              sizes,
              countOfPiece: (kurti.countOfPiece || 0) + pieces,
              lastUpdatedTime: new Date(),
            },
          });
          const cat = String(kurti.category || "").toUpperCase();
          byCategory.set(cat, (byCategory.get(cat) || 0) + pieces);
        }
        if (missing.length) throw new ReturnError(`Cannot cancel: product ${missing.join(", ")} no longer exists`);

        await adjustCategoryCounts(tx, byCategory, 1);
        await tx.stockMovement.createMany({
          data: ret.items.map((l) => ({
            code: l.code,
            size: l.size,
            quantity: l.quantity,
            fromLocation: RETURNED,
            toLocation: isStockLocation(l.location) ? l.location : "GODOWN",
            movedBy: `${user?.name || "unknown"} (cancelled return #${ret.returnNo})`,
            kurtiId: l.kurtiId,
          })),
        });
        return tx.stockReturn.update({
          where: { id },
          data: { status: "CANCELLED", cancelledAt: new Date(), cancelledByName: user?.name ?? null },
        });
      },
      { maxWait: 10000, timeout: 60000 }
    );
    return {
      success: `Return #${result.returnNo} cancelled. ${result.totalPieces} piece(s) are back in stock.`,
      stockReturn: result,
    };
  } catch (e: any) {
    if (e instanceof ReturnError) return { error: e.message };
    console.error("cancelStockReturn:", e);
    return { error: "Failed to cancel the return" };
  }
};


