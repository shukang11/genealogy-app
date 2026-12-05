import { describe, expect, test } from "bun:test";
import { parseFamily, validateFamily, writeFamily, type Family } from "../src/family";
import {
  FamilyEditError,
  addPerson,
  addRelation,
  nextPersonId,
  removePerson,
  removeRelation,
  slugify,
  updatePerson,
} from "../src/family-edit";
import { join } from "node:path";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";

/**
 * 写操作层：每个操作都是纯函数，改完必须仍过 5 条校验。
 * 落盘用 writeFamily（已有往返测试），这里只测「改」。
 */

function base(): Family {
  return {
    name: "夹具",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [
          { id: "1-guangzu", name: "光祖", sex: "m" },
          { id: "1-zhoushi", name: "周氏", sex: "f" },
        ],
        m: [["1-guangzu", "1-zhoushi"]],
        c: { "1-guangzu": ["2-wensheng", "2-wenqi"] },
      },
      {
        n: 2,
        name: "第二世",
        p: [
          { id: "2-wensheng", name: "文昇", sex: "m", rank: "长子" },
          { id: "2-weishi", name: "魏氏", sex: "f" },
          { id: "2-wenqi", name: "文起", sex: "m", rank: "次子" },
        ],
        m: [["2-wensheng", "2-weishi"]],
      },
    ],
  };
}

describe("id 生成", () => {
  test("同名第二次会拿到带后缀的新 id", () => {
    const { family, id } = addPerson(base(), { gen: 2, name: "文言", sex: "m" });
    const second = nextPersonId(family, 2, "文言");
    expect(second).not.toBe(id);
    expect(second.startsWith(id)).toBe(true);
    expect(second).toMatch(/-2$/);
  });

  test("中文名退到码点短码，稳定且可搜索", () => {
    expect(slugify("文起")).toBe(slugify("文起"));
    expect(/^[a-z0-9]+$/.test(slugify("文起"))).toBe(true);
  });
});

describe("加人物", () => {
  test("自动生成唯一 id，字段裁掉空白", () => {
    const { family, id } = addPerson(base(), { gen: 2, name: "文言", sex: "m", rank: "  三子  " });
    const added = family.g[1].p.find((p) => p.id === id)!;
    expect(added.rank).toBe("三子");
    expect(family.g[1].p.filter((p) => p.id === id)).toHaveLength(1);
  });

  test("指定 id 撞车要报错", () => {
    expect(() => addPerson(base(), { gen: 2, name: "文起", sex: "m", id: "2-wenqi" })).toThrow(/id 已存在/);
  });

  test("先加人后连父是正常流程：写操作不拦「暂时没有父」", () => {
    // 编辑器里就是先建人、再挂父；把校验塞进写操作会让两步流程走不通。
    // 目标：加人成功，校验如实报出缺父，由页面展示给人看。
    const { family, id } = addPerson(base(), { gen: 2, name: "丁", sex: "m" });
    expect(family.g[1].p.some((p) => p.id === id)).toBe(true);
    const errors = validateFamily(family).filter((i) => i.level === "error");
    expect(errors.some((e) => e.message.includes("没有父"))).toBe(true);
    // 挂上父之后就干净了
    const linked = addRelation(family, { type: "parent_child", parent: "1-guangzu", child: id });
    expect(validateFamily(linked).filter((i) => i.level === "error")).toEqual([]);
  });

  test("世代不存在要报错", () => {
    expect(() => addPerson(base(), { gen: 9, name: "X", sex: "m" })).toThrow(/第 9 世不存在/);
  });

  test("生卒/照片/外嫁按单文件字段落位", () => {
    const { family, id } = addPerson(base(), {
      gen: 2,
      name: "淑兰",
      sex: "f",
      born: " 乾隆十年 ",
      died: "嘉庆三年",
      photo: "resources/shulan.png",
      marriedTo: " 毛门王守义 ",
    });
    const added = family.g[1].p.find((p) => p.id === id)!;
    expect(added.born).toBe("乾隆十年");
    expect(added.died).toBe("嘉庆三年");
    expect(added.photo).toBe("resources/shulan.png");
    expect(added.rank).toBeUndefined();
    expect(family.g[1].o?.[id]).toBe("毛门王守义");
  });
});

describe("改人物", () => {
  test("改字、排行、备注；空字符串等于删字段", () => {
    const family = updatePerson(base(), "2-wenqi", { zi: "汉三", note: "住北京", rank: "" });
    const person = family.g[1].p.find((p) => p.id === "2-wenqi")!;
    expect(person.zi).toBe("汉三");
    expect(person.note).toBe("住北京");
    expect(person.rank).toBeUndefined();
  });

  test("改生卒、照片；空字符串等于删字段", () => {
    const withValues = updatePerson(base(), "2-wenqi", {
      born: "乾隆十年",
      died: "嘉庆三年",
      photo: "resources/wenqi.png",
    });
    let person = withValues.g[1].p.find((p) => p.id === "2-wenqi")!;
    expect(person.born).toBe("乾隆十年");
    expect(person.died).toBe("嘉庆三年");
    expect(person.photo).toBe("resources/wenqi.png");

    const cleared = updatePerson(withValues, "2-wenqi", { born: "", died: "", photo: "" });
    person = cleared.g[1].p.find((p) => p.id === "2-wenqi")!;
    expect(person.born).toBeUndefined();
    expect(person.died).toBeUndefined();
    expect(person.photo).toBeUndefined();
  });

  test("改外嫁：写进 o 表，空字符串清掉并回收空表", () => {
    const married = updatePerson(base(), "2-weishi", { marriedTo: "小王村王三" });
    expect(married.g[1].o?.["2-weishi"]).toBe("小王村王三");

    const cleared = updatePerson(married, "2-weishi", { marriedTo: "" });
    expect(cleared.g[1].o).toBeUndefined();
  });

  test("找不到人报错", () => {
    expect(() => updatePerson(base(), "9-x", { name: "x" })).toThrow(/找不到人物/);
  });
});

