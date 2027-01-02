"use server";

import { db } from "@/src/lib/db";
import { currentRole, currentUser } from "@/src/lib/auth";

import { UserRole } from "@prisma/client";
import { getKurtiByCode } from "../data/kurti";
import { v4 as uuidv4 } from "uuid";
import { CURRENT_EMBEDDING_VERSION } from "@/src/lib/embeddingVersion";
import { permissionError } from "@/src/lib/permissions/server";
import {
  movesToGodown,
  normalizeSizesLocations,
  sendAllToGodown,
} from "@/src/lib/godown";

export const getCurrTime = async () => {
  // Always store in UTC; handle display/filtering in desired timezone
  return new Date();
};

export const kurtiAddition = async (data: any) => {
  const denied = await permissionError("upload.create");
  if (denied) return { error: denied.error };
  const user = await currentUser();
  const role = await currentRole();

  const { code, countOfPiece, category, sizes } = data;
  let cnt = 0;
  for (let i = 0; i < sizes.length; i++) {
    cnt += sizes[i].quantity;
  }
  const currTime = await getCurrTime();
  let dataWithTime = data;
  dataWithTime["countOfPiece"] = cnt;
  dataWithTime["lastUpdatedTime"] = currTime;
  dataWithTime["reservedSizes"] = [];
  // New stock lands in the godown: nothing is on a floor or at shop 316
  // until it is moved there from /godown.
  dataWithTime["sizes"] = normalizeSizesLocations(
    sizes.map((s: any) => ({ size: s.size, quantity: s.quantity }))
  );
  console.log(dataWithTime);

  // Check if the selected category has prices set
  const categoryData = await db.category.findUnique({
    where: {
      normalizedLowerCase: category.toLowerCase(),
    },
  });

  // Selling and customer price follow the category when it has them. The actual
  // (purchase) price is each kurti's own, as typed at upload.
  let finalSellingPrice = data.sellingPrice;
  let finalActualPrice = data.actualPrice;
  // Convert customerPrice to number, default to sellingPrice if not provided
  let finalCustomerPrice: number | undefined = data.customerPrice 
    ? parseFloat(data.customerPrice.toString()) 
    : (data.sellingPrice ? parseFloat(data.sellingPrice.toString()) : undefined);

  if (categoryData) {
    // If category has no sellingPrice, use user-entered sellingPrice
    if (!categoryData.sellingPrice || categoryData.sellingPrice === 0) {
      finalSellingPrice = data.sellingPrice;
    } else {
      // Use category's sellingPrice if available
      finalSellingPrice = categoryData.sellingPrice.toString();
    }

    // Only when no actual price was typed, fall back to the category's
    if (!(Number(data.actualPrice) > 0) && categoryData.actualPrice) {
      finalActualPrice = categoryData.actualPrice.toString();
    }

    // If category has no customerPrice, use user-entered customerPrice
    if (!categoryData.customerPrice || categoryData.customerPrice === 0) {
      finalCustomerPrice = data.customerPrice 
        ? parseFloat(data.customerPrice.toString()) 
        : (data.sellingPrice ? parseFloat(data.sellingPrice.toString()) : undefined);
    } else {
      // Use category's customerPrice if available (keep as number)
      finalCustomerPrice = categoryData.customerPrice;
    }
  }

  // Update the data with final prices
  dataWithTime["sellingPrice"] = finalSellingPrice;
  dataWithTime["actualPrice"] = finalActualPrice;
  dataWithTime["customerPrice"] = finalCustomerPrice;
  // Big-size price always follows the category.
  dataWithTime["bigPrice"] = categoryData?.bigPrice || null;

  let obj = {
    sellingPrice1: parseInt(finalSellingPrice || "0"),
    sellingPrice2: parseInt(finalSellingPrice || "0"),
    sellingPrice3: parseInt(finalSellingPrice || "0"),
    actualPrice1: parseInt(finalActualPrice || "0"),
    actualPrice2: parseInt(finalActualPrice || "0"),
    actualPrice3: parseInt(finalActualPrice || "0"),
  };
  const price = await db.prices.create({
    data: obj,
  });
  dataWithTime["pricesId"] = price.id;

  // Generate vector embedding for the primary product image
  if (dataWithTime.images && dataWithTime.images.length > 0) {
    try {
      const primaryImageUrl = dataWithTime.images[0].url;
      const serverUrl = (process.env.SERVER_URL || process.env.NEXT_PUBLIC_SERVER_URL || "").trim();
      if (serverUrl && primaryImageUrl) {
        console.log("Generating primary image vector embedding via Render server...");
        const res = await fetch(`${serverUrl}/generate-embedding`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ imageUrl: primaryImageUrl }),
        });
        const resJson = await res.json();
        if (resJson.success && resJson.embedding) {
          dataWithTime["imageVector"] = resJson.embedding;
          dataWithTime["imageVectorVersion"] = CURRENT_EMBEDDING_VERSION;
          console.log("Image vector embedding successfully added!");
        }
      }
    } catch (err: any) {
      console.error("Failed to generate vector embedding for new product:", err.message);
    }
  }

  await db.kurti.create({
    data: dataWithTime,
  });
  await db.category.update({
    where: {
      normalizedLowerCase: category.toLowerCase(),
    },
    data: {
      countTotal: {
        increment: data.countOfPiece,
      },
      totalItems: {
        increment: 1,
      },
    },
  });

  const dbpartyFetch = await getKurtiByCode(code);
  return { success: "Catalog Added!", data: dbpartyFetch };
};

