import { NextRequest, NextResponse } from "next/server";
import { apiPermission } from "@/src/lib/permissions/server";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { runCampaign } from "@/src/lib/whatsapp-campaign-runner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** Sends the next part now. The open page calls this; the cron job does the same without it. */
export async function POST(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const guard = await apiPermission("whatsappCampaigns.send");
  if (guard.response) return guard.response;
  try {
    return NextResponse.json(await runCampaign((await params).id));
  } catch (error) {
    return campaignErrorResponse(error, "Sending was interrupted. It continues in a few minutes.");
  }
}
