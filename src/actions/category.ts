"use server";

import { db } from "@/src/lib/db";
import { currentRole, currentUser } from "@/src/lib/auth";

import { UserRole } from "@prisma/client";
import { getPartybyId, getPartybyName } from "../data/party";
import {
  getAllCategory,
  getCategoryByID,
  getCategorybyName,
} from "../data/category";
import { getTotalFullSetCount } from "../data/fullSet";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import { permissionError } from "@/src/lib/permissions/server";
import {
  LOCATION_LABELS,
  StockLocation,
  clearLocation,
  isStockLocation,
} from "@/src/lib/godown";

const getCurrTimeIST = () => new Date();

interface partyAddtionProps {
  name: string;
}

interface categoryAddtionProps {
  name: string;
  type: string;
  image?: string;
  price?: number | null;
  actualPrice?: number | null;
  sellingPrice?: number | null;
  customerPrice?: number | null;
  bigPrice?: number | null;
  customerBigPrice?: number | null;
  walletDiscount?: number;
  kurtiType?: string;
  mrpPercentage?: number | null;
  description?: string | null;
  customerDescription?: string | null;
  /** Grams per piece; undefined = keep, null = clear. Used for shipping / COD weight. */
  weight?: number | null;
  bigSizeWeight?: number | null;
}

export const categoryAddition = async (data: categoryAddtionProps) => {
  const denied = await permissionError(["catalogue.manageCategories","upload.create"]);
  if (denied) return { error: denied.error };
  const user = await currentUser();
  const role = await currentRole();

  const { name, type, image, actualPrice, sellingPrice, customerPrice, bigPrice, customerBigPrice, price, mrpPercentage } =
    data;
  if (name.length === 0) {
    return { error: "Category Can't be empty" };
  }
  const lowercaseName = name.toLowerCase();

  const dbCategory = await getCategorybyName(lowercaseName);
  let code = lowercaseName.toUpperCase().substring(0, 3);
  const allCategory: any[] = (await getAllCategory()) || [];
  let arr: any[] = [];
  for (let i = 0; i < allCategory?.length; i++) {
    arr.push(allCategory[i].code);
  }
  let cnt = 0;
  while (arr.includes(code)) {
    cnt++;
    if (cnt === 10) {
      break;
    }
    code = code.substring(0, 2).concat(String(cnt));
  }
  if (dbCategory || cnt === 10) {
    return { error: "Category Already Exist" };
  }

  // const existingCategory = await db.category.findUnique({
  //     where: {
  //         normalizedLowerCase: category.toLowerCase(),
  //     },
  //     include: {
  //         deleted: true,
  //     },
  // });

  // if (existingCategory) {
  //     if (existingCategory.deleted) {
  //         // Prompt user to restore the category or choose a new name
  //         throw new Error(`A category with the name "${category}" is soft-deleted. Do you want to restore it?`);
  //     } else {
  //         // Handle case where an active category with the same name exists
  //         throw new Error(`A category with the name "${category}" already exists.`);
  //     }
  // }

  await db.category.create({
    data: {
      normalizedLowerCase: lowercaseName,
      name,
      code,
      type: type.toUpperCase(),
      image: image || "",
      actualPrice: actualPrice || 0,
      sellingPrice: sellingPrice || 0,
      customerPrice: customerPrice || 0,
      bigPrice: bigPrice || 0,
      customerBigPrice: customerBigPrice || 0,
      kurtiType: data.kurtiType || null,
      isVisibleForCustomer: true,
      mrpPercentage: mrpPercentage !== undefined && mrpPercentage !== null ? mrpPercentage : 30,
      weight: data.weight || null,
      bigSizeWeight: data.bigSizeWeight || null,
    },
  });

  const dbCategoryFetch = await getCategorybyName(lowercaseName);
  return { success: "category Added!", data: dbCategoryFetch };
};

export const categoryDelete = async (id: string) => {
  const denied = await permissionError("catalogue.delete");
  if (denied) return { error: denied.error };
  const user = await currentUser();

  const role = await currentRole();

  const dbparty = await getCategoryByID(id);

  if (!dbparty) {
    return { error: "party does not exist" };
  }

  const deletedCategory = await db.category.delete({
    where: { id: id },
  });

  return { success: "Deletion Success!", deletedCategory };
};

