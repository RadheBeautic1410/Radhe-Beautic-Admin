/**
 * Sends the next part of a bulk WhatsApp campaign (server-only). Called by the open
 * page and by the cron job; a lock in the database lets only one of them send at a time.
 *
 * A number is marked SENDING before its message goes out. If the process dies in
 * between, the number becomes UNKNOWN and is not tried again, so nobody gets the
 * same message twice.
 */
import { db } from "@/src/lib/db";
import { istDayStart, istToday } from "@/src/lib/ist";
import { sendWhatsAppTemplate } from "@/src/lib/whatsapp";
import { SendOutcome, isSendingHour, offersPer24Hours, sendOutcome } from "@/src/lib/whatsapp-campaigns";
import { addOptOut } from "@/src/lib/whatsapp-opt-out";
import { testSendProblem } from "@/src/lib/whatsapp-templates";
import { MetaError, getAccountHealth, getTemplate, headerImageMediaId } from "@/src/lib/whatsapp-templates-api";

/** `more`: call again now. Otherwise there is nothing to send until later, and `note` says why. */
export type RunResult = { more: boolean; note: string | null };

const CHUNK = 10;
/** Hosting stops a request after 60 s; leave room for the last chunk to finish. */
const RUN_MS = 35_000;
const SEND_TIMEOUT_MS = 15_000;
const LOCK_MS = 2 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_FAILURES_IN_ROW = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
/** Meta deletes uploaded media after 30 days. */
const IMAGE_REUSE_MS = 20 * DAY_MS;

/**
 * Takes the campaign's lock if it is running and free. A raw findAndModify because
 * Prisma's updateMany on MongoDB reads first and writes after, so two runs could both win.
 */
const takeLock = async (id: string): Promise<boolean> => {
  const now = Date.now();
  const result: any = await db.$runCommandRaw({
    findAndModify: "WhatsAppCampaign",
    query: {
      _id: { $oid: id },
      status: "RUNNING",
      $or: [{ lockedUntil: null }, { lockedUntil: { $lt: { $date: new Date(now).toISOString() } } }],
    },
    update: { $set: { lockedUntil: { $date: new Date(now + LOCK_MS).toISOString() } } },
  });
  return !!result?.value;
};

const pause = (id: string, reason: string) =>
  db.whatsAppCampaign.updateMany({ where: { id, status: "RUNNING" }, data: { status: "PAUSED", lastError: reason } });

export const runCampaign = async (id: string, runMs = RUN_MS): Promise<RunResult> => {
  if (!isSendingHour()) return { more: false, note: "Messages go out between 9 am and 8 pm." };
  if (!(await takeLock(id))) return { more: false, note: null };
  try {
    return await sendBatches(id, Date.now() + runMs);
  } catch (error) {
    if (!(error instanceof MetaError)) throw error;
    if (error.temporary) return { more: false, note: "Meta did not answer. Sending continues in a few minutes." };
    await pause(id, error.message);
    return { more: false, note: error.message };
  } finally {
    await db.whatsAppCampaign.update({ where: { id }, data: { lockedUntil: null } }).catch(() => {});
  }
};

