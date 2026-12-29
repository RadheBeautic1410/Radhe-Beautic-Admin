# Offers

Offers are managed on the admin **Offers** page (`/offers`) and shown on the customer site.
An offer applies once the cart holds its quantity of pieces from its categories.

## Free shipping

Each offer has a **Free Shipping** switch (off by default).

- When the cart reaches the quantity of an offer with the switch on, the **whole order** ships
  free, including pieces outside the offer.
- **Online payment only.** COD orders always pay the COD delivery charge.
- Works for cart checkout and Buy Now. The reseller panel does not use it.
- If offers overlap, any qualifying one with the switch on is enough, whichever sets the price.
- An unpaid order keeps the shipping it was created with, even if the switch changes later.

### What the customer sees

| Place | Shown |
| --- | --- |
| Offer card | Green "Free Shipping on online payment" badge |
| Offer's product page | "Free shipping on 3+ pieces with online payment" |
| Cart | Shipping crossed out and FREE, or "Add 1 more piece..." |
| My Orders | Shipping crossed out and FREE |

### What the admin sees

Customer Orders shows the amount waived. Business Analytics totals it under online orders.

### Data

- `Offer.freeShipping`: missing on old offers, treated as off.
- `CustomerOrder.shippingDiscount`: shipping waived. `shippingCharge` is then 0, so
  `total + shippingCharge` is still what the customer pays.

Both fields are optional and have no index, so no `prisma db push` is needed. Each project
needs `prisma generate` (runs on install).

### Code

- Rule: `lib/free-shipping.ts` (customer), used by both the cart display and order creation.
- Charging: `src/action/order-actions.ts` (customer). The server works out shipping itself and
  never takes it from the browser.
- Admin: `src/actions/offer.ts`, `src/app/(protected)/offers/page.tsx`.

Deploy the customer site first, then the admin panel, so the switch works as soon as it appears.
