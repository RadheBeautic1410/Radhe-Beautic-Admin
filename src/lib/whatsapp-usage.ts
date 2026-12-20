/** Turns Meta's daily cost figures into the totals shown on the WhatsApp Sending page. */
import { istDay } from "@/src/lib/ist";

export type Spend = { messages: number; cost: number };
export type SpendRow = { offers: Spend; orders: Spend };

export type Usage = {
  today: SpendRow;
  thisMonth: SpendRow;
  lastMonth: SpendRow;
  /** Days with messages, newest first; day = "YYYY-MM-DD" */
  days: ({ day: string } & SpendRow)[];
  last24Hours: { offers: number; people: number };
  messagingLimit: string | null;
};

const emptyRow = (): SpendRow => ({ offers: { messages: 0, cost: 0 }, orders: { messages: 0, cost: 0 } });

/** "2027-01" -> "2026-12" */
export const monthBefore = (month: string) => {
  const [year, m] = month.split("-").map(Number);
  return m === 1 ? `${year - 1}-12` : `${year}-${String(m - 1).padStart(2, "0")}`;
};

/** Marketing messages are offers; everything else is about orders. */
export const summarizeSpend = (
  points: { start: number; pricing_category: string; volume: number; cost: number }[],
  now: Date = new Date()
): Pick<Usage, "today" | "thisMonth" | "lastMonth" | "days"> => {
  const byDay = new Map<string, SpendRow>();
  const total = { today: emptyRow(), thisMonth: emptyRow(), lastMonth: emptyRow() };
  const today = istDay(now);
  const month = today.slice(0, 7);
  for (const p of points) {
    const day = istDay(p.start * 1000);
    if (!byDay.has(day)) byDay.set(day, emptyRow());
    const rows = [byDay.get(day)!];
    if (day === today) rows.push(total.today);
    if (day.startsWith(month)) rows.push(total.thisMonth);
    if (day.startsWith(monthBefore(month))) rows.push(total.lastMonth);
    for (const row of rows) {
      const spend = p.pricing_category === "MARKETING" ? row.offers : row.orders;
      spend.messages += p.volume ?? 0;
      spend.cost += p.cost ?? 0;
    }
  }
  const days = Array.from(byDay, ([day, row]) => ({ day, ...row })).sort((a, b) => b.day.localeCompare(a.day));
  return { ...total, days };
};
