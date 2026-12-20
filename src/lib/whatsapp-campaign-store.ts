/** Creating, listing and controlling bulk sends (server-only). */
import { db } from "@/src/lib/db";
import { istDayStart, istToday } from "@/src/lib/ist";
import { NO_GROUP } from "@/src/lib/phone-contacts";
import { MetaTemplate, testSendProblem } from "@/src/lib/whatsapp-templates";
import {
  AudienceCounts,
  AudienceInput,
  CampaignStatus,
  CampaignSummary,
  MAX_FILE_NUMBERS,
  RecipientStatus,
  cleanNumbers,
} from "@/src/lib/whatsapp-campaigns";

/** A problem whose message can be shown to the user. */
export class CampaignError extends Error {}

const INSERT_BATCH = 1000;

/** Checks what the browser sent; throws CampaignError when it is not usable. */
export const readAudience = (raw: any): AudienceInput => {
  if (raw?.type === "groups" && Array.isArray(raw.groups)) {
    const groups: string[] = Array.from(new Set(raw.groups.filter((g: unknown) => typeof g === "string" && g)));
    if (groups.length) return { type: "groups", groups };
    throw new CampaignError("Select at least one contact group.");
  }
  if (raw?.type === "file" && Array.isArray(raw.numbers)) {
    if (!raw.numbers.length) throw new CampaignError("No mobile numbers found in the file.");
    if (raw.numbers.length > MAX_FILE_NUMBERS) {
      throw new CampaignError(`A file can have at most ${MAX_FILE_NUMBERS.toLocaleString("en-IN")} numbers.`);
    }
    return { type: "file", fileName: String(raw.fileName ?? "").slice(0, 120), numbers: raw.numbers.map(String) };
  }
  throw new CampaignError("Choose who should get the message.");
};

const audienceLabel = (a: AudienceInput) =>
  a.type === "file"
    ? `File: ${a.fileName || "numbers"}`
    : `${a.groups.length > 1 ? "Groups" : "Group"}: ${a.groups.map((g) => (g === NO_GROUP ? "No group" : g)).join(", ")}`;

const audienceNumbers = async (a: AudienceInput): Promise<string[]> => {
  if (a.type === "file") return a.numbers;
  const or: any[] = [{ group: { in: a.groups.filter((g) => g !== NO_GROUP) } }];
  if (a.groups.includes(NO_GROUP)) or.push({ group: null }, { group: { isSet: false } });
  const contacts = await db.phoneContact.findMany({ where: { OR: or }, select: { phone: true } });
  return contacts.map((c) => c.phone);
};

/** Who would get this template, after removing people who must not. */
export const resolveAudience = async (
  audience: AudienceInput,
  templateName: string
): Promise<{ phones: string[]; counts: AudienceCounts }> => {
  const [numbers, optOuts, earlier] = await Promise.all([
    audienceNumbers(audience),
    db.whatsAppOptOut.findMany({ select: { phone: true } }),
    db.whatsAppCampaignRecipient.findMany({
      where: { templateName, status: { in: ["PENDING", "SENDING", "SENT", "UNKNOWN"] } },
      select: { phone: true },
    }),
  ]);
  const { phones: valid, invalid, duplicates } = cleanNumbers(numbers);
  const optedOutSet = new Set(optOuts.map((o) => o.phone));
  const earlierSet = new Set(earlier.map((r) => r.phone));
  let optedOut = 0;
  let alreadySent = 0;
  const phones = valid.filter((phone) => {
    if (optedOutSet.has(phone)) optedOut++;
    else if (earlierSet.has(phone)) alreadySent++;
    else return true;
    return false;
  });
  return { phones, counts: { ready: phones.length, duplicates, invalid, optedOut, alreadySent } };
};

/** Saves the campaign and its numbers. Sending starts with the next run. */
export const createCampaign = async (args: {
  template: MetaTemplate;
  audience: AudienceInput;
  dailyLimit: number;
  createdByName: string | null;
}): Promise<{ id: string; total: number }> => {
  const { template, audience, dailyLimit, createdByName } = args;
  const problem = testSendProblem(template);
  if (problem) throw new CampaignError(problem);
  if (!Number.isInteger(dailyLimit) || dailyLimit < 1) throw new CampaignError("Enter how many to send per day.");

  const { phones } = await resolveAudience(audience, template.name);
  if (!phones.length) throw new CampaignError("Nobody is left to send to. Check the counts and choose again.");

  const campaign = await db.whatsAppCampaign.create({
    data: {
      templateId: template.id,
      templateName: template.name,
      language: template.language,
      audience: audienceLabel(audience),
      status: "PREPARING",
      dailyLimit,
      total: phones.length,
      createdByName,
    },
  });
  try {
    for (let i = 0; i < phones.length; i += INSERT_BATCH) {
      await db.whatsAppCampaignRecipient.createMany({
        data: phones.slice(i, i + INSERT_BATCH).map((phone) => ({
          campaignId: campaign.id,
          templateName: template.name,
          phone,
          status: "PENDING",
        })),
      });
    }
    await db.whatsAppCampaign.update({ where: { id: campaign.id }, data: { status: "RUNNING" } });
  } catch (error) {
    // Nothing has been sent yet, so remove the half-saved campaign.
    await db.whatsAppCampaignRecipient.deleteMany({ where: { campaignId: campaign.id } }).catch(() => {});
    await db.whatsAppCampaign.delete({ where: { id: campaign.id } }).catch(() => {});
    throw error;
  }
  return { id: campaign.id, total: phones.length };
};