function isDigit(character: any) {
  return !isNaN(parseInt(character)) && isFinite(character);
}

function isSize(size: string) {
  let arr: string[] = [
    "XS",
    "S",
    "M",
    "L",
    "XL",
    "XXL",
    "3XL",
    "4XL",
    "5XL",
    "6XL",
    "7XL",
    "8XL",
    "9XL",
    "10XL",
  ];
  return arr.includes(size);
}

// export const stockAddition = async (data: any) => {

//   // const user = await currentUser();
//   // const role = await currentRole();
//   console.log(data);
//   const { code, sizes } = data;
//   let cnt = 0;
//   for (let i = 0; i < sizes.length; i++) {
//     cnt += sizes[i].quantity;
//   }
//   console.log(code);
//   let kurti: any = await db.kurti.findUnique({
//     where: {
//       code: code,
//     },
//   });

//   const currTime = await getCurrTime();
//   await db.kurti.update({
//     where: { code },
//     data: {
//       sizes: data.sizes,
//       // countOfPiece: cnt,
//       lastUpdatedTime: currTime,
//     },
//   });

//   const dbpartyFetch = await getKurtiByCode(code);
//   return { success: "Stock Updated!", data: dbpartyFetch?.sizes };
// };

export const stockAddition = async (data: any) => {
  const denied = await permissionError(["catalogue.edit","addStock.create"]);
  if (denied) return { error: denied.error };
  const { code } = data;
  // Clamp every size into shape first: showroom + shop 316 counts must stay
  // within quantity so godown stock (the remainder) can never go negative.
  const sizes = normalizeSizesLocations(data.sizes || []);

  // Step 1: Calculate new total count of pieces from sizes
  let newCount = 0;
  // Build map for new sizes
  const newSizeToQty: Record<string, number> = {};
  for (let i = 0; i < sizes.length; i++) {
    if (sizes[i].quantity > 0) {
      newCount += sizes[i].quantity;
    }
    newSizeToQty[String(sizes[i].size).toUpperCase()] = parseInt(
      String(sizes[i].quantity || 0)
    );
  }

  // Step 2: Fetch existing Kurti
  const kurti = await db.kurti.findUnique({
    where: { code },
  });

  if (!kurti) throw new Error("Kurti not found");

  const oldCount = kurti.countOfPiece || 0;
  const diff = newCount - oldCount;
  const oldSizeToQty: Record<string, number> = {};
  try {
    const arr: any[] = (kurti.sizes as any[]) || [];
    for (let i = 0; i < arr.length; i++) {
      const sz = String((arr[i] as any).size || "").toUpperCase();
      const qty = parseInt(String((arr[i] as any).quantity || 0));
      oldSizeToQty[sz] = qty;
    }
  } catch {}

  // Step 3: Update Kurti with new sizes and count
  const currTime = await getCurrTime();

  await db.kurti.update({
    where: { code },
    data: {
      sizes,
      countOfPiece: newCount,
      lastUpdatedTime: currTime,
    },
  });

  // Step 4: Update category's countTotal using category code
  if (kurti.category && newCount > 0) {
    await db.category.update({
      where: { code: code.toUpperCase().substring(0, 3) }, // assuming category code is used
      data: {
        countTotal: {
          increment: diff, // could be positive or negative
        },
      },
    });
  }

  // Step 5: Write stock addition history entries for positive deltas
  const additions: Array<{ code: string; size: string; quantity: number; kurtiId?: string; createdAt: Date }> = [];
  Object.keys(newSizeToQty).forEach((sizeKey) => {
    const before = oldSizeToQty[sizeKey] || 0;
    const after = newSizeToQty[sizeKey] || 0;
    const delta = after - before;
    if (delta > 0) {
      additions.push({
        code: code.toUpperCase(),
        size: sizeKey,
        quantity: delta,
        kurtiId: kurti.id,
        createdAt: currTime,
      });
    }
  });
  if (additions.length > 0) {
    await (db as any).stockAddition.createMany({
      data: additions,
    });
  }

  const dbpartyFetch = await getKurtiByCode(code);
  return { success: "Stock Updated!", data: dbpartyFetch?.sizes };
};

