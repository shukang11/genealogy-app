/**
 * 跨模块共享类型。
 *
 * `Person` / `Relationship` 是本文件的类型（旧 `models.ts` 已删）：ID 是不透明句柄，
 * 没有 Zod schema、没有格式正则；结构校验是 `family.ts` 的 5 条规则。
 */

/** 渲染层能吃的人。可选字段缺省即「谱上没写」。 */
export type Person = {
  id: string;
  name: string;
  /** 所属世代号（1 起）。ID 是不透明句柄，世代从数据来，不从 id 前缀猜。 */
  generation?: number;
  gender?: "male" | "female";
  courtesy_name?: string;
  birth_order?: number;
  birth_order_text?: string;
  birth_year?: number;
  birth_month?: number;
  birth_day?: number;
  birth_text?: string;
  death_year?: number;
  death_month?: number;
  death_day?: number;
  death_text?: string;
  story?: string;
  photos?: string[];
  married_to?: string;
};

/** 派生关系视图：渲染层消费的人—人边，由 `family-to-template` 从四张表算出。 */
export type Relationship =
  | { type: "parent_child"; parent: string; child?: string; notes?: string }
  | { type: "spouse"; person1: string; person2: string; notes?: string }
  | { type: "adoption"; parent: string; child?: string; notes?: string }
  | {
      type: "adoption_out";
      biological_parent: string;
      adoptive_parent: string;
      adoptive_child?: string;
      notes?: string;
    }
  | { type: "sibling"; person1: string; person2: string; notes?: string };

/** 校验结果（维护台与 CLI 共用的三色形状）。 */
export interface ValidationResult {
  level: number;
  type: "error" | "warning" | "info";
  category?: string;
  message: string;
  path?: string;
}

/** 按世代分组，给模板渲染用。 */
export interface GenerationGroup {
  number: number;
  name: string;
  persons: Person[];
}

/** 渲染上下文：页面、HTML、PDF 都吃这一份。 */
export interface TemplateData {
  project: { name: string; title?: string; description: string; version?: string };
  generations: GenerationGroup[];
  allPersons: Person[];
  allRelationships: Relationship[];
  totalPersons: number;
  totalGenerations: number;
  totalRelationships: number;
}

/** 一个产出文件。 */
export interface OutputFile {
  path: string;
  content: string;
}

/** 输出插件：HTML / PDF 都实现它。 */
export interface OutputPlugin {
  name: string;
  description: string;
  generate(data: TemplateData, options: { outputDir: string }): Promise<{ files: OutputFile[] }>;
}

/** 模板渲染器。 */
export interface TemplateRenderer {
  render(templateName: string, data: TemplateData): string;
}
