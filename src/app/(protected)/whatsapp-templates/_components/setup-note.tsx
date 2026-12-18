import { AlertTriangle, CheckCircle2, HelpCircle } from "lucide-react"
import { AccountHealth } from "@/src/lib/whatsapp-templates"

const State = ({ done }: { done: boolean | null }) =>
  done === null ? (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-gray-500">
      <HelpCircle className="h-4 w-4" /> Not known
    </span>
  ) : done ? (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-green-700">
      <CheckCircle2 className="h-4 w-4" /> Done
    </span>
  ) : (
    <span className="inline-flex shrink-0 items-center gap-1 text-xs font-bold text-red-600">
      <AlertTriangle className="h-4 w-4" /> To fix
    </span>
  )

/** What still has to be fixed in Meta before offers go to many people (live status). */
export function SetupNote({ health }: { health: AccountHealth | null }) {
  const allDone = !!health?.nameApproved && !!health?.webhookSubscribed
  return (
    <div
      className={`rounded-xl border p-4 space-y-3 ${
        allDone ? "border-green-200 bg-green-50" : "border-amber-300 bg-amber-50"
      }`}
    >
      <div>
        <h2 className="font-bold text-gray-900">
          {allDone ? "Meta setup is complete" : "Fix in Meta before sending to many people"}
        </h2>
        <p className="text-sm text-gray-600">
          You can create templates and send tests now. This status comes from Meta and updates when you refresh.
        </p>
      </div>
      <ul className="space-y-3 text-sm text-gray-700">
        <li className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold text-gray-900">
              1. Get the display name approved
              {health?.nameStatus ? ` (now: ${health.nameStatus.toLowerCase().replace(/_/g, " ")})` : ""}
            </p>
            <p>
              Until then Meta limits how many people you can message each day.{" "}
              {health?.newName && health.newNameStatus ? (
                <>
                  New name &quot;{health.newName}&quot; was sent to Meta. Review status:{" "}
                  <b>{health.newNameStatus.toLowerCase().replace(/_/g, " ")}</b>.
                  {health.newNameStatus === "PENDING_REVIEW" && " Do not submit another name while it is in review."}
                  {health.newNameStatus === "APPROVED" &&
                    " The number must be registered again within 14 days for the new name to apply."}
                </>
              ) : (
                <>
                  Go to WhatsApp Manager → Phone numbers → {health?.phone ?? "our number"} → Display name, and submit a
                  name for review.
                </>
              )}
            </p>
          </div>
          <State done={health?.nameApproved ?? null} />
        </li>
        <li className="flex items-start justify-between gap-4">
          <div>
            <p className="font-semibold text-gray-900">2. Turn on the &quot;messages&quot; webhook</p>
            <p>
              Without it you get no delivered / read status, and &quot;Stop offers&quot; replies do not reach us. Go to
              developers.facebook.com → our app → WhatsApp → Configuration → Webhook fields, and subscribe to{" "}
              <b>messages</b>.
            </p>
          </div>
          <State done={health?.webhookSubscribed ?? null} />
        </li>
      </ul>
      <p className="text-xs text-gray-600 border-t border-black/10 pt-2">
        Order updates go out from this same number{health?.quality ? ` (quality: ${health.quality.toLowerCase()})` : ""}.
        If many people block or report offers, order messages can stop too. Use a separate number for big campaigns if
        you can, and put contacts into groups in Phone Contacts first.
      </p>
    </div>
  )
}
