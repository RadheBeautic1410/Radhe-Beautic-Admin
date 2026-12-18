import { Fragment, ReactNode } from "react"
import { ExternalLink, Reply } from "lucide-react"
import { MetaButton } from "@/src/lib/whatsapp-templates"

/** Shows WhatsApp's *bold*, _italic_ and ~strike~ the way the customer sees them. */
const formatText = (text: string): ReactNode[] =>
  text.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g).map((part, i) => {
    const inner = part.slice(1, -1)
    if (/^\*[^*\n]+\*$/.test(part)) return <strong key={i}>{inner}</strong>
    if (/^_[^_\n]+_$/.test(part)) return <em key={i}>{inner}</em>
    if (/^~[^~\n]+~$/.test(part)) return <s key={i}>{inner}</s>
    return <Fragment key={i}>{part}</Fragment>
  })

export function MessagePreview({
  image,
  body,
  footer,
  buttons,
}: {
  image?: string | null
  body: string
  footer?: string
  buttons: MetaButton[]
}) {
  return (
    <div className="rounded-xl bg-[#e5ddd5] p-4">
      <div className="max-w-[320px] rounded-lg bg-white shadow-sm overflow-hidden text-left">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {image && <img src={image} alt="" className="w-full max-h-64 object-cover" />}
        <div className="p-3 space-y-1">
          <p className="text-sm text-gray-900 whitespace-pre-wrap break-words">
            {body ? formatText(body) : <span className="text-gray-400">Your message appears here</span>}
          </p>
          {footer && <p className="text-xs text-gray-500">{footer}</p>}
        </div>
        {buttons.map((b, i) => (
          <div
            key={i}
            className="flex items-center justify-center gap-2 border-t py-2 text-sm font-medium text-sky-600"
          >
            {b.type === "URL" ? <ExternalLink className="h-4 w-4" /> : <Reply className="h-4 w-4" />}
            {b.text}
          </div>
        ))}
      </div>
    </div>
  )
}
