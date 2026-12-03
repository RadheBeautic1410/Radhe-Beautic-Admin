# Stock Returns (goods returned to a supplier)

Admin module at **Stock → Stock Returns** (`/stock-returns`). Use it when pieces go back to a vendor/supplier.
It reduces stock and keeps a record of what went back.

## Flow

1. **New Return** (`/stock-returns/new`)
   - Pick the **supplier** (Party list; it fills in from the first design scanned), a **reason** and an optional note.
   - Choose **Take from**: Showroom / 1st Floor / Shop 316 / Godown (default Godown). Each line keeps the location it was scanned with.
   - **Scan a barcode with size** (`JR41223XL`) to add 1 piece.
   - **Scan or type a design code only** (`JR41223`) to open the size picker. From there you can add a **full set** (1 of each size), **All pieces**, or any count per size.
   - Lines can be changed with +/−, their rate edited (defaults to the design's `actualPrice`), or removed.
   - Lines listed under a different supplier than the one picked are highlighted.
   - The draft is kept in the browser's localStorage until it is saved.
   - Stock changes only when the return is saved (**Save return** → confirm).
2. **Save**: `createStockReturn` in `src/actions/stock-return.ts` does the following in one Mongo transaction:
   - Re-checks stock and deducts each line with `deductFromLocation`. All or nothing: if any line lacks stock, nothing is saved.
   - Refuses to return pieces that are reserved for orders (`reservedSizes`).
   - Drops size rows that reach 0, lowers `countOfPiece`, and lowers `Category.countTotal`.
   - Creates `StockReturn` with a running `returnNo`.
   - Logs each size in `StockMovement` with `toLocation: "RETURNED"`.
3. **History** (`/stock-returns`)
   - Filter by date (IST), supplier and status.
   - View a return, or **Print** a return slip to hand over with the parcel.
4. **Cancel**: needs the `stockReturns.cancel` permission.
   - Puts every piece back at the location it was taken from, and logs it in StockMovement as `RETURNED → location`.
   - Marks the record CANCELLED (it is never deleted).

## Permissions

`stockReturns.view`, `stockReturns.create` and `stockReturns.cancel` live in `src/lib/permissions/registry.ts`. The menu lists ADMIN by default. Give the permissions to other roles from Roles & Permissions.

## Deploy

New `StockReturn` model and `StockReturnItem` type in `prisma/schema.prisma`, so run `npx prisma db push` (MongoDB, additive).

## Status

- 2026-12-03: first version built: scan / full set / history / print / cancel.
