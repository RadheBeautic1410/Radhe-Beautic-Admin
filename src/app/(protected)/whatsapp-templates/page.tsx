"use client"

import { useCallback, useEffect, useState } from "react"
import { Copy, Loader2, Plus, RefreshCw, Send } from "lucide-react"
import { toast } from "sonner"
import { PermissionGate } from "@/src/components/auth/permission-gate"
import { useCan } from "@/src/components/auth/permissions-provider"
import { Button } from "@/src/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/src/components/ui/dialog"
import { Input } from "@/src/components/ui/input"
import { Label } from "@/src/components/ui/label"
import {
  AccountHealth,
  MetaTemplate,
  STOP_BUTTON_TEXT,
  TEMPLATE_LANGUAGES,
  TemplateDraft,
  findComponent,
  testSendProblem,
} from "@/src/lib/whatsapp-templates"
import { MessagePreview } from "./_components/message-preview"
import { SetupNote } from "./_components/setup-note"
import { EMPTY_DRAFT, TemplateForm } from "./_components/template-form"

const STATUS_STYLE: Record<string, string> = {
  APPROVED: "bg-green-100 text-green-800",
  PENDING: "bg-amber-100 text-amber-800",
  REJECTED: "bg-red-100 text-red-800",
  PAUSED: "bg-red-100 text-red-800",
  DISABLED: "bg-red-100 text-red-800",
}

const words = (value: string) => {
  const text = value.toLowerCase().replace(/_/g, " ")
  return text.charAt(0).toUpperCase() + text.slice(1)
}

const languageLabel = (code: string) => TEMPLATE_LANGUAGES.find((l) => l.code === code)?.label ?? code

const imageOf = (t: MetaTemplate) => {
  const header = findComponent(t, "HEADER")
  return header?.format?.toUpperCase() === "IMAGE" ? header.example?.header_handle?.[0] : undefined
}

/** Starts a new draft from an existing template. The image has to be chosen again. */
const draftFrom = (t: MetaTemplate): TemplateDraft => {
  const buttons = findComponent(t, "BUTTONS")?.buttons ?? []
  const link = buttons.find((b) => b.type === "URL")
  return {
    ...EMPTY_DRAFT,
    language: TEMPLATE_LANGUAGES.some((l) => l.code === t.language) ? t.language : "en",
    body: findComponent(t, "BODY")?.text ?? "",
    footer: findComponent(t, "FOOTER")?.text ?? "",
    linkText: link?.text ?? "",
    linkUrl: link?.url ?? "",
    stopButton: buttons.some((b) => b.text === STOP_BUTTON_TEXT),
  }
}

