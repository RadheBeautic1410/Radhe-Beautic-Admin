import { NextRequest, NextResponse } from "next/server";
import { apiPermission } from "@/src/lib/permissions/server";
import { normalizePhoneNumber, sendWhatsAppTemplate } from "@/src/lib/whatsapp";
import { testSendProblem } from "@/src/lib/whatsapp-templates";
import { MetaError, getTemplate, headerImageMediaId } from "@/src/lib/whatsapp-templates-api";

export const dynamic = "force-dynamic";

/** Sends one approved marketing template to one number, to see how it looks. */
export async function POST(req: NextRequest) {
  const guard = await apiPermission("whatsappTemplates.sendTest");
  if (guard.response) return guard.response;
  try {
    const { templateId, phone } = await req.json();
    const to = normalizePhoneNumber(String(phone ?? ""));
    if (!to || to.length < 12) {
      return NextResponse.json({ error: "Enter a valid mobile number." }, { status: 400 });
    }
    const template = await getTemplate(String(templateId ?? ""));
    const problem = testSendProblem(template);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    const result = await sendWhatsAppTemplate({
      to,
      templateName: template.name,
      languageCode: template.language,
      headerImageId: await headerImageMediaId(template),
      log: { kind: "templateTest" },
    });
    if (!result.success) {
      return NextResponse.json({ error: result.error || "WhatsApp did not accept the message." }, { status: 502 });
    }
    return NextResponse.json({ success: true, to });
  } catch (error) {
    if (error instanceof MetaError) return NextResponse.json({ error: error.message }, { status: 502 });
    console.error("[WhatsAppTemplates] Test send failed:", error);
    return NextResponse.json({ error: "Could not send the test message." }, { status: 500 });
  }
}
