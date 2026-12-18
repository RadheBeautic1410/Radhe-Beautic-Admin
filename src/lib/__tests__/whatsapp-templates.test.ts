import { describe, expect, it } from "vitest";
import {
  MetaTemplate,
  TemplateDraft,
  buildTemplateComponents,
  readAccountHealth,
  templateNameFrom,
  testSendProblem,
  validateTemplateDraft,
} from "@/src/lib/whatsapp-templates";

const draft: TemplateDraft = {
  title: "Navratri 2026 offer!",
  language: "en",
  body: "Namaste\nNew collection is here",
  footer: "",
  linkText: "Visit website",
  linkUrl: "https://radhebeautic.com/",
  stopButton: true,
};

describe("whatsapp templates", () => {
  it("makes a name Meta accepts", () => {
    expect(templateNameFrom(draft.title)).toBe("navratri_2026_offer");
    expect(templateNameFrom("નવરાત્રી")).toBe("");
  });

  it("accepts a complete draft and refuses broken ones", () => {
    expect(validateTemplateDraft(draft)).toBeNull();
    for (const bad of [
      { title: "નવરાત્રી" },
      { language: "xx" },
      { body: "  " },
      { body: "x".repeat(1025) },
      { body: "Hi {{1}}" },
      { footer: "x".repeat(61) },
      { linkUrl: "" },
      { linkUrl: "http://radhebeautic.com" },
      { linkText: "x".repeat(26) },
    ]) {
      expect(validateTemplateDraft({ ...draft, ...bad }), JSON.stringify(bad)).toBeTruthy();
    }
  });

  it("builds the components in Meta's shape", () => {
    expect(buildTemplateComponents(draft, "4:handle")).toEqual([
      { type: "HEADER", format: "IMAGE", example: { header_handle: ["4:handle"] } },
      { type: "BODY", text: draft.body },
      {
        type: "BUTTONS",
        buttons: [
          { type: "URL", text: "Visit website", url: "https://radhebeautic.com/" },
          { type: "QUICK_REPLY", text: "Stop offers" },
        ],
      },
    ]);
    expect(buildTemplateComponents({ ...draft, linkText: "", linkUrl: "", stopButton: false })).toEqual([
      { type: "BODY", text: draft.body },
    ]);
  });

  it("only test-sends approved marketing templates without variables", () => {
    const t: MetaTemplate = {
      id: "1",
      name: "a",
      status: "APPROVED",
      category: "MARKETING",
      language: "en",
      components: [{ type: "BODY", text: "Hi" }],
    };
    expect(testSendProblem(t)).toBeNull();
    expect(testSendProblem({ ...t, status: "PENDING" })).toBeTruthy();
    expect(testSendProblem({ ...t, category: "UTILITY" })).toBeTruthy();
    expect(testSendProblem({ ...t, components: [{ type: "BODY", text: "Hi {{1}}" }] })).toBeTruthy();
  });

  it("reads which Meta settings still need fixing", () => {
    const app = (info: string[]) => ({ entities: [{ entity_type: "APP", additional_info: info }] });
    expect(
      readAccountHealth({
        name_status: "DECLINED",
        health_status: app(["Your app is not subscribed to the message webhook. This means..."]),
      })
    ).toMatchObject({ nameApproved: false, webhookSubscribed: false });
    expect(readAccountHealth({ name_status: "APPROVED", health_status: app([]) })).toMatchObject({
      nameApproved: true,
      webhookSubscribed: true,
    });
    expect(
      readAccountHealth({ new_display_name: "New Name", new_name_status: "PENDING_REVIEW" })
    ).toMatchObject({ newName: "New Name", newNameStatus: "PENDING_REVIEW" });
    expect(readAccountHealth({ new_name_status: "NONE" }).newNameStatus).toBeNull();
    expect(readAccountHealth({})).toMatchObject({ nameApproved: null, webhookSubscribed: null });
  });
});
