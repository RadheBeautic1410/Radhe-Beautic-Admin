/** Which WhatsApp templates each phone contact was sent (server-only). */
import { db } from "@/src/lib/db";
import { ContactOffer, mergeOffers, phoneKey } from "@/src/lib/phone-contacts";

/** WhatsAppMessage.kind of templates sent from the WhatsApp Sending and WhatsApp Templates pages. */
const OFFER_KINDS = ["campaign", "templateTest"];

/** Templates sent so far, for the filter list. */
export const sentTemplateNames = async (): Promise<string[]> => {
  const rows = await db.whatsAppMessage.groupBy({
    by: ["templateName"],
    where: { kind: { in: OFFER_KINDS }, templateName: { not: null } },
  });
  return rows.map((r) => r.templateName as string).sort();
};

/** phoneKeys of everyone this template went to, leaving out messages that failed. */
export const phoneKeysSentTemplate = async (templateName: string): Promise<string[]> => {
  const [messages, unclear] = await Promise.all([
    db.whatsAppMessage.findMany({
      where: { kind: { in: OFFER_KINDS }, templateName, status: { not: "failed" } },
      select: { phone: true },
    }),
    db.whatsAppCampaignRecipient.findMany({ where: { templateName, status: "UNKNOWN" }, select: { phone: true } }),
  ]);
  return Array.from(new Set([...messages, ...unclear].map((r) => phoneKey(r.phone))));
};

/** Templates per contact, newest first, keyed by phoneKey. */
export const offersByPhoneKey = async (keys: string[]): Promise<Record<string, ContactOffer[]>> => {
  const mobiles = keys.filter((k) => k.length === 10);
  if (!mobiles.length) return {};
  const [messages, notAccepted] = await Promise.all([
    db.whatsAppMessage.findMany({
      where: { phone: { in: mobiles.map((k) => `91${k}`) }, kind: { in: OFFER_KINDS }, templateName: { not: null } },
      select: { phone: true, templateName: true, status: true, createdAt: true },
    }),
    // These never became a WhatsAppMessage: refused by WhatsApp, or no clear answer.
    db.whatsAppCampaignRecipient.findMany({
      where: { phone: { in: mobiles.map((k) => `+91${k}`) }, status: { in: ["FAILED", "UNKNOWN"] } },
      select: { phone: true, templateName: true, status: true, sentAt: true, createdAt: true },
    }),
  ]);
  return mergeOffers([
    ...messages.map((m) => ({ phone: m.phone, template: m.templateName as string, status: m.status, at: m.createdAt })),
    ...notAccepted.map((r) => ({
      phone: r.phone,
      template: r.templateName,
      status: r.status.toLowerCase(),
      at: r.sentAt ?? r.createdAt,
    })),
  ]);
};
