import { afterEach, describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseFamily, validateFamily, writeFamily, type Family } from "../../src/core/family";
import {
  FamilyEditError,
  addPerson,
  editPerson,
  nextPersonId,
  personDetail,
  removePerson,
  searchPersons,
  slugify,
} from "../../src/core/edit";

/**
 * 写操作层：每个动作都是纯函数，改完必须仍过 5 条校验。
 * 世代由关系推出（父 + 1、配同世），`gen` 只在断代时当锚点。
 */

function base(): Family {
  return {
    name: "夹具",
    g: [
      {
        n: 1,
        name: "始祖",
        p: [
          { id: "1-guangzu", name: "光祖", sex: "m", born: "明永乐年间" },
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
          { id: "2-chenshi", name: "陈氏", sex: "f" },
        ],
        m: [
          ["2-wensheng", "2-weishi"],
          ["2-wenqi", "2-chenshi"],
        ],
      },
    ],
  };
}

const person = (family: Family, id: string) => family.g.flatMap((g) => g.p).find((p) => p.id === id);

// ── 加人：世代由关系推出 ───────────────────────────────────────────────────

describe("加人：世代推导", () => {
  test("--father：父世 + 1，并挂进父的 c", () => {
    const { family, id } = addPerson(base(), { name: "文言", sex: "m", father: "2-wensheng" });
    expect(person(family, id)!.name).toBe("文言");
    expect(family.g.find((g) => g.n === 3)!.p).toHaveLength(1);
    expect(family.g[1].c!["2-wensheng"]).toEqual(["2-wensheng", id].slice(1));
  });

  test("目标世不存在时自动补齐世桶（含中间空世）", () => {
    const family = base();
    family.g = [family.g[0]!];
    const { family: next } = addPerson(family, { name: "文言", gen: 3 });
    expect(next.g.map((g) => g.n)).toEqual([1, 2, 3]);
    expect(next.g[1]!.p).toEqual([]);
  });

  test("--spouse：自动同世，挂 m（第一位是丈夫）", () => {
    const { family, id } = addPerson(base(), { name: "王氏", sex: "f", spouse: "2-wenqi" });
    expect(family.g[1].p.some((p) => p.id === id)).toBe(true);
    expect(family.g[1].m).toContainEqual(["2-wenqi", "2-chenshi", id]);
  });

  test("--spouse 未传 --sex 时取配偶反向性别", () => {
    const { family, id } = addPerson(base(), { name: "李氏", spouse: "1-guangzu" });
    expect(person(family, id)!.sex).toBe("f");
    expect(family.g[0].m![0]).toEqual(["1-guangzu", "1-zhoushi", id]);
  });

  test("--spouse 显式同性别要报错", () => {
    expect(() => addPerson(base(), { name: "某男", sex: "m", spouse: "2-wenqi" })).toThrow(/一男一女/);
  });

  test("--father 与 --spouse 推不出同一世要报错", () => {
    expect(() => addPerson(base(), { name: "X", father: "2-wensheng", spouse: "2-weishi" })).toThrow(/同一世/);
  });

  test("--adopt-father：按嗣父世 + 1 推世，挂 a", () => {
    const { family, id } = addPerson(base(), { name: "孙甲", sex: "m", adoptFather: "2-wenqi" });
    expect(family.g.find((g) => g.n === 3)!.p.some((p) => p.id === id)).toBe(true);
    expect(family.g[1].a!["2-wenqi"]).toEqual([id]);
  });

  test("--adopt-father 与 --father 不在同一关系时推不出同一世", () => {
    expect(() => addPerson(base(), { name: "X", father: "1-guangzu", adoptFather: "2-wenqi" })).toThrow(/嗣父/);
  });

  test("--gen 只在无父 / 无配 / 无嗣父时作锚点", () => {
    const anchored = addPerson(base(), { name: "断代人", sex: "m", gen: 4 });
    expect(anchored.family.g.length).toBe(4);
    const ignored = addPerson(base(), { name: "文言", sex: "m", father: "1-guangzu", gen: 9 });
    expect(ignored.family.g.length).toBe(2);
    expect(person(ignored.family, ignored.id)!.id.startsWith("2-")).toBe(true);
  });

  test("--gen 缺省为 1", () => {
    const { family, id } = addPerson(base(), { name: "始祖乙", sex: "m" });
    expect(family.g[0].p.some((p) => p.id === id)).toBe(true);
  });

  test("--gen 非正整数要报错", () => {
    expect(() => addPerson(base(), { name: "X", gen: 0 })).toThrow(/大于 0 的整数/);
  });

  test("父亲必须是男性", () => {
    expect(() => addPerson(base(), { name: "X", father: "1-zhoushi" })).toThrow(/父亲必须是男性/);
  });

  test("缺姓名要报错", () => {
    expect(() => addPerson(base(), { name: "   " })).toThrow(/缺少姓名/);
  });
});

