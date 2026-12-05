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

  test("born/died/photo/married_to 落盘，旧字段名继续兼容", async () => {
    const res = await post("/api/editor/add", {
      generation: 2,
      name: "淑兰",
      sex: "f",
      zi: "蕙卿",
      rank: "长女",
      born: "乾隆十年",
      died: "嘉庆三年",
      note: "适毛门。",
      photo: "resources/shulan.png",
      married_to: "毛门王守义",
    });
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };
    const fam = family();
    const added = fam.g[1].p.find((p) => p.id === id)!;
    expect(added.zi).toBe("蕙卿");
    expect(added.rank).toBe("长女");
    expect(added.born).toBe("乾隆十年");
    expect(added.died).toBe("嘉庆三年");
    expect(added.note).toBe("适毛门。");
    expect(added.photo).toBe("resources/shulan.png");
    expect(fam.g[1].o?.[id]).toBe("毛门王守义");
  });

  test("旧表单字段名（courtesy_name/birth_text/photos）仍能落盘", async () => {
    const res = await post("/api/editor/add", {
      generation: 2,
      name: "文昭",
      sex: "m",
      courtesy_name: "明甫",
      birth_text: "康熙二十年",
      death_text: "乾隆初",
      photos: ["resources/wenzhao.png", "resources/second.png"],
    });
    expect(res.status).toBe(200);
    const { id } = (await res.json()) as { id: string };
    const added = family().g[1].p.find((p) => p.id === id)!;
    expect(added.zi).toBe("明甫");
    expect(added.born).toBe("康熙二十年");
    expect(added.died).toBe("乾隆初");
    // 单文件模型只有一张照片，取第一张。
    expect(added.photo).toBe("resources/wenzhao.png");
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

  test("更新 born/died/photo/zi/rank/note；空字符串等于删字段", async () => {
    const res = await put("/api/persons/1-guangzu", {
      born: "明永乐年间",
      died: "天顺二年",
      photo: "resources/guangzu.png",
      zi: "德明",
      rank: "始祖",
      note: "自山西迁居。",
    });
    expect(res.status).toBe(200);

    let p = family().g[0].p.find((x) => x.id === "1-guangzu")!;
    expect(p.born).toBe("明永乐年间");
    expect(p.died).toBe("天顺二年");
    expect(p.photo).toBe("resources/guangzu.png");
    expect(p.zi).toBe("德明");
    expect(p.rank).toBe("始祖");
    expect(p.note).toBe("自山西迁居。");

    await put("/api/persons/1-guangzu", {
      born: "",
      died: "",
      photo: "",
      zi: "",
      rank: "",
      note: "",
    });
    p = family().g[0].p.find((x) => x.id === "1-guangzu")!;
    expect(p.born).toBeUndefined();
    expect(p.died).toBeUndefined();
    expect(p.photo).toBeUndefined();
    expect(p.zi).toBeUndefined();
    expect(p.rank).toBeUndefined();
    expect(p.note).toBeUndefined();
  });

  test("更新 married_to：写入 o 表，空字符串清掉", async () => {
    await put("/api/persons/1-zhoushi", { married_to: "小王村王三" });
    expect(family().g[0].o?.["1-zhoushi"]).toBe("小王村王三");

    await put("/api/persons/1-zhoushi", { married_to: "" });
    expect(family().g[0].o).toBeUndefined();
  });

  test("人不存在返回 404", async () => {
    const res = await put("/api/persons/9-xxx", { name: "无" });
    expect(res.status).toBe(404);
  });
});

describe("整代 TOML 回写端点已删除", () => {
  test("GET /api/editor/file 与 POST /api/editor/save 不再是 501", async () => {
    const file = await app.request("/api/editor/file");
    const save = await post("/api/editor/save", { toml: "x" });
    expect(file.status).toBe(404);
    expect(save.status).toBe(404);
    expect(file.status).not.toBe(501);
    expect(save.status).not.toBe(501);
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

  test("亲子关系也接受旧字段名 person1/person2", async () => {
    const added = await post("/api/editor/add", { generation: 2, name: "文昭", sex: "m" });
    const { id } = (await added.json()) as { id: string };
    const res = await post("/api/editor/relation", { type: "parent_child", person1: "1-guangzu", person2: id });
    expect(res.status).toBe(200);
    expect(family().g[0].c?.["1-guangzu"]).toContain(id);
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
