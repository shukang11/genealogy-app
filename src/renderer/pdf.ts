/**
 * PDF 书册模板：典籍主题 v1（A4 装订版心）。
 *
 * 自包含静态 HTML（不引 app.js / 人物抽屉 / 导出站 CSS），由 `PdfOutputPlugin` 交给
 * headless Chromium 打印。视觉变量**不复制**：`assets/css/tokens.css` 原文内联进
 * `<style>`，印刷根规则只覆写「纸面纯白」与 pt 字号，色板 / 字栈 / 圆角一律走
 * `--sa-*`。改色只改 tokens.css，PDF 跟着变。
 *
 * 版式三件事与网页对齐：
 *   1. 夫妻同条：娶入配氏随夫排，不再各自占一个卡片；
 *   2. 房支分组：一世之内按父系分房，房内固定单栏通栏排布（一人一行，节奏清晰）；
 *   3. 书册规矩：页眉谱名 / 页脚页码、眉栏不落页底、条目不跨页腰斩。
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { indexFamily, type Family, type PdfRenderOptions } from "../core";

export type { PdfRenderOptions } from "../core";
import { compareBirthOrder, rankText } from "./birth-order";
import { escapeHtml } from "./page";
import { buildFamilyView, type ViewPerson } from "./family-view";

type ChildKind = "birth" | "out" | "adopted";

type ChildEntry = {
  person: ViewPerson;
  kind: ChildKind;
  /** kind 为 "out" 时的嗣父名。 */
  adoptiveNames: string[];
  /** 与 adoptiveNames 同序的嗣父 id，用于 PDF 内部跳转。 */
  adoptiveIds: string[];
  /** 该子兼祧多房。 */
  concurrent: boolean;
};

/** `assets/css/tokens.css` 的唯一真源，进程内只读一次。 */
const TOKENS_PATH = join(import.meta.dir, "..", "..", "assets", "css", "tokens.css");
let tokensCache: string | undefined;

/** 内联 token 原文；读不到就直接报错——静默降级会让 PDF 悄悄掉色。 */
function tokensCss(): string {
  if (tokensCache === undefined) {
    try {
      tokensCache = readFileSync(TOKENS_PATH, "utf8");
    } catch (error) {
      throw new Error(`PDF 模板需要 ${TOKENS_PATH}（视觉 token 唯一真源）：${(error as Error).message}`);
    }
  }
  return tokensCache;
}

const CN_DIGITS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

/** 世次用中文数字（谱册口径）；过百回落到阿拉伯数字，不造生僻写法。 */
function chineseOrdinal(n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 99) return String(n);
  if (n < 10) return CN_DIGITS[n]!;
  const tens = Math.floor(n / 10);
  const ones = n % 10;
  const head = tens === 1 ? "十" : `${CN_DIGITS[tens]}十`;
  return ones === 0 ? head : `${head}${CN_DIGITS[ones]}`;
}

/**
 * 书册里的世次标题：一律「第N世」，世名有实义才跟在后面。
 *
 * 数据里世名常写成「第二世」，与序数重复，故只在世名不是序数时补「· 世名」（始祖 → 第一世 · 始祖）。
 */
function bookGenerationTitle(number: number, name: string | undefined): string {
  const ordinal = `第${chineseOrdinal(number)}世`;
  const trimmed = (name ?? "").trim();
  if (!trimmed || /^第[一二三四五六七八九十百零〇\d]+世$/.test(trimmed)) return ordinal;
  return `${ordinal} · ${trimmed}`;
}