describe("加人：id 与字段", () => {
  test("id 按 {世代}-{slug} 生成，撞车追加 -2", () => {
    const first = addPerson(base(), { name: "文言", sex: "m", gen: 2 });
    const second = addPerson(first.family, { name: "文言", sex: "m", gen: 2 });
    expect(first.id).toBe(`2-${slugify("文言")}`);
    expect(second.id).toBe(`${first.id}-2`);
  });

  test("指定 id 撞车（跨世）要报错", () => {
    expect(() => addPerson(base(), { name: "光祖", sex: "m", gen: 2, id: "1-guangzu" })).toThrow(/id 已存在/);
  });

  test("指定 id 生效", () => {
    const { family, id } = addPerson(base(), { name: "文言", sex: "m", gen: 2, id: "2-x" });
    expect(id).toBe("2-x");
    expect(person(family, "2-x")).toBeDefined();
  });

  test("展示字段裁掉空白", () => {
    const { family, id } = addPerson(base(), { name: "文言", sex: "m", gen: 2, rank: "  三子  ", zi: " 季甫 " });
    const added = person(family, id)!;
    expect(added.rank).toBe("三子");
    expect(added.zi).toBe("季甫");
  });

  test("生卒 / 照片 / 备注按单文件字段落位，空串不写", () => {
    const { family, id } = addPerson(base(), {
      name: "文氏",
      sex: "f",
      gen: 2,
      born: " 乾隆十年 ",
      died: "嘉庆三年",
      note: "住北京",
      photo: "resources/wen.png",
      rank: " ",
    });
    const added = person(family, id)!;
    expect(added.born).toBe("乾隆十年");
    expect(added.died).toBe("嘉庆三年");
    expect(added.note).toBe("住北京");
    expect(added.photo).toBe("resources/wen.png");
    expect(added.rank).toBeUndefined();
  });

  test("--married-out 写进本世 o 表", () => {
    const { family, id } = addPerson(base(), { name: "文氏", sex: "f", gen: 2, marriedOut: " 毛门王守义 " });
    expect(family.g[1].o?.[id]).toBe("毛门王守义");
  });

  test("nextPersonId 会跳过已用 id", () => {
    expect(nextPersonId(base(), 2, "文言")).toBe(`2-${slugify("文言")}`);
    expect(slugify("文言")).toBe(slugify("文言"));
    expect(/^[a-z0-9]+$/.test(slugify("文言"))).toBe(true);
  });
});

// ── 改人 ───────────────────────────────────────────────────────────────────

