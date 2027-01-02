"use client";

import { useCallback, useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Copy } from "lucide-react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/src/components/ui/sheet";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/src/components/ui/form";
import { Input } from "@/src/components/ui/input";
import { Label } from "@/src/components/ui/label";
import { Button } from "@/src/components/ui/button";
import ImageUpload2 from "../upload/imageUpload2";
import { categoryEditSchema } from "@/src/schemas";
import { categoryUpdate } from "@/src/actions/category";
import { useKurtiTypes } from "@/src/hooks/useKurtiTypes";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/src/components/ui/textarea";

/** Copies the text now in the box, including edits not saved yet. */
const CopyTextButton = ({ text, label }: { text?: string | null; label: string }) => (
  <Button
    type="button"
    variant="outline"
    size="sm"
    className="h-8"
    disabled={!text?.trim()}
    aria-label={`Copy ${label}`}
    onClick={async () => {
      try {
        await navigator.clipboard.writeText(text || "");
        toast.success(`${label} copied`);
      } catch {
        toast.error("Could not copy. Select the text and copy it by hand.");
      }
    }}
  >
    <Copy className="mr-1 h-4 w-4" />
    Copy
  </Button>
);

interface Category {
  id: string;
  name: string;
  count: number;
  type: string;
  kurtiType?: string;
  countTotal: number;
  totalItems: number;
  sellingPrice: number;
  actualPrice: number;
  customerPrice?: number;
  customerBigPrice?: number;
  image?: string;
  bigPrice?: number;
  walletDiscount?: number;
  isStockReady: boolean;
  mrpPercentage?: number;
  description?: string | null;
  customerDescription?: string | null;
  weight?: number | null;
  bigSizeWeight?: number | null;
}

interface EditCategoryModalProps {
  category: Category;
  onCategoryUpdate: (updatedCategory: Category) => void;
  trigger?: React.ReactNode;
}

type PriceDraft = {
  actualPrice: string;
  sellingPrice: string;
  customerPrice: string;
  bigPrice: string;
  customerBigPrice: string;
  walletDiscount: string;
  mrpPercentage: string;
  weight: string;
  bigSizeWeight: string;
};

function categoryToPriceDraft(cat: Category): PriceDraft {
  const toStr = (n: number | undefined | null) =>
    n != null && Number.isFinite(n) ? String(n) : "";

  return {
    actualPrice: toStr(cat.actualPrice),
    sellingPrice: toStr(cat.sellingPrice),
    customerPrice: toStr(cat.customerPrice),
    bigPrice: toStr(cat.bigPrice),
    customerBigPrice: toStr(cat.customerBigPrice),
    walletDiscount: toStr(cat.walletDiscount),
    mrpPercentage: toStr(cat.mrpPercentage),
    weight: toStr(cat.weight),
    bigSizeWeight: toStr(cat.bigSizeWeight),
  };
}

function parseDraftNumber(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (trimmed === "") return undefined;
  const n = parseFloat(trimmed);
  return Number.isFinite(n) ? n : undefined;
}

