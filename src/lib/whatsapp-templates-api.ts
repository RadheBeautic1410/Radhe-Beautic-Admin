/**
 * Meta Graph API calls for message templates (server-only). Templates are not
 * copied into our database: Meta is the only record, so a status shown on the
 * page is always Meta's current one.
 */
import {
  AccountHealth,
  MetaComponent,
  MetaTemplate,
  findComponent,
  readAccountHealth,
} from "@/src/lib/whatsapp-templates";

const GRAPH = "https://graph.facebook.com/v20.0";
/** The WhatsApp Business Account that owns our templates (see WHATSAPP_WEBHOOK.md). */
const WABA_ID = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID || "2989919091357461";

/** An error whose message can be shown to the user. */
export class MetaError extends Error {
  constructor(
    message: string,
    /** true when Meta itself had a problem, so the same call may work later */
    readonly temporary = false
  ) {
    super(message);
  }
}

const config = () => {
  const token = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!token || !phoneNumberId) throw new MetaError("WhatsApp is not configured on the server.");
  return { token, phoneNumberId };
};

const graph = async (path: string, init: RequestInit = {}, auth = "Bearer"): Promise<any> => {
  const { token } = config();
  const res = await fetch(`${GRAPH}/${path}`, {
    cache: "no-store",
    ...init,
    headers: { Authorization: `${auth} ${token}`, ...(init.headers as Record<string, string>) },
  });
  const json = await res.json().catch(() => null);
  if (!res.ok || json?.error) {
    console.error("[WhatsAppTemplates] Meta error:", path.split("?")[0], json?.error ?? res.status);
    throw new MetaError(
      json?.error?.error_user_msg || json?.error?.message || `Meta returned an error (${res.status})`,
      res.status >= 500 || json?.error?.is_transient === true
    );
  }
  return json;
};

const FIELDS = "id,name,status,category,language,rejected_reason,components";

export const listTemplates = async (): Promise<MetaTemplate[]> => {
  const templates: MetaTemplate[] = [];
  let after = "";
  do {
    const page = await graph(
      `${WABA_ID}/message_templates?fields=${FIELDS}&limit=100${after ? `&after=${encodeURIComponent(after)}` : ""}`
    );
    templates.push(...(page.data ?? []));
    after = page.paging?.next ? page.paging?.cursors?.after ?? "" : "";
  } while (after);
  return templates;
};

/** One template by its Meta id, refused when it is not on our account. */
export const getTemplate = async (id: string): Promise<MetaTemplate> => {
  const template = (await listTemplates()).find((t) => t.id === id);
  if (!template) throw new MetaError("Template not found. Refresh the list and try again.");
  return template;
};

export const getAccountHealth = async (): Promise<AccountHealth> =>
  readAccountHealth(
    await graph(
      `${config().phoneNumberId}?fields=display_phone_number,verified_name,name_status,new_display_name,new_name_status,quality_rating,health_status,whatsapp_business_manager_messaging_limit`
    )
  );

export type CostPoint = { start: number; pricing_category: string; volume: number; cost: number };

/** What Meta charged per day and message category, in the account's currency (INR), before GST. */
export const getDailyCosts = async (from: Date, to: Date): Promise<CostPoint[]> => {
  const seconds = (d: Date) => Math.floor(d.getTime() / 1000);
  const field =
    `pricing_analytics.start(${seconds(from)}).end(${seconds(to)})` +
    '.granularity(DAILY).dimensions(["PRICING_CATEGORY"])';
  const account = await graph(`${WABA_ID}?fields=${encodeURIComponent(field)}`);
  return (account.pricing_analytics?.data ?? []).flatMap((d: any) => d.data_points ?? []);
};

/** Uploads the sample image a template is reviewed with; returns its handle. */
export const uploadSampleImage = async (file: File): Promise<string> => {
  const app = await graph("app?fields=id");
  const query = new URLSearchParams({
    file_name: file.name || "image",
    file_length: String(file.size),
    file_type: file.type,
  });
  const session = await graph(`${app.id}/uploads?${query}`, { method: "POST" });
  const uploaded = await graph(
    session.id,
    { method: "POST", headers: { file_offset: "0" }, body: await file.arrayBuffer() },
    "OAuth"
  );
  if (!uploaded?.h) throw new MetaError("Meta did not accept the image. Please try again.");
  return uploaded.h;
};

export const createTemplate = async (
  name: string,
  language: string,
  components: MetaComponent[]
): Promise<{ id: string; status: string; category: string }> =>
  graph(`${WABA_ID}/message_templates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, language, category: "MARKETING", components }),
  });

/**
 * A media id for the template's header image, or undefined when it has none.
 * Meta keeps only a temporary link to the sample, so it is uploaded for sending.
 */
export const headerImageMediaId = async (template: MetaTemplate): Promise<string | undefined> => {
  const header = findComponent(template, "HEADER");
  if (header?.format?.toUpperCase() !== "IMAGE") return undefined;
  const url = header.example?.header_handle?.[0];
  const image = url ? await fetch(url, { cache: "no-store" }).catch(() => null) : null;
  if (!image?.ok) throw new MetaError("Could not load this template's image from Meta.", true);
  const blob = await image.blob();
  const form = new FormData();
  form.append("messaging_product", "whatsapp");
  form.append("type", blob.type);
  form.append("file", blob, blob.type === "image/png" ? "header.png" : "header.jpg");
  const media = await graph(`${config().phoneNumberId}/media`, { method: "POST", body: form });
  return media.id;
};