describe("改人：字段", () => {
  test("改字、排行、备注", () => {
    const family = editPerson(base(), "2-wenqi", { zi: "汉三", note: "住北京", rank: "三子" });
    const target = person(family, "2-wenqi")!;
    expect(target.zi).toBe("汉三");
    expect(target.note).toBe("住北京");
    expect(target.rank).toBe("三子");
  });

  test("空串等于清空字段", () => {
    const family = editPerson(base(), "2-wenqi", { rank: "", zi: "" });
    expect(person(family, "2-wenqi")!.rank).toBeUndefined();
    expect(person(family, "2-wenqi")!.zi).toBeUndefined();
  });

  test("改生卒与照片，空串清空", () => {
    const withValues = editPerson(base(), "2-wenqi", { born: "乾隆十年", died: "嘉庆三年", photo: "resources/a.png" });
    expect(person(withValues, "2-wenqi")!.born).toBe("乾隆十年");
    const cleared = editPerson(withValues, "2-wenqi", { born: "", died: "", photo: "" });
    expect(person(cleared, "2-wenqi")!.born).toBeUndefined();
    expect(person(cleared, "2-wenqi")!.died).toBeUndefined();
    expect(person(cleared, "2-wenqi")!.photo).toBeUndefined();
  });

  test("改名；空名要报错", () => {
    expect(person(editPerson(base(), "2-wenqi", { name: "文起公" }), "2-wenqi")!.name).toBe("文起公");
    expect(() => editPerson(base(), "2-wenqi", { name: " " })).toThrow(/姓名不能为空/);
  });

  test("无婚配时可以改性别", () => {
    const free = editPerson(base(), "2-wensheng", { removeSpouse: "2-weishi" });
    const family = editPerson(free, "2-wensheng", { sex: "f" });
    expect(person(family, "2-wensheng")!.sex).toBe("f");
  });

  test("有婚配时改性别要报错", () => {
    expect(() => editPerson(base(), "2-wenqi", { sex: "f" })).toThrow(/改性别会破坏婚配/);
  });

  test("找不到人报错", () => {
    expect(() => editPerson(base(), "9-x", { name: "x" })).toThrow(/找不到人物/);
  });

  test("改外嫁：写进 o 表，空串清掉并回收空表", () => {
    const married = editPerson(base(), "2-chenshi", { marriedOut: "小王村王三" });
    expect(married.g[1].o?.["2-chenshi"]).toBe("小王村王三");
    const cleared = editPerson(married, "2-chenshi", { marriedOut: "" });
    expect(cleared.g[1].o).toBeUndefined();
  });
});

describe("改人：改父与迁世", () => {
  function movable(): Family {
    // 第三世一人（无婚配、无子女），另加一位男性始祖供改父用
    const family = base();
    family.g.push({ n: 3, name: "第三世", p: [{ id: "3-gu", name: "孤", sex: "m" }] });
    family.g[0]!.p.push({ id: "1-ciguang", name: "次光", sex: "m" });
    return family;
  }

  test("改父：重算世代、迁世归桶并更新 c", () => {
    const family = editPerson(movable(), "3-gu", { father: "1-ciguang" });
    expect(family.g[2]!.p.some((p) => p.id === "3-gu")).toBe(false);
    expect(family.g[1]!.p.some((p) => p.id === "3-gu")).toBe(true);
    expect(family.g[0]!.c!["1-ciguang"]).toEqual(["3-gu"]);
    expect(validateFamily(family).filter((i) => i.level === "error")).toEqual([]);
  });

  test("改父到空世时自动补桶", () => {
    const family = editPerson(movable(), "3-gu", { father: "2-wenqi" });
    expect(family.g.length).toBe(3);
    expect(family.g[1].c!["2-wenqi"]).toContain("3-gu");
  });

  test("空串清父：留在本世，只清掉 c 里的挂靠", () => {
    const family = editPerson(movable(), "3-gu", { father: "1-ciguang" });
    const cleared = editPerson(family, "3-gu", { father: "" });
    expect(cleared.g[1].p.some((p) => p.id === "3-gu")).toBe(true);
    expect(cleared.g[0].c!["1-ciguang"]).toBeUndefined();
  });

  test("有配偶的人不能改父", () => {
    const family = movable();
    family.g[0]!.c!["1-ciguang"] = ["2-wenqi"];
    family.g[0]!.c!["1-guangzu"] = ["2-wensheng"];
    expect(() => editPerson(family, "2-wenqi", { father: "1-guangzu" })).toThrow(/有婚配在户/);
  });

  test("有子女的人不能改父", () => {
    const family = movable();
    family.g[1]!.p.push({ id: "2-dan", name: "单", sex: "m" });
    family.g[0]!.c!["1-ciguang"] = ["2-dan"];
    family.g[2]!.p.push({ id: "3-sun", name: "孙", sex: "m" });
    family.g[1]!.c = { "2-dan": ["3-sun"] };
    expect(() => editPerson(family, "2-dan", { father: "1-guangzu" })).toThrow(/有 1 个子女/);
  });

  test("父亲必须是男性", () => {
    expect(() => editPerson(movable(), "3-gu", { father: "1-zhoushi" })).toThrow(/父亲必须是男性/);
  });

  test("改父到同一人上是无操作", () => {
    const family = editPerson(base(), "2-wenqi", { father: "1-guangzu" });
    expect(family.g[0].c!["1-guangzu"]).toEqual(["2-wensheng", "2-wenqi"]);
  });

  test("改父会带走外嫁记录", () => {
    const family = movable();
    family.g[2]!.o = { "3-gu": "外村张" };
    const moved = editPerson(family, "3-gu", { father: "1-ciguang" });
    expect(moved.g[2]!.o?.["3-gu"]).toBeUndefined();
    expect(moved.g[1]!.o?.["3-gu"]).toBe("外村张");
  });

  test("嗣父不在新父世时改父要报错", () => {
    const family = movable();
    family.g[1]!.a = { "2-wensheng": ["3-gu"] };
    expect(() => editPerson(family, "3-gu", { father: "1-ciguang" })).toThrow(/嗣父/);
  });
});

