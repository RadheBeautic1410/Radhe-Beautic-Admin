"use client"

import { useEffect, useState } from "react"
import { Button } from "@/src/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/src/components/ui/dialog"
import { Input } from "@/src/components/ui/input"
import { LOCATION_EMOJI, LOCATION_LABELS, StockLocation } from "@/src/lib/godown"
import { ReturnKurti } from "./types"

/**
 * Pick several sizes of one design to return at once: a full set (1 of each
 * size), every piece at the location, or any count per size. `inDraft` holds
 * the pieces of each size already on the return, so they are not offered twice.
 */
export function FullSetDialog({
  kurti,
  location,
  inDraft,
  onClose,
  onAdd,
}: {
  kurti: ReturnKurti | null
  location: StockLocation
  inDraft: (size: string) => number
  onClose: () => void
  onAdd: (kurti: ReturnKurti, sizes: { size: string; quantity: number }[]) => void
}) {
  const [qty, setQty] = useState<Record<string, number>>({})

  useEffect(() => setQty({}), [kurti])

  const sizes = (kurti?.sizes || []).map((s) => ({
    size: s.size,
    available: Math.max(0, (s.counts[location] || 0) - inDraft(s.size)),
  }))
  const returnable = sizes.filter((s) => s.available > 0)
  const selected = Object.entries(qty).filter(([, n]) => n > 0)
  const pieces = selected.reduce((sum, [, n]) => sum + n, 0)
  const fullSet = returnable.length > 0 && returnable.every((s) => (qty[s.size] || 0) > 0)

  const setSize = (size: string, n: number, available: number) =>
    setQty((prev) => ({ ...prev, [size]: Math.max(0, Math.min(available, n)) }))

  return (
    <Dialog open={!!kurti} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[540px] max-h-[85vh] overflow-auto">
        {kurti && (
          <>
            <DialogHeader>
              <DialogTitle>Return sizes - {kurti.code}</DialogTitle>
              <DialogDescription>
                Taking from{" "}
                <b>
                  {LOCATION_EMOJI[location]} {LOCATION_LABELS[location]}
                </b>
                . Numbers show the pieces there that are not already on this return.
              </DialogDescription>
            </DialogHeader>

            <div className="flex items-center gap-3">
              {kurti.image && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={kurti.image} alt={kurti.code} className="h-20 w-16 rounded object-cover border" />
              )}
              <div className="text-sm text-gray-600">
                <p>
                  Supplier: <b className="text-gray-900">{kurti.party || "-"}</b>
                </p>
                <p>Cost: ₹{kurti.price}</p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <label className="flex flex-1 items-center gap-2 rounded-md border px-3 py-2 cursor-pointer hover:bg-gray-50">
                <input
                  type="checkbox"
                  checked={fullSet}
                  disabled={!returnable.length}
                  onChange={(e) =>
                    setQty(e.target.checked ? Object.fromEntries(returnable.map((s) => [s.size, 1])) : {})
                  }
                />
                <span className="text-sm font-medium">Full set (1 of each size)</span>
              </label>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-auto"
                disabled={!returnable.length}
                onClick={() => setQty(Object.fromEntries(returnable.map((s) => [s.size, s.available])))}
              >
                All pieces
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-auto"
                disabled={!selected.length}
                onClick={() => setQty({})}
              >
                Clear
              </Button>
            </div>

            {sizes.length === 0 ? (
              <p className="text-sm text-gray-500">This design has no stock.</p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {sizes.map((s) => {
                  const n = qty[s.size] || 0
                  return (
                    <div
                      key={s.size}
                      className={`flex items-center gap-2 rounded-md border px-2 py-2 ${
                        s.available ? "" : "opacity-50"
                      } ${n > 0 ? "border-slate-800 bg-slate-50" : ""}`}
                    >
                      <input
                        type="checkbox"
                        checked={n > 0}
                        disabled={!s.available}
                        onChange={(e) => setSize(s.size, e.target.checked ? 1 : 0, s.available)}
                      />
                      <span className="text-sm font-medium">{s.size}</span>
                      {n > 0 ? (
                        <Input
                          type="number"
                          min={1}
                          max={s.available}
                          value={n}
                          onChange={(e) => setSize(s.size, parseInt(e.target.value, 10) || 1, s.available)}
                          className="ml-auto h-7 w-14 px-1 text-sm"
                        />
                      ) : (
                        <span className="ml-auto text-xs text-gray-500">{s.available}</span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2">
              <span className="text-sm text-gray-600">
                {pieces} piece(s) in {selected.length} size(s)
              </span>
              <div className="flex gap-2">
                <Button type="button" variant="outline" onClick={onClose}>
                  Cancel
                </Button>
                <Button
                  type="button"
                  disabled={!selected.length}
                  className="bg-rose-600 hover:bg-rose-700"
                  onClick={() => onAdd(kurti, selected.map(([size, quantity]) => ({ size, quantity })))}
                >
                  Add to return
                </Button>
              </div>
            </div>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
