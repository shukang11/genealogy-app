import { z } from "zod";

/**
 * 已知缺失的枚举：登记「谱上确实没有这一项」，与「还没录」区分。
 */
export const GapSchema = z.enum([
  "parent",
  "spouse",
  "children",
  "dates",
  "given_name",
  "origin",
  "residence",
  "courtesy_name",
]);

export type Gap = z.infer<typeof GapSchema>;

/** 谱上状态标记。数组允许并存，例如「只见名字」+「外族出嗣」。 */
export const StatusSchema = z.enum([
  "only_name",
  "no_heirs",
  "unmarried",
  "external",
  "adopted_out_ext",
  "adopted_in_ext",
]);

export type PersonStatus = z.infer<typeof StatusSchema>;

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
    /** 世内显示序：导入时生成一次，此后不由程序重排。 */
    sort_order: z.number().int().min(0).optional(),
    /** 配氏本名（谱面「名左：张氏，桂芝」中的「桂芝」）。 */
    given_name: z.string().optional(),
    /** 出身：配氏为「某村某人之女/姐/妹」；本族人为迁出地。 */
    origin: z.string().optional(),
    /** 居住地（「住北京香山」）。 */
    residence: z.string().optional(),
    /** 存疑与候选字，原话照录。 */
    uncertain: z.array(z.string()).optional(),
    /** 已知缺失登记：谱上确实没有这一项，而不是「还没录」。 */
    gaps: z.array(GapSchema).optional(),
    /** 谱上状态标记。 */
    status: z.array(StatusSchema).optional(),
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

// ─── 婚配单元与子女挂靠（新模型） ─────────────────────────────────────────────

const UNION_KINDS = ["marriage", "concubinage", "married_out", "unknown"] as const;
const CHILD_LINK_KINDS = ["biological", "adoptive", "step"] as const;

/**
 * 婚配单元：一对配偶 + 序 + 类型。
 *
 * 一方可以是本族人（person id），另一方可以是外族（只记名字与出处）。
 * 单元只跨一个世代，子女挂靠指向下一代。
 */
export const UnionSchema = z
  .object({
    id: z.string().min(1, "单元 ID 不能为空"),
    husband: z.string().optional(),
    wife: z.string().optional(),
    external_husband: z.string().optional(),
    external_wife: z.string().optional(),
    order: z.number().int().min(1).optional(),
    kind: z.enum(UNION_KINDS).optional(),
    notes: z.string().optional(),
  })
  .superRefine((u, ctx) => {
    if (!u.husband && !u.wife) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "婚配单元至少要有一方本族人物" });
    }
    if (u.husband && u.wife && u.husband === u.wife) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "婚配单元的两方不能是同一人" });
    }
    if (u.husband && u.external_husband) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "husband 与 external_husband 只能有一个" });
    }
    if (u.wife && u.external_wife) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: "wife 与 external_wife 只能有一个" });
    }
  });

export type Union = z.infer<typeof UnionSchema>;

/**
 * 子女挂靠：把子女挂到婚配单元上，是父子/母子的唯一表达。
 *
 * 一个孩子至多一条 biological；adoptive 不限（兼祧 = 多条 adoptive）。
 */
export const ChildLinkSchema = z.object({
  union: z.string().min(1, "挂靠必须指向单元"),
  child: z.string().min(1, "挂靠必须指向子女"),
  kind: z.enum(CHILD_LINK_KINDS),
  notes: z.string().optional(),
});

export type ChildLink = z.infer<typeof ChildLinkSchema>;