describe("改人：同辈调序", () => {
  test("调整在生父 c 里的位次（1 起）", () => {
    const family = editPerson(base(), "2-wenqi", { order: 1 });
    expect(family.g[0].c!["1-guangzu"]).toEqual(["2-wenqi", "2-wensheng"]);
  });

  test("位次越界要报错", () => {
    expect(() => editPerson(base(), "2-wenqi", { order: 3 })).toThrow(/--order 必须在 1\.\.2 之间/);
    expect(() => editPerson(base(), "2-wenqi", { order: 0 })).toThrow(/--order/);
  });

  test("没有生父时调整本世 p 的顺序", () => {
    const family = base();
    family.g[0]!.c = undefined;
    const reordered = editPerson(family, "1-zhoushi", { order: 1 });
    expect(reordered.g[0]!.p.map((p) => p.id)).toEqual(["1-zhoushi", "1-guangzu"]);
  });
});

describe("改人：配偶", () => {
  test("--add-spouse 用已存在的 id 直接挂 m", () => {
    const withFree = addPerson(base(), { name: "赵氏", sex: "f", gen: 2 });
    const family = editPerson(withFree.family, "2-wenqi", { addSpouse: withFree.id });
    const row = family.g[1].m!.find((entry) => entry.includes(withFree.id))!;
    expect(row[0]).toBe("2-wenqi");
  });

  test("--add-spouse 不是 id 时同世新建反向性别配偶", () => {
    const family = editPerson(base(), "2-wenqi", { addSpouse: "赵氏" });
    const spouse = family.g[1].p.find((p) => p.name === "赵氏")!;
    expect(spouse.sex).toBe("f");
    expect(family.g[1].m).toContainEqual(["2-wenqi", "2-chenshi", spouse.id]);
  });

  test("--add-spouse 跨世要报错", () => {
    const withFree = addPerson(base(), { name: "赵氏", sex: "f", gen: 1 });
    expect(() => editPerson(withFree.family, "2-wenqi", { addSpouse: withFree.id })).toThrow(/同一世/);
  });

  test("--add-spouse 同性要报错", () => {
    const withFree = addPerson(base(), { name: "某男", sex: "m", gen: 2 });
    expect(() => editPerson(withFree.family, "2-wenqi", { addSpouse: withFree.id })).toThrow(/一男一女/);
  });

  test("--add-spouse 自己也要报错", () => {
    expect(() => editPerson(base(), "2-wenqi", { addSpouse: "2-wenqi" })).toThrow(/自己/);
  });

  test("--remove-spouse 清掉婚配位", () => {
    const family = editPerson(base(), "2-wenqi", { removeSpouse: "2-chenshi" });
    expect(family.g[1].m!.some((row) => row.includes("2-chenshi"))).toBe(false);
  });

  test("--remove-spouse 解户主时整户解除", () => {
    const family = editPerson(base(), "2-chenshi", { removeSpouse: "2-wenqi" });
    expect(family.g[1]!.m!.some((row) => row.includes("2-chenshi"))).toBe(false);
  });

  test("--remove-spouse 没有这条婚配要报错", () => {
    expect(() => editPerson(base(), "2-wenqi", { removeSpouse: "2-weishi" })).toThrow(/没有婚配记录/);
  });
});

