"use client";

import React, { useCallback, useEffect, useState } from "react";
import { UserRole } from "@prisma/client";
import { Button } from "@/src/components/ui/button";
import { Card, CardContent, CardHeader } from "@/src/components/ui/card";
import { Input } from "@/src/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/src/components/ui/table";
import { ChevronDown, Loader2 } from "lucide-react";
import Link from "next/link";
import {
  LOCATION_LABELS,
  STOCK_LOCATIONS,
  StockLocation,
  locationForShopId,
} from "@/src/lib/godown";
import { getUserShop } from "@/src/actions/shop";
import { useCurrentUser } from "@/src/hooks/use-current-user";
import { PermissionGate } from "@/src/components/auth/permission-gate";
import { usePermissions } from "@/src/components/auth/permissions-provider";
import { asStockLocation, useLocationLock } from "@/src/hooks/use-location-lock";
import { LocationLockButton } from "../_components/godown/location-lock-button";

interface LocationStockItem {
  id: string;
  code: string;
  category: string;
  image: { url?: string } | null;
  sizes: { size: string; quantity: number; elsewhere: string }[];
  pieces: number;
}

interface Movement {
  id: string;
  code: string;
  size: string;
  quantity: number;
  fromLocation: StockLocation | "RETURNED"; // RETURNED = a cancelled supplier return put back
  toLocation: StockLocation | "CLEARED" | "RETURNED"; // CLEARED = stock-take, RETURNED = sent to supplier
  movedBy?: string | null;
  createdAt: string;
}

