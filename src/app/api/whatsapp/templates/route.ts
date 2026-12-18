import { NextRequest, NextResponse } from "next/server";
import { apiPermission } from "@/src/lib/permissions/server";
import {
  IMAGE_MAX_BYTES,
  IMAGE_TYPES,
  TemplateDraft,
  buildTemplateComponents,
  templateNameFrom,
  validateTemplateDraft,
} from "@/src/lib/whatsapp-templates";
import {
  MetaError,
  createTemplate,
  getAccountHealth,
  listTemplates,
  uploadSampleImage,
} from "@/src/lib/whatsapp-templates-api";

export const dynamic = "force-dynamic";

const fail = (error: unknown, fallback: string) => {
  if (error instanceof MetaError) return NextResponse.json({ error: error.message }, { status: 502 });
  console.error("[WhatsAppTemplates]", error);
  return NextResponse.json({ error: fallback }, { status: 500 });
};

/** Every template with its current status, plus the account settings to fix. */
export async function GET() {
  const guard = await apiPermission("whatsappTemplates.view");
  if (guard.response) return guard.response;
  try {
    const [templates, health] = await Promise.all([listTemplates(), getAccountHealth().catch(() => null)]);
    return NextResponse.json({ templates, health });
  } catch (error) {
    return fail(error, "Could not load the templates.");
  }
}

/** Submits a new marketing template to Meta for approval. */
export async function POST(req: NextRequest) {
  const guard = await apiPermission("whatsappTemplates.create");
  if (guard.response) return guard.response;
  try {
    const form = await req.formData();
    const text = (key: string) => String(form.get(key) ?? "").replace(/\r\n/g, "\n");
    const draft: TemplateDraft = {
      title: text("title"),
      language: text("language"),
      body: text("body"),
      footer: text("footer"),
      linkText: text("linkText"),
      linkUrl: text("linkUrl"),
      stopButton: text("stopButton") === "true",
    };
    const problem = validateTemplateDraft(draft);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    const image = form.get("image");
    let handle: string | undefined;
    if (image && typeof image !== "string" && image.size > 0) {
      if (!IMAGE_TYPES.includes(image.type)) {
        return NextResponse.json({ error: "The image must be a JPG or PNG." }, { status: 400 });
      }
      if (image.size > IMAGE_MAX_BYTES) {
        return NextResponse.json({ error: "The image must be under 4 MB." }, { status: 400 });
      }
      handle = await uploadSampleImage(image);
    }

    const name = templateNameFrom(draft.title);
    const created = await createTemplate(name, draft.language, buildTemplateComponents(draft, handle));
    return NextResponse.json({ name, status: created.status });
  } catch (error) {
    return fail(error, "Could not submit the template.");
  }
}
