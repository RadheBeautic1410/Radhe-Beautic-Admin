import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { istDayStart, istToday } from "@/src/lib/ist";
import { apiPermission } from "@/src/lib/permissions/server";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { getAccountHealth, getDailyCosts } from "@/src/lib/whatsapp-templates-api";
import { Usage, monthBefore, summarizeSpend } from "@/src/lib/whatsapp-usage";

export const dynamic = "force-dynamic";

/** Money spent on WhatsApp since the start of last month, and how much of the 24-hour limits is used. */
export async function GET() {
  const guard = await apiPermission("whatsappCampaigns.view");
  if (guard.response) return guard.response;
  try {
    const now = new Date();
    const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const from = istDayStart(`${monthBefore(istToday().slice(0, 7))}-01`);
    const [costs, health, offers, messages] = await Promise.all([
      getDailyCosts(from, now),
      getAccountHealth(),
      db.whatsAppCampaignRecipient.count({ where: { sentAt: { gte: dayAgo } } }),
      db.whatsAppMessage.findMany({
        where: { direction: "OUT", templateName: { not: null }, createdAt: { gte: dayAgo } },
        select: { phone: true },
      }),
    ]);
    const usage: Usage = {
      ...summarizeSpend(costs, now),
      last24Hours: { offers, people: new Set(messages.map((m) => m.phone)).size },
      messagingLimit: health.messagingLimit,
    };
    return NextResponse.json(usage);
  } catch (error) {
    return campaignErrorResponse(error, "Could not load the spending.");
  }
}
