import { NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { apiPermission } from "@/src/lib/permissions/server";
import { NO_GROUP } from "@/src/lib/phone-contacts";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { testSendProblem } from "@/src/lib/whatsapp-templates";
import { getAccountHealth, listTemplates } from "@/src/lib/whatsapp-templates-api";

export const dynamic = "force-dynamic";

/** What a new sending can be made from: usable templates, contact groups, account status. */
export async function GET() {
  const guard = await apiPermission("whatsappCampaigns.view");
  if (guard.response) return guard.response;
  try {
    const [templates, health, grouped] = await Promise.all([
      listTemplates(),
      getAccountHealth(),
      db.phoneContact.groupBy({ by: ["group"], _count: { _all: true } }),
    ]);
    const counts = new Map<string, number>();
    for (const g of grouped) counts.set(g.group || NO_GROUP, (counts.get(g.group || NO_GROUP) ?? 0) + g._count._all);
    return NextResponse.json({
      templates: templates.filter((t) => !testSendProblem(t)),
      health,
      groups: Array.from(counts, ([name, count]) => ({ name, count })).sort(
        (a, b) => Number(a.name === NO_GROUP) - Number(b.name === NO_GROUP) || a.name.localeCompare(b.name)
      ),
    });
  } catch (error) {
    return campaignErrorResponse(error, "Could not load the templates and groups.");
  }
}
