"use client"

import { useCallback, useEffect, useState } from "react"
import { toast } from "sonner"
import { Button } from "@/src/components/ui/button"
import { Input } from "@/src/components/ui/input"
import { formatISTDate } from "@/src/lib/ist"
import { api } from "./api"

type OptOut = { id: string; phone: string; source: string; createdAt: string }
type OptOuts = { optOuts: OptOut[]; total: number }

const SOURCE: Record<string, string> = { reply: "Replied stop", meta: "Reported by WhatsApp", staff: "Added by staff" }

export function OptOutList({ canSend }: { canSend: boolean }) {
  const [data, setData] = useState<OptOuts | null>(null)
  const [phone, setPhone] = useState("")
  const [busy, setBusy] = useState(false)

  const load = useCallback(() => api<OptOuts>("/api/whatsapp/opt-outs").then(setData, (e) => toast.error(e.message)), [])
  useEffect(() => {
    load()
  }, [load])

  const change = async (method: "POST" | "DELETE", number: string) => {
    setBusy(true)
    try {
      const saved = await api<{ phone: string }>("/api/whatsapp/opt-outs", method, { phone: number })
      toast.success(method === "POST" ? `${saved.phone} will not get offers.` : `${saved.phone} can get offers again.`)
      if (method === "POST") setPhone("")
      await load()
    } catch (e: any) {
      toast.error(e.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-xl border bg-white p-4 space-y-3">
      <div>
        <h2 className="font-bold text-gray-900">People who do not want offers{data ? ` (${data.total})` : ""}</h2>
        <p className="text-sm text-gray-500">
          No offer is sent to these numbers. They still get updates about their own orders.
        </p>
      </div>
      {canSend && (
        <form
          className="flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            change("POST", phone)
          }}
        >
          <Input
            type="tel"
            className="max-w-[220px]"
            aria-label="Mobile number that does not want offers"
            placeholder="10-digit mobile number"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
          />
          <Button type="submit" variant="outline" disabled={busy || !phone.trim()}>
            Add number
          </Button>
        </form>
      )}
      {!!data?.optOuts.length && (
        <ul className="max-h-72 divide-y overflow-y-auto text-sm">
          {data.optOuts.map((o) => (
            <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                <b>{o.phone}</b>{" "}
                <span className="text-gray-500">
                  {SOURCE[o.source] ?? o.source} · {formatISTDate(o.createdAt)}
                </span>
              </span>
              {canSend && o.source === "staff" && (
                <Button size="sm" variant="ghost" disabled={busy} onClick={() => change("DELETE", o.phone)}>
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
