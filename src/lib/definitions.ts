import { z } from "zod";

export const BLOCK_TYPES = [
  "SHORT_TEXT",
  "LONG_TEXT",
  "NUMBER",
  "DATE",
  "YES_NO",
  "OPTIONS_SINGLE",
  "OPTIONS_MULTIPLE",
  "ADDRESS",
] as const;
export type BlockType = (typeof BLOCK_TYPES)[number];

export const QUESTION_TYPES = ["QUESTION", "PAGE_BREAK"] as const;
export type QuestionType = (typeof QUESTION_TYPES)[number];

export const responseBlockSchema = z.object({
  id: z.string().min(1),
  type: z.enum(BLOCK_TYPES),
  label: z.string().min(1).max(500),
  required: z.boolean(),
  options: z.array(z.string().min(1).max(200)).optional(),
});
export type ResponseBlockInput = z.infer<typeof responseBlockSchema>;

export const questionSchema = z.object({
  id: z.string().min(1),
  type: z.enum(QUESTION_TYPES).optional(),
  title: z.string().min(1).max(1000),
  blocks: z.array(responseBlockSchema),
  required: z.boolean().optional(),
  justification: z.string().max(2000).optional(),
});
export type QuestionInput = z.infer<typeof questionSchema>;

export const upsertAuditSchema = z.object({
  title: z.string().min(1, "Title is required").max(200),
  clinicalDomain: z.string().min(1, "Clinical domain is required").max(100),
  targetPopulation: z.string().max(500).optional().nullable(),
  questions: z.array(questionSchema),
});
export type UpsertAuditInput = z.infer<typeof upsertAuditSchema>;

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters")
    .max(100, "Password too long"),
  name: z.string().trim().max(100).optional(),
});
export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(1, "Password is required").max(100),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const MAX_RESPONSE_PAYLOAD_BYTES = 100 * 1024;

export type SessionPayload = {
  userId: string;
  email: string;
  expiresAt: number;
};
