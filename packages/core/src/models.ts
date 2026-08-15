import { z } from "zod";

/**
 * Person schema — validates individual person records.
 */
export const PersonSchema = z
  .object({
    id: z.string().min(1, "ID不能为空").regex(/^(gen\d{2}_[^_]+_\d{3,}|geneal_\d{2}_[^_]+_\w+)$/, "ID格式无效（必须为 genXX_name_XXX 或 geneal_XX_name_xxx）"),
    name: z.string().min(1, "姓名不能为空"),
    gender: z
      .enum(["male", "female"], {
        errorMap: () => ({ message: "性别必须是 male 或 female" }),
      })
      .optional(),
    birth_year: z.number().int().min(1).max(9999).optional(),
    birth_month: z.number().int().min(1).max(12).optional(),
    birth_day: z.number().int().min(1).max(31).optional(),
    birth_text: z.string().optional(),
    death_year: z.number().int().min(1).max(9999).optional(),
    death_month: z.number().int().min(1).max(12).optional(),
    death_day: z.number().int().min(1).max(31).optional(),
    death_text: z.string().optional(),
    story: z.string().optional(),
    photos: z.array(z.string()).optional(),
    courtesy_name: z.string().optional(),
    birth_order: z.number().int().optional(),
    birth_order_text: z.string().optional(),
    married_to: z.string().optional(),
  })
  .superRefine((data, ctx) => {
    if (
      data.birth_year !== undefined &&
      data.death_year !== undefined &&
      data.death_year <= data.birth_year
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "去世年份不能早于或等于出生年份",
        path: ["death_year"],
      });
    }
    // Month/day range: if month is present, day must be ≤ 31 (already enforced by schema)
    // but additional logic: day without month is meaningless
    if (data.birth_day !== undefined && data.birth_month === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "有出生日则必须有出生月",
        path: ["birth_day"],
      });
    }
    if (data.death_day !== undefined && data.death_month === undefined) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "有去世日则必须有去世月",
        path: ["death_day"],
      });
    }
  })

export type Person = z.infer<typeof PersonSchema>;

/**
 * Relationship schema — validates family relationships.
 */
const ParentChildBase = z.object({
  type: z.literal("parent_child"),
  parent: z.string(),
  child: z.string().optional(),
  notes: z.string().optional(),
});

const SpouseBase = z.object({
  type: z.literal("spouse"),
  person1: z.string(),
  person2: z.string(),
  notes: z.string().optional(),
});

const AdoptionBase = z.object({
  type: z.literal("adoption"),
  parent: z.string(),
  child: z.string().optional(),
  notes: z.string().optional(),
});

const AdoptionOutBase = z.object({
  type: z.literal("adoption_out"),
  biological_parent: z.string(),
  adoptive_parent: z.string(),
  adoptive_child: z.string().optional(),
  notes: z.string().optional(),
});

const SiblingBase = z.object({
  type: z.literal("sibling"),
  person1: z.string(),
  person2: z.string(),
  notes: z.string().optional(),
});

const RelationshipUnion = z.discriminatedUnion("type", [
  ParentChildBase,
  SpouseBase,
  AdoptionBase,
  AdoptionOutBase,
  SiblingBase,
]);

export const RelationshipSchema = RelationshipUnion.superRefine((data, ctx) => {
  if (data.type === "parent_child") {
    if (!data.parent || !data.child) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "亲子关系必须指定parent和child",
      });
    }
  }
  if (data.type === "spouse") {
    if (data.person1 === data.person2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "配偶关系的两个人物不能相同",
      });
    }
  }
  if (data.type === "adoption") {
    if (!data.parent || !data.child) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "收养关系必须指定parent和child",
      });
    }
  }
  if (data.type === "adoption_out") {
    if (
      !data.biological_parent ||
      !data.adoptive_parent ||
      !data.adoptive_child
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message:
          "出嗣关系必须指定biological_parent、adoptive_parent和adoptive_child",
      });
    }
  }
  if (data.type === "sibling") {
    if (!data.person1 || !data.person2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "兄弟姐妹关系必须指定person1和person2",
      });
    }
    if (data.person1 === data.person2) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "兄弟姐妹关系的两个人物不能相同",
      });
    }
  }
});

export type Relationship = z.infer<typeof RelationshipSchema>;