export const updateTotalItem = async (code: string, total: number) => {
  const denied = await permissionError(["upload.create","catalogue.manageCategories"]);
  if (denied) return { error: denied.error };
  console.log("code and total ---------------", code, total);
  const result = await db.category.update({
    where: { code: code },
    data: {
      totalItems: {
        increment: total, // adds 'total' to the current totalItem value
      },
    },
  });
  return { success: "Update Done!", result };
};

export const updateTotalPiece = async (code: string, total: number) => {
  const denied = await permissionError(["upload.create","catalogue.manageCategories"]);
  if (denied) return { error: denied.error };
  console.log("code and total in piece---------------", code, total);
  const result = await db.category.update({
    where: { code: code },
    data: {
      countTotal: {
        increment: total, // adds 'total' to the current totalItem value
      },
    },
  });
  return { success: "Update Done!", result };
};
export const categoryTypeUpdate = async (
  lowercaseName: string,
  newType: string
) => {
  const denied = await permissionError("catalogue.manageCategories");
  if (denied) return { error: denied.error };
  const newCategory = await db.category.update({
    where: { normalizedLowerCase: lowercaseName },
    data: {
      type: newType,
    },
  });

  return { success: "Update Done!", newCategory };
};

export const categoryUpdate = async (
  id: string,
  data: categoryAddtionProps
) => {
  const denied = await permissionError("catalogue.manageCategories");
  if (denied) return { error: denied.error };
  const user = await currentUser();
  const role = await currentRole();

  const {
    name,
    type,
    image,
    bigPrice,
    customerBigPrice,
    walletDiscount,
    sellingPrice,
    actualPrice,
    customerPrice,
    mrpPercentage,
    description,
    customerDescription,
  } = data;

  if (name.length === 0) {
    return { error: "Category Can't be empty" };
  }

  const lowercaseName = name.toLowerCase();

  const dbCategory = await getCategorybyName(lowercaseName);

  if (dbCategory && dbCategory.id !== id) {
    return { error: "Category Already Exist" };
  }

  const existingCategory = await getCategoryByID(id);
  if (!existingCategory) {
    return { error: "Category does not exist" };
  }

  const result = await db.$transaction(async (prisma) => {
    const updatedCategory = await prisma.category.update({
      where: { id: id },
      data: {
        normalizedLowerCase: lowercaseName,
        name,
        type: type.toUpperCase(),
        image: image ?? existingCategory.image,
        actualPrice: actualPrice ?? existingCategory.actualPrice,
        sellingPrice: sellingPrice ?? existingCategory.sellingPrice,
        customerPrice: customerPrice ?? existingCategory.customerPrice,
        bigPrice: bigPrice ?? existingCategory.bigPrice,
        customerBigPrice: customerBigPrice ?? existingCategory.customerBigPrice,
        walletDiscount: walletDiscount ?? existingCategory.walletDiscount,
        kurtiType: data.kurtiType ?? existingCategory.kurtiType,
        mrpPercentage: mrpPercentage !== undefined ? mrpPercentage : existingCategory.mrpPercentage,
        description: description !== undefined ? description : existingCategory.description,
        customerDescription:
          customerDescription !== undefined ? customerDescription : existingCategory.customerDescription,
        weight: data.weight !== undefined ? data.weight : existingCategory.weight,
        bigSizeWeight: data.bigSizeWeight !== undefined ? data.bigSizeWeight : existingCategory.bigSizeWeight,
      },
    });

    // Kurtis point at their category by NAME (matched case-insensitively, as the
    // category page does), so a rename must move them or they are left behind.
    // Deleted kurtis move too, so a restored one still finds its category.
    const inCategory = (n: string) => ({ equals: n, mode: "insensitive" as const });
    let movedCount = 0;
    if (existingCategory.name !== updatedCategory.name) {
      const moved = await prisma.kurti.updateMany({
        where: { category: inCategory(existingCategory.name) },
        data: { category: updatedCategory.name },
      });
      movedCount = moved.count;
      await prisma.task.updateMany({
        where: { category: inCategory(existingCategory.name) },
        data: { category: updatedCategory.name },
      });
      await prisma.task.updateMany({
        where: { targetCategory: inCategory(existingCategory.name) },
        data: { targetCategory: updatedCategory.name },
      });
    }

    // Every kurti in the category takes the category's selling, customer and
    // big-size prices on each save (not
    // only on change), so older kurtis and ones given their own price catch up.
    // A price left empty / 0 on the category is not pushed: upload treats that
    // as "no category price" and keeps the kurti's own. Past sales and orders
    // keep the price they were made at (they store their own copy).
    // The actual (purchase) price is NOT pushed: it is each kurti's own, entered
    // at upload, and is printed on its barcode label.
    const positive = (v: number | null | undefined) => (v && v > 0 ? v : null);
    const newSelling = positive(updatedCategory.sellingPrice);
    const newCustomer = positive(updatedCategory.customerPrice);

    const kurtiPrices: Record<string, unknown> = { bigPrice: updatedCategory.bigPrice || null };
    if (newSelling) kurtiPrices.sellingPrice = String(newSelling);
    if (newCustomer) kurtiPrices.customerPrice = newCustomer;

    const priced = await prisma.kurti.updateMany({
      where: { category: inCategory(updatedCategory.name), isDeleted: false },
      data: kurtiPrices,
    });

    // Billing and order screens read the kurti's linked Prices row, so keep it
    // in step the same way a single kurti's price edit does (whole rupees).
    if (newSelling) {
      const linked = await prisma.kurti.findMany({
        where: { category: inCategory(updatedCategory.name), isDeleted: false, pricesId: { not: null } },
        select: { pricesId: true },
      });
      const priceIds = linked.map((k) => k.pricesId).filter((p): p is string => !!p);
      if (priceIds.length) {
        const rupees = (v: number) => Math.trunc(v);
        await prisma.prices.updateMany({
          where: { id: { in: priceIds } },
          data: {
            sellingPrice1: rupees(newSelling),
            sellingPrice2: rupees(newSelling),
            sellingPrice3: rupees(newSelling),
          },
        });
      }
    }

    return { category: updatedCategory, movedCount, pricedCount: priced.count };
  }, { maxWait: 10000, timeout: 60000 });

  const parts = ["Category updated"];
  if (result.movedCount) parts.push(`${result.movedCount} kurti(s) moved to the new name`);
  parts.push(`selling prices updated on ${result.pricedCount} kurti(s)`);
  return { success: parts.join(", "), data: result.category };
};

