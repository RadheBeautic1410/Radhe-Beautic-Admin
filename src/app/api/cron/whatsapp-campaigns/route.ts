import { NextRequest, NextResponse } from "next/server";
import { runAllCampaigns } from "@/src/lib/whatsapp-campaign-runner";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * Continues running WhatsApp sendings when no page is open (schedule in vercel.json).
 * It can only send what staff already started, inside the daily limits.
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const allowed =
    request.headers.get("x-vercel-cron") === "1" ||
    (!!secret && request.headers.get("authorization") === `Bearer ${secret}`);
  if (!allowed) return NextResponse.json({ error: "Unauthorized cron access" }, { status: 401 });
  try {
    return NextResponse.json({ success: true, ran: await runAllCampaigns() });
  } catch (error) {
    console.error("[Cron][WhatsApp Campaigns] Error:", error);
    return NextResponse.json({ error: "Failed to continue WhatsApp sendings" }, { status: 500 });
  }
}
