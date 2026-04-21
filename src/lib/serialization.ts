import type { Question as DbQuestion } from "@prisma/client";
import {
  BLOCK_TYPES,
  QUESTION_TYPES,
  type BlockType,
  type QuestionType,
  type ResponseBlockInput,
  type QuestionInput,
} from "./definitions";

export type UiResponseBlock = ResponseBlockInput;

export type UiQuestion = QuestionInput & {
  isDesigning?: boolean;
};

type QuestionMetadata = {
  blocks: UiResponseBlock[];
};

const EMPTY_METADATA: QuestionMetadata = { blocks: [] };

function isBlockType(value: unknown): value is BlockType {
  return typeof value === "string" && (BLOCK_TYPES as readonly string[]).includes(value);
}

function isQuestionType(value: unknown): value is QuestionType {
  return typeof value === "string" && (QUESTION_TYPES as readonly string[]).includes(value);
}

function parseBlocks(raw: unknown): UiResponseBlock[] {
  if (!raw || typeof raw !== "object" || !("blocks" in raw)) return [];
  const maybe = (raw as { blocks?: unknown }).blocks;
  if (!Array.isArray(maybe)) return [];
  return maybe.flatMap((b): UiResponseBlock[] => {
    if (!b || typeof b !== "object") return [];
    const obj = b as Record<string, unknown>;
    if (typeof obj.id !== "string" || typeof obj.label !== "string") return [];
    if (!isBlockType(obj.type)) return [];
    const block: UiResponseBlock = {
      id: obj.id,
      type: obj.type,
      label: obj.label,
      required: Boolean(obj.required),
    };
    if (Array.isArray(obj.options)) {
      block.options = obj.options.filter((o): o is string => typeof o === "string");
    }
    return [block];
  });
}

export function parseQuestionMetadata(metadata: string | null | undefined): QuestionMetadata {
  if (!metadata) return EMPTY_METADATA;
  try {
    const parsed = JSON.parse(metadata);
    return { blocks: parseBlocks(parsed) };
  } catch {
    return EMPTY_METADATA;
  }
}

export function dbQuestionToUi(row: DbQuestion): UiQuestion {
  const { blocks } = parseQuestionMetadata(row.metadata);
  const type: QuestionType = isQuestionType(row.type) ? row.type : "QUESTION";
  return {
    id: row.id,
    type,
    title: row.text,
    blocks,
    required: row.required,
    justification: row.justification ?? undefined,
    isDesigning: false,
  };
}

export function uiQuestionToDb(
  q: UiQuestion,
  orderId: number
): {
  orderId: number;
  text: string;
  type: QuestionType;
  required: boolean;
  metadata: string;
  justification: string | null;
} {
  const blocks: UiResponseBlock[] = q.blocks.map((b) => ({
    id: b.id,
    type: b.type,
    label: b.label,
    required: Boolean(b.required),
    ...(b.options ? { options: [...b.options] } : {}),
  }));

  return {
    orderId,
    text: q.title,
    type: q.type ?? "QUESTION",
    required: q.required ?? true,
    metadata: JSON.stringify({ blocks }),
    justification: q.justification?.trim() ? q.justification : null,
  };
}

export function buildQuestionnaireSnapshot(questions: DbQuestion[]): string {
  const snapshot = [...questions]
    .sort((a, b) => a.orderId - b.orderId)
    .map((q) => {
      const { blocks } = parseQuestionMetadata(q.metadata);
      return {
        id: q.id,
        orderId: q.orderId,
        type: isQuestionType(q.type) ? q.type : "QUESTION",
        text: q.text,
        required: q.required,
        justification: q.justification ?? null,
        blocks,
      };
    });
  return JSON.stringify({ version: 1, questions: snapshot });
}
