"use server";

import { db } from "@/src/lib/db";
import { currentUser } from "@/src/lib/auth";
import { checkPermission, permissionError } from "@/src/lib/permissions/server";
import { STOCK_LOCATIONS } from "@/src/lib/godown";
import {
  TASK_TYPES_FOR_SCOPE,
  TaskPriority,
  TaskScope,
  TaskStatus,
  TaskType,
  isTaskStatus,
  isTaskType,
} from "@/src/lib/tasks";

// Tasks the admin creates from the catalogue for the staff. A task only says
// what to do; staff do the work on the usual pages and move the status along on
// /tasks. Every status change is kept in `history` with who did it.

export type CreateTaskInput = {
  type: TaskType;
  scope: TaskScope;
  /** Category name (CATEGORY scope, or where the codes were picked). */
  category?: string;
  kurtiCodes?: string[];
  targetCategory?: string;
  newSellingPrice?: number | string | null;
  newActualPrice?: number | string | null;
  newCustomerPrice?: number | string | null;
  toLocation?: string;
  details?: string;
  priority?: TaskPriority;
  /** YYYY-MM-DD, India date. */
  dueDate?: string;
};

export type TaskFilter = {
  status?: TaskStatus;
  /** Matches a kurti code, a category or the task number. */
  search?: string;
  /** Only tasks of this type; left out means every type. */
  type?: TaskType;
};

const MAX_CODES = 200;
const MAX_DETAILS = 1000;
/** Done / cancelled tasks shown per tab; open tasks are always shown in full. */
const CLOSED_LIMIT = 200;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const toPrice = (v: unknown): number | null => {
  if (v === null || v === undefined || String(v).trim() === "") return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : NaN;
};

const findCategory = (name: string) =>
  db.category.findFirst({
    where: { normalizedLowerCase: name.trim().toLowerCase(), isDeleted: false },
    select: { name: true },
  });

/** Category names for the "move to" picker. */
export const getTaskCategoryOptions = async () => {
  const denied = await permissionError("tasks.create");
  if (denied) return { error: denied.error, categories: [] as string[] };
  const rows = await db.category.findMany({
    where: { isDeleted: false },
    select: { name: true },
    orderBy: { name: "asc" },
  });
  return { categories: rows.map((r) => r.name) };
};

