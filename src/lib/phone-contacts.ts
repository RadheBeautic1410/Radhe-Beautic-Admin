// Shared by the Phone Contacts page and its server actions (src/actions/phone-contact.ts).

/** Groups offered by default; any other name typed on the page is kept as its own group. */
export const DEFAULT_CONTACT_GROUPS = [
  "Customer",
  "Reseller",
  "Business",
  "Supplier",
  "Friend",
  "Relative",
  "Staff",
  "Other",
];

/** Filter value for contacts that have no group yet. */
export const NO_GROUP = "__none";

const digitsOf = (raw: string) => String(raw ?? "").replace(/\D/g, "");

/**
 * "+91 93168 05311", "09316805311" and "9316805311" all become "+919316805311".
 * Numbers that are not Indian mobiles keep their digits (with a leading + if they had one).
 */
export const formatPhone = (raw: string): string => {
  const d = digitsOf(raw);
  if (d.length === 10) return `+91${d}`;
  if (d.length === 11 && d.startsWith("0")) return `+91${d.slice(1)}`;
  if (d.length === 12 && d.startsWith("91")) return `+${d}`;
  return String(raw ?? "").trim().startsWith("+") ? `+${d}` : d;
};

/** What makes two numbers the same contact: the last 10 digits. */
export const phoneKey = (raw: string): string => {
  const d = digitsOf(raw);
  return d.length >= 10 ? d.slice(-10) : d;
};

export const isValidPhone = (raw: string) => digitsOf(raw).length >= 6;

/** Splits a cell like "+91 98..., 98..." or Google's "a ::: b" into separate numbers. */
export const splitPhones = (raw: string): string[] =>
  String(raw ?? "")
    .split(/:::|,|;|\//)
    .map((p) => p.trim())
    .filter(isValidPhone);

/** A WhatsApp template sent to a contact. `at` is an ISO time. */
export type ContactOffer = { template: string; status: string; at: string };

/** One line per template for each contact (by phoneKey), newest first. A message that went out beats a failed try. */
export const mergeOffers = (
  rows: { phone: string; template: string; status: string; at: Date }[]
): Record<string, ContactOffer[]> => {
  const byContact: Record<string, ContactOffer[]> = {};
  const failed = (status: string) => Number(status === "failed");
  const sorted = [...rows].sort((a, b) => failed(a.status) - failed(b.status) || b.at.getTime() - a.at.getTime());
  for (const r of sorted) {
    const offers = (byContact[phoneKey(r.phone)] ??= []);
    if (!offers.some((o) => o.template === r.template)) {
      offers.push({ template: r.template, status: r.status, at: r.at.toISOString() });
    }
  }
  for (const offers of Object.values(byContact)) offers.sort((a, b) => b.at.localeCompare(a.at));
  return byContact;
};

const OFFER_STATUS: Record<string, string> = {
  delivered: "Delivered",
  read: "Read",
  failed: "Failed",
  unknown: "Not sure if it arrived",
};
export const offerStatusLabel = (status: string) => OFFER_STATUS[status] ?? "Sent";
