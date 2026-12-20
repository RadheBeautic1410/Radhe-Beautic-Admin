/**
 * Marketing message templates (festival offers etc.): the form's rules and the
 * shape Meta expects. Pure helpers shared by the page and the API routes; the
 * calls to Meta are in src/lib/whatsapp-templates-api.ts.
 */

export type TemplateDraft = {
  /** What the user typed, e.g. "Navratri 2026 offer" */
  title: string;
  language: string;
  body: string;
  footer: string;
  linkText: string;
  linkUrl: string;
  /** Adds the "Stop offers" quick-reply button */
  stopButton: boolean;
};

export type MetaButton = { type: string; text: string; url?: string };

export type MetaComponent = {
  type: string;
  format?: string;
  text?: string;
  buttons?: MetaButton[];
  example?: { header_handle?: string[] };
};

export type MetaTemplate = {
  id: string;
  name: string;
  status: string;
  category: string;
  language: string;
  rejected_reason?: string;
  components: MetaComponent[];
};

/** Meta settings that limit sending; null = Meta did not say. */
export type AccountHealth = {
  phone: string | null;
  quality: string | null;
  displayName: string | null;
  nameStatus: string | null;
  nameApproved: boolean | null;
  /** A changed name sent to Meta, and where its review stands */
  newName: string | null;
  newNameStatus: string | null;
  webhookSubscribed: boolean | null;
  /** How many people we may message in 24 hours, e.g. "TIER_2K" */
  messagingLimit: string | null;
};

export const TEMPLATE_LANGUAGES = [
  { code: "en", label: "English" },
  { code: "gu", label: "Gujarati" },
  { code: "hi", label: "Hindi" },
];

export const STOP_BUTTON_TEXT = "Stop offers";
export const BODY_MAX = 1024;
export const FOOTER_MAX = 60;
export const BUTTON_TEXT_MAX = 25;
export const IMAGE_TYPES = ["image/jpeg", "image/png"];
/** Meta allows 5 MB, but the hosting rejects requests above 4.5 MB. */
export const IMAGE_MAX_BYTES = 4 * 1024 * 1024;

/** "Navratri 2026 offer!" -> "navratri_2026_offer" (Meta allows a-z, 0-9 and _). */
export const templateNameFrom = (title: string): string =>
  String(title ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 100);

const isHttpsUrl = (value: string) => {
  try {
    return new URL(value).protocol === "https:";
  } catch {
    return false;
  }
};

/** The first problem with the form, or null when it can be submitted. */
export const validateTemplateDraft = (d: TemplateDraft): string | null => {
  if (!templateNameFrom(d.title)) return "Enter a template name in English letters or numbers.";
  if (!TEMPLATE_LANGUAGES.some((l) => l.code === d.language)) return "Select a language.";
  const body = d.body.trim();
  if (!body) return "Write the message.";
  if (body.length > BODY_MAX) return `The message can have at most ${BODY_MAX} characters.`;
  if (d.footer.trim().length > FOOTER_MAX) return `The footer can have at most ${FOOTER_MAX} characters.`;
  if (/\{\{|\}\}/.test(body + d.footer + d.linkUrl)) {
    return "Variables like {{1}} are not supported here. Write the message without them.";
  }
  const linkText = d.linkText.trim();
  const linkUrl = d.linkUrl.trim();
  if (linkText || linkUrl) {
    if (!linkText || !linkUrl) return "Fill in both the link button text and its link, or leave both empty.";
    if (linkText.length > BUTTON_TEXT_MAX) {
      return `The link button text can have at most ${BUTTON_TEXT_MAX} characters.`;
    }
    if (!isHttpsUrl(linkUrl)) return "The link must start with https://";
  }
  return null;
};

/** The `components` Meta expects. `headerHandle` is the uploaded sample image. */
export const buildTemplateComponents = (d: TemplateDraft, headerHandle?: string): MetaComponent[] => {
  const components: MetaComponent[] = [];
  if (headerHandle) {
    components.push({ type: "HEADER", format: "IMAGE", example: { header_handle: [headerHandle] } });
  }
  components.push({ type: "BODY", text: d.body.trim() });
  if (d.footer.trim()) components.push({ type: "FOOTER", text: d.footer.trim() });
  const buttons: MetaButton[] = [];
  if (d.linkText.trim()) buttons.push({ type: "URL", text: d.linkText.trim(), url: d.linkUrl.trim() });
  if (d.stopButton) buttons.push({ type: "QUICK_REPLY", text: STOP_BUTTON_TEXT });
  if (buttons.length) components.push({ type: "BUTTONS", buttons });
  return components;
};

export const findComponent = (t: Pick<MetaTemplate, "components">, type: string) =>
  (t.components || []).find((c) => c.type?.toUpperCase() === type);

/** Why this template cannot be sent from the admin pages, or null when it can. */
export const testSendProblem = (t: MetaTemplate): string | null => {
  if (t.category !== "MARKETING") return "Only marketing templates can be sent from here.";
  if (t.status !== "APPROVED") return "Meta has not approved this template yet.";
  const header = findComponent(t, "HEADER");
  if (header && !["TEXT", "IMAGE"].includes(String(header.format).toUpperCase())) {
    return "Templates with a video or document header cannot be sent from here.";
  }
  const texts = (t.components || []).flatMap((c) => [
    c.text,
    ...(c.buttons || []).flatMap((b) => [b.text, b.url]),
  ]);
  if (texts.some((x) => x?.includes("{{"))) return "Templates with variables cannot be sent from here.";
  return null;
};

/** Reads Meta's phone-number response into the settings the page warns about. */
export const readAccountHealth = (phone: any): AccountHealth => {
  const entities: any[] = phone?.health_status?.entities ?? [];
  const app = entities.find((e) => e?.entity_type === "APP");
  const nameStatus: string | null = phone?.name_status ?? null;
  return {
    phone: phone?.display_phone_number ?? null,
    quality: phone?.quality_rating ?? null,
    displayName: phone?.verified_name ?? null,
    nameStatus,
    nameApproved: nameStatus ? ["APPROVED", "AVAILABLE_WITHOUT_REVIEW"].includes(nameStatus) : null,
    newName: phone?.new_display_name ?? null,
    newNameStatus: phone?.new_name_status && phone.new_name_status !== "NONE" ? phone.new_name_status : null,
    webhookSubscribed: app
      ? !(app.additional_info ?? []).some((s: string) => /not subscribed to the message/i.test(String(s)))
      : null,
    messagingLimit: phone?.whatsapp_business_manager_messaging_limit ?? null,
  };
};
