"use client";

import React, { useEffect, useId, useState } from "react";
import { toast } from "sonner";
import { Loader2, X } from "lucide-react";
import { createTask, getTaskCategoryOptions } from "@/src/actions/task";
import { Button } from "@/src/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/src/components/ui/dialog";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Textarea } from "@/src/components/ui/textarea";
import { LOCATION_LABELS, STOCK_LOCATIONS } from "@/src/lib/godown";
import {
  TASK_TYPES_FOR_SCOPE,
  TASK_TYPE_EMOJI,
  TASK_TYPE_LABELS,
  TaskPriority,
  TaskScope,
  TaskType,
} from "@/src/lib/tasks";

interface CreateTaskDialogProps {
  /** CATEGORY: the task is about the whole category. KURTI: about `kurtiCodes`. */
  scope: TaskScope;
  category?: string;
  kurtiCodes?: string[];
  trigger: React.ReactNode;
  onCreated?: () => void;
}

// Category list for the "move to" picker, loaded once per page visit.
let categoryCache: string[] | null = null;

const CreateTaskDialog = ({ scope, category, kurtiCodes = [], trigger, onCreated }: CreateTaskDialogProps) => {
  const listId = useId();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [categories, setCategories] = useState<string[]>(categoryCache || []);

  const [type, setType] = useState<TaskType | null>(null);
  const [codes, setCodes] = useState<string[]>([]);
  const [targetCategory, setTargetCategory] = useState("");
  const [sellingPrice, setSellingPrice] = useState("");
  const [actualPrice, setActualPrice] = useState("");
  const [customerPrice, setCustomerPrice] = useState("");
  const [toLocation, setToLocation] = useState("");
  const [details, setDetails] = useState("");
  const [priority, setPriority] = useState<TaskPriority>("NORMAL");
  const [dueDate, setDueDate] = useState("");

  const handleOpenChange = (next: boolean) => {
    if (next && !open) {
      setType(null);
      setCodes(Array.from(new Set(kurtiCodes.map((c) => c.toUpperCase()))));
      setTargetCategory("");
      setSellingPrice("");
      setActualPrice("");
      setCustomerPrice("");
      setToLocation("");
      setDetails("");
      setPriority("NORMAL");
      setDueDate("");
    }
    setOpen(next);
  };

  useEffect(() => {
    if (!open || type !== "MOVE_CATEGORY" || categoryCache) return;
    getTaskCategoryOptions()
      .then((res) => {
        if ("error" in res) return;
        categoryCache = res.categories;
        setCategories(res.categories);
      })
      .catch(console.error);
  }, [open, type]);

  const handleSave = async () => {
    if (!type) {
      toast.error("Choose what needs to be done");
      return;
    }
    setSaving(true);
    try {
      const res = await createTask({
        type,
        scope,
        category,
        kurtiCodes: scope === "KURTI" ? codes : [],
        targetCategory,
        newSellingPrice: sellingPrice,
        newActualPrice: actualPrice,
        newCustomerPrice: customerPrice,
        toLocation,
        details,
        priority,
        dueDate: dueDate || undefined,
      });
      if ("error" in res) {
        toast.error(res.error);
        return;
      }
      toast.success(res.success);
      setOpen(false);
      onCreated?.();
    } catch (e) {
      console.error(e);
      toast.error("Failed to create the task");
    } finally {
      setSaving(false);
    }
  };

  const subject =
    scope === "CATEGORY"
      ? `Category ${category ?? ""}`
      : codes.length === 1
      ? `Kurti ${codes[0]}`
      : `${codes.length} kurtis`;

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent
        className="sm:max-w-[520px] max-h-[90vh] overflow-y-auto bg-white"
        // Opened from a dropdown item: keep key presses from reaching the menu.
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DialogHeader>
          <DialogTitle>Create task: {subject}</DialogTitle>
          <DialogDescription>
            Staff will see it on the Tasks page, do the work and mark it done.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          {scope === "KURTI" && (
            <div className="flex flex-wrap gap-1.5">
              {codes.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 rounded-md bg-gray-100 px-2 py-0.5 text-xs font-semibold text-gray-700"
                >
                  {c}
                  {codes.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${c}`}
                      onClick={() => setCodes((prev) => prev.filter((x) => x !== c))}
                      className="text-gray-400 hover:text-red-600"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <Label>What needs to be done?</Label>
            <div className="grid grid-cols-2 gap-2">
              {TASK_TYPES_FOR_SCOPE[scope].map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setType(t)}
                  className={`rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                    type === t
                      ? "border-blue-600 bg-blue-50 font-semibold text-blue-700"
                      : "border-gray-200 hover:bg-gray-50"
                  }`}
                >
                  <span className="mr-1.5">{TASK_TYPE_EMOJI[t]}</span>
                  {TASK_TYPE_LABELS[t]}
                </button>
              ))}
            </div>
          </div>

          {type === "MOVE_CATEGORY" && (
            <div className="space-y-1.5">
              <Label htmlFor={`${listId}-target`}>Move to category</Label>
              <Input
                id={`${listId}-target`}
                list={`${listId}-categories`}
                value={targetCategory}
                onChange={(e) => setTargetCategory(e.target.value)}
                placeholder="Type to search a category"
                autoComplete="off"
              />
              <datalist id={`${listId}-categories`}>
                {categories
                  .filter((c) => c.toLowerCase() !== (category || "").toLowerCase())
                  .map((c) => (
                    <option key={c} value={c} />
                  ))}
              </datalist>
            </div>
          )}

          {type === "CHANGE_PRICE" && (
            <div className="space-y-1.5">
              <Label>New price (fill only what changes)</Label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  ["Selling", sellingPrice, setSellingPrice],
                  ["Actual", actualPrice, setActualPrice],
                  ["Customer", customerPrice, setCustomerPrice],
                ].map(([label, value, set]) => (
                  <div key={label as string} className="space-y-1">
                    <span className="text-xs text-gray-500">{label as string}</span>
                    <Input
                      type="number"
                      min={1}
                      inputMode="decimal"
                      value={value as string}
                      onChange={(e) => (set as (v: string) => void)(e.target.value)}
                      placeholder="₹"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {type === "MOVE_FLOOR" && (
            <div className="space-y-1.5">
              <Label>Move to</Label>
              <div className="grid grid-cols-2 gap-2">
                {STOCK_LOCATIONS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => setToLocation(l)}
                    className={`rounded-lg border px-3 py-2 text-sm ${
                      toLocation === l
                        ? "border-blue-600 bg-blue-50 font-semibold text-blue-700"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    {LOCATION_LABELS[l]}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="space-y-1.5">
            <Label htmlFor={`${listId}-details`}>
              {type === "OTHER" ? "What needs to be done" : "Instructions (optional)"}
            </Label>
            <Textarea
              id={`${listId}-details`}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              maxLength={1000}
              rows={3}
              placeholder={
                type === "RETURN_SUPPLIER" ? "e.g. return all pieces of size XL, damaged stitching" : ""
              }
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Priority</Label>
              <div className="flex gap-2">
                {(["NORMAL", "URGENT"] as TaskPriority[]).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPriority(p)}
                    className={`flex-1 rounded-lg border px-2 py-2 text-sm ${
                      priority === p
                        ? p === "URGENT"
                          ? "border-red-600 bg-red-50 font-semibold text-red-700"
                          : "border-blue-600 bg-blue-50 font-semibold text-blue-700"
                        : "border-gray-200 hover:bg-gray-50"
                    }`}
                  >
                    {p === "URGENT" ? "🔥 Urgent" : "Normal"}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${listId}-due`}>Due date (optional)</Label>
              <Input
                id={`${listId}-due`}
                type="date"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>
        </div>

        <DialogFooter className="gap-2 pt-2">
          <Button type="button" variant="outline" onClick={() => setOpen(false)}>
            Cancel
          </Button>
          <Button type="button" onClick={handleSave} disabled={saving || !type}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Create task
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default CreateTaskDialog;