function LocationStockList({
  location,
  refreshKey = 0,
}: {
  location: StockLocation;
  /** Bump to reload, e.g. after the location was cleared. */
  refreshKey?: number;
}) {
  const [items, setItems] = useState<LocationStockItem[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPieces, setTotalPieces] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const pageSize = 20;

  const fetchItems = useCallback(async () => {
    try {
      setLoading(true);
      const params = new URLSearchParams({
        location,
        page: String(page),
        pageSize: String(pageSize),
      });
      if (appliedSearch) params.set("search", appliedSearch);
      const res = await fetch(`/api/kurti/godown/location-stock?${params.toString()}`);
      const json = await res.json();
      const data = json?.data || { items: [], total: 0, totalPieces: 0 };
      setItems(data.items || []);
      setTotal(data.total || 0);
      setTotalPieces(data.totalPieces || 0);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [location, page, appliedSearch, refreshKey]);

  useEffect(() => {
    fetchItems();
  }, [fetchItems]);

  useEffect(() => {
    setPage(1);
  }, [location]);

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
        <div className="text-sm font-semibold">
          {loading ? (
            <span className="flex items-center gap-2 text-gray-600">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading...
            </span>
          ) : (
            <span>
              {LOCATION_LABELS[location]}: {total} product(s), {totalPieces} piece(s)
            </span>
          )}
        </div>
        <div className="flex items-end gap-2">
          <Input
            className="w-[180px]"
            placeholder="Search code"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyUp={(e) => {
              if (e.key === "Enter") {
                setPage(1);
                setAppliedSearch(search.trim().toUpperCase());
              }
            }}
          />
          <Button
            type="button"
            variant={"outline" as any}
            onClick={() => {
              setPage(1);
              setAppliedSearch(search.trim().toUpperCase());
            }}
          >
            Search
          </Button>
        </div>
      </div>

      {total > 0 && (
        <>
          <div className="overflow-x-auto">
            <Table className="border border-collapse">
              <TableHeader>
                <TableRow>
                  <TableHead className="text-center font-bold">Sr.</TableHead>
                  <TableHead className="text-center font-bold">Image</TableHead>
                  <TableHead className="text-center font-bold">Code</TableHead>
                  <TableHead className="text-center font-bold">Category</TableHead>
                  <TableHead className="text-center font-bold">
                    Sizes in {LOCATION_LABELS[location]}
                  </TableHead>
                  <TableHead className="text-center font-bold">Pieces</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((row, idx) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-center">
                      {(page - 1) * pageSize + idx + 1}
                    </TableCell>
                    <TableCell className="text-center">
                      {row.image?.url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={row.image.url}
                          alt={row.code}
                          className="h-14 w-14 object-cover rounded-md mx-auto"
                        />
                      ) : (
                        "-"
                      )}
                    </TableCell>
                    <TableCell className="text-center font-semibold">
                      <Link
                        className="text-blue-600 hover:underline"
                        href={`/catalogue/${String(row.category).toLowerCase()}/${String(
                          row.code
                        ).toLowerCase()}`}
                      >
                        {row.code}
                      </Link>
                    </TableCell>
                    <TableCell className="text-center">{row.category}</TableCell>
                    <TableCell className="text-center">
                      <div className="flex flex-wrap gap-1 justify-center">
                        {row.sizes.map((sz) => (
                          <span
                            key={sz.size}
                            title={`All locations: ${sz.elsewhere}`}
                            className="text-xs font-bold bg-slate-100 text-slate-800 rounded-md px-2 py-1"
                          >
                            {sz.size}: {sz.quantity}
                          </span>
                        ))}
                      </div>
                    </TableCell>
                    <TableCell className="text-center font-semibold">{row.pieces}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>

          <div className="flex items-center justify-end gap-2">
            <Button
              type="button"
              variant={"outline" as any}
              disabled={loading || page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              Prev
            </Button>
            <span className="text-sm">Page {page}</span>
            <Button
              type="button"
              variant={"outline" as any}
              disabled={loading || page * pageSize >= total}
              onClick={() => setPage((p) => p + 1)}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

interface SummaryBox {
  location: StockLocation;
  pieces: number;
  designs: number;
  amount?: number; // admins only
}

interface SizeRow {
  size: string;
  perLocation: Record<StockLocation, number>;
  total: number;
}

const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;

/** Size x location grid: how many M, L, XL... sit in each place. */
function SizeStockTable({
  sizes,
  selected,
}: {
  sizes: SizeRow[];
  selected: StockLocation;
}) {
  const [open, setOpen] = useState(true);
  if (!sizes.length) return null;
  const n =(v: number) => (v ? v.toLocaleString("en-IN") : "-");
  const columnTotal = (loc: StockLocation) => sizes.reduce((s, r) => s + r.perLocation[loc], 0);
  const grandTotal = sizes.reduce((s, r) => s + r.total, 0);
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className="flex w-full items-center justify-between rounded-lg border border-gray-200 bg-white px-3 py-2 text-left hover:bg-gray-50"
      >
        <span className="text-lg font-semibold">📏 Size-wise stock</span>
        <ChevronDown
          className={`h-5 w-5 text-gray-600 transition-transform ${open ? "rotate-180" : ""}`}
        />
      </button>
      {open && (
      <div className="overflow-x-auto">
        <Table className="border border-collapse w-full">
          <TableHeader>
            <TableRow>
              <TableHead className="text-center font-bold">Size</TableHead>
              {STOCK_LOCATIONS.map((loc) => (
                <TableHead
                  key={loc}
                  className={`text-center font-bold ${loc === selected ? "bg-slate-100" : ""}`}
                >
                  {LOCATION_LABELS[loc]}
                </TableHead>
              ))}
              <TableHead className="text-center font-bold">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sizes.map((row) => (
              <TableRow key={row.size}>
                <TableCell className="text-center font-bold">{row.size}</TableCell>
                {STOCK_LOCATIONS.map((loc) => (
                  <TableCell
                    key={loc}
                    className={`text-center ${loc === selected ? "bg-slate-50 font-semibold" : ""}`}
                  >
                    {n(row.perLocation[loc])}
                  </TableCell>
                ))}
                <TableCell className="text-center font-semibold">{n(row.total)}</TableCell>
              </TableRow>
            ))}
            <TableRow className="bg-slate-800 hover:bg-slate-800">
              <TableCell className="text-center font-bold text-white">Total</TableCell>
              {STOCK_LOCATIONS.map((loc) => (
                <TableCell key={loc} className="text-center font-bold text-white">
                  {n(columnTotal(loc))}
                </TableCell>
              ))}
              <TableCell className="text-center font-bold text-white">{n(grandTotal)}</TableCell>
            </TableRow>
          </TableBody>
        </Table>
      </div>
      )}
    </div>
  );
}

/** One box per location plus a total: pieces, designs and (admins) stock value. */
function LocationSummary({
  refreshKey,
  selected,
  onSelect,
}: {
  refreshKey: number;
  selected: StockLocation;
  onSelect: (loc: StockLocation) => void;
}) {
  const [data, setData] = useState<{
    locations: SummaryBox[];
    sizes?: SizeRow[];
    pieces: number;
    amount?: number;
  } | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await fetch("/api/kurti/godown/location-summary");
        const json = await res.json();
        if (res.ok) setData(json.data);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshKey]);

  if (loading && !data) {
    return (
      <span className="flex items-center gap-2 text-sm text-gray-600">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading stock totals...
      </span>
    );
  }
  if (!data) return null;

  const box = "rounded-lg border p-3 min-w-[150px] flex-1 text-left";
  return (
    <div className="flex flex-col gap-4">
    <div className="flex flex-wrap gap-2">
      {data.locations.map((l) => (
        <button
          key={l.location}
          type="button"
          onClick={() => onSelect(l.location)}
          className={`${box} ${
            selected === l.location
              ? "border-slate-800 bg-slate-50"
              : "border-gray-200 bg-white hover:bg-gray-50"
          }`}
        >
          <p className="text-sm font-semibold text-gray-600">{LOCATION_LABELS[l.location]}</p>
          <p className="text-2xl font-bold">{l.pieces.toLocaleString("en-IN")} pcs</p>
          {l.amount !== undefined && (
            <p className="text-sm font-semibold text-emerald-700">{rupees(l.amount)}</p>
          )}
          <p className="text-xs text-gray-500">{l.designs.toLocaleString("en-IN")} designs</p>
        </button>
      ))}
      <div className={`${box} border-slate-800 bg-slate-800 text-white`}>
        <p className="text-sm font-semibold text-slate-300">Total</p>
        <p className="text-2xl font-bold">{data.pieces.toLocaleString("en-IN")} pcs</p>
        {data.amount !== undefined && (
          <p className="text-sm font-semibold text-emerald-300">{rupees(data.amount)}</p>
        )}
        <p className="text-xs text-slate-300">Amount = pieces × selling price</p>
      </div>
    </div>
    <SizeStockTable sizes={data.sizes || []} selected={selected} />
    </div>
  );
}

/** Admin stock-take: empty one location across every category, then re-scan it. */
function ClearLocationButton({
  location,
  onCleared,
}: {
  location: StockLocation;
  onCleared: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  const clear = async () => {
    try {
      setBusy(true);
      setMessage(null);
      const res = await fetch("/api/kurti/godown/clear-location", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ location, password }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || "Failed to clear");
      setMessage(json.data?.success || "Cleared");
      setPassword("");
      setOpen(false);
      onCleared();
    } catch (e: any) {
      setMessage(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!open) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" variant="destructive" onClick={() => setOpen(true)}>
          Clear all {LOCATION_LABELS[location]} stock
        </Button>
        {message && <span className="text-sm font-semibold">{message}</span>}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2 rounded-lg border border-red-300 bg-red-50 p-3 w-fit max-w-full">
      <p className="text-sm font-semibold text-red-700">
        Sets every design&apos;s {LOCATION_LABELS[location]} stock to 0, in all categories. The
        other locations keep their pieces. Then re-scan the pieces in Add Stock with
        &quot;Add to: {LOCATION_LABELS[location]}&quot;. This cannot be undone - do it when
        {" "}{LOCATION_LABELS[location]} is not selling.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="password"
          className="w-[220px]"
          placeholder="Clear stock password"
          value={password}
          disabled={busy}
          onChange={(e) => setPassword(e.target.value)}
        />
        <Button type="button" variant="destructive" disabled={busy || !password} onClick={clear}>
          {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : ""}
          Clear {LOCATION_LABELS[location]}
        </Button>
        <Button
          type="button"
          variant={"outline" as any}
          disabled={busy}
          onClick={() => {
            setOpen(false);
            setPassword("");
            setMessage(null);
          }}
        >
          Cancel
        </Button>
      </div>
      {message && <span className="text-sm font-semibold text-red-700">{message}</span>}
    </div>
  );
}

function RecentMovements() {
  const [rows, setRows] = useState<Movement[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        setLoading(true);
        const res = await fetch(`/api/kurti/godown/move?limit=50`);
        const json = await res.json();
        setRows(json?.data || []);
      } catch (e) {
        console.error(e);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) {
    return (
      <span className="flex items-center gap-2 text-sm text-gray-600">
        <Loader2 className="h-4 w-4 animate-spin" /> Loading...
      </span>
    );
  }
  if (!rows.length) {
    return <p className="text-sm text-gray-600">No moves recorded yet.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <Table className="border border-collapse">
        <TableHeader>
          <TableRow>
            <TableHead className="font-bold">When</TableHead>
            <TableHead className="font-bold">Code</TableHead>
            <TableHead className="font-bold">Qty</TableHead>
            <TableHead className="font-bold">From → To</TableHead>
            <TableHead className="font-bold">By</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((m) => (
            <TableRow key={m.id}>
              <TableCell className="text-xs whitespace-nowrap">
                {new Date(m.createdAt).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}
              </TableCell>
              <TableCell className="font-semibold">
                {m.code}-{m.size}
              </TableCell>
              <TableCell>{m.quantity}</TableCell>
              <TableCell className="whitespace-nowrap">
                {m.fromLocation === "RETURNED"
                  ? "Supplier return (cancelled)"
                  : LOCATION_LABELS[m.fromLocation] || m.fromLocation}{" "}
                →{" "}
                {m.toLocation === "CLEARED"
                  ? "Cleared (stock-take)"
                  : m.toLocation === "RETURNED"
                  ? "Returned to supplier"
                  : LOCATION_LABELS[m.toLocation] || m.toLocation}
              </TableCell>
              <TableCell>{m.movedBy || "-"}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function StockLocationPage() {
  const user = useCurrentUser();
  const { can } = usePermissions();
  const [location, setLocation] = useState<StockLocation>("FLOOR_1");
  const canSeeMoves = can("stockLocation.viewMoves");
  const canClearLocation = can("stockLocation.clearLocation");
  const [refreshKey, setRefreshKey] = useState(0);
  const [ownLocation, setOwnLocation] = useState<StockLocation | null>(null);
  const locationLock = useLocationLock("stockLocation", asStockLocation);

  // Shop logins (ground floor, 1st floor, Shop 316) start on their own location.
  // The session can load after the first render, hence the effect.
  useEffect(() => {
    if (can("stockLocation.anyLocation") || !user?.id) return;
    getUserShop(user.id)
      .then((shop) => {
        const loc = locationForShopId(shop?.id);
        if (loc) setOwnLocation(loc);
      })
      .catch(() => {});
  }, [can, user?.id]);

  // A locked location wins over the shop's own location.
  useEffect(() => {
    if (locationLock.value) setLocation(locationLock.value);
    else if (ownLocation) setLocation(ownLocation);
  }, [locationLock.value, ownLocation]);

  const pick = (loc: StockLocation) => {
    if (!locationLock.isLocked) setLocation(loc);
  };

  return (
    <Card className="w-full h-full rounded-none">
      <CardHeader>
        <p className="text-2xl font-semibold text-center">📍 Stock by Location</p>
        <p className="text-sm text-center text-gray-600">
          What is sitting in the Showroom, on the 1st Floor, at Shop 316 and in the Godown
          right now.
        </p>
      </CardHeader>
      <CardContent className="w-full flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {STOCK_LOCATIONS.map((loc) => (
            <button
              key={loc}
              type="button"
              disabled={locationLock.isLocked}
              onClick={() => pick(loc)}
              className={`px-4 py-2 rounded-lg border text-sm font-semibold ${
                location === loc
                  ? "bg-slate-800 border-slate-800 text-white"
                  : locationLock.isLocked
                    ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed"
                    : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
              }`}
            >
              {LOCATION_LABELS[loc]}
            </button>
          ))}
          <LocationLockButton
            locked={locationLock.isLocked}
            disabled={!locationLock.canLock}
            showNote={false}
            onToggle={() =>
              locationLock.isLocked
                ? locationLock.unlock()
                : locationLock.lock(location, LOCATION_LABELS[location])
            }
          />
        </div>

        <LocationSummary refreshKey={refreshKey} selected={location} onSelect={pick} />

        {canClearLocation && (
          <ClearLocationButton
            key={location}
            location={location}
            onCleared={() => setRefreshKey((k) => k + 1)}
          />
        )}

        <LocationStockList location={location} refreshKey={refreshKey} />

        {canSeeMoves && (
          <div className="flex flex-col gap-2 mt-4">
            <p className="text-lg font-semibold">🔁 Recent moves</p>
            <RecentMovements />
          </div>
        )}
      </CardContent>
    </Card>
  );
}

const StockLocationHelp = () => {
  return (
    <PermissionGate permission="stockLocation.view">
      <StockLocationPage />
    </PermissionGate>
  );
};

export default StockLocationHelp;