export const priceChange = async (data: any) => {
  const denied = await permissionError("catalogue.edit");
  if (denied) return { error: denied.error };
  const user = await currentUser();
  const role = await currentRole();

  const { code } = data;

  const currTime = await getCurrTime();
  const updateData: any = {
    sellingPrice: data.sellingPrice,
    actualPrice: data.actualPrice,
    lastUpdatedTime: currTime,
  };
  
  // Only include customerPrice if it's provided
  if (data.customerPrice !== undefined && data.customerPrice !== null && data.customerPrice !== "") {
    updateData.customerPrice = parseFloat(data.customerPrice.toString());
  }
  
  // Only include weight if it's provided
  if (data.weight !== undefined && data.weight !== null && data.weight !== "") {
    updateData.weight = parseInt(data.weight.toString());
  }
  
  const updatedKurti = await db.kurti.update({
    where: { code },
    data: updateData,
  });
  let obj = {
    sellingPrice1: parseInt(data.sellingPrice || "0"),
    sellingPrice2: parseInt(data.sellingPrice || "0"),
    sellingPrice3: parseInt(data.sellingPrice || "0"),
    actualPrice1: parseInt(data.actualPrice || "0"),
    actualPrice2: parseInt(data.actualPrice || "0"),
    actualPrice3: parseInt(data.actualPrice || "0"),
  };
  await db.prices.update({
    where: {
      id: updatedKurti.pricesId || undefined,
    },
    data: obj,
  });
  const dbpartyFetch = await getKurtiByCode(code);
  return { success: "Price Changed!", data: dbpartyFetch?.sizes };
};

