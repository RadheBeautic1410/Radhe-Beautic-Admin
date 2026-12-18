# WhatsApp Templates (festival / offer messages)

Admin page **Customer → WhatsApp Templates** (`/whatsapp-templates`). Staff write an offer message,
submit it to Meta for approval, see its status and send a test to one phone.

## To fix in Meta before bulk sending

Checked on 2026-12-16. The page shows the live status of both at the top.

- [ ] **Display name approved.** "Radhe Beautic" was DECLINED. On 2026-12-16 we submitted **"Radhe Beautic Kurtis"**
      through the API (`POST /<phone id>?new_display_name=...`); `new_name_status` was PENDING_REVIEW.
      **After approval, register the number again within 14 days** (`POST /<phone id>/register` with the 6-digit PIN),
      or the name has to be reviewed again. If declined, show the exact name on the website and Facebook Page, then
      appeal. Meta allows 10 name changes per 30 days. The account's messaging limit read TIER_2K on 2026-12-16.
- [ ] **"messages" webhook field on.** Until then there is no delivered / read status, and "Stop offers" replies
      do not reach us. developers.facebook.com → the app → WhatsApp → Configuration → Webhook fields →
      subscribe to **messages**. Background: `WHATSAPP_WEBHOOK.md`.

Also decide / do before a big campaign:

- [ ] **Separate number for marketing?** Offers now use the same number as order updates, so blocks and reports
      could stop order messages too.
- [ ] **Group the contacts.** On 2026-12-16 only 96 of about 13,560 Phone Contacts had a group (Reseller).

## What the page does

- **New template**: name, language (English / Gujarati / Hindi), optional image (JPG or PNG under 4 MB), message,
  footer, link button and a "Stop offers" button, with a live preview. Always submitted as category MARKETING.
  Variables such as `{{1}}` are refused, because we do not have customer names.
- **Refresh status**: reads every template and the account status from Meta again.
- **Send test**: one approved marketing template to one number. Logged in `WhatsAppMessage` as `templateTest`.
- **Copy to new**: starts a new template from an old one. The image has to be chosen again.
- Order message templates are hidden until the tick box is used, and cannot be test-sent or copied.

Templates are not saved in our database; Meta is the only record. Editing and deleting are done in
WhatsApp Manager.

## Files

| Part | File |
| --- | --- |
| Form rules, Meta payload, account status | `src/lib/whatsapp-templates.ts` (tests in `src/lib/__tests__/whatsapp-templates.test.ts`) |
| Calls to Meta | `src/lib/whatsapp-templates-api.ts` |
| API | `src/app/api/whatsapp/templates/route.ts`, `.../templates/test/route.ts` |
| Page | `src/app/(protected)/whatsapp-templates/` |

## Permissions

`whatsappTemplates.view`, `whatsappTemplates.create`, `whatsappTemplates.sendTest`. Default: ADMIN only.

## Deploy

No database change. Uses `WHATSAPP_ACCESS_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, which must be set on the admin
app's hosting. `WHATSAPP_BUSINESS_ACCOUNT_ID` is optional (defaults to our account, 2989919091357461).

## Next: part 2, bulk sending

Not built. Contact groups as the audience, daily limits, an automatic "Stop offers" opt-out list, and results.
Start after both Meta fixes above. `scripts/whatsapp-campaign.mjs` has batching and no-double-send logic to reuse.

## Log

- 2026-12-16: first template made from the page, `wedding_season_2026` (image, link and "Stop offers" buttons). Meta
  approved it the same day. One test was sent from the page and accepted by Meta; arrival on the phone to be confirmed.
