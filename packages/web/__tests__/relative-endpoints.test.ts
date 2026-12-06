import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFamily, writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";

/**
 * 人物页就地加亲属 + 搜索 + 读页面容忍校验错误。
 *
 * 这些端点/页面是 Phase 1/2 的新入口；每个写操作都验「状态 + family.toml 内容」，
 * 失败路径额外验文件字节不变。
 */

let dir: string;
let projectDir: string;
let familyPath: string;

function fixture(): Family {
  return {
    name: "亲属夹具",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [
          { id: "1-guangzu", name: "光祖", sex: "m" },
          { id: "1-zhoushi", name: "周氏", sex: "f" },
          { id: "1-wangshi", name: "王氏", sex: "f" },
        ],
        m: [["1-guangzu", "1-zhoushi"]],
        c: { "1-guangzu": ["2-wensheng", "2-wenqi"] },
      },
      {
        n: 2,
        name: "第二世",
        p: [
          { id: "2-wensheng", name: "文昇", sex: "m", rank: "长子", zi: "明甫" },
          { id: "2-weishi", name: "魏氏", sex: "f" },
          { id: "2-wenqi", name: "文起", sex: "m", rank: "次子" },
        ],
        m: [["2-wensheng", "2-weishi"]],
        c: { "2-wensheng": ["3-shouguai"] },
      },
      {
        n: 3,
        name: "第三世",
        p: [{ id: "3-shouguai", name: "守贵", sex: "m", rank: "长子" }],
      },
    ],
  };
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-relative-api-"));
  projectDir = join(dir, "project");
  familyPath = join(projectDir, "family.toml");
  mkdirSync(projectDir, { recursive: true });
  writeFamily(fixture(), familyPath);
  setProjectPath(projectDir);
});

afterEach(() => {
  setProjectPath(null);
  rmSync(dir, { recursive: true, force: true });
});

function family(): Family {
  return loadFamily(projectDir);
}

async function postRelative(anchorId: string, body: unknown): Promise<Response> {
  return app.request(`/api/persons/${encodeURIComponent(anchorId)}/relatives`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function json(res: Response): Promise<any> {
  return res.json();
}

describe("POST /api/persons/:id/relatives", () => {
  test("新建配偶：顺序无关，多配追加；一次写盘", async () => {
    const res = await postRelative("1-guangzu", {
      kind: "spouse",
      target: { mode: "new", person: { name: "李氏", sex: "f", rank: "次配" } },
    });
    expect(res.status).toBe(200);
    const body = await json(res);
    expect(body.success).toBe(true);
    expect(body.relation).toMatchObject({ type: "spouse", person1: "1-guangzu" });
    expect(body.person).toMatchObject({ name: "李氏", generation: 1, gender: "female" });

    const row = family().g[0].m?.[0] ?? [];
    expect(row[0]).toBe("1-guangzu");
    expect(row).toContain("1-zhoushi");
    expect(row).toContain(body.personId);
  });

  test("女方 anchor 新建男方：丈夫仍排第一", async () => {
    const res = await postRelative("1-wangshi", {
      kind: "spouse",
      target: { mode: "new", person: { name: "赵公", sex: "m" } },
    });
    expect(res.status).toBe(200);
    const body = await json(res);
    const row = family().g[0].m?.find((r) => r.includes("1-wangshi")) ?? [];
    expect(row[0]).toBe(body.personId);
    expect(row).toContain("1-wangshi");
  });

  test("新建父母/子女：世代自动落位，子女支持 position 0", async () => {
    const parent = await postRelative("3-shouguai", {
      kind: "parent",
      target: { mode: "new", person: { name: "新母", sex: "f" } },
    });
    expect(parent.status).toBe(200);
    const parentBody = await json(parent);
    expect(parentBody.person.generation).toBe(2);
    expect(family().g[1].c?.[parentBody.personId]).toContain("3-shouguai");

    const child = await postRelative("2-wenqi", {
      kind: "child",
      target: { mode: "new", person: { name: "首子", sex: "m", rank: "长子" } },
      position: 0,
    });
    expect(child.status).toBe(200);
    const childBody = await json(child);
    expect(childBody.person.generation).toBe(3);
    expect(family().g[1].c?.["2-wenqi"]).toEqual([childBody.personId]);
  });

  test("选已有父亲/子女；跨代 400 且文件不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const parent = await postRelative("2-weishi", {
      kind: "parent",
      target: { mode: "existing", id: "1-guangzu" },
    });
    expect(parent.status).toBe(200);
    expect(family().g[0].c?.["1-guangzu"]).toContain("2-weishi");

    const afterOk = readFileSync(familyPath, "utf8");
    const badParent = await postRelative("3-shouguai", {
      kind: "parent",
      target: { mode: "existing", id: "1-guangzu" },
    });
    expect(badParent.status).toBe(400);
    expect(readFileSync(familyPath, "utf8")).toBe(afterOk);

    const badChild = await postRelative("2-wenqi", {
      kind: "child",
      target: { mode: "existing", id: "1-zhoushi" },
    });
    expect(badChild.status).toBe(400);
    expect(readFileSync(familyPath, "utf8")).toBe(afterOk);
    expect(before).not.toBe(afterOk);
  });

  test("重复关系 409，同性 400，失败文件不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const dup = await postRelative("2-wensheng", {
      kind: "child",
      target: { mode: "existing", id: "3-shouguai" },
    });
    expect(dup.status).toBe(409);
    expect(readFileSync(familyPath, "utf8")).toBe(before);

    const sameSex = await postRelative("1-guangzu", {
      kind: "spouse",
      target: { mode: "new", person: { name: "某男", sex: "m" } },
    });
    expect(sameSex.status).toBe(400);
    expect((await json(sameSex)).error).toContain("一男一女");
    expect(readFileSync(familyPath, "utf8")).toBe(before);
  });

  test("插入位置越界 400，文件不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const res = await postRelative("2-wensheng", {
      kind: "child",
      target: { mode: "new", person: { name: "某", sex: "m" } },
      position: 9,
    });
    expect(res.status).toBe(400);
    expect(readFileSync(familyPath, "utf8")).toBe(before);
  });
});

