import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFamily, writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";

/**
 * 编辑端点的行为测试（走真实 Hono app + 真实 family.toml）。
 *
 * 存在的理由：上一轮重构把三个端点的实现串位了（PUT 人里塞了加关系、
 * POST 关系端点整个丢失），而当时没有任何测试碰这些路由，所以全绿也漏了。
 * 这里每个动作都验「HTTP 状态 + 落盘后的 family.toml 内容」。
 */

let dir: string;
let projectDir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-edit-api-"));
  projectDir = join(dir, "project");
  const family: Family = {
    name: "编辑夹具",
    g: [
      {
        n: 1,
        name: "第一世",
        p: [
          { id: "1-guangzu", name: "光祖", sex: "m" },
          { id: "1-zhoushi", name: "周氏", sex: "f" },
        ],
        m: [["1-guangzu", "1-zhoushi"]],
      },
      { n: 2, name: "第二世", p: [] },
    ],
  };
  mkdirSync(projectDir, { recursive: true });
  writeFamily(family, join(projectDir, "family.toml"));
  setProjectPath(projectDir);
});

afterEach(() => {
  setProjectPath(null);
  rmSync(dir, { recursive: true, force: true });
});


function family(): Family {
  return loadFamily(projectDir);
}

async function post(path: string, body: unknown): Promise<Response> {
  return app.request(path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function put(path: string, body: unknown): Promise<Response> {
  return app.request(path, {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function del(path: string, body: unknown): Promise<Response> {
  return app.request(path, {
    method: "DELETE",
    headers: { "content-type": "application/json", "X-Confirm-Delete": "true" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/editor/add —— 加一个人", () => {
  test("写进 family.toml，返回新 id，字段裁空白", async () => {
    const res = await post("/api/editor/add", { generation: 2, name: "文昇", sex: "m", rank: " 长子 " });
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };
    expect(id.startsWith("2-")).toBe(true);

    const added = family().g[1].p.find((p) => p.id === id)!;
    expect(added.name).toBe("文昇");
    expect(added.rank).toBe("长子");
    expect(added.sex).toBe("m");
  });

  test("缺 name 返回 400，不写盘", async () => {
    const before = family().g[1].p.length;
    const res = await post("/api/editor/add", { generation: 2 });
    expect(res.status).toBe(400);
    expect(family().g[1].p.length).toBe(before);
  });

  test("世代不存在返回 400", async () => {
    const res = await post("/api/editor/add", { generation: 9, name: "无", sex: "m" });
    expect(res.status).toBe(400);
  });
});

describe("PUT /api/persons/:id —— 改一个人", () => {
  test("改字、排行、生卒原文，兼容旧字段名", async () => {
    const res = await put("/api/persons/1-guangzu", {
      courtesy_name: "德明",
      birth_order_text: "长子",
      birth_text: "明永乐年间",
      story: "自山西迁居。",
    });
    expect(res.status).toBe(200);

    const p = family().g[0].p.find((x) => x.id === "1-guangzu")!;
    expect(p.zi).toBe("德明");
    expect(p.rank).toBe("长子");
    expect(p.born).toBe("明永乐年间");
    expect(p.note).toBe("自山西迁居。");
  });

  test("改姓名；空字符串等于删字段", async () => {
    await put("/api/persons/1-zhoushi", { name: "周氏", note: "先写一句" });
    expect(family().g[0].p.find((p) => p.id === "1-zhoushi")!.note).toBe("先写一句");
    await put("/api/persons/1-zhoushi", { note: "" });
    expect(family().g[0].p.find((p) => p.id === "1-zhoushi")!.note).toBeUndefined();
  });

  test("人不存在返回 404", async () => {
    const res = await put("/api/persons/9-xxx", { name: "无" });
    expect(res.status).toBe(404);
  });
});

describe("POST / DELETE /api/editor/relation —— 加减关系", () => {
  test("加亲子关系：落在父辈的 c 里", async () => {
    const added = await post("/api/editor/add", { generation: 2, name: "文昇", sex: "m" });
    const { id } = (await added.json()) as { id: string };

    const res = await post("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });
    expect(res.status).toBe(200);
    expect(family().g[0].c?.["1-guangzu"]).toEqual([id]);
  });

  test("加配偶：写进同一户", async () => {
    const added = await post("/api/editor/add", { generation: 1, name: "李氏", sex: "f" });
    const { id } = (await added.json()) as { id: string };
    const res = await post("/api/editor/relation", { type: "spouse", person1: "1-guangzu", person2: id });
    expect(res.status).toBe(200);
    expect(family().g[0].m?.[0]).toEqual(["1-guangzu", "1-zhoushi", id]);
  });

  test("重复加同一条关系返回 409", async () => {
    const added = await post("/api/editor/add", { generation: 2, name: "文昇", sex: "m" });
    const { id } = (await added.json()) as { id: string };
    await post("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });
    const res = await post("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });
    expect(res.status).toBe(409);
  });

  test("删亲子关系；删不存在的返回 404", async () => {
    const added = await post("/api/editor/add", { generation: 2, name: "文昇", sex: "m" });
    const { id } = (await added.json()) as { id: string };
    await post("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });

    const res = await del("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });
    expect(res.status).toBe(200);
    expect(family().g[0].c).toBeUndefined();

    const again = await del("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });
    expect(again.status).toBe(404);
  });
});

describe("DELETE /api/persons/:id —— 删一个人", () => {
  test("连带清掉婚配与子女引用", async () => {
    const added = await post("/api/editor/add", { generation: 2, name: "文昇", sex: "m" });
    const { id } = (await added.json()) as { id: string };
    await post("/api/editor/relation", { type: "parent_child", parent: "1-guangzu", child: id });

    const res = await del(`/api/persons/${id}`, {});
    expect(res.status).toBe(200);
    const fam = family();
    expect(fam.g[1].p.some((p) => p.id === id)).toBe(false);
    expect(fam.g[0].c).toBeUndefined();
  });

  test("删配氏后该户只剩丈夫时整行去掉", async () => {
    const res = await del("/api/persons/1-zhoushi", {});
    expect(res.status).toBe(200);
    expect(family().g[0].m).toBeUndefined();
  });

  test("缺确认头返回 400", async () => {
    const res = await app.request("/api/persons/1-zhoushi", { method: "DELETE" });
    expect(res.status).toBe(400);
  });
});
