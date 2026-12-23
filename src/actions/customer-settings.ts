"use server"

import { db } from "@/src/lib/db";
import { revalidatePath } from "next/cache";
import { permissionError } from "@/src/lib/permissions/server";

// Which home page the banner slides belong to. Reseller slides live in their
// own collection so the customer storefront query never sees them.
export type SliderPanel = "customer" | "reseller";

export async function getHomepageSliders(panel: SliderPanel = "customer") {
  const denied = await permissionError("homepageSliders.view");
  if (denied) return [];
  try {
    const args = { orderBy: { createdAt: "asc" as const } };
    return panel === "reseller"
      ? await db.resellerSlider.findMany(args)
      : await db.homepageSlider.findMany(args);
  } catch (error) {
    console.error("Failed to get sliders:", error);
    return [];
  }
}

export async function addHomepageSlider(data: {
  imageUrl: string;
  mobileUrl?: string;
  imagePath: string;
  mobilePath?: string;
  title?: string;
  subtitle?: string;
}, panel: SliderPanel = "customer") {
  const denied = await permissionError("homepageSliders.create");
  if (denied) return { success: false as const, error: denied.error };
  try {
    const slider = panel === "reseller"
      ? await db.resellerSlider.create({ data })
      : await db.homepageSlider.create({ data });
    revalidatePath("/");
    return { success: true, slider };
  } catch (error) {
    console.error("Failed to add slider:", error);
    return { success: false, error: "Failed to add slider image" };
  }
}

// Fields left out stay as they are. mobileUrl/mobilePath set to null removes the
// phone image, so phones fall back to the desktop one.
export async function updateHomepageSlider(id: string, data: {
  imageUrl?: string;
  imagePath?: string;
  mobileUrl?: string | null;
  mobilePath?: string | null;
  title?: string | null;
  subtitle?: string | null;
}, panel: SliderPanel = "customer") {
  const denied = await permissionError("homepageSliders.edit");
  if (denied) return { success: false as const, error: denied.error };
  try {
    const slider = panel === "reseller"
      ? await db.resellerSlider.update({ where: { id }, data })
      : await db.homepageSlider.update({ where: { id }, data });
    revalidatePath("/");
    return { success: true as const, slider };
  } catch (error) {
    console.error("Failed to update slider:", error);
    return { success: false as const, error: "Failed to update slider" };
  }
}

export async function deleteHomepageSlider(id: string, panel: SliderPanel = "customer") {
  const denied = await permissionError("homepageSliders.delete");
  if (denied) return { success: false as const, error: denied.error };
  try {
    if (panel === "reseller") {
      await db.resellerSlider.delete({ where: { id } });
    } else {
      await db.homepageSlider.delete({ where: { id } });
    }
    revalidatePath("/");
    return { success: true };
  } catch (error) {
    console.error("Failed to delete slider:", error);
    return { success: false, error: "Failed to delete slider image" };
  }
}