describe("GET /api/search", () => {
  test("按姓名/id/字/父名匹配，带世代与父母/配偶摘要", async () => {
    const byName = await app.request("/api/search?q=文");
    expect(byName.status).toBe(200);
    const names = (await json(byName)).map((p: any) => p.name);
    expect(names).toContain("文昇");
    expect(names).toContain("文起");

    const byZi = await app.request("/api/search?q=明甫");
    expect((await json(byZi))[0]).toMatchObject({
      name: "文昇",
      generation: 2,
      parents: [{ id: "1-guangzu", name: "光祖" }],
      spouses: [{ id: "2-weishi", name: "魏氏" }],
    });

    const byFather = await app.request("/api/search?q=光祖");
    const fatherResults = await json(byFather);
    expect(fatherResults[0].name).toBe("光祖");
    expect(fatherResults.some((p: any) => p.name === "文昇")).toBe(true);

    const byId = await app.request("/api/search?q=2-weishi");
    expect((await json(byId))[0].name).toBe("魏氏");
  });

  test("generation 过滤、exclude、空 q", async () => {
    const gen2 = await app.request("/api/search?q=文&generation=2");
    expect((await json(gen2)).every((p: any) => p.generation === 2)).toBe(true);

    const excluded = await app.request("/api/search?q=文&exclude=2-wensheng");
    expect((await json(excluded)).some((p: any) => p.id === "2-wensheng")).toBe(false);

    const empty = await app.request("/api/search?q=");
    expect(await json(empty)).toEqual([]);
  });

  test("sex 过滤；空 q + generation 返回前 20 候选", async () => {
    const females = await app.request("/api/search?q=&generation=1&sex=f");
    expect(females.status).toBe(200);
    const femaleList = await json(females);
    expect(femaleList.length).toBeGreaterThan(0);
    expect(femaleList.every((p: any) => p.gender === "female")).toBe(true);
    expect(femaleList.some((p: any) => p.name === "光祖")).toBe(false);

    const candidates = await app.request("/api/search?q=&generation=2");
    expect(candidates.status).toBe(200);
    const candidateList = await json(candidates);
    expect(candidateList.length).toBeGreaterThan(0);
    expect(candidateList.every((p: any) => p.generation === 2)).toBe(true);

    const bad = await app.request("/api/search?q=&generation=1&sex=x");
    expect(bad.status).toBe(400);
  });
});

describe("读页面容忍校验错误（P0）", () => {
  test("第 2 世孤儿不再锁死 /persons、/person/:id 与只读 API", async () => {
    const broken = fixture();
    broken.g[1].p.push({ id: "2-orphan", name: "孤儿", sex: "f" });
    writeFamily(broken, familyPath);

    const list = await app.request("/persons");
    expect(list.status).toBe(200);
    const listHtml = await list.text();
    expect(listHtml).toContain("项目有 1 条校验错误");
    expect(listHtml).toContain("孤儿");

    const detail = await app.request("/person/2-orphan");
    expect(detail.status).toBe(200);
    expect(await detail.text()).toContain("孤儿");

    const api = await app.request("/api/persons");
    expect(api.status).toBe(200);
    expect((await json(api)).some((p: any) => p.id === "2-orphan")).toBe(true);

    const apiDetail = await app.request("/api/persons/2-orphan");
    expect(apiDetail.status).toBe(200);
    expect((await json(apiDetail)).person.name).toBe("孤儿");
  });
});