export async function generateCategoryPDF(categoryCode: string) {
  try {
    const category = await db.category.findUnique({
      where: { code: categoryCode?.toUpperCase() },
    });

    if (!category) {
      throw new Error("Category not found");
    }

    const kurtis = await db.kurti.findMany({
      where: {
        category: category.name,
        isDeleted: false,
      },
      select: {
        code: true,
        category: true,
        sizes: true,
      },
    });

    // Generate PDF buffer
    const pdfBuffer = await generatePDFBuffer(kurtis, category.name);

    // Convert buffer to base64 for client-side download
    const base64PDF = pdfBuffer.toString("base64");

    return {
      success: true,
      pdfData: base64PDF,
      filename: `${categoryCode}_inventory_${
        new Date().toISOString().split("T")[0]
      }.pdf`,
    };
  } catch (error) {
    console.error("Error generating PDF:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to generate PDF",
    };
  }
}

async function generatePDFBuffer(
  kurtis: any[],
  categoryName: string
): Promise<Buffer> {
  try {
    const doc = new jsPDF({
      orientation: "portrait",
      unit: "mm",
      format: "a4",
    });

    doc.setFontSize(20);
    doc.setFont("helvetica", "bold");
    const title = `Kurti Stock Report - ${categoryName}`;
    const titleWidth = doc.getTextWidth(title);
    const pageWidth = doc.internal.pageSize.getWidth();
    doc.text(title, (pageWidth - titleWidth) / 2, 20);

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    const dateText = `Generated on: ${new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}`;
    const dateWidth = doc.getTextWidth(dateText);
    doc.text(dateText, (pageWidth - dateWidth) / 2, 30);

    const tableData: string[][] = [];

    for (const kurti of kurtis) {
      const sizes = Array.isArray(kurti.sizes) ? kurti.sizes : [];

      if (sizes.length === 0) {
        tableData.push([
          kurti.code || "",
          kurti.category || "",
          "-",
          "0",
          "", // Checkbox symbol
        ]);
      } else {
        for (const sizeData of sizes) {
          tableData.push([
            kurti.code || "",
            kurti.category || "",
            sizeData.size || "-",
            (sizeData.quantity || 0).toString(),
            "",
          ]);
        }
      }
    }

    autoTable(doc, {
      startY: 40,
      head: [["Kurti Code", "Category", "Size", "Stock Qty", "Store Qty"]],
      body: tableData,
      styles: {
        fontSize: 9,
        cellPadding: 3,
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [74, 85, 104],
        textColor: [255, 255, 255],
        fontSize: 10,
        fontStyle: "bold",
        halign: "center",
      },
      columnStyles: {
        0: { halign: "center" },
        1: { halign: "center" },
        2: { halign: "center" },
        3: { halign: "center" },
        4: { halign: "center" },
      },
      alternateRowStyles: {
        fillColor: [247, 250, 252], // Light gray for alternate rows
      },
      tableLineColor: [226, 232, 240],
      tableLineWidth: 0.5,
      margin: { left: 15, right: 15 },
    });

    const finalY = (doc as any).lastAutoTable.finalY + 15;
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");

    // Add background rectangle for total
    doc.setFillColor(226, 232, 240);
    doc.rect(15, finalY - 5, pageWidth - 30, 15, "F");

    // Add total text
    const totalText = `Total Items: ${kurtis.length}`;
    const totalWidth = doc.getTextWidth(totalText);
    doc.text(totalText, (pageWidth - totalWidth) / 2, finalY + 5);

    // Add footer with page numbers
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(8);
      doc.setFont("helvetica", "normal");
      doc.text(
        `Page ${i} of ${pageCount}`,
        pageWidth / 2,
        doc.internal.pageSize.getHeight() - 10,
        { align: "center" }
      );
    }

    const pdfArrayBuffer = doc.output("arraybuffer");
    return Buffer.from(pdfArrayBuffer);
  } catch (error) {
    console.error("PDF generation error:", error);
    throw error;
  }
}

