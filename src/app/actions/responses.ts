"use server";

import { z, type ZodType } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";
import {
  MAX_RESPONSE_PAYLOAD_BYTES,
  type BlockType,
} from "@/lib/definitions";
import {
  buildQuestionnaireSnapshot,
  parseQuestionMetadata,
} from "@/lib/serialization";

export type SubmitResponseInput = {
  auditId: string;
  sessionToken: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  responses: Record<string, Record<string, any>>;
};

export type SubmitResponseResult =
  | { ok: true; responseId: string; duplicate?: boolean }
  | { ok: false; error: string; fieldErrors?: Record<string, string> };

function blockSchema(type: BlockType, required: boolean, options: string[] | undefined): ZodType {
  let base: ZodType;
  switch (type) {
    case "SHORT_TEXT":
    case "LONG_TEXT":
    case "ADDRESS": {
      const s = z.string().max(5000);
      base = required ? s.min(1, "Please answer this question") : s;
      break;
    }
    case "NUMBER": {
      const n = z.coerce
        .number({ message: "Please enter a number" })
        .finite();
      base = required
        ? z.preprocess(
            (v) => (v === "" || v === null || v === undefined ? undefined : v),
            n
          )
        : z.preprocess(
            (v) => (v === "" || v === null || v === undefined ? undefined : v),
            n.optional()
          );
      break;
    }
    case "DATE": {
      const d = z.coerce.date({ message: "Please pick a date" });
      base = required
        ? z.preprocess(
            (v) => (v === "" || v === null || v === undefined ? undefined : v),
            d
          )
        : z.preprocess(
            (v) => (v === "" || v === null || v === undefined ? undefined : v),
            d.optional()
          );
      break;
    }
    case "YES_NO": {
      const e = z.enum(["yes", "no"]);
      base = required ? e : e.optional();
      break;
    }
    case "OPTIONS_SINGLE": {
      const opts = (options ?? []).filter((o) => o.length > 0);
      if (opts.length === 0) {
        base = z.string().optional();
      } else {
        const e = z.enum(opts as [string, ...string[]]);
        base = required ? e : e.optional();
      }
      break;
    }
    case "OPTIONS_MULTIPLE": {
      const opts = (options ?? []).filter((o) => o.length > 0);
      if (opts.length === 0) {
        base = z.array(z.string()).optional();
      } else {
        const e = z.enum(opts as [string, ...string[]]);
        base = required
          ? z.array(e).min(1, "Pick at least one option")
          : z.array(e).optional();
      }
      break;
    }
    default: {
      base = z.any();
    }
  }
  return base;
}

export async function submitResponseAction(input: SubmitResponseInput): Promise<SubmitResponseResult> {
  try {
    // Payload size cap (server-side)
    const rawSize = Buffer.byteLength(JSON.stringify(input.responses ?? {}), "utf8");
    if (rawSize > MAX_RESPONSE_PAYLOAD_BYTES) {
      return { ok: false, error: "Response is too large." };
    }

    if (!input.auditId || typeof input.auditId !== "string") {
      return { ok: false, error: "Missing audit id." };
    }
    if (!input.sessionToken || typeof input.sessionToken !== "string" || input.sessionToken.length > 128) {
      return { ok: false, error: "Missing or invalid session token." };
    }

    const audit = await prisma.audit.findUnique({
      where: { id: input.auditId },
      select: {
        id: true,
        questionnaires: {
          orderBy: { version: "desc" },
          take: 1,
          include: { questions: { orderBy: { orderId: "asc" } } },
        },
      },
    });

    if (!audit || audit.questionnaires.length === 0) {
      return { ok: false, error: "This audit isn't currently accepting responses." };
    }
    const questionnaire = audit.questionnaires[0];
    if (questionnaire.status !== "PUBLISHED") {
      return { ok: false, error: "This audit isn't currently accepting responses." };
    }

    // Build dynamic schema from the questionnaire
    const questionShapes: Record<string, ZodType> = {};
    for (const q of questionnaire.questions) {
      if (q.type === "PAGE_BREAK") continue;
      const { blocks } = parseQuestionMetadata(q.metadata);
      if (blocks.length === 0) continue;
      const blockShapes: Record<string, ZodType> = {};
      for (const b of blocks) {
        const qIsRequired = q.required !== false;
        const blockRequired = Boolean(b.required) && qIsRequired;
        blockShapes[b.id] = blockSchema(b.type, blockRequired, b.options);
      }
      const isQuestionRequired = q.required !== false;
      const objectSchema = z.object(blockShapes);
      questionShapes[q.id] = isQuestionRequired ? objectSchema : objectSchema.partial();
    }

    const fullSchema = z.object(questionShapes).strict();
    const parsed = fullSchema.safeParse(input.responses ?? {});
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const path = issue.path.join(".");
        if (path && !fieldErrors[path]) {
          fieldErrors[path] = issue.message;
        }
      }
      return {
        ok: false,
        error: "Please complete all required questions before submitting.",
        fieldErrors,
      };
    }

    const snapshot = buildQuestionnaireSnapshot(questionnaire.questions);

    try {
      const created = await prisma.response.create({
        data: {
          questionnaireId: questionnaire.id,
          sessionToken: input.sessionToken,
          data: JSON.stringify(parsed.data),
          questionnaireSnapshot: snapshot,
        },
        select: { id: true },
      });
      return { ok: true, responseId: created.id };
    } catch (err) {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        // Already submitted from this session — show the same thank-you screen.
        const existing = await prisma.response.findUnique({
          where: {
            questionnaireId_sessionToken: {
              questionnaireId: questionnaire.id,
              sessionToken: input.sessionToken,
            },
          },
          select: { id: true },
        });
        if (existing) {
          return { ok: true, responseId: existing.id, duplicate: true };
        }
      }
      throw err;
    }
  } catch (err) {
    console.error("submitResponseAction failed", err);
    return { ok: false, error: "Something went wrong. Please try again." };
  }
}
