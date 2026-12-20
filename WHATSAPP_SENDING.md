# WhatsApp Sending (one offer to many people)

Admin page **Customer → WhatsApp Sending** (`/whatsapp-campaigns`). Staff send an approved marketing template to
Phone Contacts groups or to the numbers in an Excel / CSV file, and see the results. Templates are made on the
WhatsApp Templates page (`WHATSAPP_TEMPLATES.md`, which also lists what is still to fix in Meta).

## How staff use it

1. **New sending** → select a message (only approved marketing templates without variables are listed).
2. Choose **contact groups**, or **Excel file** (`.xlsx` or `.csv`, first sheet, up to 20,000 numbers). With a heading
   such as Mobile, Phone or WhatsApp only that column is read; without one, every cell that looks like a number.
3. The page counts who will get it, and who is left out: already got this template, asked to stop offers, repeated,
   not a valid Indian mobile.
4. Set the most messages per day (500 to start with), check the summary and cost, and send.
5. **Pause / Continue / Stop**. Stop is final; the people who were left can be chosen again in a new sending.

The page can be closed. An open page sends at once; otherwise the cron job continues every 5 minutes.

## Rules

- Sends only from 9 am to 8 pm India time.
- All sendings together use at most 75% of Meta's 24-hour limit (1,500 at TIER_2K). The rest is for order messages.
- **Nobody gets the same template twice**, also across sendings. To send the same offer again, copy the template to a
  new name. When WhatsApp gives no clear answer, the number becomes UNKNOWN and is not tried again.
- The sending pauses itself when Meta's quality is yellow or red, the template is no longer approved, Meta refuses for
  an account reason (payment, token, block), or 20 messages in a row fail. The reason is shown on the card.
- When WhatsApp is busy it tries the same number again later, at most 5 times.
- **Stop offers**: the button, or a reply of "stop" / "unsubscribe", adds the number to the opt-out list and confirms it
  to the person. This needs the "messages" webhook field. Until it is on, staff add numbers on the page by hand.
  Only numbers added by staff can be removed on the page. Order updates still go to these people.
- Delivered / read also need that webhook; until then the page shows "Not known".
- The cost is an estimate: ₹0.8631 per message + 18% GST (`PRICE_PER_MESSAGE`). Meta's bill is final.

## Spending and limits

The section at the top of the page shows:

- **Money spent** today, this month and last month, split into offers and order updates, plus a day-by-day list.
  These are Meta's own figures (`pricing_analytics`), before GST; the month is also shown with 18% GST. Meta can be a
  few hours late. It covers everything sent from the account, not only this page.
- **Last 24 hours**: offers sent against our offer limit, and people messaged against Meta's limit.

The cost on each sending card is our estimate, because Meta does not report cost per sending.

## Files

| Part | File |
| --- | --- |
| Rules, number reading, limits, Meta error codes | `src/lib/whatsapp-campaigns.ts` |
| Audience, create, list, pause / continue / stop | `src/lib/whatsapp-campaign-store.ts` |
| Sending (database lock, limits, retries) | `src/lib/whatsapp-campaign-runner.ts` |
| Spending and 24-hour use | `src/lib/whatsapp-usage.ts`, `src/app/api/whatsapp/usage/route.ts` |
| Opt-out list | `src/lib/whatsapp-opt-out.ts`, `src/app/api/whatsapp/webhook/route.ts` |
| API | `src/app/api/whatsapp/campaigns/`, `src/app/api/whatsapp/opt-outs/` |
| Cron job | `src/app/api/cron/whatsapp-campaigns/route.ts`, schedule in `vercel.json` |
| Page | `src/app/(protected)/whatsapp-campaigns/` |

Models: `WhatsAppCampaign`, `WhatsAppCampaignRecipient`, `WhatsAppOptOut`. Each accepted message is also in
`WhatsAppMessage` with kind `campaign` and `orderRef` = campaign id.

## Permissions

`whatsappCampaigns.view` and `whatsappCampaigns.send`. Default: ADMIN only. Give other staff access in Roles & Permissions.

## Deploy

1. `npx prisma db push` on the live database (new models and indexes).
2. `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` on the admin app's hosting.

## Tests

`npx vitest run whatsapp`. The sending tests need a local MongoDB replica set and are skipped without it; the command is
at the top of `src/lib/__tests__/whatsapp-campaign-runner.test.ts`. They use a fake Meta, so nothing is sent.

`scripts/whatsapp-campaign.mjs` (sending from a computer) does not know this page's history or opt-out list. Use the page.
