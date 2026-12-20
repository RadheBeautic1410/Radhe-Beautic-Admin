"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { Loader2, Plus } from "lucide-react"
import { SetupNote } from "@/src/app/(protected)/whatsapp-templates/_components/setup-note"
import { PermissionGate } from "@/src/components/auth/permission-gate"
import { useCan } from "@/src/components/auth/permissions-provider"
import { Button } from "@/src/components/ui/button"
import { CampaignSummary } from "@/src/lib/whatsapp-campaigns"
import { api } from "./_components/api"
import { NewSending, SendingOptions } from "./_components/new-sending"
import { OptOutList } from "./_components/opt-out-list"
import { SendingCard } from "./_components/sending-card"
import { UsagePanel } from "./_components/usage-panel"

const REFRESH_MS = 5_000
/** Seconds to wait before asking again when a sending has nothing to do right now. */
const IDLE_SECONDS = 60

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Keeps running sendings going while the page is open, without waiting for the cron
 * job. The server's lock stops several open pages from sending the same message.
 */
const useDriver = (runningIds: string, enabled: boolean, onRun: () => Promise<unknown>) => {
  const [notes, setNotes] = useState<Record<string, string | null>>({})
  const wanted = useRef(new Set<string>())
  const driving = useRef(new Set<string>())

  useEffect(() => {
    wanted.current = new Set(enabled && runningIds ? runningIds.split(",") : [])
    const drive = async (id: string) => {
      driving.current.add(id)
      while (wanted.current.has(id)) {
        let idle = IDLE_SECONDS
        let note: string | null
        try {
          const result = await api<{ more: boolean; note: string | null }>(`/api/whatsapp/campaigns/${id}/run`, "POST")
          note = result.note
          if (result.more) idle = 0
        } catch (e: any) {
          note = e.message
        }
        setNotes((old) => ({ ...old, [id]: note }))
        await onRun()
        for (let s = 0; s < idle && wanted.current.has(id); s++) await sleep(1000)
      }
      driving.current.delete(id)
    }
    wanted.current.forEach((id) => {
      if (!driving.current.has(id)) drive(id)
    })
  }, [runningIds, enabled, onRun])

  // Leaving the page ends every loop.
  useEffect(
    () => () => {
      wanted.current = new Set()
    },
    []
  )
  return notes
}

function WhatsAppSendingPage() {
  const canSend = useCan("whatsappCampaigns.send")
  const [campaigns, setCampaigns] = useState<CampaignSummary[] | null>(null)
  const [options, setOptions] = useState<SendingOptions | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [optionsError, setOptionsError] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)

  const load = useCallback(async () => {
    try {
      setCampaigns((await api<{ campaigns: CampaignSummary[] }>("/api/whatsapp/campaigns")).campaigns)
      setError(null)
    } catch (e: any) {
      setError(e.message)
    }
  }, [])

  useEffect(() => {
    load()
    api<SendingOptions>("/api/whatsapp/campaigns/options").then(setOptions, (e) => setOptionsError(e.message))
  }, [load])

  const runningIds = (campaigns ?? [])
    .filter((c) => c.status === "RUNNING")
    .map((c) => c.id)
    .join(",")
  const notes = useDriver(runningIds, canSend, load)

  useEffect(() => {
    if (!runningIds) return
    const timer = setInterval(load, REFRESH_MS)
    return () => clearInterval(timer)
  }, [runningIds, load])

  const health = options?.health

  return (
    <div className="min-h-screen w-full bg-gray-50 p-4 pt-16 md:p-6 lg:pt-6 space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">WhatsApp Sending</h1>
          <p className="text-sm text-gray-500 mt-1">
            Send an approved offer message to contact groups or an Excel list, and see the results.
          </p>
        </div>
        {canSend && (
          <Button className="bg-green-600 hover:bg-green-700" disabled={!options} onClick={() => setCreating(true)}>
            <Plus className="mr-2 h-4 w-4" />
            New sending
          </Button>
        )}
      </div>

      {health && !(health.nameApproved && health.webhookSubscribed) && <SetupNote health={health} />}
      {[error, optionsError].map(
        (message, i) =>
          message && (
            <p key={i} className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
              {message}
            </p>
          )
      )}

      <UsagePanel />

      {!campaigns && !error && (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-green-600" />
        </div>
      )}
      {campaigns?.length === 0 && (
        <p className="py-12 text-center text-sm text-gray-500">Nothing has been sent from here yet.</p>
      )}
      <div className="space-y-4">
        {campaigns?.map((c) => (
          <SendingCard
            key={c.id}
            campaign={c}
            note={notes[c.id]}
            canSend={canSend}
            deliveryKnown={!!health?.webhookSubscribed}
            onChanged={load}
          />
        ))}
      </div>

      <OptOutList canSend={canSend} />
      <NewSending open={creating} options={options} onClose={() => setCreating(false)} onCreated={load} />
    </div>
  )
}

export default function Page() {
  return (
    <PermissionGate permission="whatsappCampaigns.view">
      <WhatsAppSendingPage />
    </PermissionGate>
  )
}
