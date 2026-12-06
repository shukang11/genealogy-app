import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFamily, writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";

/**
 * POST /api/persons/draft —— 三步向导的 dry-run / commit。
 * 关键判据：dry-run 不写 family.toml；commit 只写一次；失败文件字节不变。
 */

let dir: string;
let projectDir: string;
let familyPath: string;

const single: Family = {
  name: "向导夹具",
  g: [{ n: 1, name: "始祖", p: [{ id: "1-guangzu", name: "光祖", sex: "m" }] }],
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-draft-api-"));
  projectDir = join(dir, "project");
  familyPath = join(projectDir, "family.toml");
  mkdirSync(projectDir, { recursive: true });
  writeFamily(single, familyPath);
  setProjectPath(projectDir);
});

afterEach(() => {
  setProjectPath(null);
  rmSync(dir, { recursive: true, force: true });
});

async function postDraft(body: unknown): Promise<Response> {
  return app.request("/api/persons/draft", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

function draftBody(dryRun?: boolean) {
  return {
    ...(dryRun === undefined ? {} : { dryRun }),
    person: {
      generation: 2,
      name: "文远",
      sex: "m",
      rank: "长子",
      zi: "明远",
      born: "乾隆十年",
    },
    relations: [
      { kind: "parent", target: { mode: "existing", id: "1-guangzu" } },
      { kind: "spouse", target: { mode: "new", person: { name: "周氏", sex: "f" } } },
      {
        kind: "child",
        target: { mode: "new", person: { name: "守成", sex: "m", rank: "长子" } },
        position: 0,
      },
      {
        kind: "child",
        target: { mode: "new", person: { name: "淑贞", sex: "f", rank: "长女" } },
        marriedTo: "王门",
      },
    ],
  };
}

describe("POST /api/persons/draft", () => {
  test("dry-run 返回摘要且不写 family.toml", async () => {
    const before = readFileSync(familyPath, "utf8");
    const res = await postDraft(draftBody(true));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dryRun).toBe(true);
    expect(body.ok).toBe(true);
    expect(body.addedPersons.map((p: any) => p.name)).toEqual([
      "文远",
      "周氏",
      "守成",
      "淑贞",
    ]);
    expect(body.addedPersons.map((p: any) => p.role)).toEqual([
      "self",
      "spouse",
      "child",
      "child",
    ]);
    expect(body.addedRelations.map((r: any) => r.kind)).toEqual([
      "parent",
      "spouse",
      "child",
      "child",
    ]);
    expect(body.addedRelations[0]).toMatchObject({
      targetMode: "existing",
      targetName: "光祖",
      generation: 1,
    });
    expect(body.errors).toEqual([]);
    expect(body.warnings).toEqual([]);
    expect(readFileSync(familyPath, "utf8")).toBe(before);
    expect(existsSync(join(projectDir, "data", "logs"))).toBe(false);
  });

  test("第2世男无父：dry-run 返回 errors，commit 400 且文件不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const body = { person: { generation: 2, name: "刚刚", sex: "m" }, relations: [] };
    const dry = await postDraft({ ...body, dryRun: true });
    expect(dry.status).toBe(200);
    const dryBody = await dry.json();
    expect(dryBody.errors).toHaveLength(1);
    expect(dryBody.errors[0]).toContain("没有父/母");
    expect(readFileSync(familyPath, "utf8")).toBe(before);

    const commit = await postDraft({ ...body, dryRun: false });
    expect(commit.status).toBe(400);
    expect((await commit.json()).errors[0]).toContain("没有父/母");
    expect(readFileSync(familyPath, "utf8")).toBe(before);
    expect(existsSync(join(projectDir, "data", "logs"))).toBe(false);
  });

  test("第1世无父、已婚入女性无父不阻断", async () => {
    const first = await postDraft({
      person: { generation: 1, name: "第二始祖", sex: "m" },
      relations: [],
      dryRun: true,
    });
    expect((await first.json()).errors).toEqual([]);

    const marriedIn = await postDraft({
      person: { generation: 2, name: "某氏", sex: "f" },
      relations: [
        { kind: "spouse", target: { mode: "new", person: { name: "某男", sex: "m" } } },
      ],
      dryRun: true,
    });
    expect((await marriedIn.json()).errors).toEqual([]);
  });

  test("commit 一次写盘；关系/世代/出嫁都落位，校验干净", async () => {
    const before = readFileSync(familyPath, "utf8");
    const res = await postDraft(draftBody(false));
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.dryRun).toBe(false);
    expect(readFileSync(familyPath, "utf8")).not.toBe(before);

    const family = loadFamily(projectDir);
    expect(family.g.map((g) => g.n)).toEqual([1, 2, 3]);
    expect(family.g[0].c?.["1-guangzu"]).toContain(body.personId);
    expect(family.g[1].p.some((p) => p.name === "周氏")).toBe(true);
    const shoucheng = family.g[2].p.find((p) => p.name === "守成")!;
    expect(shoucheng).toBeDefined();
    const shuzhen = family.g[2].p.find((p) => p.name === "淑贞")!;
    expect(family.g[2].o?.[shuzhen.id]).toBe("王门");
    expect(family.g[1].c?.[body.personId]?.[0]).toBe(shoucheng.id);
  });

  test("dry-run 与 commit 的错误口径一致；失败文件不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const bad = {
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        {
          kind: "child",
          target: { mode: "new", person: { name: "某", sex: "m" } },
          position: 9,
        },
      ],
    };
    const dry = await postDraft({ ...bad, dryRun: true });
    expect(dry.status).toBe(400);
    expect((await dry.json()).error).toContain("插入位置");
    expect(readFileSync(familyPath, "utf8")).toBe(before);

    const commit = await postDraft({ ...bad, dryRun: false });
    expect(commit.status).toBe(400);
    expect((await commit.json()).error).toContain("插入位置");
    expect(readFileSync(familyPath, "utf8")).toBe(before);
  });

  test("父母只允许已有；重复关系 409；失败文件不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const parentNew = await postDraft({
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        { kind: "parent", target: { mode: "new", person: { name: "父", sex: "m" } } },
      ],
    });
    expect(parentNew.status).toBe(400);
    expect((await parentNew.json()).error).toContain("父母只能选择已有");
    expect(readFileSync(familyPath, "utf8")).toBe(before);

    const duplicate = await postDraft({
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        { kind: "parent", target: { mode: "existing", id: "1-guangzu" } },
        { kind: "parent", target: { mode: "existing", id: "1-guangzu" } },
      ],
    });
    expect(duplicate.status).toBe(409);
    expect(readFileSync(familyPath, "utf8")).toBe(before);
  });

  test("缺 dryRun 默认 dry-run，不写盘", async () => {
    const before = readFileSync(familyPath, "utf8");
    const res = await postDraft(draftBody());
    expect(res.status).toBe(200);
    expect((await res.json()).dryRun).toBe(true);
    expect(readFileSync(familyPath, "utf8")).toBe(before);
  });
});