export async function downloadPDF(categoryCode: string) {
  const result = await generateCategoryPDF(categoryCode);

  if (!result.success) {
    throw new Error(result.error);
  }

  return {
    base64: result.pdfData,
    filename: result.filename,
    mimeType: "application/pdf",
  };
}

export async function generateMultipleCategoryPDFs(categoryCodes: string[]) {
  const results = [];

  for (const categoryCode of categoryCodes) {
    try {
      const result = await generateCategoryPDF(categoryCode);
      results.push({ categoryCode, ...result });
    } catch (error) {
      results.push({
        categoryCode,
        success: false,
        error: error instanceof Error ? error.message : "Unknown error",
      });
    }
  }

  return results;
}

export const getCategoryOverallStates = async () => {
  const denied = await permissionError("catalogue.view");
  if (denied) return { totalItems: 0, totalPices: 0, totalStockPrice: 0, totalFullSets: 0 };
  try {
    const rows = await db.category.findMany({
      where: { isDeleted: false },
      select: {
        countTotal: true,
        sellingPrice: true,
        totalItems: true,
      },
    });

    const multipliedSum = rows.reduce(
      (acc, row) => acc + (row.countTotal ?? 0) * (row.sellingPrice ?? 0),
      0
    );

    const sums = await db.category.aggregate({
      _sum: {
        countTotal: true,
        totalItems: true,
      },
      where: {
        isDeleted: false,
      },
    });

    const countTotalSum = sums._sum.countTotal ?? 0;
    const totalItemsSum = sums._sum.totalItems ?? 0;
    const totalFullSets = await getTotalFullSetCount();

    // console.log("🚀 ~ getCategoryOverallStates ~ data:", data)

    // let totalItems = 0;
    // let totalPices = 0;
    // let totalStockPrice = 0;

    // for (let index = 0; index < categories.length; index++) {
    //   const item = categories[index];
    //   totalItems = totalItems + item.totalItems;
    //   totalPices = totalPices + item.countTotal;
    //   if (item.sellingPrice && item.countTotal && item.totalItems) {
    //     totalStockPrice = totalStockPrice + item?.totalItems * item.sellingPrice;
    //   }
    // }

    return {
      totalItems: totalItemsSum,
      totalPices: countTotalSum,
      totalStockPrice: multipliedSum,
      totalFullSets,
    };
  } catch (error) {
    console.error("Error fetching states:", error);
    return {
      totalItems: 0,
      totalPices: 0,
      totalStockPrice: 0,
      totalFullSets: 0,
    };
  }
};

