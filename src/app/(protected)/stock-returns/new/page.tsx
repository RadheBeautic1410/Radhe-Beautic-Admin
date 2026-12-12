"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ArrowLeft, Loader2, Minus, Plus, Trash2 } from "lucide-react"
import { createStockReturn, getReturnKurti, getReturnParties } from "@/src/actions/stock-return"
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
import { useCan } from "@/src/components/auth/permissions-provider"
import {
  LOCATION_EMOJI,
  LOCATION_LABELS,
  STOCK_LOCATIONS,
  StockLocation,
  isStockLocation,
  splitCodeAndSize,
} from "@/src/lib/godown"
import { CreatableCombobox } from "../../vendor-purchases/_components/creatable-combobox"
import { formatRupees } from "../../vendor-purchases/_components/format"
import { FullSetDialog } from "../_components/full-set-dialog"
import { DraftLine, RETURN_REASONS, ReturnKurti, lineKey } from "../_components/types"
import { asStockLocation, useLocationLock } from "@/src/hooks/use-location-lock"
import { LocationLockButton } from "../../_components/godown/location-lock-button"

// The return being scanned is kept in the browser until it is saved, so a page
// reload or a closed tab does not lose a half-scanned parcel.
const DRAFT_KEY = "stockReturnDraft"

type Draft = {
  partyName: string
  reason: string
  note: string
  location: StockLocation
  lines: DraftLine[]
}

const EMPTY: Draft = { partyName: "", reason: "", note: "", location: "GODOWN", lines: [] }

