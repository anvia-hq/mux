import { z } from "zod";

export const secretParamSchema = z.object({
  name: z.string().regex(/^[A-Z][A-Z0-9_]{0,63}$/),
});

export const setSecretBodySchema = z.object({
  value: z.string().trim().min(1).max(4096),
});
