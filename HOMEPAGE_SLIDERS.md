# Homepage Sliders

Admin page: `/customer-settings` (sidebar: **Homepage Sliders**). It manages the banner slides on the
customer storefront home page and, with the panel switch at the top, the reseller panel home page.

## Data

- Customer slides: `HomepageSlider` collection. Reseller slides: `ResellerSlider`, which has the same shape.
- Each slide has a desktop image (`imageUrl`/`imagePath`, required) and an optional mobile image
  (`mobileUrl`/`mobilePath`), plus an optional title and subtitle.
- Images are stored in Firebase Storage. The `*Path` fields let the page delete the file.
- With no mobile image, phones show the desktop image.

Recommended sizes: desktop 2520 × 960 (21:8), mobile 1080 × 1350 (4:5).

## Add

The left form needs a desktop image. A mobile image is optional.

## Edit (added 2026-12-23)

Each banner card has an **Edit** button. It fills the left form with that banner and highlights the card.

- Title and subtitle can be changed. An empty field clears it.
- **Change Desktop Banner** replaces the desktop image. With no new file, the current one is kept.
- **Add / Change Mobile Banner** adds or replaces the phone image. **Remove** drops it, so phones fall
  back to the desktop image.
- **Save Changes** uploads only the new files and then updates the row with `updateHomepageSlider`.
  Replaced images are then deleted from storage. If the save fails, the new uploads are deleted again.
- **Cancel**, switching panel, or deleting the banner being edited leaves edit mode.

Permission: `homepageSliders.edit`. It is new as of 2026-12-23. Roles saved before that get it by
default if they can use the page, until the role is saved again. It also allows image uploads.

No schema change, so no `prisma db push` is needed.
