import { NextResponse } from "next/server";
import { CampaignError } from "@/src/lib/whatsapp-campaign-store";
import { MetaError } from "@/src/lib/whatsapp-templates-api";

/** The API answer for an error: its own message when it is meant for the user, else `fallback`. */
export const campaignErrorResponse = (error: unknown, fallback: string) => {
  if (error instanceof CampaignError) return NextResponse.json({ error: error.message }, { status: 400 });
  if (error instanceof MetaError) return NextResponse.json({ error: error.message }, { status: 502 });
  console.error("[WhatsAppCampaigns]", fallback, error);
  return NextResponse.json({ error: fallback }, { status: 500 });
};