describe("改人：嗣父", () => {
  test("挂嗣父：写进 a，孩子仍在生父 c 里", () => {
    const family = editPerson(base(), "2-wenqi", { adoptFather: "1-zhoushi" });
    expect(family.g[0].a?.["1-zhoushi"]).toEqual(["2-wenqi"]);
    expect(family.g[0].c?.["1-guangzu"]).toContain("2-wenqi");
  });

  test("嗣父世不符要报错", () => {
    const family = base();
    family.g.push({ n: 3, p: [{ id: "3-gu", name: "孤", sex: "m" }] });
    expect(() => editPerson(family, "3-gu", { adoptFather: "1-guangzu" })).toThrow(/嗣父必须在第 2 世/);
  });

  test("改嗣父先清旧再挂新", () => {
    const family = base();
    family.g[0]!.a = { "1-guangzu": ["2-wenqi"] };
    const changed = editPerson(family, "2-wenqi", { adoptFather: "1-zhoushi" });
    expect(changed.g[0].a!["1-guangzu"]).toBeUndefined();
    expect(changed.g[0].a!["1-zhoushi"]).toEqual(["2-wenqi"]);
  });

  test("空串清嗣父并回收空表", () => {
    const family = base();
    family.g[0]!.a = { "1-zhoushi": ["2-wenqi"] };
    const cleared = editPerson(family, "2-wenqi", { adoptFather: "" });
    expect(cleared.g[0].a).toBeUndefined();
  });
});

// ── 删人 ───────────────────────────────────────────────────────────────────

describe("删人", () => {
  test("删无后的人：清掉婚配位", () => {
    const family = removePerson(base(), "2-weishi");
    expect(person(family, "2-weishi")).toBeUndefined();
    expect(family.g[1].m!.some((row) => row.includes("2-weishi"))).toBe(false);
  });

  test("删户主整户去掉，不留「配氏当户主」的行", () => {
    const family = base();
    family.g[1]!.p.push({ id: "2-zhaoshi", name: "赵氏", sex: "f" });
    family.g[1]!.m = [["2-wenqi", "2-chenshi", "2-zhaoshi"]];
    const withoutWife = removePerson(family, "2-chenshi");
    expect(withoutWife.g[1]!.m).toEqual([["2-wenqi", "2-zhaoshi"]]);
    const withoutHead = removePerson(family, "2-wenqi", { force: true });
    expect(withoutHead.g[1]!.m).toBeUndefined();
  });

  test("删外嫁的女儿：清掉 o 记录", () => {
    const family = base();
    family.g[1]!.o = { "2-chenshi": "外村张" };
    expect(removePerson(family, "2-chenshi").g[1]!.o).toBeUndefined();
  });

  test("有子女时默认拦住并提示 --force", () => {
    expect(() => removePerson(base(), "1-guangzu")).toThrow(/2 个子女.*--force/s);
  });

  test("--force 删父并清掉 c 引用", () => {
    const family = removePerson(base(), "1-guangzu", { force: true });
    expect(person(family, "1-guangzu")).toBeUndefined();
    expect(family.g[0].c).toBeUndefined();
  });

  test("--force 删嗣父并清掉 a 引用", () => {
    const family = base();
    family.g[1]!.a = { "2-wenqi": ["2-wensheng"] };
    expect(() => removePerson(family, "2-wenqi")).toThrow(/1 个子女/);
    const forced = removePerson(family, "2-wenqi", { force: true });
    expect(forced.g[1].a).toBeUndefined();
  });

  test("删不存在的 ID 报错", () => {
    expect(() => removePerson(base(), "9-x")).toThrow(FamilyEditError);
  });

  test("删人后仍能过结构校验", () => {
    const family = removePerson(base(), "2-chenshi");
    expect(validateFamily(family).filter((i) => i.level === "error")).toEqual([]);
  });
});

// ── 查询 ───────────────────────────────────────────────────────────────────