/**
 * Stock-take for one category. With a `location`, only that location is emptied
 * (e.g. the 1st floor before it is re-scanned from /addstock); the other
 * locations keep their pieces. Without one, the whole category is wiped.
 */
export const clearStockData = async (
  categoryCode: string,
  location?: StockLocation
) => {
  const denied = await permissionError("catalogue.delete");
  if (denied) return { error: denied.error };
  if (location) {
    if (!isStockLocation(location)) {
      return { success: false, error: "Unknown stock location" };
    }
    return clearCategoryLocation(categoryCode, location);
  }
  try {
    const category = await db.category.findUnique({
      where: {
        code: categoryCode,
      },
    });

    if (!category) {
      return {
        success: false,
        error: "Category not found",
      };
    }

    const kurtis = await db.kurti.findMany({
      where: {
        category: category.name.toUpperCase(),
        isDeleted: false,
      },
    });
    if (kurtis.length === 0) {
      return {
        success: false,
        error: "No kurtis found in this category",
      };
    }

    await db.kurti.updateMany({
      where: {
        category: category.name.toUpperCase(),
      },
      data: {
        sizes: [],
        countOfPiece: 0,
        reservedSizes: [],
        lastUpdatedTime: getCurrTimeIST(),
      },
    });

    await db.category.update({
      where: {
        code: categoryCode.toUpperCase(),
      },
      data: {
        countTotal: 0,
        isStockReady: false,
      },
    });
    return {
      success: true,
      message: "Stock cleared successfully",
    };
  } catch (error) {
    console.error("Error fetching category data:", error);
    return {
      success: false,
      error: "Failed to fetch category data",
    };
  }
};

const clearCategoryLocation = async (
  categoryCode: string,
  location: StockLocation
) => {
  try {
    const category = await db.category.findUnique({
      where: { code: categoryCode },
    });
    if (!category) {
      return { success: false, error: "Category not found" };
    }

    const kurtis = await db.kurti.findMany({
      where: { category: category.name.toUpperCase(), isDeleted: false },
      select: { id: true, sizes: true, countOfPiece: true },
    });
    if (kurtis.length === 0) {
      return { success: false, error: "No kurtis found in this category" };
    }

    const currTime = getCurrTimeIST();
    let totalRemoved = 0;
    const updates: { id: string; sizes: any[]; countOfPiece: number }[] = [];
    for (const k of kurtis) {
      let removed = 0;
      const sizes = ((k.sizes as any[]) || [])
        .map((s: any) => {
          const cleared = clearLocation(s, location);
          removed += cleared.removed;
          return cleared.row;
        })
        .filter((s: any) => s.quantity > 0);
      if (removed === 0) continue;
      totalRemoved += removed;
      updates.push({
        id: k.id,
        sizes,
        countOfPiece: Math.max(0, (k.countOfPiece || 0) - removed),
      });
    }

    const BATCH = 25;
    for (let i = 0; i < updates.length; i += BATCH) {
      await Promise.all(
        updates.slice(i, i + BATCH).map((u) =>
          db.kurti.update({
            where: { id: u.id },
            data: { sizes: u.sizes, countOfPiece: u.countOfPiece, lastUpdatedTime: currTime },
          })
        )
      );
    }

    await db.category.update({
      where: { code: categoryCode.toUpperCase() },
      data: {
        countTotal: Math.max(0, (category.countTotal || 0) - totalRemoved),
        isStockReady: false,
      },
    });

    return {
      success: true,
      message: `Cleared ${totalRemoved} piece(s) from ${LOCATION_LABELS[location]}`,
    };
  } catch (error) {
    console.error("Error clearing location stock:", error);
    return { success: false, error: "Failed to clear stock" };
  }
};

