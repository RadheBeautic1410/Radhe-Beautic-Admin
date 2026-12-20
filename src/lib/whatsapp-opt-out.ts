import { db } from "@/src/lib/db";
import { normalizeIndianMobile } from "@/src/lib/whatsapp-campaigns";

/** Keeps a number out of every future offer. Order updates are not affected. */
export const addOptOut = async (rawPhone: string, source: "reply" | "meta" | "staff"): Promise<string | null> => {
  const phone = normalizeIndianMobile(rawPhone);
  if (!phone) return null;
  await db.whatsAppOptOut.upsert({ where: { phone }, create: { phone, source }, update: {} });
  return phone;
};