export const createTask = async (input: CreateTaskInput) => {
  const denied = await permissionError("tasks.create");
  if (denied) return { error: denied.error };

  const type = input?.type;
  const scope: TaskScope = input?.scope === "KURTI" ? "KURTI" : "CATEGORY";
  if (!isTaskType(type) || !TASK_TYPES_FOR_SCOPE[scope].includes(type)) {
    return { error: "Choose what needs to be done" };
  }

  const details = String(input.details ?? "").trim();
  if (details.length > MAX_DETAILS) return { error: `Instructions can be at most ${MAX_DETAILS} characters` };
  if (type === "OTHER" && !details) return { error: "Write what needs to be done" };

  try {
    let category: string | null = null;
    let kurtiCodes: string[] = [];

    if (scope === "CATEGORY") {
      const cat = input.category ? await findCategory(input.category) : null;
      if (!cat) return { error: "Category not found" };
      category = cat.name;
    } else {
      kurtiCodes = Array.from(
        new Set((input.kurtiCodes || []).map((c) => String(c || "").trim().toUpperCase()).filter(Boolean))
      );
      if (!kurtiCodes.length) return { error: "Pick at least one kurti" };
      if (kurtiCodes.length > MAX_CODES) return { error: `At most ${MAX_CODES} kurtis per task` };
      const found = await db.kurti.findMany({
        where: { code: { in: kurtiCodes }, isDeleted: false },
        select: { code: true, category: true },
      });
      const foundCodes = new Set(found.map((k) => k.code.toUpperCase()));
      const missing = kurtiCodes.filter((c) => !foundCodes.has(c));
      if (missing.length) return { error: `No product found for ${missing.join(", ")}` };
      const cats = Array.from(new Set(found.map((k) => k.category)));
      category = input.category?.trim() || (cats.length === 1 ? cats[0] : null);
    }

    let targetCategory: string | null = null;
    if (type === "MOVE_CATEGORY") {
      const target = input.targetCategory ? await findCategory(input.targetCategory) : null;
      if (!target) return { error: "Choose the category to move to" };
      if (scope === "CATEGORY" && category && target.name.toLowerCase() === category.toLowerCase()) {
        return { error: "Choose a different category to move to" };
      }
      targetCategory = target.name;
    }

    let newSellingPrice: number | null = null;
    let newActualPrice: number | null = null;
    let newCustomerPrice: number | null = null;
    if (type === "CHANGE_PRICE") {
      newSellingPrice = toPrice(input.newSellingPrice);
      newActualPrice = toPrice(input.newActualPrice);
      newCustomerPrice = toPrice(input.newCustomerPrice);
      const prices = [newSellingPrice, newActualPrice, newCustomerPrice];
      if (prices.some((p) => Number.isNaN(p))) return { error: "Prices must be numbers above 0" };
      if (prices.every((p) => p === null)) return { error: "Enter at least one new price" };
    }

    let toLocation: string | null = null;
    if (type === "MOVE_FLOOR") {
      if (!(STOCK_LOCATIONS as string[]).includes(String(input.toLocation))) {
        return { error: "Choose where to move the stock" };
      }
      toLocation = String(input.toLocation);
    }

    let dueDate: Date | null = null;
    if (input.dueDate) {
      if (!DATE_RE.test(input.dueDate)) return { error: "Invalid due date" };
      dueDate = new Date(`${input.dueDate}T23:59:59.999+05:30`);
    }

    const user = await currentUser();
    const now = new Date();
    const data = {
      type,
      scope,
      category,
      kurtiCodes,
      targetCategory,
      newSellingPrice,
      newActualPrice,
      newCustomerPrice,
      toLocation,
      details: details || null,
      priority: input.priority === "URGENT" ? "URGENT" : "NORMAL",
      dueDate,
      status: "PENDING",
      history: [{ status: "PENDING", note: "Created", byId: user?.id ?? null, byName: user?.name ?? null, at: now }],
      createdById: user?.id ?? null,
      createdByName: user?.name ?? null,
    };

    // taskNo is the next number; two admins saving at once can collide on the
    // unique index, so try again with the following number.
    for (let attempt = 0; attempt < 3; attempt++) {
      const last = await db.task.findFirst({ orderBy: { taskNo: "desc" }, select: { taskNo: true } });
      try {
        const task = await db.task.create({ data: { ...data, taskNo: (last?.taskNo || 0) + 1 } });
        return { success: `Task #${task.taskNo} created`, task };
      } catch (e: any) {
        if (e?.code !== "P2002") throw e;
      }
    }
    return { error: "Could not number the task, please try again" };
  } catch (e) {
    console.error("createTask:", e);
    return { error: "Failed to create the task" };
  }
};