export const specificationsChange = async (data: any) => {
  const denied = await permissionError("catalogue.edit");
  if (denied) return { error: denied.error };
  const { code } = data;
  const currTime = await getCurrTime();

  const updateData: any = {
    name: data.name,
    description: data.description,
    fabric: data.fabric,
    fitShape: data.fitShape,
    length: data.length,
    neck: data.neck,
    occasion: data.occasion,
    pattern: data.pattern,
    sleeve: data.sleeve,
    stitchType: data.stitchType,
    color: data.color,
    parentCode: data.parentCode ? data.parentCode.trim().toLowerCase() : null,
    lastUpdatedTime: currTime,
  };

  try {
    const updatedKurti = await db.kurti.update({
      where: { code },
      data: updateData,
    });
    
    // If it has variants, update the shared specifications on all active sibling variants
    if (updatedKurti.parentCode) {
      const sharedData = {
        name: data.name,
        description: data.description,
        fabric: data.fabric,
        fitShape: data.fitShape,
        length: data.length,
        neck: data.neck,
        occasion: data.occasion,
        pattern: data.pattern,
        sleeve: data.sleeve,
        stitchType: data.stitchType,
        lastUpdatedTime: currTime,
      };
      await db.kurti.updateMany({
        where: {
          parentCode: updatedKurti.parentCode,
          isDeleted: false,
        },
        data: sharedData,
      });
    }

    const dbpartyFetch = await getKurtiByCode(code);
    return { success: "Specifications Updated!", data: dbpartyFetch };
  } catch (error: any) {
    console.error("Specifications change error:", error);
    return { error: error.message || "Failed to update specifications" };
  }
};


