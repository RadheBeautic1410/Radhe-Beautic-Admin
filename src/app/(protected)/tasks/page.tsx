"use client"

import { useCallback, useEffect, useState } from "react"
import Link from "next/link"
import { toast } from "sonner"
import { Ban, CheckCircle2, ChevronDown, ChevronUp, Loader2, Play, RefreshCw, RotateCcw, Undo2 } from "lucide-react"
import { getTasks, updateTaskStatus } from "@/src/actions/task"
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
import { Textarea } from "@/src/components/ui/textarea"
import { useCan } from "@/src/components/auth/permissions-provider"
import { formatIST, formatISTDate, istDay, istToday } from "@/src/lib/ist"
import {
  TASK_STATUSES,
  TASK_STATUS_LABELS,
  TASK_TYPE_EMOJI,
  TASK_TYPE_LABELS,
  TaskType,
  TaskRecord,
  TaskStatus,
  describeTask,
} from "@/src/lib/tasks"

const STATUS_STYLE: Record<TaskStatus, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  IN_PROGRESS: "bg-blue-100 text-blue-800",
  DONE: "bg-green-100 text-green-800",
  CANCELLED: "bg-gray-200 text-gray-600",
}

/** A status change that asks for a note first (finishing or cancelling). */
type PendingChange = { task: TaskRecord; status: TaskStatus }

const catalogueLink = (category: string) => `/catalogue/${category.toLowerCase()}/page/1`
const kurtiLink = (category: string, code: string) => `/catalogue/${category.toLowerCase()}/${code.toLowerCase()}`

