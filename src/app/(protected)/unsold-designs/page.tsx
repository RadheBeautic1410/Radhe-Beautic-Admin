"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { Loader2 } from "lucide-react";
import { PermissionGate } from "@/src/components/auth/permission-gate";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import { LOCATION_LABELS, STOCK_LOCATIONS } from "@/src/lib/godown";
import { formatISTDate, istDay, istToday } from "@/src/lib/ist";
import type { UnsoldDesign } from "@/src/data/unsold-designs";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEFAULT_DAYS = 10;
const PRESET_DAYS = [10, 15, 30, 60, 90];
const PAGE_SIZE = 50;

/** First day of the last `days` days, today included. */
const startOfLast = (days: number) => istDay(Date.now() - (days - 1) * DAY_MS);
const num = (n: number) => n.toLocaleString("en-IN");

/** Dates arrive as text in JSON. */
type Design = Omit<UnsoldDesign, "addedAt"> & { addedAt: string | null };

type Sort = "pieces" | "oldest" | "newest" | "code";
const SORTS: Record<Sort, { label: string; compare: (a: Design, b: Design) => number }> = {
  pieces: { label: "Most pieces first", compare: (a, b) => b.pieces - a.pieces },
  oldest: {
    label: "Oldest design first",
    compare: (a, b) => (a.addedAt || "").localeCompare(b.addedAt || ""),
  },
  newest: {
    label: "Newest design first",
    compare: (a, b) => (b.addedAt || "").localeCompare(a.addedAt || ""),
  },
  code: { label: "Design code", compare: (a, b) => a.code.localeCompare(b.code) },
};

const getJson = async (url: string) => {
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok) throw new Error(json?.error || "Failed to load");
  return json.data;
};

const selectClass = "h-10 rounded-md border border-input bg-white px-3 text-sm";

