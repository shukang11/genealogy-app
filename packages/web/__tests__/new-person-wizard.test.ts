import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";

/**
 * /new 三步向导 SSR + 入口重定向 + 成功落地提示。
 * 交互细节由 assets/new-person-wizard.js 承担；这里验结构和入口。
 */

let dir: string;
let projectDir: string;

const family: Family = {
  name: "向导页夹具",
  g: [{ n: 1, name: "始祖", p: [{ id: "1-guangzu", name: "光祖", sex: "m" }] }],
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-wizard-"));
  projectDir = join(dir, "project");
  mkdirSync(projectDir, { recursive: true });
  writeFamily(family, join(projectDir, "family.toml"));
  setProjectPath(projectDir);
});

afterEach(() => {
  setProjectPath(null);
  rmSync(dir, { recursive: true, force: true });
});

describe("/new 三步向导", () => {
  test("渲染三步结构、必填/可选标记、关系按钮和预览容器", async () => {
    const res = await app.request("/new");
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('id="new-person-wizard"');
    expect(html).toContain('id="wiz-step-1"');
    expect(html).toContain('id="wiz-step-2"');
    expect(html).toContain('id="wiz-step-3"');
    expect(html).toContain('id="wiz-add-spouse"');
    expect(html).toContain('id="wiz-add-child"');
    expect(html).toContain('id="wiz-add-parent"');
    expect(html).toContain('id="wiz-summary"');
    expect(html).toContain('id="wiz-errors"');
    expect(html).toContain('确定前不会保存');
    expect(html).toContain('class="required"');
    expect(html).toContain('class="optional"');
    expect(html).toContain("/assets/new-person-wizard.js");
    expect(html).toContain("第2世（新建）");
  });

  test("旧 /editor 无 id 重定向到 /new；带 id 仍是编辑模式且没有登记关系卡", async () => {
    const redirect = await app.request("/editor");
    expect(redirect.status).toBe(302);
    expect(redirect.headers.get("location")).toBe("/new");

    const edit = await app.request("/editor?id=1-guangzu");
    expect(edit.status).toBe(200);
    const html = await edit.text();
    expect(html).toContain('id="add-gender"');
    expect(html).toContain('id="edit-person-name"');
    expect(html).toContain("编辑资料");
    expect(html).not.toContain('id="rel-type"');
    expect(html).not.toContain("登记关系");
  });

  test("保存成功落地页显示「已添加」提示和继续添加按钮", async () => {
    const added = await app.request("/person/1-guangzu?added=1");
    expect(added.status).toBe(200);
    const html = await added.text();
    expect(html).toContain('id="added-banner"');
    expect(html).toContain("已添加。可继续添加配偶/子女");
    expect(html).toContain("添加配偶");
    expect(html).toContain("添加子女");

    const plain = await app.request("/person/1-guangzu");
    expect(await plain.text()).not.toContain('id="added-banner"');
  });

  test("serves new-person-wizard.js", async () => {
    const res = await app.request("/assets/new-person-wizard.js");
    expect(res.status).toBe(200);
    const js = await res.text();
    expect(js).toContain("runDryRun");
    expect(js).toContain("暂不能保存");
    expect(js).toContain("返回第 2 步补父亲/母亲");
    expect(js).toContain("配偶已在族谱中？从已有选择");
  });
});
