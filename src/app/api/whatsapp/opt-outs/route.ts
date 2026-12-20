import { NextRequest, NextResponse } from "next/server";
import { db } from "@/src/lib/db";
import { apiPermission } from "@/src/lib/permissions/server";
import { campaignErrorResponse } from "@/src/lib/whatsapp-campaign-errors";
import { normalizeIndianMobile } from "@/src/lib/whatsapp-campaigns";
import { addOptOut } from "@/src/lib/whatsapp-opt-out";

export const dynamic = "force-dynamic";

const invalidNumber = () =>
  NextResponse.json({ error: "Enter a valid 10-digit mobile number." }, { status: 400 });

export async function GET() {
  const guard = await apiPermission("whatsappCampaigns.view");
  if (guard.response) return guard.response;
  try {
    const [optOuts, total] = await Promise.all([
      db.whatsAppOptOut.findMany({ orderBy: { createdAt: "desc" }, take: 200 }),
      db.whatsAppOptOut.count(),
    ]);
    return NextResponse.json({ optOuts, total });
  } catch (error) {
    return campaignErrorResponse(error, "Could not load the list.");
  }
}

/** Body: { phone } */
export async function POST(req: NextRequest) {
  const guard = await apiPermission("whatsappCampaigns.send");
  if (guard.response) return guard.response;
  try {
    const phone = await addOptOut(String((await req.json()).phone ?? ""), "staff");
    return phone ? NextResponse.json({ phone }) : invalidNumber();
  } catch (error) {
    return campaignErrorResponse(error, "Could not save the number.");
  }
}

/** Body: { phone }. For a number added by mistake. */
export async function DELETE(req: NextRequest) {
  const guard = await apiPermission("whatsappCampaigns.send");
  if (guard.response) return guard.response;
  try {
    const phone = normalizeIndianMobile((await req.json()).phone);
    if (!phone) return invalidNumber();
    await db.whatsAppOptOut.deleteMany({ where: { phone } });
    return NextResponse.json({ phone });
  } catch (error) {
    return campaignErrorResponse(error, "Could not remove the number.");
  }
}
