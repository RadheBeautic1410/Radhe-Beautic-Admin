"use client"

import { useCallback, useEffect, useState } from "react"
import { Loader2, RefreshCw } from "lucide-react"
import { Button } from "@/src/components/ui/button"
import ProgressBar from "@/src/components/ui/progress"
import { formatISTDate, istDayStart } from "@/src/lib/ist"
import { offersPer24Hours, peoplePer24Hours, withGst } from "@/src/lib/whatsapp-campaigns"
import { SpendRow, Usage } from "@/src/lib/whatsapp-usage"
import { api } from "./api"

const count = (n: number) => n.toLocaleString("en-IN")
const rupees = (n: number) =>
  `₹${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
const costOf = (row: SpendRow) => row.offers.cost + row.orders.cost

const Limit = ({ label, used, limit }: { label: string; used: number; limit: number | null }) => (
  <div className="space-y-1.5">
    <p className="flex justify-between gap-2 text-sm">
      <span className="text-gray-600">{label}</span>
      <b className="text-gray-900">{limit === null ? count(used) : `${count(used)} of ${count(limit)}`}</b>
    </p>
    {limit !== null && <ProgressBar progress={Math.min(100, (used / limit) * 100)} className="bg-green-600" />}
  </div>
)

/** Money spent on WhatsApp (Meta's figures) and how much of the 24-hour limits is used. */
export function UsagePanel() {
  const [usage, setUsage] = useState<Usage | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [showDays, setShowDays] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setUsage(await api<Usage>("/api/whatsapp/usage"))
      setError(null)
    } catch (e: any) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }, [])
  useEffect(() => {
    load()
  }, [load])

  const periods: [string, SpendRow][] = usage
    ? [
        ["Today", usage.today],
        ["This month", usage.thisMonth],
        ["Last month", usage.lastMonth],
      ]
    : []

  return (
    <section className="rounded-xl border bg-white p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-bold text-gray-900">Spending and limits</h2>
        <Button size="sm" variant="outline" disabled={loading} onClick={load}>
          <RefreshCw className={`mr-2 h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Refresh
        </Button>
      </div>
      {error && <p className="text-sm text-red-700">{error}</p>}
      {!usage && loading && <Loader2 className="h-5 w-5 animate-spin text-gray-500" />}
      {usage && (
        <>
          <dl className="grid gap-4 sm:grid-cols-3">
            {periods.map(([label, row]) => (
              <div key={label}>
                <dt className="text-sm text-gray-600">{label}</dt>
                <dd>
                  <p className="text-xl font-bold text-gray-900">{rupees(costOf(row))}</p>
                  <p className="text-xs text-gray-500">{rupees(withGst(costOf(row)))} with GST</p>
                  <p className="mt-1 text-sm text-gray-700">
                    Offers: {rupees(row.offers.cost)} ({count(row.offers.messages)})
                  </p>
                  <p className="text-sm text-gray-700">
                    Order updates: {rupees(row.orders.cost)} ({count(row.orders.messages)})
                  </p>
                </dd>
              </div>
            ))}
          </dl>
          <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
            <Limit
              label="Offers sent in the last 24 hours"
              used={usage.last24Hours.offers}
              limit={offersPer24Hours(usage.messagingLimit)}
            />
            <Limit
              label="All people messaged in the last 24 hours (Meta's limit)"
              used={usage.last24Hours.people}
              limit={peoplePer24Hours(usage.messagingLimit)}
            />
          </div>
          <p className="text-xs text-gray-500">
            The money is what Meta reports for delivered messages. It can be a few hours late.
          </p>
          {usage.days.length > 0 && (
            <Button size="sm" variant="outline" aria-expanded={showDays} onClick={() => setShowDays(!showDays)}>
              {showDays ? "Hide days" : "Show each day"}
            </Button>
          )}
          {showDays && (
            <div className="max-h-80 overflow-auto">
              <table className="w-full text-sm">
                <thead className="sticky top-0 bg-white">
                  <tr className="border-b text-gray-500">
                    <th className="py-2 pr-3 text-left font-medium">Date</th>
                    <th className="py-2 pr-3 text-right font-medium">Offers</th>
                    <th className="py-2 pr-3 text-right font-medium">Order updates</th>
                    <th className="py-2 pr-3 text-right font-medium">Cost before GST</th>
                  </tr>
                </thead>
                <tbody className="divide-y tabular-nums">
                  {usage.days.map((d) => (
                    <tr key={d.day}>
                      <td className="py-2 pr-3">{formatISTDate(istDayStart(d.day))}</td>
                      <td className="py-2 pr-3 text-right">{count(d.offers.messages)}</td>
                      <td className="py-2 pr-3 text-right">{count(d.orders.messages)}</td>
                      <td className="py-2 pr-3 text-right font-medium">{rupees(costOf(d))}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}
