(() => {
  var __defProp = Object.defineProperty;
  var __getOwnPropNames = Object.getOwnPropertyNames;
  var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  function __accessProp(key) {
    return this[key];
  }
  var __toCommonJS = (from) => {
    var entry = (__moduleCache ??= new WeakMap).get(from), desc;
    if (entry)
      return entry;
    entry = __defProp({}, "__esModule", { value: true });
    if (from && typeof from === "object" || typeof from === "function") {
      for (var key of __getOwnPropNames(from))
        if (!__hasOwnProp.call(entry, key))
          __defProp(entry, key, {
            get: __accessProp.bind(from, key),
            enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable
          });
    }
    __moduleCache.set(from, entry);
    return entry;
  };
  var __moduleCache;
  var __returnValue = (v) => v;
  function __exportSetter(name, newValue) {
    this[name] = __returnValue.bind(null, newValue);
  }
  var __export = (target, all) => {
    for (var name in all)
      __defProp(target, name, {
        get: all[name],
        enumerable: true,
        configurable: true,
        set: __exportSetter.bind(all, name)
      });
  };

  // packages/renderer/src/person-panel.ts
  var exports_person_panel = {};
  __export(exports_person_panel, {
    mount: () => mount,
    PanelShellError: () => PanelShellError
  });

  // packages/renderer/src/birth-order.ts
  var MISSING_BIRTH_ORDER = 9999;
  function rankText(birthOrderText) {
    if (typeof birthOrderText !== "string")
      return;
    const trimmed = birthOrderText.trim();
    return trimmed === "" ? undefined : trimmed;
  }
  function compareBirthOrder(a, b) {
    const oa = a.birthOrder ?? a.birthYear ?? MISSING_BIRTH_ORDER;
    const ob = b.birthOrder ?? b.birthYear ?? MISSING_BIRTH_ORDER;
    if (oa !== ob)
      return oa - ob;
    return a.id.localeCompare(b.id);
  }

  // packages/renderer/src/person-panel.ts
  var FACT_ORDER = ["courtesy", "gender", "life", "rank", "generation"];
  var KIN_ORDER = ["parents", "spouses", "children", "siblings"];
  var FACT_LABEL = {
    courtesy: "字",
    gender: "性别",
    life: "生卒",
    rank: "排行",
    generation: "世次"
  };
  var SECTION_TITLE = {
    parents: "父母",
    spouses: "配偶",
    children: "子女",
    siblings: "兄弟姐妹"
  };
  var CLASS_NAME = {
    section: "relation-section",
    list: "relation-list",
    row: "kin-row",
    prefix: "kin-prefix",
    name: "kin-name",
    tag: "tag",
    empty: "no-rel",
    label: "label",
    value: "value"
  };
  var EMPTY_KIN = "暂无已登记的关系";
  var NAME_FALLBACK = "详情";

  class PanelShellError extends Error {
    missing;
    constructor(missing) {
      super(`detail panel shell missing: ${missing.join(", ")}`);
      this.name = "PanelShellError";
      this.missing = missing;
    }
  }
  var mounted = new WeakMap;
  function mount(host) {
    const existing = mounted.get(host.panel);
    if (existing)
      return existing;
    const shell = assertShell(host.panel);
    const controller = createController(host, shell);
    host.panel.setAttribute("role", "dialog");
    host.panel.setAttribute("aria-labelledby", "panel-name");
    shell.name.tabIndex = -1;
    mounted.set(host.panel, controller);
    return controller;
  }
  globalThis.PersonPanel = { mount };
  function assertShell(panel) {
    const missing = [];
    const name = takeShellNode(panel, "panel-name", missing);
    const close = takeShellNode(panel, "panel-close", missing);
    const grid = takeShellNode(panel, "detail-grid", missing);
    const relations = takeShellNode(panel, "relations-container", missing);
    if (!name || !close || !grid || !relations)
      throw new PanelShellError(missing);
    return { panel, name, close, grid, relations };
  }
  function takeShellNode(panel, id, missing) {
    const node = panel.querySelector("#" + id);
    if (node instanceof HTMLElement)
      return node;
    missing.push(id);
    return null;
  }
  function createController(host, shell) {
    let suppressDismiss = false;
    let shownId = null;
    let renderedFacts = "";
    let renderedKin = "";
    function open(personId) {
      suppressDismiss = true;
      queueMicrotask(() => {
        suppressDismiss = false;
      });
      const card = buildCard(personId, parseGraph(host.readGraph()));
      if (!card)
        return;
      const body = shell.panel.querySelector(".panel-body");
      const scrollTop = body instanceof HTMLElement ? body.scrollTop : 0;
      const sameOpen = shell.panel.classList.contains("open") && shownId === personId;
      shell.name.textContent = card.name;
      renderedFacts = replaceHtml(shell.grid, renderFacts(card.facts), renderedFacts);
      renderedKin = replaceHtml(shell.relations, renderKin(card.kin), renderedKin);
      shell.panel.classList.add("open");
      shownId = personId;
      if (sameOpen) {
        if (body instanceof HTMLElement && body.scrollTop !== scrollTop)
          body.scrollTop = scrollTop;
        return;
      }
      if (body instanceof HTMLElement)
        body.scrollTop = 0;
      shell.name.focus();
    }
    function close() {
      shell.panel.classList.remove("open");
    }
    function onClick(event) {
      if (suppressDismiss)
        return;
      const target = event.target;
      if (!(target instanceof Element))
        return;
      const kin = target.closest("button." + CLASS_NAME.row);
      if (kin && shell.panel.contains(kin)) {
        const personId = kin.getAttribute("data-person-id");
        if (personId)
          open(personId);
        return;
      }
      const closeButton = target.closest("#panel-close");
      if (closeButton && shell.panel.contains(closeButton)) {
        close();
        return;
      }
      const svg = target.closest("svg");
      const tree = document.getElementById("tree-container");
      if (svg && tree?.contains(svg) && !shell.panel.contains(svg))
        close();
    }
    document.addEventListener("click", onClick);
    return { open, close };
  }
  function replaceHtml(node, html, previous) {
    if (html !== previous)
      node.innerHTML = html;
    return html;
  }
  function parseGraph(raw) {
    const byId = indexPersons(asList(raw.persons));
    return { byId, rels: indexRels(asList(raw.relationships), byId) };
  }
  function asList(value) {
    return Array.isArray(value) ? value : [];
  }
  function indexPersons(list) {
    const byId = new Map;
    for (const item of list) {
      const person = indexPerson(item);
      if (!person || byId.has(person.id))
        continue;
      byId.set(person.id, person);
    }
    return byId;
  }
  function indexPerson(item) {
    if (!isRecord(item))
      return null;
    const raw = item;
    if (typeof raw.id !== "string" || raw.id.length === 0)
      return null;
    const courtesyName = optionalDisplayName(raw.courtesy_name);
    const birthYear = finiteNumber(raw.birth_year);
    const deathYear = finiteNumber(raw.death_year);
    const birthOrder = finiteNumber(raw.birth_order);
    const rank = rankText(raw.birth_order_text);
    const generation = positiveInteger(raw.generation);
    return {
      id: raw.id,
      name: displayName(raw.name),
      gender: raw.gender === "male" ? "男" : "女",
      ...courtesyName ? { courtesyName } : {},
      ...birthYear !== undefined ? { birthYear } : {},
      ...deathYear !== undefined ? { deathYear } : {},
      ...birthOrder !== undefined ? { birthOrder } : {},
      ...rank ? { rankText: rank } : {},
      ...generation !== undefined ? { generation } : {}
    };
  }
  function indexRels(list, byId) {
    const rels = [];
    for (const item of list) {
      const rel = indexRel(item, byId);
      if (rel)
        rels.push(rel);
    }
    return rels;
  }
  function indexRel(item, byId) {
    if (!isRecord(item))
      return null;
    const raw = item;
    if (raw.type === "parent_child") {
      if (!knownId(raw.parent, byId) || !knownId(raw.child, byId) || raw.parent === raw.child)
        return null;
      return { type: "parent_child", parent: raw.parent, child: raw.child };
    }
    if (raw.type === "spouse") {
      if (!knownId(raw.person1, byId) || !knownId(raw.person2, byId) || raw.person1 === raw.person2)
        return null;
      return { type: "spouse", person1: raw.person1, person2: raw.person2 };
    }
    return null;
  }
  function knownId(value, byId) {
    return typeof value === "string" && value.length > 0 && byId.has(value);
  }
  function isRecord(value) {
    return !!value && typeof value === "object" && !Array.isArray(value);
  }
  function finiteNumber(value) {
    return typeof value === "number" && Number.isFinite(value) ? value : undefined;
  }
  function positiveInteger(value) {
    return typeof value === "number" && Number.isInteger(value) && value > 0 ? value : undefined;
  }
  function displayName(value) {
    const text = typeof value === "string" ? value.trim() : "";
    return text || NAME_FALLBACK;
  }
  function optionalDisplayName(value) {
    if (typeof value !== "string")
      return;
    const text = value.trim();
    return text ? text : undefined;
  }
  function buildCard(personId, graph) {
    const person = graph.byId.get(personId);
    if (!person)
      return null;
    return {
      personId: person.id,
      name: person.name,
      facts: buildFacts(person),
      kin: kinSections(person, graph)
    };
  }
  function buildFacts(person) {
    const facts = [];
    for (const kind of FACT_ORDER) {
      if (kind === "courtesy" && person.courtesyName)
        facts.push({ kind, text: person.courtesyName });
      else if (kind === "gender")
        facts.push({ kind, text: person.gender });
      else if (kind === "life") {
        const text = lifeText(person);
        if (text)
          facts.push({ kind, text });
      } else if (kind === "rank" && person.rankText)
        facts.push({ kind, text: person.rankText });
      else if (kind === "generation" && person.generation !== undefined) {
        facts.push({ kind, text: `第${person.generation}世` });
      }
    }
    return facts;
  }
  function lifeText(person) {
    if (!person.birthYear && !person.deathYear)
      return;
    let life = "";
    if (person.birthYear)
      life += String(person.birthYear);
    life += " - ";
    if (person.deathYear)
      life += String(person.deathYear);
    if (!person.deathYear && person.birthYear)
      life += "—";
    return life;
  }
  function kinSections(person, graph) {
    const parents = parentRows(person, graph);
    return {
      parents,
      spouses: spouseRows(person, graph),
      children: childRows(person, graph),
      siblings: siblingRows(person, parents, graph)
    };
  }
  function parentRows(person, graph) {
    const rows = [];
    const seen = new Set;
    for (const rel of graph.rels) {
      if (rel.type !== "parent_child" || rel.child !== person.id || seen.has(rel.parent))
        continue;
      seen.add(rel.parent);
      const parent = graph.byId.get(rel.parent);
      if (!parent)
        continue;
      rows.push({ role: "parent", link: toLink(parent) });
    }
    return rows;
  }
  function spouseRows(person, graph) {
    const rows = [];
    const seen = new Set;
    for (const rel of graph.rels) {
      if (rel.type !== "spouse")
        continue;
      const otherId = rel.person1 === person.id ? rel.person2 : rel.person2 === person.id ? rel.person1 : null;
      if (!otherId || seen.has(otherId))
        continue;
      seen.add(otherId);
      const other = graph.byId.get(otherId);
      if (!other)
        continue;
      rows.push({ role: "spouse", link: toLink(other) });
    }
    return rows;
  }
  function childRows(person, graph) {
    const children = [];
    const seen = new Set;
    for (const rel of graph.rels) {
      if (rel.type !== "parent_child" || rel.parent !== person.id || seen.has(rel.child))
        continue;
      seen.add(rel.child);
      const child = graph.byId.get(rel.child);
      if (!child)
        continue;
      children.push(child);
    }
    children.sort(compareBirthOrder);
    return children.map(toChildRow);
  }
  function siblingRows(person, parents, graph) {
    const rows = [];
    const seen = new Set;
    for (const parent of parents) {
      for (const rel of graph.rels) {
        if (rel.type !== "parent_child" || rel.parent !== parent.link.personId)
          continue;
        if (rel.child === person.id || seen.has(rel.child))
          continue;
        const sibling = graph.byId.get(rel.child);
        if (!sibling)
          continue;
        seen.add(rel.child);
        rows.push({ role: "sibling", link: toLink(sibling) });
      }
    }
    return rows;
  }
  function toLink(person) {
    return { personId: person.id, name: person.name };
  }
  function toChildRow(person) {
    return {
      role: "child",
      link: toLink(person),
      prefix: person.rankText ? { kind: "rank", text: person.rankText } : { kind: "mark" }
    };
  }
  function renderFacts(facts) {
    let html = "";
    for (const fact of facts) {
      const label = escapeHtml(FACT_LABEL[fact.kind]);
      const value = fact.kind === "rank" ? `<span class="${CLASS_NAME.tag}">${escapeHtml(fact.text)}</span>` : escapeHtml(fact.text);
      html += `<div class="${CLASS_NAME.label}">${label}</div><div class="${CLASS_NAME.value}">${value}</div>`;
    }
    return html;
  }
  function renderKin(kin) {
    const parts = [];
    for (const key of KIN_ORDER) {
      const rows = kin[key];
      if (rows.length === 0)
        continue;
      const items = rows.map((row) => row.role === "child" ? renderChildRow(row) : renderPlainRow(row)).join("");
      parts.push(`<div class="${CLASS_NAME.section}"><h4>${escapeHtml(SECTION_TITLE[key])}</h4><ul class="${CLASS_NAME.list}">${items}</ul></div>`);
    }
    if (parts.length === 0) {
      return `<div class="${CLASS_NAME.section}"><p class="${CLASS_NAME.empty}">${escapeHtml(EMPTY_KIN)}</p></div>`;
    }
    return parts.join("");
  }
  function renderPlainRow(row) {
    return `<li>${renderButton(row.link)}</li>`;
  }
  function renderChildRow(row) {
    return `<li>${renderButton(row.link, row.prefix)}</li>`;
  }
  function renderButton(link, prefix) {
    return `<button type="button" class="${CLASS_NAME.row}" data-person-id="${escapeHtml(link.personId)}">${renderPrefix(prefix)}<span class="${CLASS_NAME.name}">${escapeHtml(link.name)}</span></button>`;
  }
  function renderPrefix(prefix) {
    if (!prefix)
      return "";
    if (prefix.kind === "rank") {
      return `<span class="${CLASS_NAME.prefix}" data-prefix="rank">${escapeHtml(prefix.text)}</span>`;
    }
    return `<span class="${CLASS_NAME.prefix}" data-prefix="mark" aria-hidden="true"></span>`;
  }
  function escapeHtml(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }
})();