export const setStockReady = async (categoryCode: string) => {
  const denied = await permissionError("catalogue.manageCategories");
  if (denied) return { error: denied.error };
  try {
    const category = await db.category.findUnique({
      where: {
        code: categoryCode,
      },
    });

    if (!category) {
      return {
        success: false,
        error: "Category not found",
      };
    }

    if (category.isStockReady) {
      return {
        success: false,
        error: "Stock is already marked as ready",
      };
    }

    await db.category.update({
      where: {
        code: categoryCode,
      },
      data: {
        isStockReady: true,
      },
    });

    return {
      success: true,
      message: "Stock marked as ready successfully",
    };
  } catch (error) {
    console.error("Error setting stock ready:", error);
    return {
      success: false,
      error: "Failed to set stock ready",
    };
  }
};

export const toggleVisibilityForCustomer = async (categoryCode: string) => {
  const denied = await permissionError("catalogue.manageCategories");
  if (denied) return { error: denied.error };
  try {
    const category = await db.category.findUnique({
      where: {
        code: categoryCode,
      },
    });

    if (!category) {
      return {
        success: false,
        error: "Category not found",
      };
    }

    const updatedCategory = await db.category.update({
      where: {
        code: categoryCode,
      },
      data: {
        isVisibleForCustomer: !category.isVisibleForCustomer,
      },
    });

    return {
      success: true,
      message: `Category visibility ${updatedCategory.isVisibleForCustomer ? "enabled" : "disabled"} successfully`,
      data: updatedCategory,
    };
  } catch (error) {
    console.error("Error toggling visibility:", error);
    return {
      success: false,
      error: "Failed to toggle visibility",
    };
  }
};
type SizeObject = {
  size?: string;
  quantity?: number;
};

// export default async function syncCategoryData() {
//       const categories = await db.category.findMany();

//   for (const category of categories) {
//     // For each category, find all KURTIs with that category
//     const kurtis = await db.kurti.findMany({
//       where: {
//         category: category.name,
//         isDeleted: false,
//       },
//     });

//     // totalItems is total number of kurtis for this category
//     const totalItems = kurtis.length;

//     // Sum quantities from sizes arrays of all kurtis, ignoring -1 quantities
//     let countTotal = 0;

//     for (const kurti of kurtis) {
//       // sizes field is Json[], as per your schema, parse and sum
//       const sizes = kurti.sizes as SizeObject[] | null;
//       if (sizes && Array.isArray(sizes)) {
//         for (const sizeObject of sizes) {
//           if (sizeObject?.quantity !== -1 && typeof sizeObject.quantity == "number") {
//             countTotal += sizeObject.quantity;
//           }
//         }
//       }
//     }

//     console.log(
//       `Updated category ${category.name} with totalItems=${totalItems} and countTotal=${countTotal}`
//     );
//     // Update the category with aggregated totals
//     await db.category.update({
//       where: { id: category.id },
//       data: {
//         totalItems,
//         countTotal: countTotal ?? 0,
//       },
//     });

//      return { success: true };
//     console.log(
//       `Updated category ${category.name} with totalItems=${totalItems} and countTotal=${countTotal}`
//     );
//   }
// }

export default async function syncCategoryData() {
  const denied = await permissionError("catalogue.view");
  if (denied) return;
  const categories = await db.category.findMany();

  await Promise.all(
    categories.map(async (category) => {
      const kurtis = await db.kurti.findMany({
        where: {
          category: category.name,
          isDeleted: false,
        },
      });

      const totalItems = kurtis.length;
      let countTotal = 0;

      for (const kurti of kurtis) {
        const sizes = kurti.sizes as { quantity: number }[] | null;
        if (sizes) {
          for (const sizeObject of sizes) {
            if (
              sizeObject?.quantity !== -1 &&
              typeof sizeObject.quantity === "number"
            ) {
              countTotal += sizeObject.quantity;
            }
          }
        }
      }

      await db.category.update({
        where: { id: category.id },
        data: {
          totalItems,
          countTotal,
        },
      });
    })
  );

  return { success: true, message: "All categories updated successfully!" };
}
