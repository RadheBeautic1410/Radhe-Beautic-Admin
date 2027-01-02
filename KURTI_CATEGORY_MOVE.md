# Moving a kurti to another category

On a kurti page (`/catalogue/<category>/<code>`, e.g. `/catalogue/p49/p490005`), the **🔄 Migrate Product Category** card moves the kurti (all sizes or only the ticked sizes) to another category under a new code.

## Price step (added 2026-12-22)

**Save Migration** opens an **Update price for the move** dialog before anything changes:

- **Selling price (reseller)**: filled with the new category's selling price, or the kurti's current one if the category has none.
- **Actual purchase price**: filled with the kurti's own actual price, because the actual price belongs to each kurti and is printed on the label.
- **Customer price (optional)**: filled with the new category's customer price, or the kurti's current one.
- Under each box, the dialog shows the current price and the new category's price.

Selling and actual prices are required. **Move & save prices** generates the new code and does the move. The new code is saved with these prices.

## How it is saved

- `categoryChange` in `src/actions/kurti.ts` takes an optional `prices` object and checks it before changing anything.
- The new code gets its **own** `Prices` row. The old row stays with the old code and its past sales, which matters on a partial move because the old code keeps selling.
- No schema change, so no `prisma db push` is needed.

Note: saving the category later in `/catalogue` still pushes the category's selling, customer and big-size prices to all of its kurtis (see category price sync). Prices typed here can be overwritten that way.