export const categoryChange = async (data: any) => {
  const denied = await permissionError("catalogue.edit");
  if (denied) return { error: denied.error };
  const { code, newCode, category, selectedSizes, isPartialMove, bigPrice } =
    data;
  // Optional new prices for the moved kurti, asked for in the move dialog.
  const toPrice = (v: unknown) => {
    if (v === undefined || v === null || v === "") return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : NaN;
  };
  const newPrices = data?.prices
    ? {
        sellingPrice: toPrice(data.prices.sellingPrice),
        actualPrice: toPrice(data.prices.actualPrice),
        customerPrice: toPrice(data.prices.customerPrice),
      }
    : null;
  if (newPrices) {
    if (Object.values(newPrices).some((n) => Number.isNaN(n))) {
      return { error: "Prices must be numbers of 0 or more" };
    }
    if (!newPrices.sellingPrice || !newPrices.actualPrice) {
      return { error: "Enter the selling price and the actual price" };
    }
  }
  const currTime = await getCurrTime();
  const movedBy = (await currentUser())?.name || null;

  console.log(
    "its category change",
    code,
    newCode,
    selectedSizes,
    isPartialMove,
    category,
    bigPrice
  );

  // Total pieces in selected sizes
  const pieceCount = selectedSizes.reduce(
    (sum: number, size: any) => sum + (size?.quantity || 0),
    0
  );

  if (isPartialMove) {
    console.log("its inside partial move");

    // Decrease countTotal from old category
    await db.category.update({
      where: { code: code.substring(0, 3) },
      data: {
        countTotal: { decrement: pieceCount - selectedSizes.length },
      },
    });

    // Increase countTotal from new category
    await db.category.update({
      where: { code: newCode.substring(0, 3) },
      data: {
        countTotal: { increment: pieceCount - selectedSizes.length },
      },
    });
  } else {
    console.log("its outside partial move");

    await db.category.update({
      where: { code: code.substring(0, 3) },
      data: {
        countTotal: { decrement: pieceCount - selectedSizes.length },
        totalItems: { decrement: 1 },
      },
    });

    await db.category.update({
      where: { code: newCode.substring(0, 3) },
      data: {
        countTotal: { increment: pieceCount - selectedSizes.length },
        totalItems: { increment: 1 },
      },
    });
  }

  const sanitizeForPrisma = (obj: any) => {
    const sanitized = { ...obj };
    const jsonArrayFields = ["sizes", "reservedSizes", "images"];

    jsonArrayFields.forEach((field) => {
      if (Array.isArray(sanitized[field])) {
        sanitized[field] = sanitized[field].filter((item) => item !== null);
      } else if (sanitized[field] === null || sanitized[field] === undefined) {
        sanitized[field] = [];
      }
    });

    return sanitized;
  };

  const ret = await db.$transaction(
    async (transaction) => {
      const oldKurti = await transaction.kurti.findUnique({
        where: { code, isDeleted: false },
      });

      if (!oldKurti) {
        return { error: "Kurti Not found" };
      }

      // Check if target category exists and needs bigPrice update
      const targetCategory = await transaction.category.findUnique({
        where: { normalizedLowerCase: category.toLowerCase() },
      });

      if (!targetCategory) {
        return { error: "Target category not found" };
      }

      // A kurti that carried a big-size price into a category without one
      // sets that category's big-size price.
      let targetBigPrice = targetCategory.bigPrice || null;
      if (oldKurti.bigPrice && !targetBigPrice && bigPrice) {
        await transaction.category.update({
          where: { normalizedLowerCase: category.toLowerCase() },
          data: { bigPrice: bigPrice },
        });
        targetBigPrice = bigPrice;
      }

      // New prices for the moved kurti get their own Prices row: the old one
      // stays with the old code (and its past sales) on a partial move.
      let priceFields: Record<string, any> = {};
      if (newPrices) {
        const selling = Math.round(newPrices.sellingPrice as number);
        const actual = Math.round(newPrices.actualPrice as number);
        const priceRow = await transaction.prices.create({
          data: {
            sellingPrice1: selling,
            sellingPrice2: selling,
            sellingPrice3: selling,
            actualPrice1: actual,
            actualPrice2: actual,
            actualPrice3: actual,
          },
        });
        priceFields = {
          sellingPrice: String(selling),
          actualPrice: String(actual),
          pricesId: priceRow.id,
          ...(newPrices.customerPrice != null ? { customerPrice: newPrices.customerPrice } : {}),
        };
      }

      let newKurti;
      // Moved pieces get re-labelled with the new code, so they all go to the
      // godown and are scanned onto the new category's floor from /godown.
      // These are the size rows (as they were) whose pieces are being moved.
      let movedRows: any[] = [];

      if (isPartialMove && selectedSizes.length > 0) {
        const selectedSizesSet = selectedSizes.map((s: any) =>
          s.size.toUpperCase()
        );
        // Take the moved and remaining sizes from the database, not from the
        // browser's copy, which can be out of date.
        const currentSizes = ((oldKurti.sizes as any[]) || []).filter(
          (size: any) => size !== null
        );
        movedRows = currentSizes.filter((size: any) =>
          selectedSizesSet.includes(String(size.size).toUpperCase())
        );
        const validRemainingSizes = currentSizes.filter(
          (size: any) => !selectedSizesSet.includes(String(size.size).toUpperCase())
        );
        const pieces = (rows: any[]) =>
          rows.reduce((sum, s) => sum + Math.max(0, parseInt(String(s?.quantity || 0)) || 0), 0);

        await transaction.kurti.update({
          where: { code },
          data: {
            sizes: validRemainingSizes,
            countOfPiece: pieces(validRemainingSizes),
            lastUpdatedTime: currTime,
          },
        });

        await transaction.movedKurtiHistory.create({
          data: {
            fromCategory: oldKurti.category,
            toCategory: category,
            oldKurtiCode: code,
            newKurtiCode: newCode,
            sizes: movedRows,
            kurti: {
              connect: { code },
            },
          },
        });

        const validSelectedSizes = movedRows.map(sendAllToGodown);

        const newKurtiData = {
          ...oldKurti,
          category: category,
          code: newCode,
          sizes: validSelectedSizes,
          countOfPiece: pieces(movedRows),
          bigPrice: targetBigPrice,
          lastUpdatedTime: currTime,
          ...priceFields,
        };

        delete (newKurtiData as any)?.id;

        const sanitizedData = sanitizeForPrisma({
          ...newKurtiData,
          sizes: validSelectedSizes,
        });

        newKurti = await transaction.kurti.create({
          data: sanitizedData,
        });

        await transaction.category.update({
          where: { normalizedLowerCase: category.toLowerCase() },
          data: {
            countTotal: { increment: 1 },
          },
        });
      } else {
        // Full move
        await transaction.kurti.update({
          where: { code },
          data: {
            isDeleted: true,
            lastUpdatedTime: currTime,
          },
        });

        movedRows = ((oldKurti.sizes as any[]) || []).filter((size: any) => size !== null);

        const newKurtiData = {
          ...oldKurti,
          category: category,
          code: newCode,
          sizes: movedRows.map(sendAllToGodown),
          bigPrice: targetBigPrice,
          lastUpdatedTime: currTime,
          ...priceFields,
        };

        delete (newKurtiData as any)?.id;

        const sanitizedData = sanitizeForPrisma(newKurtiData);

        newKurti = await transaction.kurti.create({
          data: sanitizedData,
        });

        await transaction.category.update({
          where: { normalizedLowerCase: category.toLowerCase() },
          data: {
            countTotal: { increment: 1 },
          },
        });

        await transaction.movedKurtiHistory.create({
          data: {
            fromCategory: oldKurti.category,
            toCategory: category,
            oldKurtiCode: code,
            newKurtiCode: newCode,
            sizes: movedRows,
            kurti: {
              connect: { code },
            },
          },
        });

        await transaction.category.update({
          where: { normalizedLowerCase: oldKurti.category.toLowerCase() },
          data: {
            countTotal: { decrement: 1 },
          },
        });
      }

      // Log every piece that left a floor or shop 316 for the godown.
      const godownMoves = movedRows.flatMap((row: any) =>
        movesToGodown(row).map((m) => ({
          code: newCode,
          size: String(row.size).toUpperCase(),
          quantity: m.quantity,
          fromLocation: m.from,
          toLocation: "GODOWN",
          movedBy: movedBy ? `${movedBy} (category move from ${code})` : `category move from ${code}`,
          kurtiId: newKurti?.id,
        }))
      );
      if (godownMoves.length > 0) {
        await transaction.stockMovement.createMany({ data: godownMoves });
      }

      const dbKurtiFetch = await transaction.kurti.findUnique({
        where: { code: newCode },
      });

      return {
        success: isPartialMove
          ? "Selected sizes moved successfully!"
          : "Category changed successfully!",
        code: dbKurtiFetch?.code,
        category: dbKurtiFetch?.category,
        data: dbKurtiFetch,
      };
    },
    {
      timeout: 15000, // ⬅️ Added 15s transaction timeout
      maxWait: 5000,
    }
  );

  return ret;
};