export default function NewStockReturnPage() {
  const canCreate = useCan("stockReturns.create")
  const router = useRouter()
  const [draft, setDraft] = useState<Draft>(EMPTY)
  const [loaded, setLoaded] = useState(false)
  const [parties, setParties] = useState<string[]>([])
  const [scan, setScan] = useState("")
  const [busy, setBusy] = useState(false)
  const [setKurti, setSetKurti] = useState<ReturnKurti | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [saving, setSaving] = useState(false)
  const scanRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(DRAFT_KEY) || "null")
      if (saved && Array.isArray(saved.lines)) {
        setDraft({ ...EMPTY, ...saved, location: isStockLocation(saved.location) ? saved.location : "GODOWN" })
      }
    } catch {}
    setLoaded(true)
    getReturnParties()
      .then((res) => setParties(res.parties.map((p) => p.name)))
      .catch(console.error)
  }, [])

  useEffect(() => {
    if (loaded) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
  }, [draft, loaded])

  const update = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }))

  // The user's locked "Take from" location wins over the draft's.
  const locationLock = useLocationLock("stockReturn", asStockLocation)
  useEffect(() => {
    if (loaded && locationLock.value) update({ location: locationLock.value })
  }, [loaded, locationLock.value])

  const totals = useMemo(
    () => ({
      pieces: draft.lines.reduce((s, l) => s + l.quantity, 0),
      amount: draft.lines.reduce((s, l) => s + l.quantity * l.price, 0),
      designs: new Set(draft.lines.map((l) => l.code)).size,
    }),
    [draft.lines]
  )

  const inDraft = (code: string, size: string, location: StockLocation) =>
    draft.lines.find((l) => lineKey(l) === lineKey({ code, size, location }))?.quantity || 0

  /** The supplier is filled in from the first design scanned. */
  const supplierFor = (kurti: ReturnKurti, current: string) =>
    current || parties.find((p) => p.toLowerCase() === kurti.party?.toLowerCase()) || kurti.party || ""

  const addLines = (kurti: ReturnKurti, sizes: { size: string; quantity: number }[]) => {
    setDraft((d) => {
      const lines = [...d.lines]
      for (const { size, quantity } of sizes) {
        const key = lineKey({ code: kurti.code, size, location: d.location })
        const idx = lines.findIndex((l) => lineKey(l) === key)
        if (idx >= 0) lines[idx] = { ...lines[idx], quantity: lines[idx].quantity + quantity }
        else
          lines.unshift({
            code: kurti.code,
            size,
            quantity,
            location: d.location,
            price: kurti.price,
            party: kurti.party,
            image: kurti.image,
          })
      }
      return { ...d, lines, partyName: supplierFor(kurti, d.partyName) }
    })
  }

  const fetchKurti = async (code: string) => {
    const res = await getReturnKurti(code)
    if ("error" in res) {
      toast.error(res.error)
      return null
    }
    return res.kurti as ReturnKurti
  }

  const handleScan = async () => {
    const entered = scan.trim().toUpperCase()
    if (!entered) return
    setScan("")
    setBusy(true)
    try {
      const piece = splitCodeAndSize(entered)
      const kurti = await fetchKurti(piece ? piece.code : entered)
      if (!kurti) return
      // A design code without a size opens the size picker (full set).
      if (!piece) {
        setSetKurti(kurti)
        return
      }
      const row = kurti.sizes.find((s) => s.size === piece.size)
      const here = row?.counts[draft.location] || 0
      const left = here - inDraft(kurti.code, piece.size, draft.location)
      if (left <= 0) {
        const where = row
          ? STOCK_LOCATIONS.filter((l) => row.counts[l] > 0)
              .map((l) => `${LOCATION_LABELS[l]} ${row.counts[l]}`)
              .join(", ")
          : ""
        toast.error(
          here > 0
            ? `${entered}: all ${here} piece(s) in ${LOCATION_LABELS[draft.location]} are already on this return`
            : `${entered}: no stock in ${LOCATION_LABELS[draft.location]}${where ? ` (${where})` : ""}`
        )
        return
      }
      addLines(kurti, [{ size: piece.size, quantity: 1 }])
      toast.success(`${entered} added`)
    } finally {
      setBusy(false)
      scanRef.current?.focus()
    }
  }

  const changeQty = (key: string, delta: number) =>
    setDraft((d) => ({
      ...d,
      lines: d.lines
        .map((l) => (lineKey(l) === key ? { ...l, quantity: l.quantity + delta } : l))
        .filter((l) => l.quantity > 0),
    }))

  const changePrice = (key: string, price: number) =>
    setDraft((d) => ({
      ...d,
      lines: d.lines.map((l) => (lineKey(l) === key ? { ...l, price: Math.max(0, price || 0) } : l)),
    }))

  const removeLine = (key: string) =>
    setDraft((d) => ({ ...d, lines: d.lines.filter((l) => lineKey(l) !== key) }))

  const otherSupplier = (l: DraftLine) =>
    !!draft.partyName && !!l.party && l.party.toLowerCase() !== draft.partyName.toLowerCase()

  const startSave = () => {
    if (!draft.partyName.trim()) return toast.error("Select the supplier you are returning to")
    if (!draft.lines.length) return toast.error("Scan at least one piece")
    setConfirming(true)
  }

  const save = async () => {
    setSaving(true)
    try {
      const res = await createStockReturn({
        partyName: draft.partyName,
        reason: draft.reason,
        note: draft.note,
        items: draft.lines.map(({ code, size, quantity, location, price }) => ({
          code,
          size,
          quantity,
          location,
          price,
        })),
      })
      if ("error" in res) {
        toast.error(res.error)
        return
      }
      toast.success(res.success)
      localStorage.removeItem(DRAFT_KEY)
      setDraft(EMPTY)
      router.push(`/stock-returns?open=${res.stockReturn.id}`)
    } catch (e) {
      console.error(e)
      toast.error("Failed to save the return")
    } finally {
      setSaving(false)
      setConfirming(false)
    }
  }

  if (!canCreate) {
    return (
      <div className="p-6 pt-16 lg:pt-6 text-center text-gray-600">
        You do not have permission to create stock returns.
      </div>
    )
  }

  const mismatched = draft.lines.filter(otherSupplier)

  return (
    <div className="min-h-screen w-full bg-gray-50 p-4 pt-16 md:p-6 lg:pt-6 space-y-5 text-left">
      <div className="flex items-center gap-3 border-b pb-4">
        <Button asChild variant="ghost" size="icon">
          <Link href="/stock-returns" aria-label="Back">
            <ArrowLeft className="w-5 h-5" />
          </Link>
        </Button>
        <div>
          <h1 className="text-2xl md:text-3xl font-bold tracking-tight text-gray-900">New Stock Return</h1>
          <p className="text-sm text-gray-500">
            Scan the pieces going back to the supplier. Stock is reduced only when you save the return.
          </p>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6 grid gap-4 md:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="supplier">Supplier (party)</Label>
            <CreatableCombobox
              id="supplier"
              value={draft.partyName}
              onChange={(v) => update({ partyName: v })}
              options={parties}
              placeholder="Select a supplier"
              searchPlaceholder="Search supplier..."
              createLabel="Use"
            />
            <p className="text-xs text-gray-500">Filled in from the first design you scan.</p>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="reason">Reason</Label>
            <select
              id="reason"
              value={draft.reason}
              onChange={(e) => update({ reason: e.target.value })}
              className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">Select a reason</option>
              {RETURN_REASONS.map((r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="note">Note (optional)</Label>
            <Input
              id="note"
              value={draft.note}
              placeholder="e.g. parcel / LR no., who took it"
              onChange={(e) => update({ note: e.target.value })}
            />
          </div>
        </CardContent>
      </Card>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 p-2">
        <span className="text-sm font-bold w-28 text-rose-700">📤 Take from</span>
        {STOCK_LOCATIONS.map((loc) => (
          <button
            key={loc}
            type="button"
            disabled={locationLock.isLocked}
            onClick={() => update({ location: loc })}
            className={`px-3 py-2 rounded-lg border text-sm font-semibold transition-colors ${
              draft.location === loc
                ? "bg-rose-600 border-rose-600 text-white shadow"
                : locationLock.isLocked
                  ? "bg-gray-100 border-gray-200 text-gray-400 cursor-not-allowed"
                  : "bg-white border-gray-300 text-gray-700 hover:bg-gray-50"
            }`}
          >
            {LOCATION_EMOJI[loc]} {LOCATION_LABELS[loc]}
          </button>
        ))}
        <LocationLockButton
          locked={locationLock.isLocked}
          disabled={!locationLock.canLock}
          showNote={false}
          onToggle={() =>
            locationLock.isLocked
              ? locationLock.unlock()
              : locationLock.lock(draft.location, `Take from ${LOCATION_LABELS[draft.location]}`)
          }
        />
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm space-y-2">
        <div>
          <h3 className="text-sm font-bold text-gray-800">Scan a barcode</h3>
          <p className="text-xs text-gray-500">
            Code with size (e.g. JR41223XL) adds 1 piece. Design code only (e.g. JR41223) opens the size picker
            for a full set.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Input
            ref={scanRef}
            autoFocus
            className="h-11 flex-1 min-w-0 text-base"
            placeholder="Scan or type, then Enter"
            value={scan}
            onChange={(e) => setScan(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault()
                handleScan()
              }
            }}
          />
          <Button type="button" className="h-11 shrink-0" onClick={handleScan} disabled={busy}>
            {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Add
          </Button>
        </div>
      </div>

      {mismatched.length > 0 && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-800">
          {mismatched.length} line(s) are listed under another supplier than {draft.partyName}. Check them before
          saving.
        </p>
      )}

      <div className="rounded-lg border border-gray-200 bg-white overflow-x-auto">
        {draft.lines.length === 0 ? (
          <p className="py-14 text-center text-sm text-gray-500">No pieces scanned yet.</p>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600">
              <tr>
                <th className="px-3 py-2 text-left">Design</th>
                <th className="px-3 py-2 text-left">Size</th>
                <th className="px-3 py-2 text-left">From</th>
                <th className="px-3 py-2 text-center">Pieces</th>
                <th className="px-3 py-2 text-right">Rate</th>
                <th className="px-3 py-2 text-right">Amount</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y">
              {draft.lines.map((l) => {
                const key = lineKey(l)
                return (
                  <tr key={key} className={otherSupplier(l) ? "bg-amber-50" : ""}>
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        {l.image && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={l.image} alt={l.code} className="h-10 w-8 rounded object-cover border" />
                        )}
                        <div>
                          <p className="font-semibold">{l.code}</p>
                          <p className={`text-xs ${otherSupplier(l) ? "text-amber-700 font-medium" : "text-gray-500"}`}>
                            {l.party || "-"}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-2 font-medium">{l.size}</td>
                    <td className="px-3 py-2 whitespace-nowrap">
                      {LOCATION_EMOJI[l.location]} {LOCATION_LABELS[l.location]}
                    </td>
                    <td className="px-3 py-2">
                      <div className="flex items-center justify-center gap-1">
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => changeQty(key, -1)}>
                          <Minus className="h-3 w-3" />
                        </Button>
                        <span className="w-8 text-center tabular-nums font-semibold">{l.quantity}</span>
                        <Button variant="outline" size="icon" className="h-7 w-7" onClick={() => changeQty(key, 1)}>
                          <Plus className="h-3 w-3" />
                        </Button>
                      </div>
                    </td>
                    <td className="px-3 py-2 text-right">
                      <Input
                        type="number"
                        min={0}
                        value={l.price}
                        onChange={(e) => changePrice(key, parseFloat(e.target.value))}
                        className="ml-auto h-8 w-24 text-right"
                      />
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatRupees(l.quantity * l.price)}</td>
                    <td className="px-3 py-2 text-right">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-red-600 hover:text-red-700"
                        onClick={() => removeLine(key)}
                        aria-label="Remove line"
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border bg-white p-4">
        <p className="text-sm text-gray-700">
          <b>{totals.designs}</b> design(s) · <b>{totals.pieces}</b> piece(s) ·{" "}
          <b>{formatRupees(totals.amount)}</b>
        </p>
        <div className="flex gap-2">
          <Button
            variant="outline"
            disabled={!draft.lines.length}
            onClick={() => {
              if (confirm("Remove every scanned piece from this return?")) update({ lines: [] })
            }}
          >
            Clear list
          </Button>
          <Button className="bg-rose-600 hover:bg-rose-700" disabled={!draft.lines.length} onClick={startSave}>
            Save return
          </Button>
        </div>
      </div>

      <FullSetDialog
        kurti={setKurti}
        location={draft.location}
        inDraft={(size) => (setKurti ? inDraft(setKurti.code, size, draft.location) : 0)}
        onClose={() => {
          setSetKurti(null)
          setTimeout(() => scanRef.current?.focus(), 0)
        }}
        onAdd={(kurti, sizes) => {
          addLines(kurti, sizes)
          toast.success(`${kurti.code}: ${sizes.reduce((s, x) => s + x.quantity, 0)} piece(s) added`)
          setSetKurti(null)
          setTimeout(() => scanRef.current?.focus(), 0)
        }}
      />

      <Dialog open={confirming} onOpenChange={(open) => !open && !saving && setConfirming(false)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Return to {draft.partyName}?</DialogTitle>
            <DialogDescription>
              {totals.pieces} piece(s) of {totals.designs} design(s), {formatRupees(totals.amount)}. These pieces
              will be removed from stock.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirming(false)} disabled={saving}>
              Back
            </Button>
            <Button className="bg-rose-600 hover:bg-rose-700" onClick={save} disabled={saving}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save &amp; reduce stock
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
