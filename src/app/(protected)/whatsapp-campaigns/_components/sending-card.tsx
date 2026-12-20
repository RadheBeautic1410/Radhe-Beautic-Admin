"use client"

import { useState } from "react"
import { Loader2, Pause, Play, Square } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/src/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/src/components/ui/dialog"
import ProgressBar from "@/src/components/ui/progress"
import { formatIST } from "@/src/lib/ist"
import { CampaignStatus, CampaignSummary, estimateCost } from "@/src/lib/whatsapp-campaigns"
import { api } from "./api"

const STATUS: Record<CampaignStatus, { label: string; style: string }> = {
  PREPARING: { label: "Preparing", style: "bg-gray-100 text-gray-700" },
  RUNNING: { label: "Sending", style: "bg-blue-100 text-blue-800" },
  PAUSED: { label: "Paused", style: "bg-amber-100 text-amber-800" },
  STOPPED: { label: "Stopped", style: "bg-gray-200 text-gray-800" },
  COMPLETED: { label: "Finished", style: "bg-green-100 text-green-800" },
}

type Problem = { reason: string; count: number }

const count = (n: number) => n.toLocaleString("en-IN")

export function SendingCard({
  campaign: c,
  note,
  canSend,
  deliveryKnown,
  onChanged,
}: {
  campaign: CampaignSummary
  /** Why a running campaign is waiting */
  note?: string | null
  canSend: boolean
  /** false while Meta's "messages" webhook is off, so delivered / read are not reported */
  deliveryKnown: boolean
  onChanged: () => Promise<unknown>
}) {
  const [busy, setBusy] = useState(false)
  const [stopping, setStopping] = useState(false)
  const [problems, setProblems] = useState<Problem[] | null>(null)

  const r = c.recipients
  const running = c.status === "RUNNING"
  // Numbers still "sending" when nothing runs any more were cut off part-way.
  const left = r.PENDING + (running ? r.SENDING : 0)
  const unsure = r.UNKNOWN + (running ? 0 : r.SENDING)
  const problemCount = r.FAILED + r.SKIPPED + r.UNKNOWN + c.delivery.failed

  const change = async (action: "pause" | "resume" | "stop") => {
    setBusy(true)
    try {
      await api(`/api/whatsapp/campaigns/${c.id}`, "PATCH", { action })
    } catch (e: any) {
      toast.error(e.message)
    }
    await onChanged()
    setStopping(false)
    setBusy(false)
  }

  const toggleProblems = async () => {
    if (problems) return setProblems(null)
    try {
      setProblems((await api<{ problems: Problem[] }>(`/api/whatsapp/campaigns/${c.id}`)).problems)
    } catch (e: any) {
      toast.error(e.message)
    }
  }

  const stats: [string, string][] = [
    ["Sent", count(r.SENT)],
    ["Delivered", deliveryKnown || c.delivery.delivered ? count(c.delivery.delivered) : "Not known"],
    ["Read", deliveryKnown || c.delivery.read ? count(c.delivery.read) : "Not known"],
    ["Failed", count(r.FAILED + c.delivery.failed)],
    ["Left out", count(r.SKIPPED)],
    ["Still to send", count(left)],
  ]

  return (
    <div className="rounded-xl border bg-white p-4 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900 break-all">{c.templateName}</p>
          <p className="text-sm text-gray-500 break-words">
            {c.audience} · {formatIST(c.createdAt)}
            {c.createdByName ? ` · by ${c.createdByName}` : ""}
          </p>
        </div>
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS[c.status].style}`}>
          {STATUS[c.status].label}
        </span>
      </div>

      <div className="space-y-1">
        <ProgressBar progress={c.total ? ((c.total - left) / c.total) * 100 : 0} className="bg-green-600" />
        <p className="text-xs text-gray-500">
          {count(c.total - left)} of {count(c.total)} done
          {running ? ` · ${count(c.sentToday)} sent today, up to ${count(c.dailyLimit)} a day` : ""}
          {r.SENT > 0 ? ` · cost about ₹${count(estimateCost(r.SENT - c.delivery.failed))} with GST` : ""}
        </p>
      </div>

      <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">
        {stats.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-gray-500">{label}</dt>
            <dd className="font-semibold text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>

      {unsure > 0 && (
        <p className="text-sm text-gray-600">
          WhatsApp gave no clear answer for {count(unsure)} {unsure === 1 ? "person" : "people"}. The message may have
          arrived, so it is not sent again.
        </p>
      )}
      {c.lastError && (
        <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">Paused: {c.lastError}</p>
      )}
      {running && note && <p className="rounded-lg bg-blue-50 p-3 text-sm text-blue-800">{note}</p>}

      <div className="flex flex-wrap gap-2">
        {canSend && running && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => change("pause")}>
            <Pause className="mr-2 h-4 w-4" /> Pause
          </Button>
        )}
        {canSend && c.status === "PAUSED" && (
          <Button size="sm" className="bg-green-600 hover:bg-green-700" disabled={busy} onClick={() => change("resume")}>
            <Play className="mr-2 h-4 w-4" /> Continue
          </Button>
        )}
        {canSend && ["PREPARING", "RUNNING", "PAUSED"].includes(c.status) && (
          <Button size="sm" variant="outline" disabled={busy} onClick={() => setStopping(true)}>
            <Square className="mr-2 h-4 w-4" /> Stop
          </Button>
        )}
        {problemCount > 0 && (
          <Button size="sm" variant="outline" onClick={toggleProblems} aria-expanded={!!problems}>
            {problems ? "Hide reasons" : "Why not sent?"}
          </Button>
        )}
      </div>
      {problems && (
        <ul className="space-y-1 text-sm text-gray-700">
          {problems.map((p) => (
            <li key={p.reason}>
              <b>{count(p.count)}</b> {p.reason}
            </li>
          ))}
        </ul>
      )}

      <Dialog open={stopping} onOpenChange={(open) => !open && !busy && setStopping(false)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Stop this sending?</DialogTitle>
            <DialogDescription>
              {count(left)} people are left and will not get the message. A stopped sending cannot be continued. Use
              Pause if you want to continue later.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2">
            <Button variant="outline" disabled={busy} onClick={() => setStopping(false)}>
              Cancel
            </Button>
            <Button variant="destructive" disabled={busy} onClick={() => change("stop")}>
              {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Stop sending
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