export const deleteCategory = async (data: any) => {
  const denied = await permissionError("catalogue.delete");
  if (denied) return { error: denied.error };
  const { category } = data;

  const currTime = await getCurrTime();

  try {
    // Start a transaction
    await db.$transaction(async (transaction) => {
      const deletedCategoryName = `${category}-deleted-${Date.now()}`;

      // Soft delete the category by setting the deleted flag and modifying the name
      await transaction.category.update({
        where: {
          normalizedLowerCase: category.toLowerCase(),
        },
        data: {
          name: deletedCategoryName,
          isDeleted: true,
        },
      });

      await transaction.kurti.updateMany({
        where: {
          category: {
            mode: "insensitive",
            equals: category.toLowerCase(),
          },
        },
        data: {
          isDeleted: true,
        },
      });
      await transaction.deletetime.update({
        where: {
          owner: "DK@123",
        },
        data: {
          time: currTime,
        },
      });
    });

    return { success: `Category ${category} Deleted` };
  } catch (error) {
    console.error("Transaction failed: ", error);
    throw new Error(`Failed to delete category ${category}`);
  }
};

export const addNewImages = async (data: any) => {
  const denied = await permissionError("catalogue.edit");
  if (denied) return { error: denied.error };
  const { images, videos, code } = data;

  const currTime = await getCurrTime();
  const existingKurti = await db.kurti.findUnique({
    where: {
      code: code.toUpperCase(),
    },
    select: {
      images: true,
      videos: true,
    },
  });

  if (!existingKurti) {
    return { error: "Product not found" };
  }

  const currentImages = Array.isArray(existingKurti.images) ? existingKurti.images : [];
  const currentVideos = Array.isArray(existingKurti.videos) ? existingKurti.videos : [];

  const formattedNewImages = (images || []).map((img: any) => ({
    id: img.id || uuidv4(),
    url: img.url,
    is_hidden: img.is_hidden !== undefined ? img.is_hidden : false,
    path: img.path,
  }));

  const formattedNewVideos = (videos || []).map((vid: any) => ({
    id: vid.id || uuidv4(),
    url: vid.url,
    is_hidden: vid.is_hidden !== undefined ? vid.is_hidden : false,
    path: vid.path,
  }));

  const updatedImages = [...currentImages, ...formattedNewImages];
  const updatedVideos = [...currentVideos, ...formattedNewVideos];

  const kurti = await db.kurti.update({
    where: {
      code: code.toUpperCase(),
    },
    data: {
      images: updatedImages,
      lastUpdatedTime: currTime,
      videos: updatedVideos,
    },
  });
  return { success: `New Images/Videos added`, kurti: kurti };
};

