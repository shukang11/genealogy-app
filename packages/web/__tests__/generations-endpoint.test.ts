import { afterEach, beforeEach, describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadFamily, writeFamily, type Family } from "@genealogy/core";
import { app } from "../src/server";
import { setProjectPath } from "../src/lib/state";

/**
 * POST /api/generations 回归测试（真实 Hono app + 真实 family.toml）。
 *
 * 存在的理由：单文件重构删掉了 `Project.addTomlGeneration`，但 API 还在调用它，
 * 导致新项目建第 2 世直接 500；当时没有测试碰这个写端点，所以全绿也漏了。
 * 这里同时验「HTTP 状态 + 落盘后的 [[g]] + GET 能读回来 + 失败不写坏文件」。
 */

let dir: string;
let projectDir: string;
let familyPath: string;

const singleGeneration: Family = {
  name: "世代端点夹具",
  g: [{ n: 1, name: "始祖", p: [] }],
};

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "genealogy-generations-api-"));
  projectDir = join(dir, "project");
  familyPath = join(projectDir, "family.toml");
  mkdirSync(projectDir, { recursive: true });
  writeFamily(singleGeneration, familyPath);
  setProjectPath(projectDir);
});

afterEach(() => {
  setProjectPath(null);
  rmSync(dir, { recursive: true, force: true });
});

async function postGeneration(body: unknown): Promise<Response> {
  return app.request("/api/generations", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("POST /api/generations", () => {
  test("单世代项目追加第 2 世：落盘 [[g]]，GET 能看到", async () => {
    const before = readFileSync(familyPath, "utf8");
    const res = await postGeneration({ number: 2, name: "第二世", character: "文" });

    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ success: true });

    const after = readFileSync(familyPath, "utf8");
    expect(after).not.toBe(before);
    expect(after.match(/^\[\[g\]\]$/gm)?.length).toBe(2);

    const family = loadFamily(projectDir);
    expect(family.g).toHaveLength(2);
    expect(family.g[1]).toMatchObject({ n: 2, name: "第二世", char: "文", p: [] });

    const list = await app.request("/api/generations");
    expect(list.status).toBe(200);
    const body = (await list.json()) as Array<Record<string, unknown>>;
    expect(body).toHaveLength(2);
    expect(body[1]).toMatchObject({
      number: 2,
      name: "第二世",
      character: "文",
      personCount: 0,
    });
  });

  test("非连续世代返回 400，family.toml 不变", async () => {
    const before = readFileSync(familyPath, "utf8");
    const res = await postGeneration({ number: 3, name: "第三世" });

    expect(res.status).toBe(400);
    expect(readFileSync(familyPath, "utf8")).toBe(before);
    expect(loadFamily(projectDir).g).toHaveLength(1);
  });

  test("重复世代返回 400，family.toml 不变", async () => {
    const first = await postGeneration({ number: 2, name: "第二世" });
    expect(first.status).toBe(200);

    const before = readFileSync(familyPath, "utf8");
    const dup = await postGeneration({ number: 2, name: "第二世" });

    expect(dup.status).toBe(400);
    expect(readFileSync(familyPath, "utf8")).toBe(before);
    expect(loadFamily(projectDir).g).toHaveLength(2);
  });
});
