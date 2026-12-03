import { LOCATION_LABELS, StockLocation } from "@/src/lib/godown"

/** A design as returned by getReturnKurti. */
export type ReturnKurti = {
  id: string
  code: string
  party: string
  category: string
  price: number
  sellingPrice: string
  image: string | null
  sizes: { size: string; total: number; reserved: number; counts: Record<StockLocation, number> }[]
}

/** One line of the return being scanned. */
export type DraftLine = {
  code: string
  size: string
  quantity: number
  location: StockLocation
  price: number
  party: string
  image: string | null
}

export type StockReturnItem = {
  kurtiId: string | null
  code: string
  size: string
  quantity: number
  location: string
  price: number
  party: string | null
  image: string | null
}

export type StockReturn = {
  id: string
  returnNo: number
  partyId: string | null
  partyName: string
  reason: string | null
  note: string | null
  items: StockReturnItem[]
  totalPieces: number
  totalAmount: number
  status: string
  createdByName: string | null
  createdAt: Date | string
  cancelledAt: Date | string | null
  cancelledByName: string | null
}

export const RETURN_REASONS = [
  "Damaged / defective",
  "Wrong design / colour",
  "Size issue",
  "Slow moving / unsold",
  "Other",
]

export const lineKey = (l: { code: string; size: string; location: string }) => `${l.code}|${l.size}|${l.location}`

export const locationLabel = (loc: string) => (LOCATION_LABELS as Record<string, string>)[loc] || loc