export async function toggleKurtiImageVisibility(
  kurtiId: string,
  imageId: string,
  isHidden: boolean
) {
  try {
    const denied = await permissionError("catalogue.edit");
    if (denied) {
      return {
        success: false,
        error: denied.error,
      };
    }

    if (!kurtiId || !imageId) {
      return {
        success: false,
        error: "Missing required parameters",
      };
    }

    const existingKurti = await db.kurti.findUnique({
      where: {
        id: kurtiId,
        isDeleted: false,
      },
    });

    if (!existingKurti) {
      return {
        success: false,
        error: "Kurti not found",
      };
    }

    const currentImages = existingKurti.images as any[];

    if (!Array.isArray(currentImages)) {
      return {
        success: false,
        error: "Invalid images data",
      };
    }

    // Map and assign IDs if missing to ensure data health
    const updatedImages = currentImages.map((img: any) => {
      if (!img.id) {
        return {
          id: uuidv4(),
          url: img.url,
          is_hidden: img.is_hidden !== undefined ? img.is_hidden : false,
          path: img.path,
        };
      }
      return img;
    });

    const imageIndex = updatedImages.findIndex(
      (img: any) => imageId && (img.id === imageId || img.url === imageId)
    );

    if (imageIndex === -1) {
      return {
        success: false,
        error: "Image not found",
      };
    }

    updatedImages[imageIndex] = {
      ...updatedImages[imageIndex],
      is_hidden: isHidden,
    };

    const updatedKurti = await db.kurti.update({
      where: {
        id: kurtiId,
      },
      data: {
        images: updatedImages,
        lastUpdatedTime: await getCurrTime(),
      },
    });

    return {
      success: true,
      message: `Image ${isHidden ? "hidden" : "made visible"} successfully`,
      data: updatedKurti,
    };
  } catch (error) {
    console.error("Error toggling image visibility:", error);
    return {
      success: false,
      error: "Internal server error",
    };
  }
}

