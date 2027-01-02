# Tasks (work the admin gives to staff)

The admin creates a task from the catalogue, for example "move these kurtis to P52", "change the price of category P49" or "return this kurti to the supplier". Staff see it on **Tasks → Tasks** (`/tasks`), do the work on the usual pages and mark it done.
Nobody is assigned. Anyone allowed to change a task's status can pick it up, and every change records who made it and when.

A task only **describes** the work. Marking it done does not change prices, categories or stock.

## Creating a task (only from the catalogue, no separate page)

- **`/catalogue`**: the row ⋮ menu (card and table view) → **Create task** for the **whole category**.
  Options: Change price, Move to another category, Return to supplier, Move to floor / location, Hide for customers, Show for customers, Other.
- **`/catalogue/<category>/page/<n>`**:
  - The ⋮ button on each kurti card → **Create task** for that code.
  - Tick several cards (on any page) → **📋 Create task (N)** next to "Delete Selected", for all of them in one task. Codes can be removed in the dialog.
  - Options: Move to another category, Change price, Return to supplier, Move to floor / location, Other.
- The KurtiPicCard ⋮ also shows wherever that card is used (e.g. catalogue search results).
- The dialog (`src/app/(protected)/_components/task/CreateTaskDialog.tsx`) asks for:
  - the values the type needs: target category (searchable list), new selling / actual / customer price (at least one), or the target location;
  - optional instructions (required for "Other"), priority (Normal / 🔥 Urgent) and due date (IST day).
- `createTask` in `src/actions/task.ts` checks that the codes and categories exist and gives the task a running `taskNo`.

## Working the list (`/tasks`)

- Tabs: **Pending, In progress, Done, Cancelled**, each with a count. Search by kurti code, category or `#no`.
- **Type** chips (All types, Move to another category, Change price, …) filter the list; each chip shows its count in the current tab, and the tab counts follow the chosen type.
- The page uses the full width; on wide screens tasks show in two columns.
- Kurti tasks show each code as a small photo tile (first visible image) linking to the kurti page; "No photo" if it has none.
- Open tasks are sorted urgent first, then by nearest due date, then oldest. Overdue tasks get a red tag.
- Category and code chips link to the catalogue pages.
- **Start** (Pending → In progress), **Put back** (In progress → Pending), **Mark done** (with an optional note, e.g. "returned in slip #42"): need `tasks.updateStatus`.
- **Cancel** an open task (with a reason) and **Reopen** a done or cancelled task: need `tasks.cancel`.
- **History** on each card lists every status change with its user, time and note.
- Done and Cancelled tabs show the latest 200 tasks.

## Permissions

These live in `src/lib/permissions/registry.ts`, module `tasks`:

| Key | Default (legacy roles) |
| --- | --- |
| `tasks.view` | roles listed on the menu: ADMIN, UPLOADER, SELLER, SHOP_SELLER, SELLER_MANAGER |
| `tasks.create` | ADMIN (does not need the Tasks menu) |
| `tasks.updateStatus` | same roles as view |
| `tasks.cancel` | ADMIN |

Roles already saved with explicit permissions get these defaults until they are saved again (`since` 2026-12-09). Change them from Roles & Permissions.

## Deploy

The schema gains a new `Task` model and a `TaskStatusChange` type in `prisma/schema.prisma`, so run `npx prisma db push` (MongoDB, additive).

## Status

- 2026-12-09: first version: create from the catalogue (category menu, kurti card menu, bulk selection) and the `/tasks` list with status flow and history.
- 2026-12-22: type filter, full-width two-column layout, small kurti photos on kurti tasks.
- Not built yet: a one-click "Apply" for price and category tasks, a pending count badge on the sidebar or catalogue rows, and WhatsApp alerts for urgent tasks.
