import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

// Runs the real sending code against a local MongoDB (replica set) with a fake Meta, e.g.
//   TEST_MONGO_URL="mongodb://127.0.0.1:27099/camp?replicaSet=testset" npx vitest run whatsapp-campaign-runner
// Skipped without it. Only a local database is accepted, because the tests delete everything in it.
const url = process.env.TEST_MONGO_URL ?? "";
const isLocal = /^mongodb:\/\/(127\.0\.0\.1|localhost):/.test(url);

describe.skipIf(!isLocal)("campaign sending", async () => {
  if (!isLocal) return;
  process.env.DATABASE_URL = url;
  process.env.WHATSAPP_ACCESS_TOKEN = "test";
  process.env.WHATSAPP_PHONE_NUMBER_ID = "111";
  const { db } = await import("@/src/lib/db");
  const { runCampaign, runAllCampaigns } = await import("@/src/lib/whatsapp-campaign-runner");
  const store = await import("@/src/lib/whatsapp-campaign-store");

  const template = {
    id: "t1",
    name: "diwali",
    status: "APPROVED",
    category: "MARKETING",
    language: "en",
    components: [{ type: "BODY", text: "Hello" }],
  };
  const phones = (n: number) => Array.from({ length: n }, (_, i) => `98${String(10000000 + i)}`);
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

  let sent: string[] = [];
  let answer: (to: string) => Response | Promise<Response>;
  let account: Record<string, unknown> = {};
  let liveTemplate = template;
  const ok = () => json({ messages: [{ id: `wamid-${Math.random()}` }] });
  const metaError = (code: number) => () => json({ error: { code, message: `error ${code}` } }, 400);

  const start = (numbers: string[], dailyLimit = 1000) =>
    store.createCampaign({
      template,
      audience: { type: "file", fileName: "a.xlsx", numbers },
      dailyLimit,
      createdByName: "Test",
    });
  const summary = async (id: string) => (await store.listCampaigns()).find((c) => c.id === id)!;

  beforeEach(async () => {
    await db.whatsAppCampaign.deleteMany({});
    await db.whatsAppCampaignRecipient.deleteMany({});
    await db.whatsAppOptOut.deleteMany({});
    await db.whatsAppMessage.deleteMany({});
    await db.phoneContact.deleteMany({});
    sent = [];
    answer = ok;
    account = { quality_rating: "GREEN", whatsapp_business_manager_messaging_limit: "TIER_2K" };
    liveTemplate = template;
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-18T06:00:00Z") });
    vi.stubGlobal(
      "fetch",
      vi.fn(async (input: string, init?: RequestInit) => {
        if (input.includes("/message_templates")) return json({ data: [liveTemplate] });
        if (input.endsWith("/messages")) {
          const { to } = JSON.parse(String(init?.body));
          sent.push(to);
          return answer(to);
        }
        return json(account);
      })
    );
  });
  afterAll(async () => {
    vi.useRealTimers();
    await db.$disconnect();
  });

  it("sends to everyone once, even when two runs start together", async () => {
    const { id } = await start(phones(60));
    const runs = await Promise.all([runCampaign(id), runCampaign(id), runAllCampaigns()]);
    expect(runs).toHaveLength(3);
    await runCampaign(id);
    expect(sent).toHaveLength(60);
    expect(new Set(sent).size).toBe(60);
    const c = await summary(id);
    expect(c).toMatchObject({ status: "COMPLETED", total: 60, sentToday: 60 });
    expect(c.recipients.SENT).toBe(60);
    expect(await db.whatsAppMessage.count({ where: { orderRef: id, kind: "campaign" } })).toBe(60);
  });

  it("keeps to the daily limit and continues the next day", async () => {
    const { id } = await start(phones(30), 12);
    expect((await runCampaign(id)).note).toMatch(/Today's limit/);
    await runCampaign(id);
    expect(sent).toHaveLength(12);
    vi.setSystemTime(new Date("2026-12-19T06:00:00Z"));
    await runCampaign(id);
    expect(sent).toHaveLength(24);
  });

  it("keeps all sendings together under Meta's 24-hour limit", async () => {
    account.whatsapp_business_manager_messaging_limit = "TIER_50"; // 37 offers
    const { id } = await start(phones(60));
    expect((await runCampaign(id)).note).toMatch(/37 offers/);
    expect(sent).toHaveLength(37);
  });

  it("does not send at night", async () => {
    vi.setSystemTime(new Date("2026-12-18T16:00:00Z"));
    const { id } = await start(phones(3));
    expect((await runCampaign(id)).note).toMatch(/9 am/);
    expect(sent).toHaveLength(0);
  });

  it("leaves out opted-out people, earlier recipients, duplicates and bad numbers", async () => {
    const [a, b, c, d] = phones(4);
    await db.whatsAppOptOut.create({ data: { phone: `+91${a}`, source: "staff" } });
    const first = await start([b]);
    await runCampaign(first.id);
    const audience = { type: "file" as const, fileName: "", numbers: [a, b, c, c, d, "123"] };
    expect((await store.resolveAudience(audience, "diwali")).counts).toEqual({
      ready: 2,
      duplicates: 1,
      invalid: 1,
      optedOut: 1,
      alreadySent: 1,
    });
    // Someone who opts out after the campaign was made is skipped when their turn comes.
    const second = await start(audience.numbers);
    await db.whatsAppOptOut.create({ data: { phone: `+91${c}`, source: "reply" } });
    await runCampaign(second.id);
    expect(sent).toEqual([`+91${b}`, `+91${d}`]);
    expect((await summary(second.id)).recipients.SKIPPED).toBe(1);
  });

  it("reads contacts by group, including contacts without a group", async () => {
    const [a, b, c] = phones(3);
    await db.phoneContact.createMany({
      data: [
        { phone: `+91${a}`, phoneKey: a, group: "Reseller" },
        { phone: `+91${b}`, phoneKey: b, group: "Friend" },
        { phone: `+91${c}`, phoneKey: c },
      ],
    });
    const ready = async (groups: string[]) => (await store.resolveAudience({ type: "groups", groups }, "diwali")).phones;
    expect(await ready(["Reseller"])).toEqual([`+91${a}`]);
    expect((await ready(["Reseller", "__none"])).sort()).toEqual([`+91${a}`, `+91${c}`]);
  });

  it("never sends again after an unclear answer or a cut-off run", async () => {
    answer = () => Promise.reject(new Error("socket closed"));
    const { id } = await start(phones(3));
    await runCampaign(id);
    answer = ok;
    await runCampaign(id);
    expect(sent).toHaveLength(3);
    expect((await summary(id)).recipients.UNKNOWN).toBe(3);

    const cut = await start(["9700000001"]);
    await db.whatsAppCampaignRecipient.updateMany({ where: { campaignId: cut.id }, data: { status: "SENDING" } });
    await runCampaign(cut.id);
    expect(sent).toHaveLength(3);
    expect(await summary(cut.id)).toMatchObject({ status: "COMPLETED", recipients: { UNKNOWN: 1 } });
  });

  it("pauses on an account problem and sends to the same people after resume", async () => {
    answer = metaError(131042);
    const { id } = await start(phones(5));
    await runCampaign(id);
    expect(await summary(id)).toMatchObject({ status: "PAUSED", lastError: "error 131042", recipients: { PENDING: 5 } });
    answer = ok;
    await store.changeCampaign(id, "resume");
    await runCampaign(id);
    expect(await summary(id)).toMatchObject({ status: "COMPLETED", lastError: null, recipients: { SENT: 5 } });
  });

  it("pauses when quality drops, the template is no longer approved, or 20 in a row fail", async () => {
    account.quality_rating = "YELLOW";
    const { id } = await start(phones(40));
    await runCampaign(id);
    expect((await summary(id)).lastError).toMatch(/yellow quality/);

    account.quality_rating = "GREEN";
    liveTemplate = { ...template, status: "PAUSED" };
    await store.changeCampaign(id, "resume");
    await runCampaign(id);
    expect((await summary(id)).status).toBe("PAUSED");
    expect(sent).toHaveLength(0);

    liveTemplate = template;
    answer = metaError(131026);
    await store.changeCampaign(id, "resume");
    await runCampaign(id);
    expect(sent).toHaveLength(20);
    expect((await summary(id)).lastError).toMatch(/20 messages in a row/);
    expect(await store.campaignProblems(id)).toEqual([{ reason: "error 131026", count: 20 }]);
  });

  it("tries again later when WhatsApp is busy", async () => {
    answer = metaError(130429);
    const { id } = await start(phones(2));
    expect((await runCampaign(id)).note).toMatch(/busy/);
    expect((await summary(id)).status).toBe("RUNNING");
    answer = ok;
    await runCampaign(id);
    expect((await summary(id)).recipients.SENT).toBe(2);
  });

  it("stop ends it and frees the people who were not messaged", async () => {
    const { id } = await start(phones(15), 5);
    await runCampaign(id);
    await store.changeCampaign(id, "stop");
    await runCampaign(id);
    expect(sent).toHaveLength(5);
    expect(await summary(id)).toMatchObject({ status: "STOPPED", recipients: { SENT: 5, SKIPPED: 10 } });
    await expect(store.changeCampaign(id, "resume")).rejects.toThrow();
    const again = await store.resolveAudience({ type: "file", fileName: "", numbers: phones(15) }, "diwali");
    expect(again.counts).toMatchObject({ ready: 10, alreadySent: 5 });
  });
});