export async function reorderKurtiImages(
  kurtiId: string,
  imageId: string,
  direction: "left" | "right"
) {
  try {
    const denied = await permissionError("catalogue.edit");
    if (denied) {
      return {
        success: false,
        error: denied.error,
      };
    }

    if (!kurtiId || !imageId) {
      return {
        success: false,
        error: "Missing required parameters",
      };
    }

    const existingKurti = await db.kurti.findUnique({
      where: {
        id: kurtiId,
        isDeleted: false,
      },
    });

    if (!existingKurti) {
      return {
        success: false,
        error: "Kurti not found",
      };
    }

    const currentImages = existingKurti.images as any[];

    if (!Array.isArray(currentImages)) {
      return {
        success: false,
        error: "Invalid images data",
      };
    }

    // Map and assign IDs if missing to ensure data health
    const updatedImages = currentImages.map((img: any) => {
      if (!img.id) {
        return {
          id: uuidv4(),
          url: img.url,
          is_hidden: img.is_hidden !== undefined ? img.is_hidden : false,
          path: img.path,
        };
      }
      return img;
    });

    const imageIndex = updatedImages.findIndex(
      (img: any) => imageId && (img.id === imageId || img.url === imageId)
    );

    if (imageIndex === -1) {
      return {
        success: false,
        error: "Image not found",
      };
    }

    if (direction === "left") {
      if (imageIndex === 0) {
        return {
          success: false,
          error: "Image is already at the beginning",
        };
      }
      const temp = updatedImages[imageIndex];
      updatedImages[imageIndex] = updatedImages[imageIndex - 1];
      updatedImages[imageIndex - 1] = temp;
    } else if (direction === "right") {
      if (imageIndex === updatedImages.length - 1) {
        return {
          success: false,
          error: "Image is already at the end",
        };
      }
      const temp = updatedImages[imageIndex];
      updatedImages[imageIndex] = updatedImages[imageIndex + 1];
      updatedImages[imageIndex + 1] = temp;
    } else {
      return {
        success: false,
        error: "Invalid direction",
      };
    }

    const updatedKurti = await db.kurti.update({
      where: {
        id: kurtiId,
      },
      data: {
        images: updatedImages,
        lastUpdatedTime: await getCurrTime(),
      },
    });

    return {
      success: true,
      message: "Image reordered successfully",
      data: updatedKurti,
    };
  } catch (error) {
    console.error("Error reordering images:", error);
    return {
      success: false,
      error: "Internal server error",
    };
  }
}

export async function toggleKurtiVideoVisibility(
  kurtiId: string,
  videoId: string,
  isHidden: boolean
) {
  try {
    const denied = await permissionError("catalogue.edit");
    if (denied) {
      return {
        success: false,
        error: denied.error,
      };
    }

    if (!kurtiId || !videoId) {
      return {
        success: false,
        error: "Missing required parameters",
      };
    }

    const existingKurti = await db.kurti.findUnique({
      where: {
        id: kurtiId,
        isDeleted: false,
      },
    });

    if (!existingKurti) {
      return {
        success: false,
        error: "Kurti not found",
      };
    }

    const currentVideos = existingKurti.videos as any[];

    if (!Array.isArray(currentVideos)) {
      return {
        success: false,
        error: "Invalid videos data",
      };
    }

    const videoIndex = currentVideos.findIndex(
      (video: any) => video.id === videoId
    );

    if (videoIndex === -1) {
      return {
        success: false,
        error: "Video not found",
      };
    }

    const updatedVideos = [...currentVideos];
    updatedVideos[videoIndex] = {
      ...updatedVideos[videoIndex],
      is_hidden: isHidden,
    };

    const updatedKurti = await db.kurti.update({
      where: {
        id: kurtiId,
      },
      data: {
        videos: updatedVideos,
        lastUpdatedTime: await getCurrTime(),
      },
    });

    return {
      success: true,
      message: `Video ${isHidden ? "hidden" : "made visible"} successfully`,
      data: updatedKurti,
    };
  } catch (error) {
    console.error("Error toggling video visibility:", error);
    return {
      success: false,
      error: "Internal server error",
    };
  }
}

export const fetchMovedKurtiHistory = async () => {
  const denied = await permissionError("movedHistory.view");
  if (denied) return { success: false as const, error: denied.error };
  try {
    const movedKurtis = await db.movedKurtiHistory.findMany({});
    return {
      success: true,
      data: movedKurtis,
    };
  } catch (error: any) {
    return {
      success: false,
      error: error.message,
    };
  }
};

export const fetchKurtiByCategory = async (category: string) => {
  const denied = await permissionError("catalogue.view");
  if (denied) return { data: [] };
  try {
    const kurties = await db.kurti.findMany({
      where: {
        category: category,
      },
    });

    return {
      data: kurties,
    };
  } catch (error) {
    console.log("🚀 ~ fetchKurtiByCategory ~ error:", error);

    return {
      data: [],
    };
  }
};
