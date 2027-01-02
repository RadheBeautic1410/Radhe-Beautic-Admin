export const dynamic = "force-dynamic";

import { MAX_RANGE_DAYS, daysInRange } from "@/src/data/business-analytics";
import { getLastSold, getUnsoldDesigns } from "@/src/data/unsold-designs";
import { checkPermission } from "@/src/lib/permissions/server";
import { NextRequest, NextResponse } from "next/server";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const MAX_CODES = 100;
const fail = (error: string, status: number) => NextResponse.json({ error }, { status });

// GET ?from=YYYY-MM-DD&to=YYYY-MM-DD  -> designs in stock with no sale in the range
// GET ?codes=A,B,C                    -> last sale time of those designs
export async function GET(request: NextRequest) {
  const guard = await checkPermission("unsoldDesigns.view");
  if (!guard.ok) return fail("Access denied", guard.status);

  const params = request.nextUrl.searchParams;
  try {
    const codes = params.get("codes");
    if (codes !== null) {
      const list = codes.split(",").filter(Boolean);
      if (list.length > MAX_CODES) return fail(`Ask for at most ${MAX_CODES} designs`, 400);
      return NextResponse.json({ data: list.length ? await getLastSold(list) : {} });
    }

    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const valid = (d: string) => DAY.test(d) && !Number.isNaN(Date.parse(d));
    if (!valid(from) || !valid(to) || from > to) {
      return fail("Give a valid from/to date range", 400);
    }
    if (daysInRange(from, to) > MAX_RANGE_DAYS) {
      return fail(`Pick a range of at most ${MAX_RANGE_DAYS} days`, 400);
    }
    return NextResponse.json({ data: await getUnsoldDesigns(from, to) });
  } catch (error) {
    console.error("unsold-designs:", error);
    return fail("Failed to build the report", 500);
  }
}
