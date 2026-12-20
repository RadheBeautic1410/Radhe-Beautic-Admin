import { NextRequest, NextResponse } from "next/server";
import { apiPermission } from "@/src/lib/permissions/server";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { campaignProblems, changeCampaign } from "@/src/lib/whatsapp-campaign-store";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

type Params = { params: Promise<{ id: string }> };

/** Why some messages did not go out or did not arrive. */
export async function GET(_req: NextRequest, { params }: Params) {
  const guard = await apiPermission("whatsappCampaigns.view");
  if (guard.response) return guard.response;
  try {
    return NextResponse.json({ problems: await campaignProblems((await params).id) });
  } catch (error) {
    return campaignErrorResponse(error, "Could not load the reasons.");
  }
}

/** Body: { action: "pause" | "resume" | "stop" } */
export async function PATCH(req: NextRequest, { params }: Params) {
  const guard = await apiPermission("whatsappCampaigns.send");
  if (guard.response) return guard.response;
  try {
    const { action } = await req.json();
    await changeCampaign((await params).id, action);
    return NextResponse.json({ success: true });
  } catch (error) {
    return campaignErrorResponse(error, "Could not change the sending.");
  }
}
