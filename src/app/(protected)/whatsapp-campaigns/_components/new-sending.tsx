"use client"

import { useEffect, useState } from "react"
import { FileSpreadsheet, Loader2, Send, Users } from "lucide-react"
import { toast } from "sonner"
import { parseCsv } from "@/src/app/(protected)/contacts/_components/csv"
import { readXlsx } from "@/src/app/(protected)/contacts/_components/xlsx"
import { MessagePreview } from "@/src/app/(protected)/whatsapp-templates/_components/message-preview"
import { Button } from "@/src/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/src/components/ui/dialog"
import { Input } from "@/src/components/ui/input"
import { Label } from "@/src/components/ui/label"
import { NO_GROUP } from "@/src/lib/phone-contacts"
import {
  AudienceCounts,
  AudienceInput,
  DEFAULT_DAILY_LIMIT,
  MAX_FILE_NUMBERS,
  estimateCost,
  isSendingHour,
  numbersFromTable,
  offersPer24Hours,
} from "@/src/lib/whatsapp-campaigns"
import { AccountHealth, MetaTemplate, findComponent } from "@/src/lib/whatsapp-templates"
import { api } from "./api"

export type SendingOptions = {
  templates: MetaTemplate[]
  health: AccountHealth
  groups: { name: string; count: number }[]
}

const count = (n: number) => n.toLocaleString("en-IN")
const people = (n: number) => `${count(n)} ${n === 1 ? "person" : "people"}`
const groupLabel = (name: string) => (name === NO_GROUP ? "No group" : name)

const readNumbers = async (file: File): Promise<string[]> => {
  const isExcel = /\.(xlsx|xlsm)$/i.test(file.name)
  if (!isExcel && !/\.(csv|txt)$/i.test(file.name)) throw new Error("Choose an Excel (.xlsx) or CSV file.")
  const table = isExcel ? await readXlsx(await file.arrayBuffer()) : parseCsv(await file.text())
  const numbers = numbersFromTable(table)
  if (!numbers.length) throw new Error("No mobile numbers found in this file.")
  if (numbers.length > MAX_FILE_NUMBERS) throw new Error(`A file can have at most ${count(MAX_FILE_NUMBERS)} numbers.`)
  return numbers
}