function WhatsAppTemplatesPage() {
  const canCreate = useCan("whatsappTemplates.create")
  const canTest = useCan("whatsappTemplates.sendTest")
  const [templates, setTemplates] = useState<MetaTemplate[]>([])
  const [health, setHealth] = useState<AccountHealth | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [checkedAt, setCheckedAt] = useState<Date | null>(null)
  const [showOrder, setShowOrder] = useState(false)
  const [draft, setDraft] = useState<TemplateDraft | null>(null)
  const [testing, setTesting] = useState<MetaTemplate | null>(null)
  const [phone, setPhone] = useState("")
  const [sending, setSending] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch("/api/whatsapp/templates", { cache: "no-store" })
      const json = await res.json().catch(() => null)
      if (!res.ok) throw new Error(json?.error || "Could not load the templates.")
      setTemplates(json.templates)
      setHealth(json.health)
      setError(null)
      setCheckedAt(new Date())
      return true
    } catch (e: any) {
      setError(e?.message || "Could not load the templates.")
      return false
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const refresh = async () => {
    if (await load()) toast.success("Latest status loaded from Meta.")
    else toast.error("Could not get the latest status.")
  }

  const sendTest = async () => {
    if (!testing) return
    setSending(true)
    try {
      const res = await fetch("/api/whatsapp/templates/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ templateId: testing.id, phone }),
      })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error || "Could not send the test message.")
        return
      }
      toast.success(`WhatsApp accepted the test message for ${json.to}. Check the phone.`)
      setTesting(null)
    } catch (e) {
      console.error(e)
      toast.error("Connection problem. Check the phone before sending again.")
    } finally {
      setSending(false)
    }
  }

  const orderCount = templates.filter((t) => t.category !== "MARKETING").length
  const visible = templates.filter((t) => showOrder || t.category === "MARKETING")

  return (
    <div className="min-h-screen w-full bg-gray-50 p-4 pt-16 md:p-6 lg:pt-6 space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">WhatsApp Templates</h1>
          <p className="text-sm text-gray-500 mt-1">
            Write festival and offer messages, send them to Meta for approval, and test them on your phone.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={refresh} disabled={loading}>
            <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            Refresh status
          </Button>
          {canCreate && (
            <Button className="bg-green-600 hover:bg-green-700" onClick={() => setDraft({ ...EMPTY_DRAFT })}>
              <Plus className="mr-2 h-4 w-4" />
              New template
            </Button>
          )}
        </div>
      </div>

      {checkedAt && <SetupNote health={health} />}

      {error && <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-gray-600">
        <label className="flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={showOrder} onChange={(e) => setShowOrder(e.target.checked)} />
          Also show order message templates ({orderCount})
        </label>
        {checkedAt && <span>Status checked at {checkedAt.toLocaleTimeString("en-IN")}</span>}
      </div>

      {loading && !checkedAt ? (
        <div className="flex justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-green-600" />
        </div>
      ) : visible.length === 0 ? (
        !error && <p className="py-16 text-center text-sm text-gray-500">No templates yet.</p>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((t) => (
            <div key={t.id} className="flex flex-col gap-3 rounded-xl border bg-white p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-semibold text-gray-900 break-all">{t.name}</p>
                  <p className="text-xs text-gray-500">
                    {languageLabel(t.language)} · {words(t.category)}
                  </p>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                    STATUS_STYLE[t.status] ?? "bg-gray-100 text-gray-700"
                  }`}
                >
                  {words(t.status)}
                </span>
              </div>
              {t.rejected_reason && t.rejected_reason !== "NONE" && (
                <p className="text-sm text-red-700">Meta&apos;s reason: {words(t.rejected_reason)}</p>
              )}
              <MessagePreview
                image={imageOf(t)}
                body={findComponent(t, "BODY")?.text ?? ""}
                footer={findComponent(t, "FOOTER")?.text}
                buttons={findComponent(t, "BUTTONS")?.buttons ?? []}
              />
              {t.category === "MARKETING" && (
                <div className="mt-auto flex flex-wrap gap-2">
                  {canTest && (
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={!!testSendProblem(t)}
                      title={testSendProblem(t) ?? undefined}
                      onClick={() => setTesting(t)}
                    >
                      <Send className="mr-2 h-4 w-4" />
                      Send test
                    </Button>
                  )}
                  {canCreate && (
                    <Button size="sm" variant="outline" onClick={() => setDraft(draftFrom(t))}>
                      <Copy className="mr-2 h-4 w-4" />
                      Copy to new
                    </Button>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <TemplateForm initial={draft} onClose={() => setDraft(null)} onCreated={load} />

      <Dialog open={!!testing} onOpenChange={(open) => !open && !sending && setTesting(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Send a test message</DialogTitle>
            <DialogDescription>
              Sends {testing?.name} to one number. Meta charges for it like any other marketing message.
            </DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              sendTest()
            }}
          >
            <div className="space-y-1.5">
              <Label htmlFor="test-phone">WhatsApp number</Label>
              <Input
                id="test-phone"
                type="tel"
                value={phone}
                placeholder="10-digit mobile number"
                onChange={(e) => setPhone(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={sending} onClick={() => setTesting(null)}>
                Cancel
              </Button>
              <Button type="submit" disabled={sending || !phone.trim()} className="bg-green-600 hover:bg-green-700">
                {sending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Send test
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function Page() {
  return (
    <PermissionGate permission="whatsappTemplates.view">
      <WhatsAppTemplatesPage />
    </PermissionGate>
  )
}
