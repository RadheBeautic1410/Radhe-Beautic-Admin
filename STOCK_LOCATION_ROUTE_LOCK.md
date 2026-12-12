# Stock Location - Location Lock

Pages that work on one stock location (Showroom, 1st Floor, Shop 316, Godown) reset to their
default location every time they are opened. A user who left the page mid-work and came back
could scan, move or sell against the wrong location without noticing.

Each of these pages now has a **Lock location** button next to its location buttons.

## Behaviour

- **Lock** saves the current choice; the location buttons are then disabled.
- The lock comes back every time that user opens the page again.
- **Locked - tap to unlock** clears it.
- The lock is per user and per page: saved in the browser under
  `location-lock:<page>:<userId>`. Other logins are not affected. It does not follow the
  user to another device or browser.

## Where it is

| Page | What is locked | Lock key `<page>` |
|---|---|---|
| `/godown` Stock Location move | From ➡️ To pair | `godown` |
| `/addstock` Add Stock | Add to | `addStock` |
| `/sell` Sell | Selling from (only logins with `stockLocation.anyLocation`; shop logins are already fixed to their shop) | `sell` |
| `/hall-sales` Hall Sales | Taking stock from (also used after each bill resets) | `hallSales` |
| `/stock-location` Stock by Location | Selected location (also what Clear Location clears) | `stockLocation` |
| `/stock-returns/new` New Stock Return | Take from | `stockReturn` |
| Catalogue Clear Stock dialog | What to clear (All / one location) | `clearStock` |

Shop logins on `/godown`: a lock is kept only if its route includes the shop's own location;
otherwise it is dropped. On `/stock-location`, a lock wins over the shop's own location.

Not covered (choice is made per piece/order, not once per page): order packing pickers
(`StockLocationPicker`, customer orders, packing dialog), the restock per-location grid, and the
"Found at" filter on the missing list. `/sellRetailer` takes its location from the selected shop.

## Code

- `src/hooks/use-location-lock.ts` - `useLocationLock(page, validate)`, `asStockLocation`
- `src/app/(protected)/_components/godown/location-lock-button.tsx` - `LocationLockButton`
- Each page above wires the hook to its location state.

No database change and no deploy step beyond the normal build.