export default function TasksPage() {
  const canUpdate = useCan("tasks.updateStatus")
  const canCancel = useCan("tasks.cancel")

  const [status, setStatus] = useState<TaskStatus>("PENDING")
  const [type, setType] = useState<TaskType | "">("")
  const [typeCounts, setTypeCounts] = useState<Partial<Record<TaskType, number>>>({})
  const [images, setImages] = useState<Record<string, string>>({})
  const [search, setSearch] = useState("")
  const [appliedSearch, setAppliedSearch] = useState("")
  const [tasks, setTasks] = useState<TaskRecord[]>([])
  const [counts, setCounts] = useState<Record<TaskStatus, number>>({
    PENDING: 0,
    IN_PROGRESS: 0,
    DONE: 0,
    CANCELLED: 0,
  })
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [expanded, setExpanded] = useState<string | null>(null)
  const [change, setChange] = useState<PendingChange | null>(null)
  const [note, setNote] = useState("")

  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await getTasks({ status, type: type || undefined, search: appliedSearch || undefined })
      if ("error" in res) toast.error(res.error)
      else {
        setTasks(res.tasks as unknown as TaskRecord[])
        setCounts(res.counts)
        setTypeCounts(res.typeCounts)
        setImages(res.images)
      }
    } catch (e) {
      console.error(e)
      toast.error("Failed to load tasks.")
    } finally {
      setLoading(false)
    }
  }, [status, type, appliedSearch])

  useEffect(() => {
    loadData()
  }, [loadData])

  const applyChange = async (task: TaskRecord, next: TaskStatus, changeNote?: string) => {
    setBusyId(task.id)
    try {
      const res = await updateTaskStatus(task.id, next, changeNote)
      if ("error" in res) {
        toast.error(res.error)
        return
      }
      toast.success(res.success)
      setChange(null)
      await loadData()
    } catch (e) {
      console.error(e)
      toast.error("Failed to update the task.")
    } finally {
      setBusyId(null)
    }
  }

  const askNote = (task: TaskRecord, next: TaskStatus) => {
    setNote("")
    setChange({ task, status: next })
  }

  const today = istToday()

  return (
    <div className="w-full p-4 md:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-800">✅ Tasks</h1>
          <p className="text-sm text-gray-500">
            Work given from the catalogue. Pick one, do it, then mark it done.
          </p>
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            setAppliedSearch(search.trim())
          }}
        >
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Kurti code, category or #no"
            className="w-56"
          />
          <Button type="submit" variant="outline">
            Search
          </Button>
          <Button type="button" variant="outline" onClick={loadData} title="Refresh" aria-label="Refresh">
            <RefreshCw className="h-4 w-4" />
          </Button>
        </form>
      </div>

      <div className="flex flex-wrap gap-2">
        {TASK_STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-full border px-4 py-1.5 text-sm font-semibold transition-colors ${
              status === s ? "border-gray-900 bg-gray-900 text-white" : "border-gray-200 bg-white hover:bg-gray-50"
            }`}
          >
            {TASK_STATUS_LABELS[s]} <span className="opacity-70">({counts[s]})</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">Type</span>
        <button
          type="button"
          onClick={() => setType("")}
          className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
            type === "" ? "border-blue-600 bg-blue-600 text-white" : "border-gray-200 bg-white hover:bg-gray-50"
          }`}
        >
          All types
        </button>
        {(Object.keys(TASK_TYPE_LABELS) as TaskType[]).map((ty) => (
          <button
            key={ty}
            type="button"
            onClick={() => setType(type === ty ? "" : ty)}
            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
              type === ty ? "border-blue-600 bg-blue-600 text-white" : "border-gray-200 bg-white hover:bg-gray-50"
            }`}
          >
            {TASK_TYPE_EMOJI[ty]} {TASK_TYPE_LABELS[ty]} <span className="opacity-70">({typeCounts[ty] ?? 0})</span>
          </button>
        ))}
      </div>

      {loading ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-gray-400" />
        </div>
      ) : tasks.length === 0 ? (
        <div className="py-16 text-center text-gray-400 font-semibold">
          No {TASK_STATUS_LABELS[status].toLowerCase()} tasks{type ? ` of type "${TASK_TYPE_LABELS[type]}"` : ""}{appliedSearch ? ` for "${appliedSearch}"` : ""}.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 items-start">
          {tasks.map((t) => {
            const dueDay = t.dueDate ? istDay(t.dueDate) : null
            const overdue = !!dueDay && dueDay < today && (t.status === "PENDING" || t.status === "IN_PROGRESS")
            const last = t.history[t.history.length - 1]
            const busy = busyId === t.id
            const open = expanded === t.id
            return (
              <Card key={t.id} className={t.priority === "URGENT" && t.status !== "DONE" ? "border-red-300" : ""}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-gray-400">#{t.taskNo}</span>
                        <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[t.status]}`}>
                          {TASK_STATUS_LABELS[t.status]}
                        </span>
                        {t.priority === "URGENT" && (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-700">
                            🔥 Urgent
                          </span>
                        )}
                        {dueDay && (
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              overdue ? "bg-red-600 text-white" : "bg-gray-100 text-gray-700"
                            }`}
                          >
                            {overdue ? "Overdue: " : "Due "}
                            {formatISTDate(t.dueDate!)}
                          </span>
                        )}
                      </div>
                      <p className="text-base font-bold text-gray-800">
                        <span className="mr-1.5">{TASK_TYPE_EMOJI[t.type]}</span>
                        {describeTask(t)}
                      </p>
                      <p className="text-sm text-gray-600">
                        {t.scope === "CATEGORY" ? "Whole category " : t.kurtiCodes.length === 1 ? "Kurti " : `${t.kurtiCodes.length} kurtis `}
                        {t.category && (
                          <>
                            {t.scope === "KURTI" && "in "}
                            <Link href={catalogueLink(t.category)} className="font-semibold text-blue-600 hover:underline">
                              {t.category}
                            </Link>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {t.status === "PENDING" && canUpdate && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => applyChange(t, "IN_PROGRESS")}>
                          <Play className="mr-1 h-4 w-4" /> Start
                        </Button>
                      )}
                      {t.status === "IN_PROGRESS" && canUpdate && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => applyChange(t, "PENDING")}>
                          <Undo2 className="mr-1 h-4 w-4" /> Put back
                        </Button>
                      )}
                      {(t.status === "PENDING" || t.status === "IN_PROGRESS") && canUpdate && (
                        <Button
                          size="sm"
                          className="bg-green-600 hover:bg-green-700 text-white"
                          disabled={busy}
                          onClick={() => askNote(t, "DONE")}
                        >
                          <CheckCircle2 className="mr-1 h-4 w-4" /> Mark done
                        </Button>
                      )}
                      {(t.status === "PENDING" || t.status === "IN_PROGRESS") && canCancel && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="text-red-600"
                          disabled={busy}
                          onClick={() => askNote(t, "CANCELLED")}
                        >
                          <Ban className="mr-1 h-4 w-4" /> Cancel
                        </Button>
                      )}
                      {(t.status === "DONE" || t.status === "CANCELLED") && canCancel && (
                        <Button size="sm" variant="outline" disabled={busy} onClick={() => applyChange(t, "PENDING", "Reopened")}>
                          <RotateCcw className="mr-1 h-4 w-4" /> Reopen
                        </Button>
                      )}
                    </div>
                  </div>

                  {t.scope === "KURTI" && t.kurtiCodes.length > 0 && (
                    <div className="flex flex-wrap gap-2">
                      {t.kurtiCodes.map((code) => {
                        const img = images[code.toUpperCase()]
                        const tile = (
                          <>
                            {img ? (
                              // eslint-disable-next-line @next/next/no-img-element
                              <img
                                src={img}
                                alt={code}
                                loading="lazy"
                                className="h-16 w-12 rounded object-cover bg-gray-100"
                              />
                            ) : (
                              <div className="flex h-16 w-12 items-center justify-center rounded bg-gray-100 text-[10px] text-gray-400">
                                No photo
                              </div>
                            )}
                            <span className="text-xs font-semibold">{code}</span>
                          </>
                        )
                        return t.category ? (
                          <Link
                            key={code}
                            href={kurtiLink(t.category, code)}
                            className="flex flex-col items-center gap-1 rounded-md border border-gray-200 bg-white p-1 text-blue-700 hover:border-blue-300 hover:bg-blue-50"
                          >
                            {tile}
                          </Link>
                        ) : (
                          <div
                            key={code}
                            className="flex flex-col items-center gap-1 rounded-md border border-gray-200 bg-white p-1 text-gray-700"
                          >
                            {tile}
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {t.details && (
                    <p className="whitespace-pre-wrap rounded-md bg-yellow-50 px-3 py-2 text-sm text-gray-800">{t.details}</p>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                    <span>
                      Given by {t.createdByName || "admin"} · {formatIST(t.createdAt)}
                      {last && last.status !== "PENDING" && (
                        <>
                          {" "}
                          · {TASK_STATUS_LABELS[last.status]} by {last.byName || "unknown"} · {formatIST(last.at)}
                        </>
                      )}
                    </span>
                    <button
                      type="button"
                      onClick={() => setExpanded(open ? null : t.id)}
                      className="inline-flex items-center gap-1 font-semibold text-gray-600 hover:text-gray-900"
                    >
                      History {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
                    </button>
                  </div>

                  {open && (
                    <ol className="space-y-1 border-l-2 border-gray-200 pl-3 text-xs">
                      {t.history.map((h, i) => (
                        <li key={i}>
                          <span className="font-semibold">{TASK_STATUS_LABELS[h.status]}</span> by {h.byName || "unknown"} ·{" "}
                          {formatIST(h.at)}
                          {h.note && <span className="text-gray-600">: {h.note}</span>}
                        </li>
                      ))}
                    </ol>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      <Dialog open={!!change} onOpenChange={(o) => !o && setChange(null)}>
        <DialogContent className="sm:max-w-[440px] bg-white">
          <DialogHeader>
            <DialogTitle>
              {change?.status === "DONE" ? "Mark task done" : "Cancel task"} #{change?.task.taskNo}
            </DialogTitle>
            <DialogDescription>{change && describeTask(change.task)}</DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label htmlFor="task-note">Note (optional)</Label>
            <Textarea
              id="task-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              maxLength={1000}
              placeholder={change?.status === "DONE" ? "e.g. returned in slip #42" : "Why it is cancelled"}
            />
          </div>
          <DialogFooter className="gap-2">
            <Button type="button" variant="outline" onClick={() => setChange(null)}>
              Back
            </Button>
            <Button
              type="button"
              disabled={!change || busyId === change.task.id}
              className={change?.status === "DONE" ? "bg-green-600 hover:bg-green-700 text-white" : ""}
              variant={change?.status === "CANCELLED" ? "destructive" : "default"}
              onClick={() => change && applyChange(change.task, change.status, note)}
            >
              {change?.status === "DONE" ? "Mark done" : "Cancel task"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