export const getTasks = async (filter: TaskFilter = {}) => {
  const denied = await permissionError("tasks.view");
  if (denied) return { error: denied.error };
  try {
    const search = String(filter.search || "").trim();
    const where: any = {};
    if (search) {
      const num = parseInt(search.replace(/^#/, ""), 10);
      where.OR = [
        { kurtiCodes: { has: search.toUpperCase() } },
        { category: { equals: search, mode: "insensitive" } },
        { targetCategory: { equals: search, mode: "insensitive" } },
        ...(Number.isFinite(num) && String(num) === search.replace(/^#/, "") ? [{ taskNo: num }] : []),
      ];
    }

    const status = isTaskStatus(filter.status) ? filter.status : "PENDING";
    const type = isTaskType(filter.type) ? filter.type : null;
    const open = status === "PENDING" || status === "IN_PROGRESS";
    // Status tab counts follow the type filter; type chip counts follow the status tab.
    const typed = type ? { ...where, type } : where;
    const [tasks, grouped, groupedTypes] = await Promise.all([
      db.task.findMany({
        where: { ...typed, status },
        orderBy: open ? [{ createdAt: "asc" }] : [{ updatedAt: "desc" }],
        take: open ? undefined : CLOSED_LIMIT,
      }),
      db.task.groupBy({ by: ["status"], where: typed, _count: { _all: true } }),
      db.task.groupBy({ by: ["type"], where: { ...where, status }, _count: { _all: true } }),
    ]);

    // Open work: urgent first, then the nearest due date, then the oldest.
    if (open) {
      const due = (t: (typeof tasks)[number]) => (t.dueDate ? t.dueDate.getTime() : Infinity);
      tasks.sort(
        (a, b) =>
          (a.priority === "URGENT" ? 0 : 1) - (b.priority === "URGENT" ? 0 : 1) ||
          due(a) - due(b) ||
          a.createdAt.getTime() - b.createdAt.getTime()
      );
    }

    const counts: Record<TaskStatus, number> = { PENDING: 0, IN_PROGRESS: 0, DONE: 0, CANCELLED: 0 };
    for (const g of grouped) if (isTaskStatus(g.status)) counts[g.status] = g._count._all;
    const typeCounts: Partial<Record<TaskType, number>> = {};
    for (const g of groupedTypes) if (isTaskType(g.type)) typeCounts[g.type] = g._count._all;

    // A small photo for each kurti code the listed tasks name (first visible image).
    const codes = Array.from(new Set(tasks.flatMap((t) => t.kurtiCodes)));
    const images: Record<string, string> = {};
    if (codes.length) {
      const kurtis = await db.kurti.findMany({
        where: { code: { in: codes } },
        select: { code: true, images: true },
      });
      for (const k of kurtis) {
        const list = (k.images ?? []) as { url?: string; is_hidden?: boolean }[];
        const img = list.find((i) => i?.url && !i.is_hidden) ?? list.find((i) => i?.url);
        if (img?.url) images[k.code.toUpperCase()] = img.url;
      }
    }

    return { tasks, counts, typeCounts, images };
  } catch (e) {
    console.error("getTasks:", e);
    return { error: "Failed to load tasks" };
  }
};

/**
 * Moves a task to another status. Starting, putting back and finishing need
 * tasks.updateStatus; cancelling and reopening a closed task need tasks.cancel.
 */
export const updateTaskStatus = async (id: string, status: TaskStatus, note?: string) => {
  const denied = await permissionError(["tasks.updateStatus", "tasks.cancel"]);
  if (denied) return { error: denied.error };
  if (!isTaskStatus(status)) return { error: "Unknown status" };
  const cleanNote = String(note ?? "").trim().slice(0, MAX_DETAILS) || null;
  try {
    const task = await db.task.findUnique({ where: { id }, select: { status: true, taskNo: true } });
    if (!task) return { error: "Task not found" };
    const from = task.status as TaskStatus;
    if (from === status) return { error: "The task already has this status" };

    const closed = from === "DONE" || from === "CANCELLED";
    const needs = status === "CANCELLED" || closed ? "tasks.cancel" : "tasks.updateStatus";
    const check = await checkPermission(needs);
    if (!check.ok) return { error: check.error };

    const user = await currentUser();
    const now = new Date();
    const updated = await db.task.update({
      where: { id },
      data: {
        status,
        completedAt: status === "DONE" ? now : null,
        completedByName: status === "DONE" ? user?.name ?? null : null,
        history: { push: { status, note: cleanNote, byId: user?.id ?? null, byName: user?.name ?? null, at: now } },
      },
    });
    return { success: `Task #${task.taskNo} is now ${status.replace("_", " ").toLowerCase()}`, task: updated };
  } catch (e) {
    console.error("updateTaskStatus:", e);
    return { error: "Failed to update the task" };
  }
};