function UnsoldDesignsPage() {
  const [range, setRange] = useState(() => ({ from: startOfLast(DEFAULT_DAYS), to: istToday() }));
  const [draft, setDraft] = useState(range); // custom dates, until Show is pressed
  const [category, setCategory] = useState("");
  const [includeNew, setIncludeNew] = useState(false);
  const [sort, setSort] = useState<Sort>("pieces");
  const [page, setPage] = useState(0);

  const applyRange = (next: { from: string; to: string }) => {
    setDraft(next);
    setRange(next);
    setPage(0);
  };

  const report = useQuery<Design[]>({
    queryKey: ["unsoldDesigns", range.from, range.to],
    queryFn: () => getJson(`/api/reports/unsold-designs?from=${range.from}&to=${range.to}`),
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const designs = useMemo(() => report.data || [], [report.data]);
  const newCount = useMemo(() => designs.filter((d) => d.isNew).length, [designs]);
  const inScope = useMemo(
    () => (includeNew ? designs : designs.filter((d) => !d.isNew)),
    [designs, includeNew]
  );
  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of inScope) counts.set(d.category, (counts.get(d.category) || 0) + 1);
    // Keep the picked category listed even when this period has none of it.
    if (category && !counts.has(category)) counts.set(category, 0);
    return Array.from(counts.entries()).sort((a, b) => a[0].localeCompare(b[0]));
  }, [inScope, category]);
  const rows = useMemo(
    () => inScope.filter((d) => !category || d.category === category).sort(SORTS[sort].compare),
    [inScope, category, sort]
  );

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const start = current * PAGE_SIZE;
  const shown = rows.slice(start, start + PAGE_SIZE);

  const shownCodes = shown.map((d) => d.code).join(",");
  const lastSold = useQuery<Record<string, string>>({
    queryKey: ["unsoldDesignsLastSold", shownCodes],
    queryFn: () => getJson(`/api/reports/unsold-designs?codes=${encodeURIComponent(shownCodes)}`),
    enabled: !!shownCodes,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
  const lastSoldText = (code: string) => {
    if (lastSold.isError) return "Could not load";
    if (!lastSold.data) return "…";
    const at = lastSold.data[code];
    return at ? formatISTDate(at) : "Never";
  };

  const pieces = rows.reduce((sum, d) => sum + d.pieces, 0);
  const value = rows.reduce((sum, d) => sum + d.pieces * d.price, 0);
  const validDraft = !!draft.from && !!draft.to && draft.from <= draft.to;

  return (
    <div className="w-full p-4 md:p-6 space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-gray-800">🐢 Not Sold Designs</h1>
        <p className="text-sm text-gray-500">
          Designs in stock now with no sale (shop, hall, scan or online) from{" "}
          {formatISTDate(`${range.from}T12:00:00Z`)} to {formatISTDate(`${range.to}T12:00:00Z`)}.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {PRESET_DAYS.map((days) => {
          const active = range.to === istToday() && range.from === startOfLast(days);
          return (
            <Button
              key={days}
              type="button"
              size="sm"
              variant={active ? "default" : "outline"}
              onClick={() => applyRange({ from: startOfLast(days), to: istToday() })}
            >
              Last {days} days
            </Button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <form
          className="flex flex-wrap items-end gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (validDraft) applyRange(draft);
          }}
        >
          <label className="flex flex-col text-sm font-semibold">
            From
            <Input
              type="date"
              value={draft.from}
              max={draft.to || istToday()}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label className="flex flex-col text-sm font-semibold">
            To
            <Input
              type="date"
              value={draft.to}
              min={draft.from}
              max={istToday()}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <Button type="submit" disabled={!validDraft || report.isFetching}>
            Show
          </Button>
        </form>
        <label className="flex flex-col text-sm font-semibold">
          Category
          <select
            className={selectClass}
            value={category}
            onChange={(e) => {
              setCategory(e.target.value);
              setPage(0);
            }}
          >
            <option value="">All categories ({num(inScope.length)})</option>
            {categories.map(([name, count]) => (
              <option key={name} value={name}>
                {name} ({num(count)})
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col text-sm font-semibold">
          Sort by
          <select
            className={selectClass}
            value={sort}
            onChange={(e) => {
              setSort(e.target.value as Sort);
              setPage(0);
            }}
          >
            {(Object.keys(SORTS) as Sort[]).map((key) => (
              <option key={key} value={key}>
                {SORTS[key].label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex h-10 items-center gap-2 text-sm">
          <input
            type="checkbox"
            checked={includeNew}
            onChange={(e) => {
              setIncludeNew(e.target.checked);
              setPage(0);
            }}
          />
          Include designs added after the From date{report.data ? ` (${num(newCount)})` : ""}
        </label>
      </div>

      {report.isError ? (
        <p className="text-sm font-semibold text-red-600">{(report.error as Error).message}</p>
      ) : !report.data ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-gray-500" />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              ["Designs not sold", num(rows.length)],
              ["Pieces in stock", num(pieces)],
              ["Value at selling price", `₹${num(value)}`],
            ].map(([label, text]) => (
              <Card key={label}>
                <CardContent className="p-4">
                  <p className="text-sm text-gray-500">{label}</p>
                  <p className="text-2xl font-semibold text-gray-900">{text}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {rows.length === 0 ? (
            <p className="py-10 text-center text-gray-500">
              Every design in stock had a sale in this period.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-md border bg-white">
              <table className="min-w-full text-sm">
                <thead className="bg-slate-800 text-left text-white">
                  <tr>
                    {["Design", "Category", "Supplier", "Pieces", "Where", "Price", "Added on", "Last sold"].map(
                      (h) => (
                        <th key={h} className="whitespace-nowrap p-2 font-semibold">
                          {h}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {shown.map((d) => (
                    <tr key={d.code} className="border-t">
                      <td className="p-2">
                        <Link
                          href={`/catalogue/${d.category.toLowerCase()}/${d.code.toLowerCase()}`}
                          className="flex items-center gap-3 font-semibold text-blue-700 hover:underline"
                        >
                          {d.image ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={d.image}
                              alt={d.code}
                              loading="lazy"
                              className="h-16 w-12 rounded object-cover"
                            />
                          ) : (
                            <span className="flex h-16 w-12 items-center justify-center rounded bg-gray-100 text-center text-xs text-gray-500">
                              No photo
                            </span>
                          )}
                          {d.code}
                        </Link>
                        {d.isNew && (
                          <span className="mr-1 rounded bg-green-100 px-2 py-0.5 text-xs text-green-800">New</span>
                        )}
                      </td>
                      <td className="p-2">{d.category}</td>
                      <td className="p-2">{d.party}</td>
                      <td className="p-2 font-semibold">{num(d.pieces)}</td>
                      <td className="p-2">
                        {STOCK_LOCATIONS.filter((loc) => d.perLocation[loc] > 0)
                          .map((loc) => `${LOCATION_LABELS[loc]} ${d.perLocation[loc]}`)
                          .join(" · ")}
                      </td>
                      <td className="p-2">₹{num(d.price)}</td>
                      <td className="whitespace-nowrap p-2">{d.addedAt ? formatISTDate(d.addedAt) : "-"}</td>
                      <td className="whitespace-nowrap p-2">{lastSoldText(d.code)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {pages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
              <span>
                {num(start + 1)}-{num(start + shown.length)} of {num(rows.length)}
              </span>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={current === 0}
                  onClick={() => setPage(current - 1)}
                >
                  Previous
                </Button>
                <span>
                  Page {current + 1} of {pages}
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={current >= pages - 1}
                  onClick={() => setPage(current + 1)}
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default function UnsoldDesigns() {
  return (
    <PermissionGate permission="unsoldDesigns.view">
      <UnsoldDesignsPage />
    </PermissionGate>
  );
}
