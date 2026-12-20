import { expect, it } from "vitest";
import { istDayStart } from "@/src/lib/ist";
import { summarizeSpend } from "@/src/lib/whatsapp-usage";

it("adds up offers and order updates by day and month, in India time", () => {
  const point = (day: string, pricing_category: string, volume: number, cost: number) => ({
    start: istDayStart(day).getTime() / 1000,
    pricing_category,
    volume,
    cost,
  });
  const usage = summarizeSpend(
    [
      point("2026-12-31", "MARKETING", 10, 8),
      point("2027-01-01", "UTILITY", 4, 0.5),
      point("2027-01-02", "UTILITY", 2, 0.25),
      point("2027-01-02", "MARKETING", 1, 0.75),
    ],
    new Date("2027-01-01T19:00:00Z") // 2 January, 00:30 in India
  );
  expect(usage.today).toEqual({ offers: { messages: 1, cost: 0.75 }, orders: { messages: 2, cost: 0.25 } });
  expect(usage.thisMonth).toEqual({ offers: { messages: 1, cost: 0.75 }, orders: { messages: 6, cost: 0.75 } });
  expect(usage.lastMonth.offers).toEqual({ messages: 10, cost: 8 });
  expect(usage.days.map((d) => d.day)).toEqual(["2027-01-02", "2027-01-01", "2026-12-31"]);
});
