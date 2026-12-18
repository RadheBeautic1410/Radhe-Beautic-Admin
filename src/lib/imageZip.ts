import JSZip from "jszip";
import { toast } from "sonner";
import { loadCodeLabel, stampCodeLabel } from "@/src/lib/watermark";

export interface ZipImage {
  url: string;
  /** Design code, stamped on the image when `withCode` is set. */
  code: string;
  /** Path inside the zip, without an extension. */
  name: string;
}

/** File extension for a downloaded image, from its type or URL. */
const imageExtension = (blob: Blob, url: string) => {
  const fromType = blob.type.split("/")[1]?.replace("jpeg", "jpg");
  if (fromType && /^[a-z0-9]+$/.test(fromType)) return fromType;
  const fromUrl = url.split("?")[0].split(".").pop()?.toLowerCase();
  return fromUrl && fromUrl.length <= 4 ? fromUrl : "jpg";
};

/** Run `task` over `items` with at most `limit` running at once. */
const runLimited = async <T,>(items: T[], limit: number, task: (item: T) => Promise<void>) => {
  let next = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (next < items.length) await task(items[next++]);
    })
  );
};

/**
 * Download images as one zip, as they are or with the design code stamped on
 * each. Progress and the result are shown on the toast `toastId`. An image that
 * cannot be fetched or stamped is left out and counted as failed.
 */
export const downloadImagesZip = async (
  files: ZipImage[],
  { withCode, zipName, toastId }: { withCode: boolean; zipName: string; toastId: string | number }
): Promise<void> => {
  if (!files.length) {
    toast.error("No images found for these designs", { id: toastId });
    return;
  }

  const zip = new JSZip();
  let done = 0;
  let failed = 0;
  // One label per design, shared by all of its images
  const labels = new Map<string, Promise<HTMLImageElement>>();
  const labelFor = (code: string) => {
    let label = labels.get(code);
    if (!label) {
      label = loadCodeLabel(code);
      labels.set(code, label);
    }
    return label;
  };

  await runLimited(files, 6, async (file) => {
    try {
      const res = await fetch(file.url);
      if (!res.ok) throw new Error(String(res.status));
      const blob = await res.blob();
      if (withCode) {
        zip.file(`${file.name}.jpg`, await stampCodeLabel(blob, await labelFor(file.code)));
      } else {
        zip.file(`${file.name}.${imageExtension(blob, file.url)}`, blob);
      }
    } catch (e) {
      console.warn("Image failed:", file.url, e);
      failed++;
    }
    done++;
    toast.loading(`Downloading images ${done}/${files.length}...`, { id: toastId });
  });

  if (failed === files.length) {
    toast.error("Could not download any image", { id: toastId });
    return;
  }

  toast.loading("Creating zip file...", { id: toastId });
  const url = URL.createObjectURL(await zip.generateAsync({ type: "blob" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = zipName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  const designs = new Set(files.map((f) => f.code)).size;
  toast.success(
    `Downloaded ${files.length - failed} image(s) of ${designs} design(s)` +
      (failed ? ` - ${failed} image(s) failed` : ""),
    { id: toastId }
  );
};
