import { z } from "zod";

/** What a booking needs, shared by the server action and the tests. */
export const bookingSchema = z.object({
  serviceId: z.uuid({ message: "Please choose a treatment." }),
  startAt: z.iso.datetime({ message: "Please choose a time." }),
  name: z.string().trim().min(2, "Please enter your name.").max(100),
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{7,20}$/, "Please enter a valid phone number."),
  email: z.union([z.literal(""), z.email("Please enter a valid email address.")]),
  notes: z.string().trim().max(500, "Notes must be under 500 characters."),
  corporateCode: z.string().trim().max(32, "Corporate code is too long.").optional().default(""),
});

/** Online guests must also have agreed to the terms. Staff phone bookings skip this. */
export const publicBookingSchema = bookingSchema.extend({
  acceptedTerms: z.literal(true, { message: "Please agree to the Terms & Conditions to continue." }),
});

export type BookingInput = z.input<typeof bookingSchema>;
export type PublicBookingInput = z.input<typeof publicBookingSchema>;