const EMPTY_RECIPIENTS: Record<RecipientStatus, number> = {
  PENDING: 0,
  SENDING: 0,
  SENT: 0,
  FAILED: 0,
  SKIPPED: 0,
  UNKNOWN: 0,
};

export const listCampaigns = async (): Promise<CampaignSummary[]> => {
  const campaigns = await db.whatsAppCampaign.findMany({ orderBy: { createdAt: "desc" }, take: 50 });
  const ids = campaigns.map((c) => c.id);
  if (!ids.length) return [];
  const [byStatus, today, delivery] = await Promise.all([
    db.whatsAppCampaignRecipient.groupBy({
      by: ["campaignId", "status"],
      where: { campaignId: { in: ids } },
      _count: { _all: true },
    }),
    db.whatsAppCampaignRecipient.groupBy({
      by: ["campaignId"],
      where: { campaignId: { in: ids }, sentAt: { gte: istDayStart(istToday()) } },
      _count: { _all: true },
    }),
    db.whatsAppMessage.groupBy({
      by: ["orderRef", "status"],
      where: { orderRef: { in: ids } },
      _count: { _all: true },
    }),
  ]);
  return campaigns.map((c) => {
    const recipients = { ...EMPTY_RECIPIENTS };
    for (const r of byStatus) if (r.campaignId === c.id) recipients[r.status as RecipientStatus] = r._count._all;
    const messages = (status: string) =>
      delivery.find((d) => d.orderRef === c.id && d.status === status)?._count._all ?? 0;
    return {
      id: c.id,
      templateName: c.templateName,
      language: c.language,
      audience: c.audience,
      status: c.status as CampaignStatus,
      dailyLimit: c.dailyLimit,
      total: c.total,
      lastError: c.lastError,
      createdByName: c.createdByName,
      createdAt: c.createdAt.toISOString(),
      sentToday: today.find((t) => t.campaignId === c.id)?._count._all ?? 0,
      recipients,
      // A message that was read was delivered too.
      delivery: { delivered: messages("delivered") + messages("read"), read: messages("read"), failed: messages("failed") },
    };
  });
};

/** Why messages did not go out or did not arrive, most common first. */
export const campaignProblems = async (id: string): Promise<{ reason: string; count: number }[]> => {
  const [recipients, messages] = await Promise.all([
    db.whatsAppCampaignRecipient.findMany({
      where: { campaignId: id, status: { in: ["FAILED", "SKIPPED", "UNKNOWN"] } },
      select: { error: true },
    }),
    db.whatsAppMessage.findMany({
      where: { orderRef: id, status: "failed" },
      select: { errorTitle: true, errorDetail: true },
    }),
  ]);
  const counts = new Map<string, number>();
  const add = (reason: string) => counts.set(reason, (counts.get(reason) ?? 0) + 1);
  recipients.forEach((r) => add(r.error || "No reason given"));
  messages.forEach((m) => add(`Not delivered: ${m.errorDetail || m.errorTitle || "no reason given"}`));
  return Array.from(counts, ([reason, count]) => ({ reason, count })).sort((a, b) => b.count - a.count);
};

export type CampaignAction = "pause" | "resume" | "stop";

export const changeCampaign = async (id: string, action: CampaignAction): Promise<void> => {
  const campaign = await db.whatsAppCampaign.findUnique({ where: { id }, select: { status: true } });
  if (!campaign) throw new CampaignError("This sending was not found.");
  const from: Record<CampaignAction, string[]> = {
    pause: ["RUNNING"],
    resume: ["PAUSED"],
    stop: ["PREPARING", "RUNNING", "PAUSED"],
  };
  if (!from[action]?.includes(campaign.status)) {
    throw new CampaignError("This sending has already changed. Refresh the page.");
  }
  const status = { pause: "PAUSED", resume: "RUNNING", stop: "STOPPED" }[action];
  await db.whatsAppCampaign.update({ where: { id }, data: { status, lastError: null } });
  if (action === "stop") {
    // Frees these people for a later sending of the same template.
    await db.whatsAppCampaignRecipient.updateMany({
      where: { campaignId: id, status: "PENDING" },
      data: { status: "SKIPPED", error: "Sending was stopped" },
    });
  }
};
