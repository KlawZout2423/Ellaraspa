import { z } from "zod";

export function normalizeCorporateCode(code: string): string {
  return code.trim().toUpperCase();
}

export const corporateOfferSchema = z
  .object({
    id: z.uuid().optional().or(z.literal("")),
    companyName: z
      .string()
      .trim()
      .min(2, "Enter the company name (at least 2 characters).")
      .max(100, "Company name must be under 100 characters."),
    code: z
      .string()
      .transform(normalizeCorporateCode)
      .pipe(
        z
          .string()
          .regex(
            /^[A-Z0-9_-]{2,32}$/,
            "Code must be 2–32 characters using letters, numbers, dashes or underscores.",
          ),
      ),
    discountType: z.enum(["percent", "fixed"]),
    discountValue: z.coerce
      .number()
      .positive("Discount must be greater than zero.")
      .refine((n) => Math.round(n * 100) === n * 100, "Use at most 2 decimal places."),
    maxRedemptions: z
      .union([z.literal(""), z.coerce.number().int().positive("Limit must be at least 1.")])
      .transform((v) => (v === "" ? null : v)),
    expiresAt: z
      .string()
      .trim()
      .optional()
      .default("")
      .transform((v) => (v ? new Date(`${v}T23:59:59Z`).toISOString() : null)),
    active: z.boolean().default(true),
  })
  .refine((v) => v.discountType !== "percent" || v.discountValue < 100, {
    message: "Percentage discount must be less than 100%.",
    path: ["discountValue"],
  });

export type CorporateOfferInput = z.input<typeof corporateOfferSchema>;
