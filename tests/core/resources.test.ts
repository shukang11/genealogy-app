/**
 * 照片导出：拷贝项目 `resources/` 与「引用了但文件不在」的缺档检查。
 *
 * 上传、去重、删除等维护台动作已随 Web 层下线，这里只守导出站要的两件事。
 */

import { afterEach, describe, expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { copyPhotos, validatePhotos } from "../../src/core/project";
import type { Family } from "../../src/core/family";

const dirs: string[] = [];

function makeDir(): string {
  const dir = mkdtempSync(join(tmpdir(), "genealogy-res-"));
  dirs.push(dir);
  return dir;
}

afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** 只有一个人的最小家族，`photo` 可选。 */
function family(photo?: string): Family {
  return {
    name: "夹具",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [{ id: "1-a", name: "甲", sex: "m", ...(photo ? { photo } : {}) }],
      },
    ],
  };
}

describe("copyPhotos", () => {
  test("拷 resources/ 到输出目录，返回 true", () => {
    const projectDir = makeDir();
    const outputDir = join(projectDir, "out");
    mkdirSync(join(projectDir, "resources"), { recursive: true });
    writeFileSync(join(projectDir, "resources", "p.png"), "png");

    expect(copyPhotos(projectDir, outputDir)).toBe(true);
    expect(readFileSync(join(outputDir, "resources", "p.png"), "utf8")).toBe("png");
  });

  test("覆盖输出目录里的旧副本", () => {
    const projectDir = makeDir();
    const outputDir = join(projectDir, "out");
    mkdirSync(join(projectDir, "resources"), { recursive: true });
    writeFileSync(join(projectDir, "resources", "p.png"), "new");
    mkdirSync(join(outputDir, "resources"), { recursive: true });
    writeFileSync(join(outputDir, "resources", "stale.png"), "old");

    copyPhotos(projectDir, outputDir);
    expect(existsSync(join(outputDir, "resources", "stale.png"))).toBe(false);
    expect(readFileSync(join(outputDir, "resources", "p.png"), "utf8")).toBe("new");
  });

  test("没有 resources/ 时返回 false，不建目录", () => {
    const projectDir = makeDir();
    const outputDir = join(projectDir, "out");
    expect(copyPhotos(projectDir, outputDir)).toBe(false);
    expect(existsSync(join(outputDir, "resources"))).toBe(false);
  });
});

describe("validatePhotos", () => {
  test("引用了不存在的照片报 warning，并带上人名", () => {
    const projectDir = makeDir();
    const issues = validatePhotos(family("resources/missing.png"), projectDir);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ level: "warning", id: "1-a" });
    expect(issues[0].message).toContain("missing.png");
    expect(issues[0].message).toContain("甲");
  });

  test("照片存在时不报；没有 photo 的人跳过", () => {
    const projectDir = makeDir();
    mkdirSync(join(projectDir, "resources"), { recursive: true });
    writeFileSync(join(projectDir, "resources", "ok.png"), "png");

    expect(validatePhotos(family("resources/ok.png"), projectDir)).toEqual([]);
    expect(validatePhotos(family("ok.png"), projectDir)).toEqual([]);
    expect(validatePhotos(family(), projectDir)).toEqual([]);
  });
});
