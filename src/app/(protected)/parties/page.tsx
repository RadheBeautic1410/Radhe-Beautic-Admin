"use client"

import { useEffect, useMemo, useState } from "react"
import { toast } from "sonner"
import { getPartiesForManage, setPartyCode } from "@/src/actions/party"
import { useCan } from "@/src/components/auth/permissions-provider"
import { Button } from "@/src/components/ui/button"
import { Input } from "@/src/components/ui/input"
import { RefreshCw, Search } from "lucide-react"
import { buildLabelTag, isValidSupplierCode } from "@/src/lib/labelTag"

type PartyRow = Awaited<ReturnType<typeof getPartiesForManage>>[number]

export default function PartiesPage() {
  const canEdit = useCan("parties.edit")
  const [parties, setParties] = useState<PartyRow[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [onlyMissing, setOnlyMissing] = useState(false)
  // Codes being typed, by party id; a row is "dirty" while its draft differs from the saved code
  const [drafts, setDrafts] = useState<Record<string, string>>({})
  const [savingId, setSavingId] = useState<string | null>(null)

  const loadData = async () => {
    setLoading(true)
    try {
      setParties(await getPartiesForManage())
      setDrafts({})
    } catch (e) {
      console.error(e)
      toast.error("Could not load suppliers.")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const missingCount = parties.filter((p) => !p.code).length

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return parties.filter(
      (p) =>
        (!onlyMissing || !p.code) &&
        (!q || p.name.toLowerCase().includes(q) || (p.code ?? "").includes(q))
    )
  }, [parties, search, onlyMissing])

  const draftOf = (p: PartyRow) => drafts[p.id] ?? p.code ?? ""

  const handleSave = async (p: PartyRow) => {
    const code = draftOf(p).trim()
    if (code && !isValidSupplierCode(code)) {
      toast.error("The code must be exactly 4 digits.")
      return
    }
    setSavingId(p.id)
    try {
      const res = await setPartyCode(p.id, code)
      if (!res.success) {
        toast.error(res.error)
        return
      }
      setParties((list) => list.map((row) => (row.id === p.id ? { ...row, code: code || null } : row)))
      setDrafts(({ [p.id]: _, ...rest }) => rest)
      toast.success(code ? `${p.name}: code ${code} saved.` : `${p.name}: code removed.`)
    } catch (err) {
      console.error(err)
      toast.error("Could not save. Please try again.")
    } finally {
      setSavingId(null)
    }
  }

  return (
    <div className="min-h-screen w-full bg-gray-50 p-4 pt-16 md:p-6 lg:pt-6 space-y-6 text-left">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b pb-5">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-gray-900">Suppliers</h1>
          <p className="text-sm text-gray-500 mt-1">
            Give each supplier a 4-digit code. It is printed at the top of barcode labels, followed by the
            purchase price ÷ 10.
          </p>
        </div>
        <Button variant="outline" onClick={loadData} disabled={loading} className="flex items-center gap-2">
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          Reload
        </Button>
      </div>

      <div className="bg-blue-50 border border-blue-200 p-4 rounded-xl text-xs text-blue-700 leading-relaxed font-semibold">
        <p className="font-bold mb-1">Example: supplier code 1245</p>
        <ul className="list-disc pl-4 space-y-1">
          <li>Price ₹700 prints <strong>124570</strong>, ₹695 prints <strong>124569</strong></li>
          <li>Price ₹1250 prints <strong>1245125</strong>, ₹85 prints <strong>124508</strong></li>
          <li>Designs from a supplier without a code, or without a purchase price, print the label as before.</li>
        </ul>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search supplier or code"
            value={search}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => setSearch(e.target.value)}
            className="pl-9 text-sm bg-white"
          />
        </div>
        <label className="flex items-center gap-2 text-sm text-gray-700 font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={onlyMissing}
            onChange={(e) => setOnlyMissing(e.target.checked)}
            className="h-4 w-4 accent-pink-600"
          />
          Only without a code ({missingCount})
        </label>
      </div>

      {loading ? (
        <div className="text-center py-20">
          <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-pink-600 mx-auto" />
          <p className="text-sm text-gray-400 mt-3 font-semibold">Loading suppliers...</p>
        </div>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-gray-50 text-gray-600 text-xs uppercase">
              <tr>
                <th className="text-left px-4 py-3 font-bold">Supplier</th>
                <th className="text-right px-4 py-3 font-bold">Designs</th>
                <th className="text-left px-4 py-3 font-bold">Code</th>
                <th className="text-left px-4 py-3 font-bold">₹700 prints</th>
              </tr>
            </thead>
            <tbody>
              {visible.length === 0 && (
                <tr>
                  <td colSpan={4} className="text-center text-gray-400 py-10">
                    No suppliers found.
                  </td>
                </tr>
              )}
              {visible.map((p) => {
                const draft = draftOf(p)
                const dirty = draft.trim() !== (p.code ?? "")
                const saving = savingId === p.id
                return (
                  <tr key={p.id} className="border-t border-gray-100">
                    <td className="px-4 py-2 font-semibold text-gray-800">{p.name}</td>
                    <td className="px-4 py-2 text-right text-gray-600">{p.designCount}</td>
                    <td className="px-4 py-2">
                      {canEdit ? (
                        <form
                          className="flex items-center gap-2"
                          onSubmit={(e) => {
                            e.preventDefault()
                            handleSave(p)
                          }}
                        >
                          <Input
                            value={draft}
                            inputMode="numeric"
                            maxLength={4}
                            placeholder="----"
                            aria-label={`Code for ${p.name}`}
                            onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                              setDrafts((d) => ({ ...d, [p.id]: e.target.value.replace(/\D/g, "") }))
                            }
                            className="w-24 font-mono text-sm"
                          />
                          <Button
                            type="submit"
                            size="sm"
                            disabled={!dirty || saving}
                            className="h-8 bg-pink-600 hover:bg-pink-700 text-white font-bold"
                          >
                            {saving ? "Saving..." : "Save"}
                          </Button>
                        </form>
                      ) : (
                        <span className="font-mono">{p.code ?? "—"}</span>
                      )}
                    </td>
                    <td className="px-4 py-2 font-mono text-gray-600">{buildLabelTag(p.code, 700) ?? "—"}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
