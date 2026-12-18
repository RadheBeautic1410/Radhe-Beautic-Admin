import { UserRole } from "@prisma/client";
import * as z from "zod";

export const RequestSchema = z.object({
  role: z.enum([
    UserRole.ADMIN,
    UserRole.USER,
    UserRole.MOD,
    UserRole.REFERRER,
  ]),
});

export const ModeratorUpdateSchema = z.object({
  isVerified: z.boolean(),
  role: z.enum([UserRole.ADMIN, UserRole.SELLER]),
});

export const partyAddSchema = z.object({
  name: z.string().min(1, {
    message: "Party is required",
  }),
});

export const categoryAddSchema = z.object({
  name: z.string().min(1, {
    message: "Category is required",
  }),
  type: z.string().min(1, {
    message: "Type is required",
  }),
  kurtiType: z.string().min(1, {
    message: "Kurti Type is required",
  }),
  image: z
    .union([z.string().url({ message: "Image must be a valid URL" }), z.literal("")])
    .optional()
    .transform((val) => (val === "" ? undefined : val)),
  price: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? undefined : num;
    },
    z
      .number()
      .min(1, {
        message: "Price must be a number greater than 0",
      })
      .optional()
  ),
  actualPrice: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? undefined : num;
    },
    z
      .number()
      .min(1, {
        message: "Big price must be a number greater than 0",
      })
      .optional()
  ),
  sellingPrice: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? undefined : num;
    },
    z
      .number()
      .min(1, {
        message: "Big price must be a number greater than 0",
      })
      .optional()
  ),
  customerPrice: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? undefined : num;
    },
    z
      .number()
      .min(1, {
        message: "Customer price must be a number greater than 0",
      })
      .optional()
  ),
  bigPrice: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? undefined : num;
    },
    z
      .number()
      .min(1, {
        message: "Big price must be a number greater than 0",
      })
      .optional()
  ),
  customerBigPrice: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? undefined : num;
    },
    z
      .number()
      .min(1, {
        message: "Customer big price must be a number greater than 0",
      })
      .optional()
  ),
  mrpPercentage: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return 30;
      if (typeof val === "number") return val;
      const num = parseFloat(val as string);
      return isNaN(num) ? 30 : num;
    },
    z
      .number()
      .min(0, {
        message: "MRP percentage must be 0 or greater",
      })
      .optional()
  ),
  weight: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseInt(val as string, 10);
      return isNaN(num) ? undefined : num;
    },
    z.number().int().min(1, { message: "Weight must be at least 1 gram" }).optional()
  ),
  bigSizeWeight: z.preprocess(
    (val) => {
      if (val === "" || val === null || val === undefined) return undefined;
      if (typeof val === "number") return val;
      const num = parseInt(val as string, 10);
      return isNaN(num) ? undefined : num;
    },
    z.number().int().min(1, { message: "Big size weight must be at least 1 gram" }).optional()
  ),
});

export const stockUpdateSchema = z.object({
  sizes: z.array(
    z.object({
      size: z.string(),
      quantity: z.number(),
    })
  ),
});

export const SettingSchema = z
  .object({
    password: z.optional(z.string().min(6)),
    newPassword: z.optional(z.string().min(6)),
    qrCode: z.any().optional(), // Add this line to include qrCode
  })
  .refine(
    (data) => {
      if (data.password && !data.newPassword) {
        return false;
      }
      return true;
    },
    {
      message: "New password is required!",
      path: ["newPassword"],
    }
  )
  .refine(
    (data) => {
      if (data.newPassword && !data.password) {
        return false;
      }
      return true;
    },
    {
      message: "Password is required!",
      path: ["password"],
    }
  );

export const LoginSchema = z.object({
  phoneNumber: z.string().length(10, {
    message: "Phone Number is required",
  }),
  password: z.string().min(6, {
    message: "Password must be at least 6 characters",
  }),
  code: z.optional(z.string()),
});

export const RegisterSchema = z.object({
  phoneNumber: z.string().length(10, {
    message: "Email is required",
  }),
  password: z.string().min(6, {
    message: "Minimum 6 characters required",
  }),
  name: z.string().min(1, {
    message: "Name is required",
  }),
  role: z.enum([
    UserRole.ADMIN,
    UserRole.SELLER,
    UserRole.UPLOADER,
    UserRole.RESELLER,
  ]),
});

export const ResetSchema = z.object({
  phoneNumber: z.string().length(10, {
    message: "Email is required",
  }),
});

export const NewPasswordSchema = z.object({
  password: z.string().min(6, {
    message: "Minimum 6 characters required",
  }),
});

export const KurtiSchema = z.object({
  images: z.array(
    z.object({ url: z.string(), id: z.string(), is_hidden: z.boolean() })
  ),
  videos: z
    .array(
      z.object({ url: z.string(), id: z.string(), is_hidden: z.boolean() })
    )
    .optional(),
  sizes: z.array(
    z.object({
      size: z.string(),
      quantity: z.number(),
    })
  ),
  party: z.string().min(1, { message: "Please select the party." }),
  sellingPrice: z.string().refine(
    (val) => {
      const numericValue = parseFloat(val);
      return !Number.isNaN(numericValue) && numericValue > 0;
    },
    {
      message: "Sell price must be a number greater than 0",
    }
  ),
  actualPrice: z
    .string()
    .optional()
    .refine(
      (val) => {
        if (!val) return true; // Actual price is optional, so if it's not provided, validation passes
        const numericValue = parseFloat(val);
        return (
          !Number.isNaN(numericValue) && numericValue > 0 && numericValue > 0
        );
      },
      {
        message:
          "Actual price must be a number greater than 0 and less than or equal to sell price",
      }
    ),
  customerPrice: z.string().refine(
    (val) => {
      const numericValue = parseFloat(val);
      return !Number.isNaN(numericValue) && numericValue > 0;
    },
    {
      message: "Customer price must be a number greater than 0",
    }
  ),
  countOfPiece: z.number(),
  category: z.string().min(1, { message: "Please select the category." }),
  code: z.string(),
  weight: z.number().min(0, { message: "Weight must be 0 or greater" }).optional(),
  name: z.string().optional(),
  description: z.string().optional(),
  fabric: z.string().optional(),
  fitShape: z.string().optional(),
  length: z.string().optional(),
  neck: z.string().optional(),
  occasion: z.string().optional(),
  pattern: z.string().optional(),
  sleeve: z.string().optional(),
  stitchType: z.string().optional(),
  color: z.string().optional(),
  parentCode: z.string().optional(),
});

export const categoryEditSchema = z.object({
  id: z.string(),
  name: z.string().min(1, "Name is required"),
  type: z.string().optional(),
  image: z.string().optional(),
  bigPrice: z.number().optional(),
  customerBigPrice: z.number().optional(),
  sellingPrice: z.number().optional(),
  actualPrice: z.number().optional(),
  customerPrice: z.number().optional(),
  walletDiscount: z.number().min(0, "Discount must be zero or more").optional(),
  kurtiType: z.string(),
  mrpPercentage: z.number().min(0, "MRP percentage must be zero or more").optional(),
  description: z.string().optional(),
  customerDescription: z.string().optional(),
  // null = cleared in the form
  weight: z.number().int().min(1, "Weight must be at least 1 gram").nullable().optional(),
  bigSizeWeight: z.number().int().min(1, "Big size weight must be at least 1 gram").nullable().optional(),
});
