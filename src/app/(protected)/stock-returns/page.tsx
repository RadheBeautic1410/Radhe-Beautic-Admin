"use client"

import { useCallback, useEffect, useMemo, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Ban, Eye, Plus, Printer, RefreshCw } from "lucide-react"
import { cancelStockReturn, getReturnParties, getStockReturns } from "@/src/actions/stock-return"
import { Button } from "@/src/components/ui/button"
import { Card, CardContent } from "@/src/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/src/components/ui/dialog"
import { Input } from "@/src/components/ui/input"
import { Label } from "@/src/components/ui/label"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/src/components/ui/table"
import { useCan } from "@/src/components/auth/permissions-provider"
import { formatIST } from "@/src/lib/ist"
import { formatRupees, todayIST } from "../vendor-purchases/_components/format"
import { StockReturn, locationLabel } from "./_components/types"

const monthStartIST = () => `${todayIST().slice(0, 8)}01`

export default function StockReturnsPage() {
  const canCreate = useCan("stockReturns.create")
  const canCancel = useCan("stockReturns.cancel")

  const [returns, setReturns] = useState<StockReturn[]>([])
  const [parties, setParties] = useState<{ id: string; name: string }[]>([])
  const [loading, setLoading] = useState(true)
  const [from, setFrom] = useState(monthStartIST())
  const [to, setTo] = useState(todayIST())
  const [partyId, setPartyId] = useState("")
  const [status, setStatus] = useState<"" | "RETURNED" | "CANCELLED">("")
  const [viewing, setViewing] = useState<StockReturn | null>(null)
  const [toCancel, setToCancel] = useState<StockReturn | null>(null)
  const [cancelling, setCancelling] = useState(false)
  // A return just saved on /stock-returns/new is opened once the list loads.
  const [openId, setOpenId] = useState<string | null>(null)

  useEffect(() => {
    setOpenId(new URLSearchParams(window.location.search).get("open"))
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getStockReturns({ from, to, partyId: partyId || undefined, status: status || undefined })
      if ("error" in res) toast.error(res.error)
      else setReturns(res.returns as StockReturn[])
    } catch (e) {
      console.error(e)
      toast.error("Failed to load returns.")
    } finally {
      setLoading(false)
    }
  }, [from, to, partyId, status])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    getReturnParties()
      .then((res) => setParties(res.parties))
      .catch(console.error)
  }, [])

  useEffect(() => {
    if (!openId || !returns.length) return
    const hit = returns.find((r) => r.id === openId)
    if (hit) setViewing(hit)
    setOpenId(null)
    window.history.replaceState(null, "", "/stock-returns")
  }, [openId, returns])

  const summary = useMemo(() => {
    const active = returns.filter((r) => r.status !== "CANCELLED")
    return {
      count: active.length,
      pieces: active.reduce((s, r) => s + r.totalPieces, 0),
      amount: active.reduce((s, r) => s + r.totalAmount, 0),
    }
  }, [returns])

  const handleCancel = async () => {
    if (!toCancel) return
    setCancelling(true)
    const res = await cancelStockReturn(toCancel.id)
    setCancelling(false)
    setToCancel(null)
    if ("error" in res) {
      toast.error(res.error)
      return
    }
    toast.success(res.success)
    setViewing(null)
    loadData()
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 p-4 pt-16 md:p-6 lg:pt-6 space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Stock Returns</h1>
          <p className="text-sm text-gray-500 mt-1">
            Pieces sent back to suppliers. Saving a return takes the pieces out of stock.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={loadData} disabled={loading} className="flex items-center gap-2">
            <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
            Reload
          </Button>
          {canCreate && (
            <Button asChild className="bg-rose-600 hover:bg-rose-700">
              <Link href="/stock-returns/new" className="flex items-center gap-2">
                <Plus className="w-4 h-4" />
                New Return
              </Link>
            </Button>
          )}
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-[repeat(4,minmax(0,200px))_auto] items-end">
        <div className="space-y-1.5">
          <Label htmlFor="from">From</Label>
          <Input id="from" type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="to">To</Label>
          <Input id="to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="party">Supplier</Label>
          <select
            id="party"
            value={partyId}
            onChange={(e) => setPartyId(e.target.value)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">All suppliers</option>
            {parties.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="status">Status</Label>
          <select
            id="status"
            value={status}
            onChange={(e) => setStatus(e.target.value as typeof status)}
            className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          >
            <option value="">All</option>
            <option value="RETURNED">Returned</option>
            <option value="CANCELLED">Cancelled</option>
          </select>
        </div>
        <Button
          variant="ghost"
          className="justify-self-start"
          onClick={() => {
            setFrom("")
            setTo("")
            setPartyId("")
            setStatus("")
          }}
        >
          Show all
        </Button>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <SummaryCard label="Returns" value={String(summary.count)} />
        <SummaryCard label="Pieces returned" value={summary.pieces.toLocaleString("en-IN")} />
        <SummaryCard label="Value" value={formatRupees(summary.amount)} />
      </div>

      {loading && returns.length === 0 ? (
        <div className="text-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-rose-600 mx-auto" />
        </div>
      ) : returns.length === 0 ? (
        <p className="py-16 text-center text-sm text-gray-500">No returns in this period.</p>
      ) : (
        <div className="rounded-lg border border-gray-200 bg-white overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>No.</TableHead>
                <TableHead>Date</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead className="text-right">Pieces</TableHead>
                <TableHead className="text-right">Value</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {returns.map((r) => (
                <TableRow
                  key={r.id}
                  className={`cursor-pointer ${r.status === "CANCELLED" ? "opacity-60" : ""}`}
                  onClick={() => setViewing(r)}
                >
                  <TableCell className="font-semibold">#{r.returnNo}</TableCell>
                  <TableCell className="whitespace-nowrap">{formatIST(r.createdAt)}</TableCell>
                  <TableCell className="font-medium">{r.partyName}</TableCell>
                  <TableCell className="text-gray-600">{r.reason || "-"}</TableCell>
                  <TableCell className="text-right tabular-nums">{r.totalPieces}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{formatRupees(r.totalAmount)}</TableCell>
                  <TableCell>
                    <StatusBadge status={r.status} />
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <Button variant="ghost" size="icon" onClick={() => setViewing(r)} aria-label="View">
                      <Eye className="w-4 h-4" />
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => printReturn(r)} aria-label="Print">
                      <Printer className="w-4 h-4" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <ReturnDetails
        stockReturn={viewing}
        canCancel={canCancel}
        onCancel={(r) => setToCancel(r)}
        onClose={() => setViewing(null)}
      />

      <Dialog open={!!toCancel} onOpenChange={(open) => !open && !cancelling && setToCancel(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel return #{toCancel?.returnNo}?</DialogTitle>
            <DialogDescription>
              {toCancel &&
                `${toCancel.totalPieces} piece(s) go back into stock, each to the location it was taken from. Use this only if the parcel did not go to ${toCancel.partyName}. The record is kept as cancelled.`}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setToCancel(null)} disabled={cancelling}>
              Back
            </Button>
            <Button variant="destructive" onClick={handleCancel} disabled={cancelling}>
              {cancelling ? "Cancelling..." : "Cancel return"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function SummaryCard({ label, value }: { label: string; value: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</p>
        <p className="mt-1 text-lg md:text-2xl font-bold text-gray-900 tabular-nums break-words">{value}</p>
      </CardContent>
    </Card>
  )
}

function StatusBadge({ status }: { status: string }) {
  return status === "CANCELLED" ? (
    <span className="rounded-full bg-gray-200 px-2 py-0.5 text-xs font-medium text-gray-700">Cancelled</span>
  ) : (
    <span className="rounded-full bg-rose-100 px-2 py-0.5 text-xs font-medium text-rose-700">Returned</span>
  )
}

function ReturnDetails({
  stockReturn: r,
  canCancel,
  onCancel,
  onClose,
}: {
  stockReturn: StockReturn | null
  canCancel: boolean
  onCancel: (r: StockReturn) => void
  onClose: () => void
}) {
  return (
    <Dialog open={!!r} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        {r && (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                Return #{r.returnNo} · {r.partyName} <StatusBadge status={r.status} />
              </DialogTitle>
              <DialogDescription>
                {formatIST(r.createdAt)}
                {r.createdByName ? ` · by ${r.createdByName}` : ""}
                {r.reason ? ` · ${r.reason}` : ""}
                {r.status === "CANCELLED" && r.cancelledAt
                  ? ` · cancelled ${formatIST(r.cancelledAt)}${r.cancelledByName ? ` by ${r.cancelledByName}` : ""}`
                  : ""}
              </DialogDescription>
            </DialogHeader>
            {r.note && <p className="rounded-md bg-gray-50 p-2 text-sm text-gray-700">{r.note}</p>}

            <div className="divide-y">
              {r.items.map((it, i) => (
                <div key={i} className="flex items-center gap-3 py-2">
                  <div className="h-12 w-10 shrink-0 rounded border bg-gray-50 overflow-hidden">
                    {it.image && (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={it.image} alt={it.code} className="h-full w-full object-cover" />
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-gray-900">
                      {it.code} - {it.size}
                    </p>
                    <p className="text-xs text-gray-500">
                      from {locationLabel(it.location)}
                      {it.party && it.party.toLowerCase() !== r.partyName.toLowerCase() ? ` · listed under ${it.party}` : ""}
                    </p>
                  </div>
                  <div className="text-right text-sm tabular-nums">
                    <p className="text-gray-600">
                      {it.quantity} × {formatRupees(it.price)}
                    </p>
                    <p className="font-semibold text-gray-900">{formatRupees(it.quantity * it.price)}</p>
                  </div>
                </div>
              ))}
            </div>

            <div className="flex justify-between border-t pt-3 font-semibold">
              <span>
                {new Set(r.items.map((i) => i.code)).size} designs · {r.totalPieces} pieces
              </span>
              <span className="tabular-nums">{formatRupees(r.totalAmount)}</span>
            </div>

            <DialogFooter className="gap-2">
              {canCancel && r.status !== "CANCELLED" && (
                <Button variant="outline" className="text-red-600" onClick={() => onCancel(r)}>
                  <Ban className="w-4 h-4 mr-2" />
                  Cancel return
                </Button>
              )}
              <Button variant="outline" onClick={() => printReturn(r)}>
                <Printer className="w-4 h-4 mr-2" />
                Print
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}

const esc = (s: unknown) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!)

/** A plain return slip to hand over with the parcel. */
function printReturn(r: StockReturn) {
  const rows = r.items
    .map(
      (it, i) =>
        `<tr><td>${i + 1}</td><td>${esc(it.code)}</td><td>${esc(it.size)}</td><td class="n">${it.quantity}</td><td class="n">${esc(
          formatRupees(it.price)
        )}</td><td class="n">${esc(formatRupees(it.quantity * it.price))}</td></tr>`
    )
    .join("")
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Return #${r.returnNo}</title>
<style>body{font-family:Arial,sans-serif;margin:24px;color:#111}h1{margin:0 0 4px;font-size:20px}
p{margin:2px 0;font-size:13px}table{width:100%;border-collapse:collapse;margin-top:14px;font-size:13px}
th,td{border:1px solid #999;padding:5px 7px;text-align:left}.n{text-align:right}tfoot td{font-weight:bold}
.sign{margin-top:48px;display:flex;justify-content:space-between;font-size:13px}</style></head><body>
<h1>Radhe Beautic - Goods Return #${r.returnNo}${r.status === "CANCELLED" ? " (CANCELLED)" : ""}</h1>
<p><b>Supplier:</b> ${esc(r.partyName)}</p>
<p><b>Date:</b> ${esc(formatIST(r.createdAt))}</p>
${r.reason ? `<p><b>Reason:</b> ${esc(r.reason)}</p>` : ""}
${r.note ? `<p><b>Note:</b> ${esc(r.note)}</p>` : ""}
<table><thead><tr><th>#</th><th>Design</th><th>Size</th><th class="n">Pcs</th><th class="n">Rate</th><th class="n">Amount</th></tr></thead>
<tbody>${rows}</tbody>
<tfoot><tr><td colspan="3">Total</td><td class="n">${r.totalPieces}</td><td></td><td class="n">${esc(
    formatRupees(r.totalAmount)
  )}</td></tr></tfoot></table>
<div class="sign"><span>Sent by: ${esc(r.createdByName || "")}</span><span>Received by: ____________________</span></div>
</body></html>`
  const w = window.open("", "_blank")
  if (!w) {
    toast.error("Allow pop-ups to print the return slip")
    return
  }
  w.document.write(html)
  w.document.close()
  w.focus()
  setTimeout(() => w.print(), 300)
}