describe("检索", () => {
  test("按姓名", () => {
    expect(searchPersons(base(), "文昇").map((h) => h.id)).toEqual(["2-wensheng"]);
  });

  test("按 id 片段", () => {
    expect(searchPersons(base(), "chenshi").map((h) => h.id)).toEqual(["2-chenshi"]);
  });

  test("按字", () => {
    const family = editPerson(base(), "2-wenqi", { zi: "汉三" });
    expect(searchPersons(family, "汉三").map((h) => h.id)).toEqual(["2-wenqi"]);
  });

  test("按备注", () => {
    const family = editPerson(base(), "2-wenqi", { note: "自山西迁居" });
    expect(searchPersons(family, "山西").map((h) => h.id)).toEqual(["2-wenqi"]);
  });

  test("一个查询能命中多人，并带上世次", () => {
    const hits = searchPersons(base(), "文");
    expect(hits.map((h) => h.generation)).toEqual([2, 2]);
    expect(hits.every((h) => h.name.includes("文"))).toBe(true);
  });

  test("英文大小写不敏感", () => {
    const family = editPerson(base(), "2-wenqi", { note: "Beijing" });
    expect(searchPersons(family, "beijing")).toHaveLength(1);
  });

  test("空查询与无匹配都返回空表", () => {
    expect(searchPersons(base(), "  ")).toEqual([]);
    expect(searchPersons(base(), "不存在的名字")).toEqual([]);
  });
});

describe("详情", () => {
  function detailFamily(): Family {
    const family = base();
    family.g.push({
      n: 3,
      p: [
        { id: "3-jia", name: "甲", sex: "m" },
        { id: "3-yi", name: "乙", sex: "m" },
      ],
    });
    family.g[1].c = { "2-wensheng": ["3-jia"], "2-wenqi": ["3-yi"] };
    family.g[1].a = { "2-wenqi": ["3-jia"] };
    return family;
  }

  test("父、配、子女、嗣父 / 嗣子、外嫁一次拼齐", () => {
    const detail = personDetail(detailFamily(), "2-wenqi");
    expect(detail.generation).toBe(2);
    expect(detail.father).toEqual({ id: "1-guangzu", name: "光祖" });
    expect(detail.spouses).toEqual([{ id: "2-chenshi", name: "陈氏" }]);
    expect(detail.children).toEqual([{ id: "3-yi", name: "乙" }]);
    expect(detail.adoptedChildren).toEqual([{ id: "3-jia", name: "甲" }]);
  });

  test("出嗣的孩子仍算生父的子女，并列出嗣父", () => {
    const detail = personDetail(detailFamily(), "3-jia");
    expect(detail.father).toEqual({ id: "2-wensheng", name: "文昇" });
    expect(detail.adopters).toEqual([{ id: "2-wenqi", name: "文起" }]);
  });

  test("排行来自生父 c 的位次", () => {
    expect(personDetail(base(), "2-wenqi").birthOrder).toBe(2);
    expect(personDetail(base(), "2-wensheng").birthOrder).toBe(1);
  });

  test("无父的人没有 father 字段", () => {
    expect(personDetail(base(), "1-guangzu").father).toBeUndefined();
  });

  test("外嫁从 o 表来", () => {
    const family = base();
    family.g[1]!.o = { "2-chenshi": "外村张" };
    expect(personDetail(family, "2-chenshi").marriedOut).toBe("外村张");
  });

  test("找不到人报错", () => {
    expect(() => personDetail(base(), "9-x")).toThrow(/找不到人物/);
  });
});

// ── 落盘 ───────────────────────────────────────────────────────────────────

describe("改完能落盘并读回", () => {
  let dir: string;
  afterEach(() => {
    if (dir) rmSync(dir, { recursive: true, force: true });
  });

  test("加人 → 写盘 → 读回一致", () => {
    const { family } = addPerson(base(), { name: "文言", sex: "m", father: "1-guangzu", rank: "三子" });
    dir = mkdtempSync(join(tmpdir(), "genealogy-edit-"));
    const path = join(dir, "family.toml");
    writeFamily(family, path);
    expect(parseFamily(path)).toEqual(family);
  });

  test("改父 → 写盘 → 校验无 error", () => {
    const source = base();
    source.g.push({ n: 3, p: [{ id: "3-gu", name: "孤", sex: "m" }] });
    source.g[0]!.p.push({ id: "1-ciguang", name: "次光", sex: "m" });
    const family = editPerson(source, "3-gu", { father: "1-ciguang" });
    dir = mkdtempSync(join(tmpdir(), "genealogy-edit-"));
    const path = join(dir, "family.toml");
    writeFamily(family, path);
    expect(validateFamily(parseFamily(path)).filter((i) => i.level === "error")).toEqual([]);
  });
});
