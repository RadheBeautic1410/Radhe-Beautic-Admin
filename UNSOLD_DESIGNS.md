# Not Sold Designs

Report at **Reports → Not Sold Designs** (`/unsold-designs`): designs that are in stock now but had no sale in the chosen period.

## Filters

- **Period**: last 10 days by default (today included). Quick buttons for 10, 15, 30, 60 and 90 days, or pick custom From / To dates and press **Show** (at most 366 days). Days are IST.
- **Category**: lists the categories that have unsold designs, with counts.
- **Include designs added after the From date**: off by default, because a design uploaded after the period began has not had the full period to sell. A design that got its code from a category move after the From date counts as added too.
- **Sort**: most pieces, oldest design, newest design, or code.

## What counts

- A sale is anything in Sales by Location: shop and hall bills, `/sell` scans, order bills and accepted customer orders. Returned parcels (RTO) are not sales. Untracked bill lines have no code, so they cannot be matched to a design.
- Stock is always **today's** stock, even when the period is in the past.
- Deleted designs, designs with 0 pieces and test codes (`TES…`) are left out.
- Designs restocked in the period are still listed. Stock additions are not used to hide or tag designs, because a stock re-scan logs every piece as an addition (29-30 December 2026: about 12,800 pieces). The dead stock list in Analytics does skip designs with recent additions, so the two can differ.
- **Last sold** is the last sale at any time under the same code ("Never" if none). It loads for the page on screen only, to avoid scanning the whole sales history.

## Code

- `src/data/unsold-designs.ts`, `src/app/api/reports/unsold-designs/route.ts`, `src/app/(protected)/unsold-designs/page.tsx`
- Permission: `unsoldDesigns.view` (ADMIN by default; give it to other roles from Roles & Permissions).
- No schema change, so no `prisma db push` is needed.

## Status

- 2027-01-02: first version.