describe("删人物", () => {
  test("连带清掉婚配位、子女、外嫁引用", () => {
    const family = removePerson(base(), "2-weishi");
    expect(family.g[1].p.some((p) => p.id === "2-weishi")).toBe(false);
    expect(family.g[1].m).toBeUndefined();
  });

  test("删父亲后孩子留在原地，由校验报红", () => {
    const family = removePerson(base(), "1-guangzu");
    expect(family.g[0].c).toBeUndefined();
    const errors = validateFamily(family).filter((i) => i.level === "error");
    expect(errors.filter((e) => e.message.includes("没有父")).length).toBe(2);
  });
});

describe("加关系", () => {
  test("娶入第二配：追加到同一户", () => {
    const added = addPerson(base(), { gen: 1, name: "李氏", sex: "f" });
    const family = addRelation(added.family, { type: "spouse", husband: "1-guangzu", wife: added.id });
    expect(family.g[0].m?.[0].length).toBe(3);
  });

  test("引用不存在的人要报错", () => {
    expect(() => addRelation(base(), { type: "spouse", husband: "1-guangzu", wife: "9-x" })).toThrow(/找不到人物/);
  });

  test("婚配两方必须同世、性别顺序男—女", () => {
    expect(() => addRelation(base(), { type: "spouse", husband: "1-guangzu", wife: "2-weishi" })).toThrow(/同一世/);
    expect(() => addRelation(base(), { type: "spouse", husband: "1-zhoushi", wife: "2-weishi" })).toThrow(/必须先女|必须是男/);
  });

  test("亲子关系必须跨一代、且不能重复", () => {
    expect(() => addRelation(base(), { type: "parent_child", parent: "1-guangzu", child: "2-wenqi" })).toThrow(/已存在/);
    expect(() => addRelation(base(), { type: "parent_child", parent: "2-wensheng", child: "1-zhoushi" })).toThrow(/下一世/);
  });

  test("出嗣：孩子同时在生父的 c 与嗣父的 a 里", () => {
    let family = base();
    family.g.push({ n: 3, name: "第三世", p: [{ id: "3-jia", name: "甲", sex: "m" }] });
    family = addRelation(family, { type: "parent_child", parent: "2-wenqi", child: "3-jia" });
    family = addRelation(family, { type: "adoption", adopter: "2-wensheng", child: "3-jia" });
    expect(family.g[1].c?.["2-wenqi"]).toEqual(["3-jia"]);
    expect(family.g[1].a?.["2-wensheng"]).toEqual(["3-jia"]);
  });

  test("外嫁要写外族丈夫；同一人不能有两条", () => {
    const family = addRelation(base(), { type: "married_out", daughter: "2-weishi", externalHusband: "小王村王三" });
    expect(family.g[1].o?.["2-weishi"]).toBe("小王村王三");
    expect(() => addRelation(family, { type: "married_out", daughter: "2-weishi", externalHusband: "别处" })).toThrow(/已有外嫁/);
    expect(() => addRelation(base(), { type: "married_out", daughter: "2-weishi", externalHusband: "  " })).toThrow(/外族丈夫/);
  });
});

describe("删关系", () => {
  test("删婚配位、删亲子、删出嗣、删外嫁", () => {
    const married = removeRelation(base(), { type: "spouse", husband: "2-wensheng", wife: "2-weishi" });
    expect(married.g[1].m).toBeUndefined();

    const unlinked = removeRelation(base(), { type: "parent_child", parent: "1-guangzu", child: "2-wenqi" });
    expect(unlinked.g[0].c!["1-guangzu"]).toEqual(["2-wensheng"]);

    const out = removeRelation(
      addRelation(base(), { type: "married_out", daughter: "2-weishi", externalHusband: "王三" }),
      { type: "married_out", daughter: "2-weishi", externalHusband: "王三" },
    );
    expect(out.g[1].o).toBeUndefined();
  });

  test("要删的关系不存在就报错，不静默成功", () => {
    expect(() => removeRelation(base(), { type: "parent_child", parent: "1-guangzu", child: "2-weishi" })).toThrow(/不存在/);
  });
});

describe("改完能落盘并读回", () => {
  test("加人 → 写盘 → 读回一致", () => {
    const { family } = addPerson(base(), { gen: 2, name: "文言", sex: "m", rank: "三子" });
    const dir = mkdtempSync(join(tmpdir(), "genealogy-edit-"));
    try {
      const path = join(dir, "family.toml");
      writeFamily(family, path);
      expect(parseFamily(path)).toEqual(family);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
