"use server";

import { db } from "@/src/lib/db";
import { currentUser } from "@/src/lib/auth";
import { permissionError } from "@/src/lib/permissions/server";

interface OfferAdditionProps {
  name: string;
  qty: number;
  totalAmount?: number;
  categories: string[]; // Array of category IDs
  image?: string;
  description?: string;
  freeShipping?: boolean; // online payment only, never COD
}

export const createOffer = async (data: OfferAdditionProps) => {
  const denied = await permissionError("offers.create");
  if (denied) return denied;

  const { name, qty, totalAmount, categories, image, description, freeShipping } = data;

  if (name.length === 0) {
    return { error: "Offer name can't be empty" };
  }

  if (qty <= 0) {
    return { error: "Quantity must be greater than 0" };
  }

  if (!categories || categories.length === 0) {
    return { error: "At least one category must be selected" };
  }

  try {
    const offer = await db.offer.create({
      data: {
        name,
        qty,
        totalAmount: totalAmount ?? null,
        categories,
        image: image || "",
        description: description || null,
        freeShipping: freeShipping ?? false,
      },
    });

    return { success: "Offer created successfully!", data: offer };
  } catch (error: any) {
    console.error("Error creating offer:", error);
    return { error: error.message || "Failed to create offer" };
  }
};

export const getAllOffers = async () => {
  const denied = await permissionError("offers.view");
  if (denied) return denied;

  try {
    const offers = await db.offer.findMany({
      orderBy: {
        createdAt: "desc",
      },
    });

    return { success: true, data: offers };
  } catch (error: any) {
    console.error("Error fetching offers:", error);
    return { error: error.message || "Failed to fetch offers" };
  }
};

// Offers plus the per-category big-size price, for billing screens. Open to
// any signed-in user (the admin-only getAllOffers is for managing offers).
export const getOfferPricingContext = async () => {
  const user = await currentUser();
  if (!user) {
    return { error: "Unauthorized" };
  }

  try {
    const offers = await db.offer.findMany({
      where: { totalAmount: { not: null } },
      select: { id: true, name: true, qty: true, totalAmount: true, categories: true },
    });

    // Every category, not just offer ones: the big-size price applies even
    // when no offer does.
    const categories = await db.category.findMany({
      where: { isDeleted: false },
      select: { id: true, normalizedLowerCase: true, customerBigPrice: true },
    });

    return { success: true, offers, categories };
  } catch (error: any) {
    console.error("Error fetching offer pricing context:", error);
    return { error: error.message || "Failed to fetch offers" };
  }
};

export const updateOffer = async (offerId: string, data: OfferAdditionProps) => {
  const denied = await permissionError("offers.edit");
  if (denied) return denied;

  const { name, qty, totalAmount, categories, image, description, freeShipping } = data;

  if (name.length === 0) {
    return { error: "Offer name can't be empty" };
  }

  if (qty <= 0) {
    return { error: "Quantity must be greater than 0" };
  }

  if (!categories || categories.length === 0) {
    return { error: "At least one category must be selected" };
  }

  try {
    const offer = await db.offer.update({
      where: {
        id: offerId,
      },
      data: {
        name,
        qty,
        totalAmount: totalAmount ?? null,
        categories,
        image: image || "",
        description: description || null,
        freeShipping: freeShipping ?? false,
      },
    });

    return { success: "Offer updated successfully!", data: offer };
  } catch (error: any) {
    console.error("Error updating offer:", error);
    return { error: error.message || "Failed to update offer" };
  }
};

export const deleteOffer = async (offerId: string) => {
  const denied = await permissionError("offers.delete");
  if (denied) return denied;

  try {
    await db.offer.delete({
      where: {
        id: offerId,
      },
    });

    return { success: "Offer deleted successfully!" };
  } catch (error: any) {
    console.error("Error deleting offer:", error);
    return { error: error.message || "Failed to delete offer" };
  }
};

