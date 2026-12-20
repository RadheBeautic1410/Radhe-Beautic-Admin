import { NextRequest, NextResponse } from "next/server";
import { apiPermission } from "@/src/lib/permissions/server";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { readAudience, resolveAudience } from "@/src/lib/whatsapp-campaign-store";

export const dynamic = "force-dynamic";

/** Counts who would get the message. Sends nothing. */
export async function POST(req: NextRequest) {
  const guard = await apiPermission("whatsappCampaigns.send");
  if (guard.response) return guard.response;
  try {
    const body = await req.json();
    const { counts } = await resolveAudience(readAudience(body.audience), String(body.templateName ?? ""));
    return NextResponse.json(counts);
  } catch (error) {
    return campaignErrorResponse(error, "Could not count the numbers.");
  }
}