export function NewSending({
  open,
  options,
  onClose,
  onCreated,
}: {
  open: boolean
  options: SendingOptions | null
  onClose: () => void
  onCreated: () => void
}) {
  const [templateId, setTemplateId] = useState("")
  const [source, setSource] = useState<"groups" | "file">("groups")
  const [groups, setGroups] = useState<string[]>([])
  const [file, setFile] = useState<{ name: string; numbers: string[] } | null>(null)
  const [dailyLimit, setDailyLimit] = useState(String(DEFAULT_DAILY_LIMIT))
  const [counts, setCounts] = useState<AudienceCounts | null>(null)
  const [countError, setCountError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open) return
    setTemplateId("")
    setSource("groups")
    setGroups([])
    setFile(null)
    setDailyLimit(String(DEFAULT_DAILY_LIMIT))
    setConfirming(false)
  }, [open])

  const template = options?.templates.find((t) => t.id === templateId)
  const templateName = template?.name
  const offerCap = offersPer24Hours(options?.health.messagingLimit ?? null)

  // Count again whenever the template or the people change.
  useEffect(() => {
    setCounts(null)
    setCountError(null)
    let audience: AudienceInput | null = null
    if (source === "groups" && groups.length) audience = { type: "groups", groups }
    if (source === "file" && file) audience = { type: "file", fileName: file.name, numbers: file.numbers }
    if (!open || !templateName || !audience) return
    let current = true
    api<AudienceCounts>("/api/whatsapp/campaigns/audience", "POST", { templateName, audience })
      .then((c) => current && setCounts(c))
      .catch((e) => current && setCountError(e.message))
    return () => {
      current = false
    }
  }, [open, templateName, source, groups, file])

  const chosen = !!template && (source === "groups" ? groups.length > 0 : !!file)
  const limit = Number(dailyLimit)
  const limitOk = Number.isInteger(limit) && limit >= 1
  const perDay = Math.min(limit, offerCap)
  const days = counts && limitOk ? Math.ceil(counts.ready / perDay) : 0

  const pickFile = async (picked: File | undefined) => {
    setFile(null)
    if (!picked) return
    try {
      setFile({ name: picked.name, numbers: await readNumbers(picked) })
    } catch (e: any) {
      toast.error(e?.message || "Could not read this file.")
    }
  }

  const start = async () => {
    setBusy(true)
    try {
      const audience =
        source === "groups" ? { type: "groups", groups } : { type: "file", fileName: file?.name, numbers: file?.numbers }
      const { total } = await api<{ total: number }>("/api/whatsapp/campaigns", "POST", {
        templateId,
        dailyLimit: limit,
        audience,
      })
      toast.success(
        isSendingHour()
          ? `Sending to ${people(total)} has started.`
          : `Saved. Sending to ${people(total)} starts at 9 am.`
      )
      onCreated()
      onClose()
    } catch (e: any) {
      toast.error(e.message)
      setConfirming(false)
    } finally {
      setBusy(false)
    }
  }

  const header = template && findComponent(template, "HEADER")

  return (
    <Dialog open={open} onOpenChange={(next) => !next && !busy && onClose()}>
      <DialogContent className="max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{confirming ? "Check before sending" : "New sending"}</DialogTitle>
          <DialogDescription>
            {confirming
              ? "Messages that have gone out cannot be taken back."
              : "Choose an approved message and the people who should get it."}
          </DialogDescription>
        </DialogHeader>

        {confirming && counts ? (
          <div className="space-y-4 text-sm">
            <dl className="divide-y rounded-lg border">
              {[
                ["Message", templateName],
                ["People", `${count(counts.ready)} from ${source === "file" ? file?.name : groups.map(groupLabel).join(", ")}`],
                ["Speed", `Up to ${count(perDay)} a day, between 9 am and 8 pm. About ${days} ${days === 1 ? "day" : "days"}.`],
                ["Cost", `About ₹${count(estimateCost(counts.ready))} with GST. Meta's bill is final.`],
              ].map(([label, value]) => (
                <div key={label} className="flex gap-4 p-3">
                  <dt className="w-20 shrink-0 text-gray-500">{label}</dt>
                  <dd className="min-w-0 break-words font-medium text-gray-900">{value}</dd>
                </div>
              ))}
            </dl>
            <div className="flex justify-end gap-2">
              <Button variant="outline" disabled={busy} onClick={() => setConfirming(false)}>
                Back
              </Button>
              <Button className="bg-green-600 hover:bg-green-700" disabled={busy} onClick={start}>
                {busy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Send className="mr-2 h-4 w-4" />}
                Send to {people(counts.ready)}
              </Button>
            </div>
          </div>
        ) : (
          <form
            className="space-y-6"
            onSubmit={(e) => {
              e.preventDefault()
              setConfirming(true)
            }}
          >
            <div className="grid gap-4 md:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sending-template">Message</Label>
                <select
                  id="sending-template"
                  className="h-10 w-full rounded-md border bg-white px-3 text-sm"
                  value={templateId}
                  onChange={(e) => setTemplateId(e.target.value)}
                >
                  <option value="">Select a template</option>
                  {options?.templates.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.language})
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500">
                  {options?.templates.length
                    ? "Only marketing templates approved by Meta are listed."
                    : "No approved marketing template yet. Create one on the WhatsApp Templates page."}
                </p>
              </div>
              {template && (
                <MessagePreview
                  image={header?.format?.toUpperCase() === "IMAGE" ? header.example?.header_handle?.[0] : undefined}
                  body={findComponent(template, "BODY")?.text ?? ""}
                  footer={findComponent(template, "FOOTER")?.text}
                  buttons={findComponent(template, "BUTTONS")?.buttons ?? []}
                />
              )}
            </div>

            <div className="space-y-3">
              <Label>Send to</Label>
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={source === "groups" ? "default" : "outline"}
                  aria-pressed={source === "groups"}
                  onClick={() => setSource("groups")}
                >
                  <Users className="mr-2 h-4 w-4" /> Contact groups
                </Button>
                <Button
                  type="button"
                  variant={source === "file" ? "default" : "outline"}
                  aria-pressed={source === "file"}
                  onClick={() => setSource("file")}
                >
                  <FileSpreadsheet className="mr-2 h-4 w-4" /> Excel file
                </Button>
              </div>
              {source === "groups" ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2">
                    {options?.groups.map((g) => (
                      <label
                        key={g.name}
                        className="flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm"
                      >
                        <input
                          type="checkbox"
                          checked={groups.includes(g.name)}
                          onChange={(e) =>
                            setGroups((old) => (e.target.checked ? [...old, g.name] : old.filter((x) => x !== g.name)))
                          }
                        />
                        {groupLabel(g.name)} ({count(g.count)})
                      </label>
                    ))}
                  </div>
                  {groups.includes(NO_GROUP) && (
                    <p className="text-sm text-amber-700">
                      &quot;No group&quot; can include family, suppliers and people who do not know the shop. If they
                      block us, order messages can stop too.
                    </p>
                  )}
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Input
                    type="file"
                    aria-label="Excel or CSV file"
                    accept=".xlsx,.xlsm,.csv,.txt"
                    onChange={(e) => pickFile(e.target.files?.[0])}
                  />
                  <p className="text-xs text-gray-500">
                    {file
                      ? `${file.name}: ${count(file.numbers.length)} numbers found.`
                      : "Excel (.xlsx) or CSV with a “Mobile” column. Only the first sheet is read."}
                  </p>
                </div>
              )}
              {countError && <p className="text-sm text-red-700">{countError}</p>}
              {chosen && !counts && !countError && (
                <p className="flex items-center gap-2 text-sm text-gray-500">
                  <Loader2 className="h-4 w-4 animate-spin" /> Counting
                </p>
              )}
              {counts && (
                <div className="rounded-lg border bg-gray-50 p-3 text-sm">
                  <p className="font-semibold text-gray-900">
                    {people(counts.ready)} will get this message
                  </p>
                  <p className="text-gray-600">
                    Left out: {count(counts.alreadySent)} already got this template, {count(counts.optedOut)} asked to
                    stop offers, {count(counts.duplicates)} repeated, {count(counts.invalid)} not a valid Indian mobile.
                  </p>
                </div>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="sending-limit">Most messages per day</Label>
              <Input
                id="sending-limit"
                type="number"
                min={1}
                className="max-w-[160px]"
                value={dailyLimit}
                onChange={(e) => setDailyLimit(e.target.value)}
              />
              <p className="text-xs text-gray-500">
                All sendings together stay under {count(offerCap)} in 24 hours, so order messages still go out.
              </p>
            </div>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" className="bg-green-600 hover:bg-green-700" disabled={!counts?.ready || !limitOk}>
                Continue
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  )
}
