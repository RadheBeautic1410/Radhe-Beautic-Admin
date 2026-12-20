/**
 * Bulk WhatsApp sending: the rules, with no database or Meta calls, so the page
 * and the server share them. Sending itself is in src/lib/whatsapp-campaign-runner.ts.
 */
import { STOP_BUTTON_TEXT } from "@/src/lib/whatsapp-templates";
import { istHour } from "@/src/lib/ist";

export type CampaignStatus = "PREPARING" | "RUNNING" | "PAUSED" | "STOPPED" | "COMPLETED";
export type RecipientStatus = "PENDING" | "SENDING" | "SENT" | "FAILED" | "SKIPPED" | "UNKNOWN";

/** Who to send to: Phone Contacts groups, or numbers read from a file in the browser. */
export type AudienceInput =
  | { type: "groups"; groups: string[] }
  | { type: "file"; fileName: string; numbers: string[] };

export type AudienceCounts = {
  /** People who will get the message */
  ready: number;
  duplicates: number;
  invalid: number;
  optedOut: number;
  /** Already sent (or queued) this same template */
  alreadySent: number;
};

export type CampaignSummary = {
  id: string;
  templateName: string;
  language: string;
  audience: string;
  status: CampaignStatus;
  dailyLimit: number;
  total: number;
  lastError: string | null;
  createdByName: string | null;
  createdAt: string;
  sentToday: number;
  recipients: Record<RecipientStatus, number>;
  /** Delivery updates from Meta's webhook; `failed` came after Meta accepted the message */
  delivery: { delivered: number; read: number; failed: number };
};

export const SEND_FROM_HOUR = 9;
export const SEND_UNTIL_HOUR = 20;
export const MAX_FILE_NUMBERS = 20_000;
export const DEFAULT_DAILY_LIMIT = 500;
/** Share of Meta's 24-hour limit offers may use; the rest is kept for order messages. */
const OFFER_SHARE = 0.75;
/** Meta's India marketing price per delivered message, before GST. Only an estimate. */
export const PRICE_PER_MESSAGE = 0.8631;

const GST = 0.18;
export const withGst = (amount: number) => amount * (1 + GST);
export const estimateCost = (people: number) => Math.round(withGst(people * PRICE_PER_MESSAGE));

/** Offers go out only from 9 am to 8 pm, India time. */
export const isSendingHour = (now: Date = new Date()) => {
  const hour = istHour(now);
  return hour >= SEND_FROM_HOUR && hour < SEND_UNTIL_HOUR;
};

/** "+91XXXXXXXXXX", or null when the value is not one Indian mobile number. */
export const normalizeIndianMobile = (raw: unknown): string | null => {
  let d = String(raw ?? "").replace(/\D/g, "").replace(/^00/, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
};

const PHONE_HEADER = /phone|mobile|whats\s*app|contact\s*(no|num)|^(number|numbers|contact)$/i;
const digitCount = (s: string) => s.replace(/\D/g, "").length;

/**
 * The numbers in an Excel / CSV sheet. With a phone-like heading only those
 * columns are read; without one, every cell that looks like a phone number.
 * Values that are not valid numbers are returned too, so they can be counted.
 */
export const numbersFromTable = (table: string[][]): string[] => {
  const isHeader = (cell: string) => PHONE_HEADER.test((cell ?? "").trim()) && digitCount(cell ?? "") < 6;
  const headerAt = table.slice(0, 5).findIndex((row) => row.some(isHeader));
  const columns = headerAt >= 0 ? table[headerAt].map((c, i) => (isHeader(c) ? i : -1)).filter((i) => i >= 0) : null;
  return table.slice(headerAt + 1).flatMap((row) =>
    (columns ? columns.map((i) => row[i] ?? "") : row)
      .flatMap((cell) => String(cell ?? "").split(/:::|[,;/\n]/))
      .map((cell) => cell.trim())
      .filter((cell) => (columns ? cell !== "" : digitCount(cell) >= 10 || /\de\+\d/i.test(cell)))
  );
};

/** Valid unique numbers, with counts of what was left out. */
export const cleanNumbers = (raw: string[]) => {
  const phones = new Set<string>();
  let invalid = 0;
  let duplicates = 0;
  for (const value of raw) {
    const phone = /\de\+\d/i.test(value) ? null : normalizeIndianMobile(value);
    if (!phone) invalid++;
    else if (phones.has(phone)) duplicates++;
    else phones.add(phone);
  }
  return { phones: Array.from(phones), invalid, duplicates };
};

/** People we may message in 24 hours, from Meta's "TIER_2K"; null when unlimited or not given. */
export const peoplePer24Hours = (messagingLimit: string | null): number | null => {
  const m = /^TIER_(\d+)(K?)$/.exec(messagingLimit ?? "");
  return m ? Number(m[1]) * (m[2] ? 1000 : 1) : null;
};

/** How many offers may go out in 24 hours under Meta's limit (low when Meta did not say). */
export const offersPer24Hours = (messagingLimit: string | null): number =>
  messagingLimit === "TIER_UNLIMITED"
    ? 100_000
    : Math.floor((peoplePer24Hours(messagingLimit) ?? 250) * OFFER_SHARE);

// Temporary limits at Meta: the message was not sent and can be tried again later.
const RETRY_LATER = new Set([4, 80007, 130429, 131016, 131056, 133004, 133016]);
// Problems with our account or the template: every other message would fail too.
const STOP_ALL = new Set([
  10, 100, 190, 368, 131005, 131008, 131009, 131031, 131037, 131042, 131045, 131048, 131053, 132000, 132001, 132005,
  132007, 132012, 132015, 132016, 133010,
]);
/** The person turned off marketing messages from us. */
export const OPTED_OUT_CODE = 131050;

export type SendOutcome = "sent" | "unknown" | "optedOut" | "retry" | "stopAll" | "failed";

/** What to do after one send. Anything unclear is never sent again. */
export const sendOutcome = (r: {
  success: boolean;
  errorCode?: number;
  unclear?: boolean;
  skipped?: boolean;
}): SendOutcome => {
  if (r.success) return "sent";
  if (r.unclear) return "unknown";
  if (r.skipped) return "stopAll";
  if (r.errorCode === OPTED_OUT_CODE) return "optedOut";
  if (r.errorCode !== undefined && RETRY_LATER.has(r.errorCode)) return "retry";
  if (r.errorCode !== undefined && (STOP_ALL.has(r.errorCode) || (r.errorCode >= 200 && r.errorCode < 300))) {
    return "stopAll";
  }
  return "failed";
};

const STOP_WORDS = new Set([STOP_BUTTON_TEXT.toLowerCase(), "stop", "unsubscribe"]);

/** True when a reply means "do not send me offers". */
export const isStopRequest = (text: string) =>
  STOP_WORDS.has(String(text ?? "").trim().toLowerCase().replace(/[.!]+$/, ""));