/** CSS 字符串字面量的安全内容：去掉会截断 `content: "…"` 的引号、反斜杠与换行。 */
function cssText(value: string): string {
  return value.replace(/["\\\r\n]/g, "").trim();
}

/**
 * 「生 — 卒」：与网页同一口径（谱上原话优先，缺了才用年份）。
 *
 * 缺卒年时不补「今」——补了就是替谱上臆断「在世」，与 HTML 口径不一致；
 * 只有生年时只写生年，只有卒年时只写卒年，两者皆无则整段省略。
 */
function formatLife(person: ViewPerson): string {
  const born = person.birth_text || (person.birth_year !== undefined ? String(person.birth_year) : "");
  const died = person.death_text || (person.death_year !== undefined ? String(person.death_year) : "");
  if (born && died) return `${born} — ${died}`;
  return born || died;
}

/** 一世的排行：排行号、否则生年、否则按 id。 */
const byOrder = (a: ViewPerson, b: ViewPerson): number =>
  compareBirthOrder(
    { id: a.id, birthOrder: a.birth_order, birthYear: a.birth_year },
    { id: b.id, birthOrder: b.birth_order, birthYear: b.birth_year },
  );

/** 去掉打头的「适」，让调用方自己加标签：把「适张氏」写成「（张氏）」。 */
function marriedRest(text: string | undefined): string {
  const trimmed = (text ?? "").trim();
  if (!trimmed) return "";
  return trimmed.startsWith("适") ? trimmed.slice(1).trim() : trimmed;
}

/** `长子 文昇`；缺一半就只写另一半。 */
function childLabel(person: ViewPerson): string {
  const order = rankText(person.birth_order_text) ?? "";
  const name = person.name ?? "";
  return order && name ? `${order} ${name}` : order || name;
}

type Kin = {
  spouses: Map<string, ViewPerson[]>;
  children: Map<string, ChildEntry[]>;
};

/**
 * 配偶与子女挂靠：婚配按 `m` 行，子女按 `c`（生父）与 `a`（嗣父）。
 *
 * 无生父、只有嗣父的孩子挂在首位嗣父名下（世系图也这么落位）；有生父的孩子在
 * 生父名下标「出嗣」，在每位嗣父名下标「嗣」。
 */
function indexKin(family: Family, byId: Map<string, ViewPerson>): Kin {
  const spouses = new Map<string, ViewPerson[]>();
  const buckets = new Map<string, Map<string, ChildEntry>>();
  const addSpouse = (owner: string, other: string): void => {
    const person = byId.get(other);
    if (!person || owner === other) return;
    const list = spouses.get(owner) ?? [];
    if (!list.some((entry) => entry.id === other)) list.push(person);
    spouses.set(owner, list);
  };
  const ensure = (parentId: string, childId: string): ChildEntry => {
    const person = byId.get(childId)!;
    let bucket = buckets.get(parentId);
    if (!bucket) buckets.set(parentId, (bucket = new Map()));
    let entry = bucket.get(childId);
    if (!entry) {
      bucket.set(childId, (entry = { person, kind: "birth", adoptiveNames: [], adoptiveIds: [], concurrent: false }));
    }
    return entry;
  };

  const bioFather = new Map<string, string>();
  const adopters = new Map<string, string[]>();
  for (const gen of family.g) {
    for (const row of gen.m ?? []) {
      for (const wife of row.slice(1)) {
        addSpouse(row[0]!, wife);
        addSpouse(wife, row[0]!);
      }
    }
    for (const [father, kids] of Object.entries(gen.c ?? {})) {
      for (const kid of kids) if (!bioFather.has(kid)) bioFather.set(kid, father);
    }
    for (const [adopter, kids] of Object.entries(gen.a ?? {})) {
      for (const kid of kids) adopters.set(kid, [...(adopters.get(kid) ?? []), adopter]);
    }
  }

  for (const [kid, father] of bioFather) if (byId.has(kid)) ensure(father, kid);
  for (const [kid, list] of adopters) {
    if (!byId.has(kid)) continue;
    const biological = bioFather.get(kid);
    if (!biological) {
      ensure(list[0]!, kid);
      continue;
    }
    const concurrent = list.length > 1;
    const targets = [...new Set(list)]
      .map((id) => ({ id, name: byId.get(id)?.name }))
      .filter((target): target is { id: string; name: string } => Boolean(target.name));
    const names = targets.map((target) => target.name);
    const ids = targets.map((target) => target.id);
    for (const adopter of list) {
      const out = ensure(biological, kid);
      Object.assign(out, { kind: "out" as ChildKind, adoptiveNames: names, adoptiveIds: ids, concurrent });
      const adopted = ensure(adopter, kid);
      if (adopted.kind !== "out") adopted.kind = "adopted";
      adopted.concurrent = concurrent;
    }
  }

  const children = new Map<string, ChildEntry[]>();
  for (const [parentId, bucket] of buckets) {
    children.set(parentId, [...bucket.values()].sort((a, b) => byOrder(a.person, b.person)));
  }
  return { spouses, children };
}

/** 子女姓名做成 PDF 内部链接（仅立条者）；排行留在链接外。 */
function childLabelHtml(person: ViewPerson, renderedPersonIds: ReadonlySet<string>): string {
  const order = rankText(person.birth_order_text) ?? "";
  const name = person.name ?? "";
  const nameHtml = renderedPersonIds.has(person.id)
    ? `<a class="pdf-link" href="#person-${escapeHtml(person.id)}">${escapeHtml(name)}</a>`
    : escapeHtml(name);
  if (order && name) return `${escapeHtml(order)} ${nameHtml}`;
  return escapeHtml(order || name);
}

/** 一行子女：排行 + 名，再写出嗣 / 嗣 / 兼祧，最后写适。 */
function formatChildLine(entry: ChildEntry, renderedPersonIds: ReadonlySet<string>): string {
  let line = childLabelHtml(entry.person, renderedPersonIds);
  if (entry.kind === "out") {
    if (entry.adoptiveNames.length > 0) {
      const namesHtml = entry.adoptiveNames
        .map((name, index) => {
          const id = entry.adoptiveIds[index];
          return id && renderedPersonIds.has(id)
            ? `<a class="pdf-link" href="#person-${escapeHtml(id)}">${escapeHtml(name)}</a>`
            : escapeHtml(name);
        })
        .join("、");
      line += `（出嗣 ${namesHtml}）`;
    } else {
      line += "（出嗣）";
    }
  } else if (entry.kind === "adopted") {
    line += entry.concurrent ? "（嗣，兼祧）" : "（嗣）";
  }
  const rest = marriedRest(entry.person.married_to);
  return rest ? `${line}（适 ${escapeHtml(rest)}）` : line;
}

type ResolvedPdfRenderOptions = {
  paper: "A4" | "B5";
  fontSize: "standard" | "large";
  theme: "print" | "classic";
  seal?: string;
  subtitle?: string;
  colophon?: string;
  fontSrc?: string;
  fontBoldSrc?: string;
};

const PAPER_SPECS = {
  A4: { size: "A4", dims: "210mm × 297mm", margin: "18mm 16mm 18mm 20mm", coverHeight: "256mm" },
  B5: { size: "B5", dims: "176mm × 250mm", margin: "15mm 13mm 15mm 17mm", coverHeight: "215mm" },
} as const;

const FONT_SIZE_SPECS = {
  standard: { body: "10pt", small: "8.5pt", micro: "7.5pt", name: "11.5pt", gen: "12.5pt" },
  large: { body: "11.5pt", small: "9.5pt", micro: "8.5pt", name: "13pt", gen: "14pt" },
} as const;

/** 合并渲染参数：显式 options 优先于 `family.pdf`，再回落默认值。 */
function resolveRenderOptions(family: Family, options: Partial<PdfRenderOptions>): ResolvedPdfRenderOptions {
  const pdf = family.pdf ?? {};
  const paper = options.paper ?? pdf.paper ?? "A4";
  const fontSize = options.fontSize ?? pdf.font_size ?? "standard";
  const theme = options.theme ?? pdf.theme ?? "classic";
  return {
    paper: paper === "B5" ? "B5" : "A4",
    fontSize: fontSize === "large" ? "large" : "standard",
    theme: theme === "print" ? "print" : "classic",
    seal: options.seal ?? pdf.seal,
    subtitle: options.subtitle ?? pdf.subtitle,
    colophon: options.colophon ?? pdf.colophon,
    fontSrc: options.fontSrc,
    fontBoldSrc: options.fontBoldSrc,
  };
}

/** CSS url() 里安全的内联资源值（data URI / 本地路径）。 */
function cssUrl(value: string): string {
  return value.replace(/["\\\r\n]/g, "").trim();
}

/** 自定义字体 @font-face（普通 400 / 粗体 700）；字体与图片均走 data URI，离线可用。 */
function buildFontFaces(options: ResolvedPdfRenderOptions): string {
  const rules: string[] = [];
  if (options.fontSrc) {
    rules.push(
      `  @font-face {\n    font-family: "GenealogyPdfCustom";\n    src: url("${cssUrl(options.fontSrc)}");\n    font-weight: 400;\n    font-style: normal;\n  }`,
    );
  }
  if (options.fontBoldSrc) {
    rules.push(
      `  @font-face {\n    font-family: "GenealogyPdfCustom";\n    src: url("${cssUrl(options.fontBoldSrc)}");\n    font-weight: 700;\n    font-style: normal;\n  }`,
    );
  }
  return rules.join("\n");
}

/**
 * 纸面书册样式。
 *
 * 排版尺度用 `--pdf-*`（pt）本地刻度：屏幕的 rem 刻度到纸上无意义，且印刷字号
 * 需要整体调一档。色彩与字栈仍取 `--sa-*`，不新造颜色。
 */
function buildStyles(options: ResolvedPdfRenderOptions): string {
  const paper = PAPER_SPECS[options.paper];
  const type = FONT_SIZE_SPECS[options.fontSize];
  const isPrint = options.theme === "print";
  const hasCustomFont = Boolean(options.fontSrc || options.fontBoldSrc);
  const customFamily = hasCustomFont ? `"GenealogyPdfCustom", var(--sa-font)` : "var(--sa-font)";
  const printPalette = isPrint
    ? `
    /* 黑白打印友好色板：纯黑白灰阶，无彩色油墨，纸面纯白 */
    --sa-ink: #111111;
    --sa-ink-soft: #222222;
    --sa-primary: #111111;
    --sa-ochre: #333333;
    --sa-text-secondary: #444444;
    --sa-text-muted: #555555;
    --sa-text-light: #666666;
    --sa-border-dark: #444444;
    --sa-border-mid: #777777;
    --sa-border: #9a9a9a;
    --sa-border-light: #bbbbbb;
    --sa-hairline: #888888;
    --sa-hairline-soft: #cccccc;
    --sa-bg: #ffffff;
    --sa-surface: #ffffff;
    --sa-wash-warm: transparent;
    --sa-wash-ochre: transparent;`
    : `
    --sa-bg: #ffffff;
    --sa-surface: #ffffff;
    --sa-wash-warm: transparent;
    --sa-wash-ochre: transparent;`;
  const styles = `
${buildFontFaces(options)}
  /* ── 页面：左侧 20mm 是装订余量，页眉页脚走 @page margin box ── */
  @page {
    /* 纸张 ${paper.dims} */
    size: ${paper.size};
    margin: ${paper.margin};

    @top-left {
      content: "《{{HEADER_TITLE}}》";
      font-family: var(--sa-font);
      font-size: ${type.micro};
      letter-spacing: 0.14em;
      color: var(--sa-ochre);
    }
    @top-right {
      content: "族人名录";
      font-family: var(--sa-font);
      font-size: ${type.micro};
      letter-spacing: 0.14em;
      color: var(--sa-text-muted);
    }
    @bottom-center {
      content: "第 " counter(page) " 页 · 共 " counter(pages) " 页";
      font-family: var(--sa-font);
      font-size: ${type.micro};
      letter-spacing: 0.08em;
      color: var(--sa-text-secondary);
    }
  }
  /* 封面不占页眉页脚：三个 margin box 都要显式关掉，否则会漏出内容。 */
  @page :first {
    @top-left { content: none; }
    @top-right { content: none; }
    @bottom-center { content: none; }
  }
  /* 卷首（第 2 页）用命名页：右上角页眉写「世次目录」。 */
  @page front {
    @top-right {
      content: "世次目录";
      font-family: var(--sa-font);
      font-size: ${type.micro};
      letter-spacing: 0.14em;
      color: var(--sa-text-muted);
    }
  }

  * { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --pdf-font: {{CUSTOM_FONT}};${printPalette}
  }
  /* ── 印刷根规则：纸面纯白 + pt 字号刻度（唯一允许的覆写层） ── */
  body {
    --pdf-body: ${type.body};
    --pdf-small: ${type.small};
    --pdf-micro: ${type.micro};
    --pdf-name: ${type.name};
    --pdf-gen: ${type.gen};
    font-family: {{CUSTOM_FONT}};
    font-size: var(--pdf-body);
    line-height: 1.55;
    color: var(--sa-ink);
    background: #ffffff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  p, li { orphans: 2; widows: 2; }

  /* ── 封面：典籍双线书框（固定纸面高度，不用 100vh，避免溢出多一页） ── */
  .cover {
    height: ${paper.coverHeight};
    padding: 9mm;
    break-after: page;
    page-break-after: always;
  }
  .cover-frame {
    display: flex;
    height: 100%;
    padding: 2.6mm;
    border: 1.6pt solid var(--sa-ink-soft);
  }
  .cover-inner {
    display: flex;
    flex: 1 1 auto;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 5mm;
    padding: 16mm 14mm;
    border: 0.5pt solid var(--sa-border-dark);
    text-align: center;
  }
  /* 封面方印：白底细框（无填充色，打印友好）。 */
  .cover-seal {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 13mm;
    height: 13mm;
    border: 1.4pt solid var(--sa-primary);
    border-radius: var(--sa-radius-sm);
    background: transparent;
    font-family: var(--sa-font);
    font-size: 24pt;
    font-weight: 700;
    line-height: 1;
    color: var(--sa-primary);
  }
  .cover-brand {
    font-size: var(--pdf-micro);
    letter-spacing: 0.6em;
    color: var(--sa-ochre);
    text-indent: 0.6em;
  }
  .cover h1 {
    font-family: var(--sa-font);
    font-size: 34pt;
    font-weight: 700;
    line-height: 1.3;
    letter-spacing: 0.16em;
    text-indent: 0.16em;
    color: var(--sa-ink);
  }
  .cover-stats {
    font-size: 12pt;
    letter-spacing: 0.12em;
    color: var(--sa-text-secondary);
  }
  .cover-rule {
    width: 26mm;
    height: 0;
    border-top: 0.5pt solid var(--sa-border-mid);
    border-bottom: 0.5pt solid var(--sa-hairline-soft);
  }
  .cover-date {
    font-size: var(--pdf-small);
    letter-spacing: 0.18em;
    color: var(--sa-text-secondary);
  }

  /* ── 卷首：世次目录 + 凡例 ── */
  /* PDF 内部跳转：零额外样式（继承颜色、无下划线、无底线）。 */
  .pdf-link {
    color: inherit;
    text-decoration: none;
    border-bottom: none;
  }
  .front {
    page: front;
    break-after: page;
    page-break-after: always;
  }
  .front-title {
    padding-bottom: 3pt;
    border-bottom: 0.5pt solid var(--sa-hairline);
    font-family: var(--sa-font);
    font-size: 17pt;
    font-weight: 700;
    letter-spacing: 0.22em;
    color: var(--sa-ink);
    text-align: center;
  }
  .toc { margin-top: 7pt; }
  .toc-row {
    display: grid;
    grid-template-columns: 1fr 6.5em 4.5em;
    align-items: baseline;
    gap: 0 6pt;
    padding: 2.4pt 0;
    border-bottom: 0.4pt solid var(--sa-hairline-soft);
  }
  .toc-row:last-child { border-bottom: 0.5pt solid var(--sa-hairline); }
  .toc-gen {
    font-family: var(--sa-font);
    font-size: var(--pdf-body);
    letter-spacing: 0.06em;
    color: var(--sa-ink);
  }
  .toc-char {
    justify-self: start;
    padding: 0 3pt;
    border: 0.5pt solid var(--sa-border-light);
    font-size: var(--pdf-micro);
    letter-spacing: 0.06em;
    color: var(--sa-ochre);
  }
  .toc-char--none { border-color: transparent; color: var(--sa-text-light); }
  .toc-count {
    justify-self: end;
    font-size: var(--pdf-small);
    font-variant-numeric: tabular-nums;
    color: var(--sa-text-secondary);
  }
  .legend-title {
    margin-top: 12pt;
    padding-bottom: 2pt;
    border-bottom: 0.5pt solid var(--sa-hairline);
    font-family: var(--sa-font);
    font-size: var(--pdf-small);
    font-weight: 700;
    letter-spacing: 0.2em;
    color: var(--sa-ochre);
  }
  .legend { margin-top: 4pt; list-style: none; }
  .legend li {
    position: relative;
    padding-left: 9pt;
    font-size: var(--pdf-small);
    line-height: 1.7;
    color: var(--sa-text-secondary);
  }
  .legend li::before {
    content: "";
    position: absolute;
    top: 0.62em;
    left: 1pt;
    width: 2.4pt;
    height: 2.4pt;
    border-radius: 50%;
    background: var(--sa-border-dark);
  }
  .colophon {
    margin-top: 12pt;
    font-size: var(--pdf-micro);
    letter-spacing: 0.1em;
    color: var(--sa-text-light);
    text-align: right;
  }

  /* ── 名录：卷内标题 + 一世一栏 ── */
  .roster { break-before: page; page-break-before: always; }
  .roster-title {
    margin-bottom: 9pt;
    padding-bottom: 4pt;
    border-bottom: 0.5pt solid var(--sa-hairline);
    font-family: var(--sa-font);
    font-size: 16pt;
    font-weight: 700;
    letter-spacing: 0.24em;
    text-indent: 0.24em;
    color: var(--sa-ink);
    text-align: center;
  }
  .roster-title::after {
    content: "";
    display: block;
    width: 14mm;
    height: 0;
    margin: 3pt auto 0;
    border-top: 1pt solid var(--sa-primary);
  }

  .gen-section { margin-bottom: 9pt; }
  /* 房支少的世（≤2 房）整栏不拆页：宁可整栏下移，也不留「眉栏 + 半世」在页底。 */
  .gen-section--keep { break-inside: avoid; page-break-inside: avoid; }
  /* 世次眉栏：暖墨细线在上、朱砂细线在下，通栏双线。 */
  .gen-head {
    display: flex;
    align-items: baseline;
    gap: 6pt;
    padding: 2pt 0 3pt;
    border-top: 0.7pt solid var(--sa-hairline);
    border-bottom: 1pt solid var(--sa-primary);
    /* 眉栏绝不留页底孤行：宁可整栏推到下一页。 */
    break-after: avoid;
    page-break-after: avoid;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .gen-head h3 {
    font-family: var(--sa-font);
    font-size: var(--pdf-gen);
    font-weight: 700;
    letter-spacing: 0.1em;
    color: var(--sa-primary);
  }
  .gen-char {
    padding: 0 3pt;
    border: 0.5pt solid var(--sa-border-mid);
    font-size: var(--pdf-micro);
    letter-spacing: 0.06em;
    color: var(--sa-ochre);
  }
  .gen-count {
    margin-left: auto;
    font-size: var(--pdf-micro);
    font-variant-numeric: tabular-nums;
    letter-spacing: 0.04em;
    color: var(--sa-text-secondary);
  }

  /* ── 房支：赭石小眉题 + 房内紧凑条目 ── */
  .room { margin-top: 10pt; }
  .room--keep { break-inside: avoid; page-break-inside: avoid; }
  .room-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 6pt;
    margin-bottom: 3pt;
    padding-bottom: 1.5pt;
    border-bottom: 0.4pt solid var(--sa-hairline-soft);
    font-family: var(--sa-font);
    font-size: var(--pdf-small);
    letter-spacing: 0.12em;
    color: var(--sa-ochre);
    break-after: avoid;
    page-break-after: avoid;
    break-inside: avoid;
  }
  .room-count {
    font-family: var(--sa-font);
    font-size: var(--pdf-micro);
    letter-spacing: 0;
    font-variant-numeric: tabular-nums;
    color: var(--sa-text-secondary);
  }
  /* 固定单栏通栏（一人一行）。 */
  .room-grid {
    display: grid;
    grid-template-columns: 1fr;
    gap: 3.5pt;
  }

  /* ── 人物条目：纯白底 + 细框，无填充色，纯文字排版，禁止跨页腰斩 ── */
  .person {
    padding: 3.5pt 5pt 4pt;
    border: 0.5pt solid var(--sa-border);
    border-top: 1pt solid var(--sa-border-dark);
    border-radius: var(--sa-radius-sm);
    background: transparent;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .person-main {
    max-width: 144mm;
  }
  .person-head {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 1pt 4pt;
  }
  .person-rank {
    font-size: var(--pdf-micro);
    letter-spacing: 0.08em;
    color: var(--sa-text-secondary);
  }
  .person-name {
    font-family: var(--sa-font);
    font-size: var(--pdf-name);
    font-weight: 700;
    letter-spacing: 0.04em;
    color: var(--sa-ink);
  }
  .person-zi { font-size: var(--pdf-micro); color: var(--sa-text-secondary); }
  .person-life {
    margin-left: auto;
    font-size: var(--pdf-micro);
    font-variant-numeric: tabular-nums;
    color: var(--sa-text-secondary);
  }
  /* 徽章语言与网页一致：「嗣」朱砂细框，「出嗣 / 适」赭石细框。 */
  .badge {
    padding: 0 2pt;
    border: 0.5pt solid transparent;
    border-radius: var(--sa-radius-sm);
    font-size: var(--pdf-micro);
    line-height: 1.45;
    letter-spacing: 0.04em;
  }
  .badge-adopted { border-color: var(--sa-primary); color: var(--sa-primary); }
  .badge-out {
    border-color: var(--sa-ochre);
    background: transparent;
    color: var(--sa-ochre);
  }
  .kin {
    margin-top: 2pt;
    font-size: var(--pdf-small);
    line-height: 1.55;
    color: var(--sa-text-secondary);
  }
  .kin-label { letter-spacing: 0.1em; color: var(--sa-ochre); }
  .kin-sep { color: var(--sa-text-light); }

  .empty {
    padding: 10pt 0;
    font-size: var(--pdf-body);
    letter-spacing: 0.12em;
    color: var(--sa-text-muted);
    text-align: center;
  }
`;
  return styles
    .replaceAll("var(--sa-font)", "var(--pdf-font, var(--sa-font))")
    .replaceAll("{{CUSTOM_FONT}}", () => customFamily);
}

/** 一条人物条目（夫妻同条）：纯文字排版；不渲染照片与 note。 */
function renderPerson(
  person: ViewPerson,
  kin: Kin,
  flags: { outTo: { id: string; name: string }[]; adopted: number },
  options: { renderedPersonIds: ReadonlySet<string> },
): string {
  const head: string[] = [];
  const rank = rankText(person.birth_order_text);
  if (rank) head.push(`<span class="person-rank">${escapeHtml(rank)}</span>`);
  head.push(`<span class="person-name">${escapeHtml(person.name)}</span>`);
  if (person.courtesy_name) head.push(`<span class="person-zi">${escapeHtml(person.courtesy_name)}</span>`);
  if (flags.adopted > 0 && flags.outTo.length === 0) {
    head.push(`<span class="badge badge-adopted">${flags.adopted > 1 ? "嗣 · 兼祧" : "嗣"}</span>`);
  }
  if (flags.outTo.length > 0) {
    const text = `出嗣 ${flags.outTo.map((target) => target.name).join("、")}`;
    const linked = flags.outTo.find((target) => options.renderedPersonIds.has(target.id));
    head.push(
      linked
        ? `<span class="badge badge-out"><a class="pdf-link" href="#person-${escapeHtml(linked.id)}">${escapeHtml(text)}</a></span>`
        : `<span class="badge badge-out">${escapeHtml(text)}</span>`,
    );
  }
  const out = marriedRest(person.married_to);
  if (out) head.push(`<span class="badge badge-out">适 ${escapeHtml(out)}</span>`);
  const life = formatLife(person);
  if (life) head.push(`<span class="person-life">${escapeHtml(life)}</span>`);

  const lines: string[] = [];
  const spouses = kin.spouses.get(person.id) ?? [];
  if (spouses.length > 0) {
    const items = spouses
      .map((spouse, index) => {
        const spouseLife = formatLife(spouse);
        const label = index === 0 ? "配" : "又配";
        const body = `${escapeHtml(spouse.name)}${spouseLife ? `（${escapeHtml(spouseLife)}）` : ""}`;
        return `<span class="kin-item"><span class="kin-label">${label}</span> ${body}</span>`;
      })
      .join(`<span class="kin-sep">、</span>`);
    lines.push(`<p class="kin">${items}</p>`);
  }
  const children = kin.children.get(person.id) ?? [];
  if (children.length > 0) {
    const items = children.map((entry) => formatChildLine(entry, options.renderedPersonIds)).join("、");
    lines.push(`<p class="kin"><span class="kin-label">子女</span> ${items}</p>`);
  }

  const mainLines = lines.map((line) => `              ${line}`).join("\n");
  return `          <article class="person" id="person-${escapeHtml(person.id)}">
            <div class="person-main">
              <div class="person-head">${head.join("")}</div>${mainLines ? `\n${mainLines}` : ""}
            </div>
          </article>`;
}

/** 一个房支：父名作眉题，房内按排行。 */
type Room = { father?: ViewPerson; persons: ViewPerson[] };

/** 按父系分房：无父者（始祖 / 失考）不设眉题置首，其余按父辈源序。 */
function groupRooms(
  persons: ViewPerson[],
  fatherOf: Map<string, string>,
  byId: Map<string, ViewPerson>,
  seq: Map<string, number>,
): Room[] {
  const buckets = new Map<string, ViewPerson[]>();
  const roots: ViewPerson[] = [];
  for (const person of persons) {
    const father = fatherOf.get(person.id);
    if (!father) {
      roots.push(person);
      continue;
    }
    buckets.set(father, [...(buckets.get(father) ?? []), person]);
  }
  const rooms: Room[] = [];
  if (roots.length > 0) rooms.push({ persons: [...roots].sort(byOrder) });
  for (const [father, list] of [...buckets.entries()].sort(
    (a, b) => (seq.get(a[0]) ?? Number.MAX_SAFE_INTEGER) - (seq.get(b[0]) ?? Number.MAX_SAFE_INTEGER),
  )) {
    rooms.push({ father: byId.get(father), persons: [...list].sort(byOrder) });
  }
  return rooms;
}

/** 世次目录：一世一行（世次 · 字辈 · 人数），整行跳到对应世次。 */
function renderToc(family: Family): string {
  const rows = [...family.g]
    .sort((a, b) => a.n - b.n)
    .map((gen) => {
      const charOption = gen.char
        ? `<span class="toc-char">字辈 ${escapeHtml(gen.char)}</span>`
        : `<span class="toc-char toc-char--none">字辈 未定</span>`;
      return `        <a class="pdf-link toc-row" href="#gen-${gen.n}">
          <span class="toc-gen">${escapeHtml(bookGenerationTitle(gen.n, gen.name))}</span>${charOption}<span class="toc-count">${gen.p.length} 人</span>
        </a>`;
    })
    .join("\n");
  return `      <div class="toc">
${rows}
      </div>`;
}

/** 凡例：只写读谱必须知道的那几条。 */
const LEGEND = [
  "本谱按世分栏，世代眉栏置于每栏之首；栏内以房支分列，房支之内按排行。",
  "姓名用宋体正字，排行以小字标于名前；「字」记于名后，生卒记于是行右端。",
  "娶入配氏随夫同条，书「配」「又配」；子女只列名字，履历见其本世。",
  "「嗣」为入继之子，「出嗣」为过继他房，「适」为外嫁之女，均以细框小标示意。",
  "生卒与生年不详者从略，只存谱上原话，不作推补。",
  "世次眉栏人数计谱上所有族人（含配氏），房支眉题人数只计立条者。",
];

/** 渲染 PDF 书册模板（封面 + 世次目录 + 族人名录）。 */
export function renderPdfTemplate(family: Family, options: Partial<PdfRenderOptions> = {}): string {
  const renderOptions = resolveRenderOptions(family, options);
  const view = buildFamilyView(family);
  const byId = new Map(view.allPersons.map((person) => [person.id, person]));
  const kin = indexKin(family, byId);
  const index = indexFamily(family);

  // 房支归组用：孩子 → 父（生父优先，无生父用首位嗣父），以及源文件里的人序。
  const fatherOf = new Map<string, string>(index.fatherOf);
  for (const [kid, adopters] of index.adoptersOf) {
    if (!fatherOf.has(kid) && adopters[0]) fatherOf.set(kid, adopters[0]);
  }
  const seq = new Map<string, number>();
  for (const gen of family.g) for (const person of gen.p) if (!seq.has(person.id)) seq.set(person.id, seq.size);

  const coverTitle = view.project.title || view.project.name;
  const now = new Date();
  const generatedText = `${now.getFullYear()} 年 ${now.getMonth() + 1} 月`;
  const headerTitle = cssText(coverTitle);
  const sealText = renderOptions.seal?.trim() || "谱";
  const subtitleText = renderOptions.subtitle?.trim() || "族谱";
  const colophonText = renderOptions.colophon?.trim() || `续修于 ${generatedText}`;

  const sections = [...view.generations].sort((a, b) => a.number - b.number);
  const renderedPersonIds = new Set<string>();
  for (const gen of sections) {
    for (const person of gen.persons) {
      if (!index.marriedIn.has(person.id)) renderedPersonIds.add(person.id);
    }
  }
  const roster =
    sections.length === 0
      ? `      <p class="empty">暂无族人数据。</p>`
      : sections
          .map((gen) => {
            // 娶入的配氏不单独成条：随夫排在同一张条目里（与网页夫妻合卡同构）。
            const persons = gen.persons.filter((person) => !index.marriedIn.has(person.id));
            const rooms = groupRooms(persons, fatherOf, byId, seq);
            const roomHtml = rooms
              .map((room) => {
                const cards = room.persons.map((person) => {
                  const adopters = index.adoptersOf.get(person.id) ?? [];
                  const outTo = index.fatherOf.has(person.id)
                    ? [...new Set(adopters)]
                        .map((id) => ({ id, name: byId.get(id)?.name }))
                        .filter((target): target is { id: string; name: string } => Boolean(target.name))
                    : [];
                  return renderPerson(
                    person,
                    kin,
                    { outTo, adopted: outTo.length > 0 ? 0 : adopters.length },
                    { renderedPersonIds },
                  );
                });
                const father = room.father;
                const head = father
                  ? `          <div class="room-head">${
                      renderedPersonIds.has(father.id)
                        ? `<a class="pdf-link room-name" href="#person-${escapeHtml(father.id)}">${escapeHtml(father.name)} 房</a>`
                        : `<span class="room-name">${escapeHtml(father.name)} 房</span>`
                    }<span class="room-count">${room.persons.length} 人</span></div>\n`
                  : "";
                const roomKeep = room.persons.length <= 3 ? " room--keep" : "";
                return `        <div class="room${roomKeep}">
${head}          <div class="room-grid">
${cards.join("\n")}
          </div>
        </div>`;
              })
              .join("\n");

            const char = gen.char ? `<span class="gen-char">字辈 ${escapeHtml(gen.char)}</span>` : "";
            const keep = rooms.length <= 2 ? " gen-section--keep" : "";
            return `      <section class="gen-section${keep}" id="gen-${gen.number}">
        <header class="gen-head">
          <h3>${escapeHtml(bookGenerationTitle(gen.number, gen.name))}</h3>${char}<span class="gen-count">${gen.persons.length} 人</span>
        </header>
${roomHtml}
      </section>`;
          })
          .join("\n");

  const legend = LEGEND.map((line) => `        <li>${escapeHtml(line)}</li>`).join("\n");

  return `<!DOCTYPE html>
<html lang="zh-CN">
  <head>
    <meta charset="UTF-8"/>
    <meta name="color-scheme" content="light"/>
    <title>${escapeHtml(coverTitle)} - 族谱</title>
    <style>${tokensCss()}
${buildStyles(renderOptions).replace("{{HEADER_TITLE}}", () => headerTitle)}</style>
  </head>
  <body>
    <section class="cover">
      <div class="cover-frame">
        <div class="cover-inner">
          <span class="cover-seal">${escapeHtml(sealText)}</span>
          <p class="cover-brand">${escapeHtml(subtitleText)}</p>
          <h1>${escapeHtml(coverTitle)}</h1>
          <p class="cover-stats">${view.totalGenerations} 世 · ${view.totalPersons} 人</p>
          <span class="cover-rule"></span>
          <p class="cover-date">续修于 ${generatedText}</p>
        </div>
      </div>
    </section>

    <section class="front">
      <h2 class="front-title">世次目录</h2>
${renderToc(family)}
      <h3 class="legend-title">凡例</h3>
      <ul class="legend">
${legend}
      </ul>
      <p class="colophon">${escapeHtml(colophonText)}</p>
    </section>

    <section class="roster">
      <h2 class="roster-title">族人名录</h2>
${roster}
    </section>
  </body>
</html>
`;
}
