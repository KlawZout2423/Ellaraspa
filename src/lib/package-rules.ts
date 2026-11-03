import { z } from "zod";
import { includesFrom, packagePhoto } from "./packages.ts";

/** What the owner fills in on the dashboard's Packages page. */
export const packageSchema = z.object({
  id: z.union([z.literal(""), z.uuid()]),
  name: z.string().trim().min(2, "Give the package a name.").max(80),
  label: z.string().trim().max(60),
  description: z.string().trim().max(600),
  includes: z
    .string()
    .transform(includesFrom)
    .pipe(
      z
        .array(z.string().max(120, "Keep each included item under 120 characters."))
        .min(1, "List at least one thing the package includes.")
        .max(20, "List at most 20 included items."),
    ),
  price: z.coerce.number({ message: "Enter a price." }).min(0, "Price can't be negative."),
  image: z.string().transform(packagePhoto),
  sort_order: z.coerce.number().int().default(0),
  active: z
    .string()
    .optional()
    .transform((value) => value === "on"),
});