const sendBatches = async (id: string, deadline: number): Promise<RunResult> => {
  const campaign = await db.whatsAppCampaign.findUniqueOrThrow({ where: { id } });
  const stopWith = async (reason: string): Promise<RunResult> => {
    await pause(id, reason);
    return { more: false, note: reason };
  };

  // We hold the lock, so anything still SENDING is from a run that was cut off.
  await db.whatsAppCampaignRecipient.updateMany({
    where: { campaignId: id, status: "SENDING" },
    data: { status: "UNKNOWN", error: "Connection was cut off; the message may have arrived", sentAt: new Date() },
  });

  const [template, health] = await Promise.all([getTemplate(campaign.templateId), getAccountHealth()]);
  const problem = testSendProblem(template);
  if (problem) return stopWith(problem);
  if (health.quality === "RED" || health.quality === "YELLOW") {
    return stopWith(
      `Meta shows ${health.quality.toLowerCase()} quality for our number: people are blocking or reporting messages. ` +
        "Wait until it is green again, or order messages can stop too."
    );
  }
  const offerCap = offersPer24Hours(health.messagingLimit);

  let headerImageId = campaign.headerImageId ?? undefined;
  if (!headerImageId || !campaign.headerImageAt || Date.now() - campaign.headerImageAt.getTime() > IMAGE_REUSE_MS) {
    headerImageId = await headerImageMediaId(template);
    if (headerImageId) {
      await db.whatsAppCampaign.update({ where: { id }, data: { headerImageId, headerImageAt: new Date() } });
    }
  }

  let failuresInRow = 0;
  while (Date.now() < deadline) {
    const [current, sentToday, sent24h] = await Promise.all([
      db.whatsAppCampaign.findUnique({ where: { id }, select: { status: true } }),
      db.whatsAppCampaignRecipient.count({ where: { campaignId: id, sentAt: { gte: istDayStart(istToday()) } } }),
      db.whatsAppCampaignRecipient.count({ where: { sentAt: { gte: new Date(Date.now() - DAY_MS) } } }),
    ]);
    if (current?.status !== "RUNNING") return { more: false, note: null };

    const pending = await db.whatsAppCampaignRecipient.findMany({
      where: { campaignId: id, status: "PENDING" },
      orderBy: { id: "asc" },
      take: CHUNK,
      select: { id: true, phone: true, attempts: true },
    });
    if (!pending.length) {
      await db.whatsAppCampaign.updateMany({ where: { id, status: "RUNNING" }, data: { status: "COMPLETED" } });
      return { more: false, note: null };
    }
    if (sentToday >= campaign.dailyLimit) {
      return { more: false, note: "Today's limit is reached. Sending continues tomorrow from 9 am." };
    }
    if (sent24h >= offerCap) {
      return {
        more: false,
        note: `Reached ${offerCap.toLocaleString("en-IN")} offers in 24 hours, the most this number may send. Sending continues later.`,
      };
    }

    const chunk = await dropBlocked(id, campaign.templateName, pending);
    const batch = chunk.slice(0, Math.min(campaign.dailyLimit - sentToday, offerCap - sent24h));
    if (!batch.length) continue;
    await db.whatsAppCampaignRecipient.updateMany({
      where: { id: { in: batch.map((r) => r.id) } },
      data: { status: "SENDING" },
    });

    const settled = await Promise.allSettled(
      batch.map(async (recipient) => {
        const result = await sendWhatsAppTemplate({
          to: recipient.phone,
          templateName: campaign.templateName,
          languageCode: campaign.language,
          headerImageId,
          timeoutMs: SEND_TIMEOUT_MS,
          log: { kind: "campaign", orderRef: id },
        });
        const outcome = sendOutcome(result);
        await saveOutcome(recipient, outcome, result.error);
        return { outcome, error: result.error };
      })
    );
    const crashed = settled.find((s): s is PromiseRejectedResult => s.status === "rejected");
    if (crashed) throw crashed.reason;
    const results = settled.map((s) => (s as PromiseFulfilledResult<{ outcome: SendOutcome; error?: string }>).value);

    const blocking = results.find((r) => r.outcome === "stopAll");
    if (blocking) return stopWith(blocking.error || "WhatsApp refused to send.");
    for (const r of results) {
      failuresInRow = r.outcome === "failed" || r.outcome === "unknown" ? failuresInRow + 1 : 0;
      if (failuresInRow >= MAX_FAILURES_IN_ROW) {
        return stopWith(`${MAX_FAILURES_IN_ROW} messages in a row failed. Last reason: ${r.error || "not given"}`);
      }
    }
    if (results.some((r) => r.outcome === "retry")) {
      return { more: false, note: "WhatsApp is busy. Sending continues in a few minutes." };
    }
  }
  return { more: true, note: null };
};

/** Skips people who opted out, or got this template from another campaign, since this one was made. */
const dropBlocked = async <T extends { id: string; phone: string }>(
  campaignId: string,
  templateName: string,
  recipients: T[]
): Promise<T[]> => {
  const phones = recipients.map((r) => r.phone);
  const [optOuts, earlier] = await Promise.all([
    db.whatsAppOptOut.findMany({ where: { phone: { in: phones } }, select: { phone: true } }),
    db.whatsAppCampaignRecipient.findMany({
      where: {
        phone: { in: phones },
        templateName,
        campaignId: { not: campaignId },
        status: { in: ["SENDING", "SENT", "UNKNOWN"] },
      },
      select: { phone: true },
    }),
  ]);
  const optedOut = new Set(optOuts.map((o) => o.phone));
  const sent = new Set(earlier.map((r) => r.phone));
  const skip = async (rows: T[], error: string) => {
    if (!rows.length) return;
    await db.whatsAppCampaignRecipient.updateMany({
      where: { id: { in: rows.map((r) => r.id) } },
      data: { status: "SKIPPED", error },
    });
  };
  await skip(recipients.filter((r) => optedOut.has(r.phone)), "Asked to stop offers");
  await skip(recipients.filter((r) => !optedOut.has(r.phone) && sent.has(r.phone)), "Already got this template");
  return recipients.filter((r) => !optedOut.has(r.phone) && !sent.has(r.phone));
};

const saveOutcome = async (recipient: { id: string; phone: string; attempts: number }, outcome: SendOutcome, error?: string) => {
  const save = (data: { status: string; error?: string | null; sentAt?: Date; attempts?: number }) =>
    db.whatsAppCampaignRecipient.update({ where: { id: recipient.id }, data });
  switch (outcome) {
    case "sent":
      return save({ status: "SENT", sentAt: new Date(), error: null });
    case "unknown":
      return save({
        status: "UNKNOWN",
        sentAt: new Date(),
        error: "No clear answer from WhatsApp; the message may have arrived",
      });
    case "optedOut":
      await addOptOut(recipient.phone, "meta");
      return save({ status: "SKIPPED", error: "Asked to stop offers" });
    case "stopAll":
      return save({ status: "PENDING", error });
    case "retry": {
      const attempts = recipient.attempts + 1;
      return save({ status: attempts >= MAX_ATTEMPTS ? "FAILED" : "PENDING", attempts, error });
    }
    default:
      return save({ status: "FAILED", error: error || "WhatsApp did not accept the message" });
  }
};

/** Cron entry: continues every running campaign, oldest first, within one request. */
export const runAllCampaigns = async (): Promise<number> => {
  const deadline = Date.now() + RUN_MS;
  const running = await db.whatsAppCampaign.findMany({
    where: { status: "RUNNING" },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  let ran = 0;
  for (const { id } of running) {
    const left = deadline - Date.now();
    if (left < 5_000) break;
    try {
      await runCampaign(id, left);
      ran++;
    } catch (error) {
      console.error("[WhatsAppCampaigns] Run failed:", id, error);
    }
  }
  return ran;
};
