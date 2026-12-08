import { z } from "zod";

export const regNumberSchema = z
  .string()
  .trim()
  .min(2, "Employee Registration Number must be at least 2 characters.")
  .max(32, "Employee Registration Number must be at most 32 characters.")
  .transform((val) => val.toUpperCase())
  .refine(
    (val) => /^[A-Z0-9][A-Z0-9_-]*$/.test(val),
    "Registration Number may only contain letters, numbers, hyphens, and underscores."
  );

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, "Username is required.")
    .max(64, "Username is too long."),
  password: z
    .string()
    .min(1, "Password is required.")
    .max(128, "Password is too long."),
});

export const lookupSchema = z.object({
  token: z.string().trim().min(1, "Wall QR token is required."),
  regNumber: regNumberSchema,
});

export const checkInSubmitSchema = z.object({
  token: z.string().trim().min(1, "Wall QR token is required."),
  regNumber: regNumberSchema,
  employeeName: z
    .string()
    .trim()
    .min(2, "Employee Name must be at least 2 characters.")
    .max(80, "Employee Name must be at most 80 characters.")
    .optional(),
  remarks: z
    .string()
    .trim()
    .max(200, "QC Remarks must be at most 200 characters.")
    .optional()
    .nullable(),
  latitude: z.number().finite().min(-90).max(90).optional().nullable(),
  longitude: z.number().finite().min(-180).max(180).optional().nullable(),
});

export const editRecordSchema = z.object({
  employeeName: z
    .string()
    .trim()
    .min(2, "Employee Name must be at least 2 characters.")
    .max(80, "Employee Name must be at most 80 characters."),
  date: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format."),
  inTime: z.string().trim().min(1, "In Time is required."),
  outTime: z.string().trim().nullable().optional(),
  remarks: z
    .string()
    .trim()
    .max(200, "Remarks must be at most 200 characters.")
    .nullable()
    .optional(),
});

export const settingsSchema = z
  .object({
    workplaceName: z
      .string()
      .trim()
      .min(2, "Workplace name must be at least 2 characters.")
      .max(100, "Workplace name must be at most 100 characters."),
    geofenceEnabled: z.boolean(),
    latitude: z.number().finite().min(-90).max(90).nullable(),
    longitude: z.number().finite().min(-180).max(180).nullable(),
    radiusMeters: z
      .number()
      .int("Radius must be a whole number of meters.")
      .min(10, "Allowed radius must be at least 10 meters.")
      .max(50000, "Allowed radius cannot exceed 50,000 meters."),
  })
  .superRefine((data, ctx) => {
    if (data.geofenceEnabled) {
      if (data.latitude === null || data.longitude === null) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message:
            "Latitude and Longitude are required when GPS geofencing is enabled.",
          path: ["latitude"],
        });
      }
    }
  });
