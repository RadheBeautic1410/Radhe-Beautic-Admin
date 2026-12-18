# Supplier codes on barcode labels

Each supplier (Party) can have a 4-digit code. Barcode labels for that supplier's designs print a
number at the top: the supplier code followed by (purchase price + 100) ÷ 10. Labels
printed before this rule (changed 2026-12-15) show the purchase price ÷ 10, without the extra ₹100.

| Supplier code | Actual purchase price | Printed |
| --- | --- | --- |
| 1245 | 700 | `124580` |
| 1245 | 695 | `124579` (rounded down) |
| 1245 | 1250 | `1245135` (3 digits from ₹900) |
| 1245 | 85 | `124518` |

If the supplier has no code, or the design has no purchase price (or it is under ₹10), the label
prints exactly as before, with no number at the top.

The purchase price is each design's own **Actual Purchase Price** from the upload form. The category's
actual price is used only when that field is left empty or 0, and saving a category does not change
its designs' actual prices.

## Where things live

- **Rule:** `src/lib/labelTag.ts` (`buildLabelTag`), tested in `src/lib/__tests__/labelTag.test.ts`.
- **Data:** `Party.code` (optional string). It is kept unique by `setPartyCode` in
  `src/actions/party.ts`, not by a database index: a Mongo unique index would reject the many
  parties that have no code.
- **Add supplier:** the button on `/parties` (needs `parties.edit`) adds a supplier by name, with an
  optional 4-digit code. Duplicate names (any letter case) and used codes are refused.
- **Admin page:** `/parties` ("Suppliers" under Products). It needs `parties.view`, and saving a
  code needs `parties.edit`. A filter shows the suppliers without a code.
- **Lookup:** `getKurtiLabelTag(code)` in `src/actions/party.ts`. It reads the kurti's `party` (the
  name, matched case-insensitively to `Party.normalizedLowerCase`) and its `actualPrice`.
- **Printing:** every label download goes through `src/lib/barcodePdf.ts`
  (`downloadBarcodePdf` / `fetchBarcodePdf`), which adds `&tag=` to the Render server's
  `/generate-pdf2`. This covers upload, edit kurti (full stock), restock and custom barcode.
- **Render server** (`Radhe-Beutic-Server/server.js`, `/generate-pdf2`): with a `tag`, it moves the
  barcode down 13pt and prints the tag in bold 10pt at the top. With no `tag`, the label is
  unchanged.

The tag is worked out when the label is printed, so changing a supplier's code or a design's price
changes the labels printed after that.

## Deploy

1. Deploy the Render server first, since it ignores a missing `tag` and older callers keep working.
2. Run `npx prisma db push` to add `Party.code` and its index.
3. Deploy the admin app, then fill in codes on **Suppliers**.
