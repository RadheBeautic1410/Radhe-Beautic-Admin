"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/src/components/ui/dialog";
import { Button } from "@/src/components/ui/button";
import { Skeleton } from "@/src/components/ui/skeleton";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { downloadImagesZip } from "@/src/lib/imageZip";

interface FullSetKurti {
  code: string;
  category: string;
  image: string | null;
  images: string[];
  sizes: { size: string; quantity: number }[];
}

interface FullSetModalProps {
  trigger: React.ReactElement;
  /** Omit to list full-set designs across every category. */
  categoryName?: string;
  /** Count already shown on the page, used before the fetch resolves. */
  count?: number;
}

const PAGE_SIZE = 60;
const SIZE_ORDER = ["M", "L", "XL", "XXL"];

export const FullSetModal = ({
  trigger,
  categoryName,
  count,
}: FullSetModalProps) => {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<FullSetKurti[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchPage = async (nextPage: number, replace: boolean) => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        page: String(nextPage),
        limit: String(PAGE_SIZE),
      });
      if (categoryName) params.set("category", categoryName);

      const res = await fetch(`/api/category/full-set?${params}`, {
        cache: "no-store",
      });
      const json = await res.json();
      if (json?.error) throw new Error(json.error);

      const rows: FullSetKurti[] = json?.data ?? [];
      setItems((prev) => (replace ? rows : [...prev, ...rows]));
      setTotal(json?.pagination?.total ?? 0);
      setPage(nextPage);
    } catch (err: any) {
      setError(err?.message || "Failed to load full set designs");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setItems([]);
    setTotal(0);
    setPage(1);
    fetchPage(1, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, categoryName]);

  const hasMore = items.length < total;
  const shownTotal = total || count || 0;
  const [downloading, setDownloading] = useState<"plain" | "code" | null>(null);

  /**
   * Zip every visible image of every full-set design (not only the loaded page),
   * either as they are or with the design code stamped on each image. Across all
   * categories, each category gets a folder.
   */
  const downloadImages = async (withCode: boolean) => {
    const toastId = toast.loading("Collecting full set designs...");
    setDownloading(withCode ? "code" : "plain");
    try {
      const all: FullSetKurti[] = [];
      for (let p = 1; ; p++) {
        const params = new URLSearchParams({ page: String(p), limit: "100" });
        if (categoryName) params.set("category", categoryName);
        const res = await fetch(`/api/category/full-set?${params}`, { cache: "no-store" });
        const json = await res.json();
        if (json?.error) throw new Error(json.error);
        all.push(...(json?.data ?? []));
        if (p >= (json?.pagination?.totalPages ?? 1)) break;
      }

      const files = all.flatMap((k) =>
        (k.images || []).map((url, i) => ({
          url,
          code: k.code,
          name: `${categoryName ? "" : `${k.category}/`}${k.code}_${i + 1}`,
        }))
      );
      await downloadImagesZip(files, {
        withCode,
        zipName: `${categoryName || "all_categories"}_full_set_${withCode ? "with_code_" : ""}${
          new Date().toISOString().split("T")[0]
        }.zip`,
        toastId,
      });
    } catch (e: any) {
      toast.error(e?.message || "Download failed", { id: toastId });
    } finally {
      setDownloading(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>{trigger}</DialogTrigger>
      <DialogContent className="max-w-5xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>
            {categoryName ? `${categoryName} - Full Set Designs` : "Full Set Designs"}
          </DialogTitle>
          <DialogDescription>
            Designs having stock in all of M, L, XL and XXL
            {shownTotal ? ` - ${shownTotal} design${shownTotal === 1 ? "" : "s"}` : ""}
          </DialogDescription>
          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={downloading !== null || shownTotal === 0}
              onClick={() => downloadImages(false)}
            >
              {downloading === "plain" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Download images (zip)
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={downloading !== null || shownTotal === 0}
              onClick={() => downloadImages(true)}
            >
              {downloading === "code" ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Download className="mr-2 h-4 w-4" />
              )}
              Download with code (zip)
            </Button>
          </div>
        </DialogHeader>

        <div className="overflow-y-auto pr-1 -mr-1">
          {loading && items.length === 0 ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, idx) => (
                <div key={idx} className="border rounded-xl overflow-hidden">
                  <Skeleton className="h-40 w-full bg-gray-200 animate-pulse" />
                  <div className="p-2 space-y-2">
                    <Skeleton className="h-4 w-20 bg-gray-200 rounded animate-pulse" />
                    <Skeleton className="h-3 w-28 bg-gray-200 rounded animate-pulse" />
                  </div>
                </div>
              ))}
            </div>
          ) : error ? (
            <div className="py-10 text-center space-y-3">
              <p className="text-sm text-red-600">{error}</p>
              <Button
                variant="outline"
                size="sm"
                onClick={() => fetchPage(1, true)}
              >
                Try again
              </Button>
            </div>
          ) : items.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">
              No full set designs found.
            </p>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {items.map((item) => (
                  <Link
                    key={`${item.category}-${item.code}`}
                    href={`/catalogue/${item.category.toLowerCase()}/${item.code.toLowerCase()}`}
                    className="border rounded-xl overflow-hidden bg-white hover:shadow-md transition-shadow"
                  >
                    <img
                      src={item.image || "/images/no-image.png"}
                      alt={item.code}
                      className="h-40 w-full object-cover bg-gray-100"
                    />
                    <div className="p-2 space-y-1">
                      <p className="font-bold text-sm text-blue-800">
                        {item.code}
                      </p>
                      {!categoryName && (
                        <p className="text-xs text-gray-500">{item.category}</p>
                      )}
                      <div className="flex flex-wrap gap-1 pt-0.5">
                        {[...item.sizes]
                          .sort(
                            (a, b) =>
                              SIZE_ORDER.indexOf(a.size) -
                              SIZE_ORDER.indexOf(b.size)
                          )
                          .map((size) => (
                            <span
                              key={size.size}
                              className="text-[10px] px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200"
                            >
                              {size.size}: {size.quantity}
                            </span>
                          ))}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>

              {hasMore && (
                <div className="flex justify-center pt-4">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loading}
                    onClick={() => fetchPage(page + 1, false)}
                  >
                    {loading
                      ? "Loading..."
                      : `Load more (${items.length} of ${total})`}
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
};

export default FullSetModal;
