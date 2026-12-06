/**
 * Person Detail page SSR tests — prototype-aligned layout, relation
 * rendering (direction-aware tags), and relationship-ownership guard.
 *
 * Uses app.request() to test the Hono SSR route without a real server.
 */

import { describe, test, expect } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";
import { writeFamily, type Family } from "@genealogy/core";

describe("person detail SSR", () => {
  /** 夹具：一个 family.toml，两世；含父母、旁支、单人、双重出嗣（兼祧）。 */
  function setupProject(): string {
    const dir = mkdtempSync(join(tmpdir(), "genealogy-detail-"));
    const projectDir = join(dir, "project");
    mkdirSync(projectDir, { recursive: true });
    const family: Family = {
      name: "测试谱",
      g: [
        {
          n: 1,
          name: "第一世",
          p: [
            { id: "gen01_father_001", name: "张父", sex: "m", born: "咸丰五年八月初三", died: "民国十五年十一月廿一", note: "父之生平", zi: "德明", rank: "长子", photo: "resources/example.jpg" },
            { id: "gen01_mother_001", name: "李氏", sex: "f", born: "1857" },
            { id: "gen01_other_001", name: "旁支兄弟", sex: "m" },
            { id: "gen01_alone_001", name: "独行", sex: "m" },
            { id: "gen01_uncle_001", name: "仲父", sex: "m" },
          ],
          m: [["gen01_father_001", "gen01_mother_001"], ["gen01_other_001"], ["gen01_uncle_001"]],
          c: { "gen01_father_001": ["gen01_child1_001", "gen01_child2_002"] },
          a: { "gen01_other_001": ["gen01_child1_001"], "gen01_uncle_001": ["gen01_child1_001"] },
        },
        {
          n: 2,
          name: "第二世",
          p: [
            { id: "gen01_child1_001", name: "张一", sex: "m", rank: "长子" },
            { id: "gen01_child2_002", name: "张二女", sex: "f" },
          ],
        },
      ],
    };
    writeFamily(family, join(projectDir, "family.toml"));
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
      expect(html).toContain("咸丰五年八月初三–民国十五年十一月廿一");
      // 产品决策变化：人物页现在就地加/删亲属（Phase 2），不再是只读关系卡。
      expect(html).toContain('id="relation-manager"');
      expect(html).toContain('data-kind="parent"');
      expect(html).toContain('data-kind="spouse"');
      expect(html).toContain('data-kind="child"');
      expect(html).toContain('id="relative-modal"');
      expect(html).toContain('id="relative-married-to"');
      expect(html).toContain("/assets/person-relations.js");
      // 每条可删关系带删除按钮；人物本身仍从「编辑资料」删除，不在这里。
      expect(html).toContain('class="rel-delete"');
      expect(html).not.toContain('id="delete-person-btn"');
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

  test("relation state carries anchor sex for quick spouse defaults", async () => {
    const dir = setupProject();
    try {
      const father = await fetch("gen01_father_001");
      expect(father).toContain('data-anchor-sex="male"');
      const mother = await fetch("gen01_mother_001");
      expect(mother).toContain('data-anchor-sex="female"');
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
      expect(html).toContain('data-kind="spouse"');
      expect(html).toContain('data-kind="child"');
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
