import { LOCATION_LABELS, StockLocation } from "@/src/lib/godown";

// Shared by the task actions (src/actions/task.ts), the create dialog on the
// catalogue and the /tasks page. See TASKS.md.

export type TaskType =
  | "MOVE_CATEGORY"
  | "CHANGE_PRICE"
  | "RETURN_SUPPLIER"
  | "MOVE_FLOOR"
  | "HIDE_CATEGORY"
  | "SHOW_CATEGORY"
  | "OTHER";

/** CATEGORY: the whole category. KURTI: only the listed codes. */
export type TaskScope = "CATEGORY" | "KURTI";

export type TaskStatus = "PENDING" | "IN_PROGRESS" | "DONE" | "CANCELLED";

export type TaskPriority = "NORMAL" | "URGENT";

export const TASK_STATUSES: TaskStatus[] = ["PENDING", "IN_PROGRESS", "DONE", "CANCELLED"];

export const TASK_TYPE_LABELS: Record<TaskType, string> = {
  MOVE_CATEGORY: "Move to another category",
  CHANGE_PRICE: "Change price",
  RETURN_SUPPLIER: "Return to supplier",
  MOVE_FLOOR: "Move to floor / location",
  HIDE_CATEGORY: "Hide for customers",
  SHOW_CATEGORY: "Show for customers",
  OTHER: "Other",
};

export const TASK_TYPE_EMOJI: Record<TaskType, string> = {
  MOVE_CATEGORY: "🔀",
  CHANGE_PRICE: "💲",
  RETURN_SUPPLIER: "↩️",
  MOVE_FLOOR: "⬇️",
  HIDE_CATEGORY: "🙈",
  SHOW_CATEGORY: "👁️",
  OTHER: "📝",
};

/** Which task types make sense for a whole category vs. some kurtis. */
export const TASK_TYPES_FOR_SCOPE: Record<TaskScope, TaskType[]> = {
  CATEGORY: [
    "CHANGE_PRICE",
    "MOVE_CATEGORY",
    "RETURN_SUPPLIER",
    "MOVE_FLOOR",
    "HIDE_CATEGORY",
    "SHOW_CATEGORY",
    "OTHER",
  ],
  KURTI: ["MOVE_CATEGORY", "CHANGE_PRICE", "RETURN_SUPPLIER", "MOVE_FLOOR", "OTHER"],
};

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  PENDING: "Pending",
  IN_PROGRESS: "In progress",
  DONE: "Done",
  CANCELLED: "Cancelled",
};

export const isTaskType = (v: unknown): v is TaskType =>
  typeof v === "string" && v in TASK_TYPE_LABELS;

export const isTaskStatus = (v: unknown): v is TaskStatus =>
  typeof v === "string" && (TASK_STATUSES as string[]).includes(v);

export type TaskStatusChange = {
  status: TaskStatus;
  note: string | null;
  byName: string | null;
  at: string | Date;
};

export type TaskRecord = {
  id: string;
  taskNo: number;
  type: TaskType;
  scope: TaskScope;
  category: string | null;
  kurtiCodes: string[];
  targetCategory: string | null;
  newSellingPrice: number | null;
  newActualPrice: number | null;
  newCustomerPrice: number | null;
  toLocation: string | null;
  details: string | null;
  priority: TaskPriority;
  dueDate: string | Date | null;
  status: TaskStatus;
  history: TaskStatusChange[];
  createdByName: string | null;
  completedAt: string | Date | null;
  completedByName: string | null;
  createdAt: string | Date;
};

const rupees = (n: number) => `₹${n.toLocaleString("en-IN")}`;

/** One line saying exactly what the task asks for, e.g. "Move to category P52". */
export const describeTask = (t: Pick<
  TaskRecord,
  "type" | "targetCategory" | "newSellingPrice" | "newActualPrice" | "newCustomerPrice" | "toLocation"
>): string => {
  switch (t.type) {
    case "MOVE_CATEGORY":
      return `Move to category ${t.targetCategory ?? "?"}`;
    case "CHANGE_PRICE": {
      const parts = [
        t.newSellingPrice != null && `selling ${rupees(t.newSellingPrice)}`,
        t.newActualPrice != null && `actual ${rupees(t.newActualPrice)}`,
        t.newCustomerPrice != null && `customer ${rupees(t.newCustomerPrice)}`,
      ].filter(Boolean);
      return `Change price: ${parts.join(", ")}`;
    }
    case "MOVE_FLOOR":
      return `Move to ${LOCATION_LABELS[t.toLocation as StockLocation] ?? t.toLocation ?? "?"}`;
    default:
      return TASK_TYPE_LABELS[t.type];
  }
};
