import { describe, expect, test } from "bun:test";
import { parseFamily, validateFamily, writeFamily, type Family } from "../src/family";
import {
  FamilyEditError,
  addPerson,
  addPersonWithRelations,
  addRelation,
  addRelative,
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
    const family = addRelation(added.family, { type: "spouse", person1: added.id, person2: "1-guangzu" });
    expect(family.g[0].m?.[0].length).toBe(3);
    expect(family.g[0].m?.[0][0]).toBe("1-guangzu");
  });

  test("引用不存在的人要报错", () => {
    expect(() => addRelation(base(), { type: "spouse", person1: "1-guangzu", person2: "9-x" })).toThrow(/找不到人物/);
  });

  test("婚配两方必须同世", () => {
    expect(() => addRelation(base(), { type: "spouse", person1: "1-guangzu", person2: "2-weishi" })).toThrow(/同一世/);
  });

  test("婚配顺序无关：女方在前也排成男—女", () => {
    const added = addPerson(base(), { gen: 1, name: "王氏", sex: "f" });
    const family = addRelation(added.family, { type: "spouse", person1: added.id, person2: "1-guangzu" });
    const row = family.g[0].m?.[0] ?? [];
    expect(row[0]).toBe("1-guangzu");
    expect(row).toContain(added.id);
  });

  test("同性配偶给明确错误", () => {
    const added = addPerson(base(), { gen: 1, name: "某男", sex: "m" });
    expect(() =>
      addRelation(added.family, { type: "spouse", person1: "1-guangzu", person2: added.id }),
    ).toThrow(/一男一女/);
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

describe("从人物页加亲属 addRelative", () => {
  test("新建配偶：按性别自动排 husband/wife，追加多配", () => {
    const first = addRelative(base(), "1-guangzu", {
      kind: "spouse",
      target: { mode: "new", person: { name: "李氏", sex: "f" } },
    });
    expect(first.family.g[0].m?.[0]).toEqual(["1-guangzu", "1-zhoushi", first.personId]);
    expect(first.relation).toEqual({
      type: "spouse",
      person1: "1-guangzu",
      person2: first.personId,
    });

    const second = addRelative(first.family, "1-guangzu", {
      kind: "spouse",
      target: { mode: "new", person: { name: "王氏", sex: "f" } },
    });
    expect(second.family.g[0].m?.[0]).toEqual([
      "1-guangzu",
      "1-zhoushi",
      first.personId,
      second.personId,
    ]);
  });

  test("女方 anchor 新建男方：丈夫仍排第一", () => {
    const added = addPerson(base(), { gen: 1, name: "王氏", sex: "f" });
    const result = addRelative(added.family, added.id, {
      kind: "spouse",
      target: { mode: "new", person: { name: "赵公", sex: "m" } },
    });
    const row = result.family.g[0].m?.find((r) => r.includes(added.id)) ?? [];
    expect(row[0]).toBe(result.personId);
    expect(row).toContain(added.id);
  });

  test("新建父母：上一世；新建子女：下一世，position 0 插到最前", () => {
    const orphan = addPerson(base(), { gen: 2, name: "孤儿", sex: "m" });
    const parent = addRelative(orphan.family, orphan.id, {
      kind: "parent",
      target: { mode: "new", person: { name: "新父", sex: "m" } },
    });
    expect(parent.family.g[0].p.some((p) => p.id === parent.personId)).toBe(true);
    expect(parent.family.g[0].c?.[parent.personId]).toContain(orphan.id);

    const child = addRelative(base(), "1-guangzu", {
      kind: "child",
      target: { mode: "new", person: { name: "首子", sex: "m" } },
      position: 0,
    });
    expect(child.family.g[1].p.some((p) => p.id === child.personId)).toBe(true);
    expect(child.family.g[0].c?.["1-guangzu"]).toEqual([
      child.personId,
      "2-wensheng",
      "2-wenqi",
    ]);
  });

  test("下一世不存在时自动补一世", () => {
    const onlyGen1: Family = {
      name: "只有一世",
      g: [{ n: 1, name: "始祖", p: [{ id: "1-a", name: "甲", sex: "m" }] }],
    };
    const result = addRelative(onlyGen1, "1-a", {
      kind: "child",
      target: { mode: "new", person: { name: "乙", sex: "m" } },
    });
    expect(result.family.g).toHaveLength(2);
    expect(result.family.g[1].n).toBe(2);
    expect(result.family.g[0].c?.["1-a"]).toEqual([result.personId]);
  });

  test("选已有父母/子女：跨代报错，正确世代可挂", () => {
    const orphan = addPerson(base(), { gen: 2, name: "孤儿", sex: "m" });
    const linked = addRelative(orphan.family, orphan.id, {
      kind: "parent",
      target: { mode: "existing", id: "1-guangzu" },
    });
    expect(linked.family.g[0].c?.["1-guangzu"]).toContain(orphan.id);

    expect(() =>
      addRelative(orphan.family, orphan.id, {
        kind: "parent",
        target: { mode: "existing", id: "2-wenqi" },
      }),
    ).toThrow(/第 1 世/);
    expect(() =>
      addRelative(base(), "1-guangzu", {
        kind: "child",
        target: { mode: "existing", id: "1-zhoushi" },
      }),
    ).toThrow(/第 2 世/);
  });

  test("选已有子女并插入位置；重复关系报错", () => {
    const added = addPerson(base(), { gen: 2, name: "三子", sex: "m" });
    const result = addRelative(added.family, "1-guangzu", {
      kind: "child",
      target: { mode: "existing", id: added.id },
      position: 1,
    });
    expect(result.family.g[0].c?.["1-guangzu"]).toEqual([
      "2-wensheng",
      added.id,
      "2-wenqi",
    ]);
    expect(() =>
      addRelative(result.family, "1-guangzu", {
        kind: "child",
        target: { mode: "existing", id: added.id },
      }),
    ).toThrow(/已存在/);
  });

  test("同性配偶、越界 position、重复配偶都报错且原 family 不变", () => {
    const before = JSON.stringify(base());
    expect(() =>
      addRelative(base(), "1-guangzu", {
        kind: "spouse",
        target: { mode: "new", person: { name: "某男", sex: "m" } },
      }),
    ).toThrow(/一男一女/);
    expect(() =>
      addRelative(base(), "1-guangzu", {
        kind: "child",
        target: { mode: "new", person: { name: "某", sex: "m" } },
        position: 9,
      }),
    ).toThrow(/插入位置/);
    expect(() =>
      addRelative(base(), "1-guangzu", {
        kind: "spouse",
        target: { mode: "existing", id: "1-zhoushi" },
      }),
    ).toThrow(/同一户/);
    expect(JSON.stringify(base())).toBe(before);
  });
});

describe("三步向导 addPersonWithRelations", () => {
  const onlyGen1: Family = {
    name: "只有一世",
    g: [{ n: 1, name: "始祖", p: [{ id: "1-guangzu", name: "光祖", sex: "m" }] }],
  };

  test("新建本人 + 配偶 + 两个子女 + 已有父亲；自动补世代", () => {
    const result = addPersonWithRelations(onlyGen1, {
      person: { generation: 2, name: "文远", sex: "m", rank: "长子" },
      relations: [
        { kind: "parent", target: { mode: "existing", id: "1-guangzu" } },
        { kind: "spouse", target: { mode: "new", person: { name: "周氏", sex: "f" } } },
        {
          kind: "child",
          target: { mode: "new", person: { name: "守成", sex: "m", rank: "长子" } },
        },
        {
          kind: "child",
          target: { mode: "new", person: { name: "守业", sex: "m", rank: "次子" } },
        },
      ],
    });
    expect(result.family.g.map((g) => g.n)).toEqual([1, 2, 3]);
    expect(result.addedPersons.map((p) => p.name)).toEqual(["文远", "周氏", "守成", "守业"]);
    expect(result.addedPersons.map((p) => p.role)).toEqual(["self", "spouse", "child", "child"]);
    expect(result.addedRelations.map((r) => r.kind)).toEqual(["parent", "spouse", "child", "child"]);
    expect(result.addedRelations[0]).toMatchObject({ targetMode: "existing", targetName: "光祖" });
    expect(result.family.g[0].c?.["1-guangzu"]).toContain(result.personId);
    expect(validateFamily(result.family).filter((i) => i.level === "error")).toEqual([]);
  });

  test("选已有配偶/子女；子女 position 插入；新女儿写出嫁", () => {
    const withPeople = base();
    withPeople.g[1].p.push({ id: "2-wangshi", name: "王氏", sex: "f" });
    withPeople.g.push({ n: 3, name: "第三世", p: [{ id: "3-shoucheng", name: "守成", sex: "m" }] });
    const result = addPersonWithRelations(withPeople, {
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        { kind: "spouse", target: { mode: "existing", id: "2-wangshi" } },
        {
          kind: "child",
          target: { mode: "existing", id: "3-shoucheng" },
          position: 0,
        },
        {
          kind: "child",
          target: { mode: "new", person: { name: "淑贞", sex: "f", rank: "长女" } },
          marriedTo: "王门",
        },
      ],
    });
    expect(result.addedPersons.map((p) => p.name)).toEqual(["文远", "淑贞"]);
    expect(result.family.g[1].c?.[result.personId]).toEqual([
      "3-shoucheng",
      result.addedPersons[1].id,
    ]);
    expect(result.family.g[2].o?.[result.addedPersons[1].id]).toBe("王门");
  });

  test("多配按追加次序；返回 addedRelations 摘要", () => {
    const result = addPersonWithRelations(base(), {
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        { kind: "spouse", target: { mode: "new", person: { name: "王氏", sex: "f" } } },
        { kind: "spouse", target: { mode: "new", person: { name: "陈氏", sex: "f" } } },
      ],
    });
    const row = result.family.g[1].m?.find((r) => r[0] === result.personId) ?? [];
    expect(row).toEqual([
      result.personId,
      result.addedPersons[1].id,
      result.addedPersons[2].id,
    ]);
    expect(result.addedRelations.map((r) => r.targetMode)).toEqual(["new", "new"]);
  });

  test("父母只允许已有；跨代/同性/重复/位置越界都报错且原 family 不变", () => {
    const before = JSON.stringify(base());
    expect(() =>
      addPersonWithRelations(base(), {
        person: { generation: 2, name: "文远", sex: "m" },
        relations: [
          {
            kind: "parent",
            target: { mode: "new", person: { name: "父", sex: "m" } },
          } as never,
        ],
      }),
    ).toThrow(/父母只能选择已有/);
    expect(() =>
      addPersonWithRelations(base(), {
        person: { generation: 2, name: "文远", sex: "m" },
        relations: [{ kind: "parent", target: { mode: "existing", id: "2-wenqi" } }],
      }),
    ).toThrow(/第 1 世/);
    expect(() =>
      addPersonWithRelations(base(), {
        person: { generation: 2, name: "文远", sex: "m" },
        relations: [{ kind: "spouse", target: { mode: "existing", id: "2-wensheng" } }],
      }),
    ).toThrow(/一男一女/);
    expect(() =>
      addPersonWithRelations(base(), {
        person: { generation: 2, name: "文远", sex: "m" },
        relations: [
          { kind: "spouse", target: { mode: "existing", id: "2-weishi" } },
          { kind: "spouse", target: { mode: "existing", id: "2-weishi" } },
        ],
      }),
    ).toThrow(/同一户|另一户/);
    expect(() =>
      addPersonWithRelations(base(), {
        person: { generation: 2, name: "文远", sex: "m" },
        relations: [
          {
            kind: "child",
            target: { mode: "new", person: { name: "某", sex: "m" } },
            position: 9,
          },
        ],
      }),
    ).toThrow(/插入位置/);
    expect(JSON.stringify(base())).toBe(before);
  });

  test("第2世男无父是阻断 error；未填排行仍是 warning", () => {
    const result = addPersonWithRelations(onlyGen1, {
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        { kind: "child", target: { mode: "new", person: { name: "守成", sex: "m" } } },
      ],
    });
    expect(result.errors.some((e) => e.includes("没有父/母"))).toBe(true);
    expect(result.warnings.some((w) => w.includes("未填排行"))).toBe(true);
  });

  test("第1世无父豁免；已婚入女性无父豁免；带已有父通过", () => {
    const first = addPersonWithRelations(onlyGen1, {
      person: { generation: 1, name: "第二始祖", sex: "m" },
      relations: [],
    });
    expect(first.errors).toEqual([]);

    const marriedIn = addPersonWithRelations(onlyGen1, {
      person: { generation: 2, name: "某氏", sex: "f" },
      relations: [
        { kind: "spouse", target: { mode: "new", person: { name: "某男", sex: "m" } } },
      ],
    });
    expect(marriedIn.errors).toEqual([]);

    const withFather = addPersonWithRelations(onlyGen1, {
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [{ kind: "parent", target: { mode: "existing", id: "1-guangzu" } }],
    });
    expect(withFather.errors).toEqual([]);

    const maleWithSpouse = addPersonWithRelations(onlyGen1, {
      person: { generation: 2, name: "文远", sex: "m" },
      relations: [
        { kind: "spouse", target: { mode: "new", person: { name: "某氏", sex: "f" } } },
      ],
    });
    expect(maleWithSpouse.errors.some((e) => e.includes("没有父/母"))).toBe(true);
  });
});

describe("删关系", () => {
  test("删婚配位、删亲子、删出嗣、删外嫁", () => {
    const married = removeRelation(base(), { type: "spouse", person1: "2-wensheng", person2: "2-weishi" });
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
