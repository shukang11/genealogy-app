/**
 * Person Detail page SSR tests — prototype-aligned layout, relation
 * rendering (direction-aware tags), and relationship-ownership guard.
 *
 * Uses app.request() to test the Hono SSR route without a real server.
 */

import { describe, test, expect } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { Project } from "@genealogy/core";

describe("person detail SSR", () => {
  function writeGenPersons(projectDir: string, num: number, blocks: string[]): void {
    const genDir = readdirSync(projectDir).find((e) =>
      e.startsWith(`gen${String(num).padStart(2, "0")}_`),
    );
    if (!genDir) throw new Error(`generation ${num} directory not found`);
    writeFileSync(
      join(projectDir, genDir, "persons.toml"),
      `[meta]\ngeneration_name = "第${num}世"\n\n${blocks.join("\n\n")}\n`,
      "utf-8",
    );
  }

  function setupProject(): string {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-detail-"));
    const projectDir = join(dir, "project");
    const proj = new Project(projectDir);
    expect(proj.createProject("测试谱", "测试")).toBe(true);

    const father = [
      'id = "gen01_father_001"',
      'name = "张父"',
      'gender = "male"',
      "birth_year = 1855",
      "death_year = 1926",
      'birth_text = "咸丰五年八月初三"',
      'death_text = "民国十五年十一月廿一"',
      'story = "父之生平"',
      'photos = [ "resources/example.jpg" ]',
      'courtesy_name = "字德明"',
      "birth_order = 1",
      'birth_order_text = "长子"',
    ];
    const mother = [
      'id = "gen01_mother_001"',
      'name = "李氏"',
      'gender = "female"',
      "birth_year = 1857",
    ];
    const child1 = [
      'id = "gen01_child1_001"',
      'name = "张大儿"',
      'gender = "male"',
      'birth_order_text = "长子"',
    ];
    const child2 = [
      'id = "gen01_child2_002"',
      'name = "张二女"',
      'gender = "female"',
    ];
    const other = [
      'id = "gen01_other_001"',
      'name = "旁支兄弟"',
      'gender = "male"',
    ];
    const alone = [
      'id = "gen01_alone_001"',
      'name = "独行"',
      'gender = "male"',
    ];
    const uncle = [
      'id = "gen01_uncle_001"',
      'name = "仲父"',
      'gender = "male"',
    ];

    writeGenPersons(projectDir, 1, [
      `[[persons]]\n${father.join("\n")}`,
      `[[persons]]\n${mother.join("\n")}`,
      `[[persons]]\n${other.join("\n")}`,
      `[[persons]]\n${alone.join("\n")}`,
      `[[persons]]\n${uncle.join("\n")}`,
      '[[unions]]\nid = "u_p1"\nhusband = "gen01_father_001"\nwife = "gen01_mother_001"\norder = 1',
      '[[child_links]]\nunion = "u_p1"\nchild = "gen01_child1_001"\nkind = "biological"',
      '[[child_links]]\nunion = "u_p1"\nchild = "gen01_child2_002"\nkind = "biological"',
      '[[unions]]\nid = "u_p2"\nhusband = "gen01_other_001"\nkind = "marriage"',
      '[[child_links]]\nunion = "u_p2"\nchild = "gen01_child1_001"\nkind = "adoptive"',
      '[[unions]]\nid = "u_p3"\nhusband = "gen01_uncle_001"\nkind = "marriage"',
      '[[child_links]]\nunion = "u_p3"\nchild = "gen01_child1_001"\nkind = "adoptive"',
    ]);
    // 子女必须落在下一代（child_links 世代 = 单元世代 + 1）
    mkdirSync(join(projectDir, "gen02_第二世"), { recursive: true });
    writeGenPersons(projectDir, 2, [
      `[[persons]]\n${child1.join("\n")}`,
      `[[persons]]\n${child2.join("\n")}`,
    ]);
    setProjectPath(projectDir);
    return dir;
  }

  async function fetch(id: string): Promise<string> {
    const res = await app.request(`/person/${id}`);
    expect(res.status).toBe(200);
    return res.text();
  }

  test("renders prototype-aligned two-column layout with restored fields", async () => {
    const dir = setupProject();
    try {
      const html = await fetch("gen01_father_001");
      expect(html).toContain('class="detail-page"');
      expect(html).toContain('class="detail-columns"');
      expect(html).toContain('class="info-fields"');
      expect(html).toContain('class="card-title"');
      expect(html).toContain('class="photo-row"');
      // 信息卡恢复 ID 字段
      expect(html).toContain('<div class="f-label">ID</div>');
      // 字去前缀展示
      expect(html).toContain('<div class="f-label">字</div><div class="f-value">德明</div>');
      // 生卒原文（birth_text/death_text）为主展示
      expect(html).toContain("咸丰五年八月初三 · 民国十五年十一月廿一");
      // 头部生卒：原文 + 公历括号
      expect(html).toContain("咸丰五年八月初三–民国十五年十一月廿一（1855 — 1926）");
      // 只读信息页：无关系管理、无删除入口；保留「编辑资料」跳转
      expect(html).not.toContain('id="relation-manager"');
      expect(html).not.toContain("关系管理");
      expect(html).not.toContain('id="delete-person-btn"');
      expect(html).not.toContain("确认删除");
      expect(html).not.toContain("/assets/person-detail.js");
      expect(html).toContain("编辑资料");
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("avatar applies has-photo when person has photos, icon placeholder otherwise", async () => {
    const dir = setupProject();
    try {
      const withPhoto = await fetch("gen01_father_001");
      expect(withPhoto).toContain('class="person-avatar has-photo"');
      expect(withPhoto).toContain('class="avatar-img"');
      // 缺失图片兜底：img 挂 onerror，照片项内置占位图标
      expect(withPhoto).toContain('onerror="handleAvatarError(this)"');
      expect(withPhoto).toContain('onerror="handlePhotoError(this)"');
      expect(withPhoto).toContain('class="fa-solid fa-image photo-item-placeholder"');

      const noPhoto = await fetch("gen01_child1_001");
      expect(noPhoto).not.toContain('class="person-avatar has-photo"');
      // 无照片 → 头像图标占位
      expect(noPhoto).toContain('class="avatar-fallback"><i class="fa-solid fa-user"');
      // 无照片 → 照片区显示「暂无照片」占位
      expect(noPhoto).toContain('class="photos-empty"');
      expect(noPhoto).toContain("暂无照片");
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("relation tags are direction-aware (children ≠ 父/母)", async () => {
    const dir = setupProject();
    try {
      // 子女卡：男孩用排行（长子）、女孩按性别（女），不再是「父/母」
      const html = await fetch("gen01_father_001");
      expect(html).toContain('<span class="rel-tag">长子</span>');
      expect(html).toContain('<span class="rel-tag">女</span>');
      expect(html).not.toContain('<span class="rel-tag">父</span>');

      // 父母卡方向正确：父母双方都出（父/母），出嗣另记嗣父
      const child = await fetch("gen01_child1_001");
      expect(child).toContain('<span class="rel-tag">父</span>');
      expect(child).toContain('<span class="rel-tag">母</span>');
      // 两条 adoptive → 兼祧
      expect(child).toContain('兼祧');
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("spouse/sibling relationships do not pollute unrelated persons", async () => {
    const dir = setupProject();
    try {
      // child1 不参与任何配偶/兄弟关系 → 不得出现「夫」「兄弟」
      const child = await fetch("gen01_child1_001");
      expect(child).not.toContain('<span class="rel-tag">夫</span>');
      expect(child).not.toContain('<span class="rel-tag">兄弟</span>');

      // other 只是 child1 的嗣父，不是配偶/兄弟
      const other = await fetch("gen01_other_001");
      expect(other).toContain('<span class="rel-tag">嗣子</span>');
      expect(other).not.toContain('<span class="rel-tag">夫</span>');
      expect(other).not.toContain('<span class="rel-tag">兄弟</span>');
      expect(other).not.toContain('<span class="rel-tag">妻</span>');
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("renders empty relations state for an isolated person", async () => {
    const dir = setupProject();
    try {
      const html = await fetch("gen01_alone_001");
      expect(html).toContain('class="relations-empty"');
      expect(html).toContain("暂无亲属记录");
      expect(html).not.toContain('class="rel-tag"');
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test("renders not-found state for a missing person", async () => {
    const dir = setupProject();
    try {
      const res = await app.request("/person/gen01_missing_001");
      expect(res.status).toBe(200);
      const html = await res.text();
      expect(html).toContain("未找到该族人");
    } finally {
      setProjectPath(null);
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
