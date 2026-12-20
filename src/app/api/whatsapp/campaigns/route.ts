import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { apiPermission } from "@/src/lib/permissions/server";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { createCampaign, listCampaigns, readAudience } from "@/src/lib/whatsapp-campaign-store";
import { getTemplate } from "@/src/lib/whatsapp-templates-api";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET() {
  const guard = await apiPermission("whatsappCampaigns.view");
  if (guard.response) return guard.response;
  try {
    return NextResponse.json({ campaigns: await listCampaigns() });
  } catch (error) {
    return campaignErrorResponse(error, "Could not load the sendings.");
  }
}

/** Saves a new campaign; the page or the cron job then starts sending it. */
export async function POST(req: NextRequest) {
  const guard = await apiPermission("whatsappCampaigns.send");
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    const audience = readAudience(body.audience);
    const [template, user] = await Promise.all([
      getTemplate(String(body.templateId ?? "")),
      db.user.findUnique({ where: { id: guard.access.userId }, select: { name: true } }),
    ]);
    const created = await createCampaign({
      template,
      audience,
      dailyLimit: Number(body.dailyLimit),
      createdByName: user?.name ?? null,
    });
    return NextResponse.json(created);
  } catch (error) {
    return campaignErrorResponse(error, "Could not start the sending.");
  }
}
