"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { toast } from "sonner"
import { Button } from "@/src/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/src/components/ui/dialog"
import { Input } from "@/src/components/ui/input"
import { Label } from "@/src/components/ui/label"
import { Textarea } from "@/src/components/ui/textarea"
import {
  BODY_MAX,
  BUTTON_TEXT_MAX,
  FOOTER_MAX,
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  STOP_BUTTON_TEXT,
  TEMPLATE_LANGUAGES,
  TemplateDraft,
  buildTemplateComponents,
  templateNameFrom,
  validateTemplateDraft,
} from "@/src/lib/whatsapp-templates"
import { MessagePreview } from "./message-preview"

export const EMPTY_DRAFT: TemplateDraft = {
  title: "",
  language: "en",
  body: "",
  footer: "",
  linkText: "Visit website",
  linkUrl: "https://radhebeautic.com/",
  stopButton: true,
}

/** `initial` null = closed. */
export function TemplateForm({
  initial,
  onClose,
  onCreated,
}: {
  initial: TemplateDraft | null
  onClose: () => void
  onCreated: () => void
}) {
  const [draft, setDraft] = useState<TemplateDraft>(EMPTY_DRAFT)
  const [image, setImage] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (initial) {
      setDraft(initial)
      setImage(null)
    }
  }, [initial])

  useEffect(() => {
    if (!image) {
      setImageUrl(null)
      return
    }
    const url = URL.createObjectURL(image)
    setImageUrl(url)
    return () => URL.revokeObjectURL(url)
  }, [image])

  const update = (patch: Partial<TemplateDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const name = templateNameFrom(draft.title)
  const buttons = buildTemplateComponents(draft).find((c) => c.type === "BUTTONS")?.buttons ?? []

  const pickImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null
    if (file && !IMAGE_TYPES.includes(file.type)) {
      toast.error("The image must be a JPG or PNG.")
      e.target.value = ""
      return
    }
    if (file && file.size > IMAGE_MAX_BYTES) {
      toast.error("The image must be under 4 MB.")
      e.target.value = ""
      return
    }
    setImage(file)
  }

  const submit = async () => {
    const problem = validateTemplateDraft(draft)
    if (problem) {
      toast.error(problem)
      return
    }
    setSaving(true)
    try {
      const form = new FormData()
      Object.entries(draft).forEach(([key, value]) => form.append(key, String(value)))
      if (image) form.append("image", image)
      const res = await fetch("/api/whatsapp/templates", { method: "POST", body: form })
      const json = await res.json().catch(() => null)
      if (!res.ok) {
        toast.error(json?.error || "Could not submit the template.")
        return
      }
      toast.success(`${json.name} sent to Meta for approval.`)
      onCreated()
      onClose()
    } catch (e) {
      console.error(e)
      toast.error("Connection problem. Refresh the list to check whether the template was created.")
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={!!initial} onOpenChange={(open) => !open && !saving && onClose()}>
      <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>New message template</DialogTitle>
          <DialogDescription>
            Meta checks every template before it can be sent. Submit it a few days before the festival.
          </DialogDescription>
        </DialogHeader>
        <div className="grid gap-6 md:grid-cols-[1fr_300px]">
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault()
              submit()
            }}
          >
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-title">Template name</Label>
                <Input
                  id="tpl-title"
                  value={draft.title}
                  placeholder="e.g. Navratri 2026 offer"
                  onChange={(e) => update({ title: e.target.value })}
                />
                {name && <p className="text-xs text-gray-500">Saved as {name}. Customers do not see it.</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-language">Message language</Label>
                <select
                  id="tpl-language"
                  value={draft.language}
                  onChange={(e) => update({ language: e.target.value })}
                  className="flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                >
                  {TEMPLATE_LANGUAGES.map((l) => (
                    <option key={l.code} value={l.code}>
                      {l.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-image">Image (optional, JPG or PNG under 4 MB)</Label>
              {/* A new key per opening clears the last chosen file */}
              <Input
                key={String(!!initial)}
                id="tpl-image"
                type="file"
                accept={IMAGE_TYPES.join(",")}
                onChange={pickImage}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-body">Message</Label>
              <Textarea
                id="tpl-body"
                rows={8}
                maxLength={BODY_MAX}
                value={draft.body}
                placeholder="Namaste 🙏 ..."
                onChange={(e) => update({ body: e.target.value })}
              />
              <p className="text-xs text-gray-500">
                {draft.body.length}/{BODY_MAX} · Use *text* for bold and _text_ for italic.
              </p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="tpl-footer">Small text at the bottom (optional)</Label>
              <Input
                id="tpl-footer"
                maxLength={FOOTER_MAX}
                value={draft.footer}
                onChange={(e) => update({ footer: e.target.value })}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="tpl-link-text">Link button text (optional)</Label>
                <Input
                  id="tpl-link-text"
                  maxLength={BUTTON_TEXT_MAX}
                  value={draft.linkText}
                  onChange={(e) => update({ linkText: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="tpl-link-url">Link</Label>
                <Input
                  id="tpl-link-url"
                  value={draft.linkUrl}
                  placeholder="https://"
                  onChange={(e) => update({ linkUrl: e.target.value })}
                />
              </div>
            </div>

            <label className="flex items-start gap-2 text-sm text-gray-700 cursor-pointer">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 accent-green-600"
                checked={draft.stopButton}
                onChange={(e) => update({ stopButton: e.target.checked })}
              />
              <span>
                Add a &quot;{STOP_BUTTON_TEXT}&quot; button (recommended: people who can opt out are less likely to
                block or report the number)
              </span>
            </label>

            <div className="flex justify-end gap-2">
              <Button type="button" variant="outline" disabled={saving} onClick={onClose}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving} className="bg-green-600 hover:bg-green-700">
                {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                Submit for approval
              </Button>
            </div>
          </form>
          <div className="space-y-2">
            <p className="text-sm font-medium text-gray-700">Preview</p>
            <MessagePreview image={imageUrl} body={draft.body} footer={draft.footer} buttons={buttons} />
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
