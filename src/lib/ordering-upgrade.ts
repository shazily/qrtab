import { z } from "zod";

export const upgradeRequestSchema = z.object({
  restaurantId: z.string().uuid(),
  contactName: z.string().trim().min(1).max(120),
  phone: z.string().transform(value => value.replace(/[\s()-]/g, "").replace(/^00/, "+")).pipe(z.string().regex(/^\+[1-9][0-9]{7,14}$/, "INVALID_PHONE")),
  tableCount: z.number().int().min(1).max(1000),
  notes: z.string().trim().max(1000).default(""),
});