const EditCategoryModal = ({
  category,
  onCategoryUpdate,
  trigger,
}: EditCategoryModalProps) => {
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();
  const kurtiTypes = useKurtiTypes();
  const [currentImage, setCurrentImage] = useState<string>(
    category.image || "/images/no-image.png"
  );
  const [priceDraft, setPriceDraft] = useState<PriceDraft>(() =>
    categoryToPriceDraft(category)
  );

  const form = useForm<z.infer<typeof categoryEditSchema>>({
    resolver: zodResolver(categoryEditSchema),
    defaultValues: {
      id: category.id,
      name: category.name,
      type: category.type || "",
      image: category.image || "/images/no-image.png",
      sellingPrice: category.sellingPrice ?? undefined,
      actualPrice: category.actualPrice ?? undefined,
      customerPrice: category.customerPrice ?? undefined,
      bigPrice: category.bigPrice ?? undefined,
      customerBigPrice: category.customerBigPrice ?? undefined,
      walletDiscount: category.walletDiscount ?? undefined,
      kurtiType: category.kurtiType || "",
      mrpPercentage: category.mrpPercentage ?? undefined,
      description: category.description || "",
      customerDescription: category.customerDescription || "",
    },
  });

  const handleImageChange = (images: { url: string }[]) => {
    const newImageUrl = images[0]?.url || "/images/no-image.png";
    setCurrentImage(newImageUrl);
    form.setValue("image", newImageUrl);
  };

  const resetFormFromCategory = useCallback(
    (cat: Category) => {
      setPriceDraft(categoryToPriceDraft(cat));
      setCurrentImage(cat.image || "/images/no-image.png");
      form.reset({
        id: cat.id,
        name: cat.name,
        type: cat.type || "",
        image: cat.image || "/images/no-image.png",
        actualPrice: cat.actualPrice ?? undefined,
        sellingPrice: cat.sellingPrice ?? undefined,
        customerPrice: cat.customerPrice ?? undefined,
        bigPrice: cat.bigPrice ?? undefined,
        customerBigPrice: cat.customerBigPrice ?? undefined,
        walletDiscount: cat.walletDiscount ?? 0,
        kurtiType: cat.kurtiType || "",
        mrpPercentage: cat.mrpPercentage ?? undefined,
        description: cat.description || "",
        customerDescription: cat.customerDescription || "",
      });
    },
    [form]
  );

  const handleSubmit = (values: z.infer<typeof categoryEditSchema>) => {
    const merged: z.infer<typeof categoryEditSchema> = {
      ...values,
      actualPrice: parseDraftNumber(priceDraft.actualPrice),
      sellingPrice: parseDraftNumber(priceDraft.sellingPrice),
      customerPrice: parseDraftNumber(priceDraft.customerPrice),
      bigPrice: parseDraftNumber(priceDraft.bigPrice),
      customerBigPrice: parseDraftNumber(priceDraft.customerBigPrice),
      walletDiscount: parseDraftNumber(priceDraft.walletDiscount) ?? 0,
      mrpPercentage: parseDraftNumber(priceDraft.mrpPercentage),
      // Blank clears the weight
      weight: parseDraftNumber(priceDraft.weight) ?? null,
      bigSizeWeight: parseDraftNumber(priceDraft.bigSizeWeight) ?? null,
    };

    const parsed = categoryEditSchema.safeParse(merged);
    if (!parsed.success) {
      const first = parsed.error.flatten().fieldErrors;
      const msg = Object.values(first).flat()[0] || "Please check price fields";
      toast.error(String(msg));
      return;
    }

    startTransition(() => {
      console.log("values", parsed.data);

      categoryUpdate(category.id, {
        name: parsed.data.name,
        type: parsed.data.type || "",
        image: parsed.data.image,
        sellingPrice: parsed.data.sellingPrice,
        actualPrice: parsed.data.actualPrice,
        customerPrice: parsed.data.customerPrice,
        bigPrice: parsed.data.bigPrice,
        customerBigPrice: parsed.data.customerBigPrice,
        walletDiscount: parsed.data.walletDiscount || 0,
        kurtiType: parsed.data.kurtiType,
        mrpPercentage: parsed.data.mrpPercentage,
        description: parsed.data.description,
        customerDescription: parsed.data.customerDescription,
        weight: parsed.data.weight,
        bigSizeWeight: parsed.data.bigSizeWeight,
      })
        .then((data) => {
          console.log("🚀 ~ .then ~ data:", data);
          if (data.error) {
            toast.error(data.error);
            return;
          }
          if (data.success) {
            toast.success(data.success);

            // The row shows what was actually saved (prices included).
            const saved = data.data;
            const updatedCategory: Category = {
              ...category,
              name: saved?.name ?? parsed.data.name,
              type: saved?.type ?? (parsed.data.type || ""),
              image: saved?.image || parsed.data.image || "/images/no-image.png",
              sellingPrice: saved?.sellingPrice ?? category.sellingPrice,
              actualPrice: saved?.actualPrice ?? category.actualPrice,
              customerPrice: saved?.customerPrice ?? category.customerPrice,
              bigPrice: saved?.bigPrice ?? parsed.data.bigPrice,
              customerBigPrice: saved?.customerBigPrice ?? category.customerBigPrice,
              walletDiscount: saved?.walletDiscount ?? category.walletDiscount,
              mrpPercentage: parsed.data.mrpPercentage,
              description: parsed.data.description,
              customerDescription: parsed.data.customerDescription,
              weight: parsed.data.weight ?? null,
              bigSizeWeight: parsed.data.bigSizeWeight ?? null,
            };

            onCategoryUpdate(updatedCategory);
            setOpen(false);
            form.reset();
          }
        })
        .catch(() => toast.error("Something went wrong!"));
    });
  };

  // Reset only when transitioning closed -> open (Radix may call onOpenChange(true) again while open)
  const handleOpenChange = (newOpen: boolean) => {
    if (newOpen && !open) {
      resetFormFromCategory(category);
    }
    setOpen(newOpen);
  };

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>
        {trigger || (
          <Button variant="outline" size="sm">
            Edit
          </Button>
        )}
      </SheetTrigger>
      <SheetContent side="right" className="w-[100%] sm:max-w-[550px] h-full overflow-y-auto flex flex-col gap-4">
        <SheetHeader>
          <SheetTitle>Edit Category</SheetTitle>
          <SheetDescription>
            Update category information and click save changes.
          </SheetDescription>
        </SheetHeader>

        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-6"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Category Name</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      disabled={true}
                      placeholder="Enter category name"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Type</FormLabel>
                  <FormControl>
                    <Input
                      {...field}
                      disabled={isPending}
                      placeholder="Enter category type"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="kurtiType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Kurti Type</FormLabel>
                  <FormControl>
                    <Select
                      onValueChange={field.onChange}
                      value={field.value || undefined}
                      disabled={isPending}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Select kurti type" />
                      </SelectTrigger>
                      <SelectContent>
                        {kurtiTypes.map((t) => (
                          <SelectItem key={t.key} value={t.key}>
                            {t.name}{t.isHidden ? " (hidden)" : ""}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="space-y-2">
              <Label htmlFor="edit-cat-actual-price">Actual Price</Label>
              <Input
                id="edit-cat-actual-price"
                type="text"
                inputMode="decimal"
                disabled={isPending}
                placeholder="Enter actual price"
                value={priceDraft.actualPrice}
                onChange={(e) =>
                  setPriceDraft((d) => ({
                    ...d,
                    actualPrice: e.target.value,
                  }))
                }
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-cat-selling-price">Reseller Price</Label>
                <Input
                  id="edit-cat-selling-price"
                  type="text"
                  inputMode="decimal"
                  disabled={isPending}
                  placeholder="Enter selling price for reseller"
                  value={priceDraft.sellingPrice}
                  onChange={(e) =>
                    setPriceDraft((d) => ({
                      ...d,
                      sellingPrice: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-cat-big-price">Reseller Big Price (Optional)</Label>
                <Input
                  id="edit-cat-big-price"
                  type="text"
                  inputMode="decimal"
                  disabled={isPending}
                  placeholder="Enter big price"
                  value={priceDraft.bigPrice}
                  onChange={(e) =>
                    setPriceDraft((d) => ({ ...d, bigPrice: e.target.value }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-cat-customer-price">Customer Price</Label>
                <Input
                  id="edit-cat-customer-price"
                  type="text"
                  inputMode="decimal"
                  disabled={isPending}
                  placeholder="Enter customer price"
                  value={priceDraft.customerPrice}
                  onChange={(e) =>
                    setPriceDraft((d) => ({
                      ...d,
                      customerPrice: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-cat-customer-big-price">
                  Customer Big Price (Optional)
                </Label>
                <Input
                  id="edit-cat-customer-big-price"
                  type="text"
                  inputMode="decimal"
                  disabled={isPending}
                  placeholder="Enter customer big price"
                  value={priceDraft.customerBigPrice}
                  onChange={(e) =>
                    setPriceDraft((d) => ({
                      ...d,
                      customerBigPrice: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-cat-weight">Weight (grams)</Label>
                <Input
                  id="edit-cat-weight"
                  type="text"
                  inputMode="numeric"
                  disabled={isPending}
                  placeholder="Weight of one piece, normal size"
                  value={priceDraft.weight}
                  onChange={(e) => setPriceDraft((d) => ({ ...d, weight: e.target.value }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-cat-big-size-weight">Big size weight (grams)</Label>
                <Input
                  id="edit-cat-big-size-weight"
                  type="text"
                  inputMode="numeric"
                  disabled={isPending}
                  placeholder="Weight of one piece, 3XL and up"
                  value={priceDraft.bigSizeWeight}
                  onChange={(e) => setPriceDraft((d) => ({ ...d, bigSizeWeight: e.target.value }))}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="edit-cat-mrp-percentage">
                  MRP In percentage (%)
                </Label>
                <Input
                  id="edit-cat-mrp-percentage"
                  type="text"
                  inputMode="decimal"
                  disabled={isPending}
                  placeholder="Enter MRP percentage (default 30)"
                  value={priceDraft.mrpPercentage}
                  onChange={(e) =>
                    setPriceDraft((d) => ({
                      ...d,
                      mrpPercentage: e.target.value,
                    }))
                  }
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="edit-cat-wallet-discount">
                  Wallet Discount (₹)
                </Label>
                <Input
                  id="edit-cat-wallet-discount"
                  type="text"
                  inputMode="decimal"
                  disabled={isPending}
                  placeholder="Enter flat discount in ₹"
                  value={priceDraft.walletDiscount}
                  onChange={(e) =>
                    setPriceDraft((d) => ({
                      ...d,
                      walletDiscount: e.target.value,
                    }))
                  }
                />
              </div>
            </div>

            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>Reseller Description</FormLabel>
                    <CopyTextButton text={field.value} label="Reseller Description" />
                  </div>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={isPending}
                      placeholder="Enter reseller description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="customerDescription"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>Customer Description</FormLabel>
                    <CopyTextButton text={field.value} label="Customer Description" />
                  </div>
                  <FormControl>
                    <Textarea
                      {...field}
                      disabled={isPending}
                      placeholder="Enter customer description"
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="image"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Image</FormLabel>
                  <FormControl>
                    <div className="space-y-4">
                      {/* Current Image Preview */}
                      <div className="flex items-center space-x-4">
                        <div className="relative w-20 h-20 border rounded-lg overflow-hidden bg-gray-50">
                          <img
                            src={currentImage}
                            alt="Category preview"
                            className="w-full h-full object-cover"
                            onError={(e) => {
                              const target = e.target as HTMLImageElement;
                              target.src = "/images/no-image.png";
                            }}
                          />
                        </div>
                      </div>

                      {/* Image Upload Component */}
                      <ImageUpload2
                        images={
                          field.value && field.value !== "/images/no-image.png"
                            ? [{ url: field.value }]
                            : []
                        }
                        singleFile
                        onImageChange={handleImageChange}
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end space-x-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setOpen(false)}
                disabled={isPending}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? "Saving..." : "Save Changes"}
              </Button>
            </div>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
};

export default EditCategoryModal;
