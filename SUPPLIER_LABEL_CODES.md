# Supplier codes on barcode labels

Each supplier (Party) can have a 4-digit code. Barcode labels for that supplier's designs print a
number at the top: the supplier code followed by the purchase price ÷ 10.

| Supplier code | Actual purchase price | Printed |
| --- | --- | --- |
| 1245 | 700 | `124570` |
| 1245 | 695 | `124569` (rounded down) |
| 1245 | 1250 | `1245125` (3 digits from ₹1000) |
| 1245 | 85 | `124508` (padded to 2 digits) |

If the supplier has no code, or the design has no purchase price (or it is under ₹10), the label
prints exactly as before, with no number at the top.

## Where things live

- **Rule:** `src/lib/labelTag.ts` (`buildLabelTag`), tested in `src/lib/__tests__/labelTag.test.ts`.
- **Data:** `Party.code` (optional string). It is kept unique by `setPartyCode` in
  `src/actions/party.ts`, not by a database index: a Mongo unique index would reject the many
  parties that have no code.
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
