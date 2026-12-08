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

  // src/renderer/person-panel.ts
  var exports_person_panel = {};
  __export(exports_person_panel, {
    mount: () => mount,
    PanelShellError: () => PanelShellError
  });

  // src/renderer/birth-order.ts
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

  // src/renderer/person-panel.ts
  var FACT_ORDER = ["courtesy", "gender", "life", "married", "rank", "generation"];
  var KIN_ORDER = ["parents", "adoptiveParents", "spouses", "children", "adoptiveChildren", "siblings"];
  var FACT_LABEL = {
    courtesy: "字",
    gender: "性别",
    life: "生卒",
    married: "外嫁",
    rank: "排行",
    generation: "世次"
  };
  var SECTION_TITLE = {
    parents: "父母",
    adoptiveParents: "嗣父",
    spouses: "配偶",
    children: "子女",
    adoptiveChildren: "嗣子",
    siblings: "兄弟姐妹"
  };
  var CLASS_NAME = {
    section: "relation-section",
    list: "relation-list",
    row: "kin-row",
    prefix: "kin-prefix",
    name: "kin-name",
    note: "kin-note",
    tag: "tag",
    empty: "no-rel",
    label: "label",
    value: "value"
  };
  var PHOTOS_CLASS = "person-photos";
  var STORY_CLASS = "panel-story";
  var STORY_TITLE = "生平";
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
    host.panel.setAttribute("aria-modal", "true");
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
    let shownId = null;
    let openedBy = null;
    let lastFocus = null;
    let renderedFacts = "";
    let renderedKin = "";
    let renderedStory = "";
    let renderedPhotos = "";
    function open(personId, trigger) {
      if (trigger)
        openedBy = trigger;
      const card = buildCard(personId, parseGraph(host.readGraph()));
      if (!card)
        return;
      const body = shell.panel.querySelector(".panel-body");
      const scrollTop = body instanceof HTMLElement ? body.scrollTop : 0;
      const wasOpen = shell.panel.classList.contains("open");
      const sameOpen = wasOpen && shownId === personId;
      if (!wasOpen) {
        const active = shell.panel.ownerDocument.activeElement;
        lastFocus = active instanceof HTMLElement && !shell.panel.contains(active) ? active : null;
      }
      shell.name.textContent = card.name;
      renderedFacts = replaceHtml(shell.grid, renderFacts(card.facts), renderedFacts);
      renderedKin = replaceHtml(shell.relations, renderKin(card.kin), renderedKin);
      renderedStory = renderStory(storySlot(shell.panel, shell.grid), card.story, renderedStory);
      renderedPhotos = renderPhotos(photosSlot(shell.panel), card.photos, card.name, renderedPhotos);
      shell.panel.classList.add("open");
      shell.panel.setAttribute("aria-hidden", "false");
      panelDocument().body?.classList.add("panel-open");
      scrim()?.classList.add("is-visible");
      shownId = personId;
      if (sameOpen) {
        if (body instanceof HTMLElement && body.scrollTop !== scrollTop)
          body.scrollTop = scrollTop;
        return;
      }
      if (wasOpen)
        pulseSwap(shell.panel);
      if (body instanceof HTMLElement)
        body.scrollTop = 0;
      shell.name.focus();
    }
    function close() {
      if (!shell.panel.classList.contains("open"))
        return;
      shell.panel.classList.remove("open");
      shell.panel.setAttribute("aria-hidden", "true");
      panelDocument().body?.classList.remove("panel-open");
      scrim()?.classList.remove("is-visible");
      const target = lastFocus;
      lastFocus = null;
      if (target && target.isConnected)
        target.focus();
    }
    function scrim() {
      const node = panelDocument().getElementById("panel-scrim");
      return node instanceof HTMLElement ? node : null;
    }
    function panelDocument() {
      return shell.panel.ownerDocument;
    }
    function onClick(event) {
      const target = event.target;
      if (!(target instanceof Element))
        return;
      const kin = target.closest("button." + CLASS_NAME.row);
      if (kin && shell.panel.contains(kin)) {
        const personId = kin.getAttribute("data-person-id");
        if (personId)
          open(personId, event);
        return;
      }
      const closeButton = target.closest("#panel-close");
      if (closeButton && shell.panel.contains(closeButton)) {
        close();
        return;
      }
      if (!shell.panel.classList.contains("open"))
        return;
      if (event === openedBy)
        return;
      if (target.closest("#detail-panel"))
        return;
      close();
    }
    function onKeydown(event) {
      if (event.key !== "Escape")
        return;
      if (!shell.panel.classList.contains("open"))
        return;
      close();
    }
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKeydown);
    return { open, close };
  }
  function pulseSwap(panel) {
    panel.classList.add("is-swapping");
    const view = panel.ownerDocument.defaultView;
    const raf = view && typeof view.requestAnimationFrame === "function" ? view.requestAnimationFrame.bind(view) : null;
    const done = () => {
      panel.classList.remove("is-swapping");
    };
    if (!raf) {
      done();
      return;
    }
    raf(() => raf(done));
  }
  function replaceHtml(node, html, previous) {
    if (html !== previous)
      node.innerHTML = html;
    return html;
  }
  function photosSlot(panel) {
    const existing = panel.querySelector("." + PHOTOS_CLASS);
    if (existing instanceof HTMLElement)
      return existing;
    const node = panel.ownerDocument.createElement("div");
    node.className = PHOTOS_CLASS;
    node.hidden = true;
    node.addEventListener("error", onPhotoError, true);
    const body = panel.querySelector(".panel-body");
    const parent = body instanceof HTMLElement ? body : panel;
    parent.insertBefore(node, parent.firstChild);
    return node;
  }
  function onPhotoError(event) {
    const target = event.target;
    if (!(target instanceof HTMLElement) || target.tagName !== "IMG")
      return;
    target.hidden = true;
    const block = target.parentElement;
    if (!block)
      return;
    const images = [...block.children].filter((child) => child instanceof HTMLElement && child.tagName === "IMG");
    if (images.every((image) => image.hidden))
      block.hidden = true;
  }
  function storySlot(panel, grid) {
    const existing = panel.querySelector("." + STORY_CLASS);
    if (existing instanceof HTMLElement)
      return existing;
    const node = panel.ownerDocument.createElement("div");
    node.className = STORY_CLASS;
    node.hidden = true;
    const parent = grid.parentElement ?? panel;
    parent.insertBefore(node, grid.nextSibling);
    return node;
  }
  function parseGraph(raw) {
    const generations = indexGenerations(raw.generations);
    const byId = indexPersons(asList(raw.persons), generations);
    return { byId, rels: indexRels(asList(raw.relationships), byId), generations: generations.meta };
  }
  function asList(value) {
    return Array.isArray(value) ? value : [];
  }
  function indexGenerations(value) {
    const meta = new Map;
    const ofPerson = new Map;
    for (const item of asList(value)) {
      if (!isRecord(item))
        continue;
      const raw = item;
      const number = positiveInteger(raw.number);
      if (number === undefined)
        continue;
      const name = optionalDisplayName(raw.name);
      const char = optionalText(raw.char);
      const shownName = name && /^第.+世$/.test(name) ? undefined : name;
      if (shownName || char)
        meta.set(number, { ...shownName ? { name: shownName } : {}, ...char ? { char } : {} });
      for (const person of asList(raw.persons)) {
        if (!isRecord(person))
          continue;
        const id = person.id;
        if (typeof id === "string" && id.length > 0 && !ofPerson.has(id))
          ofPerson.set(id, number);
      }
    }
    return { meta, ofPerson };
  }
  function indexPersons(list, generations) {
    const byId = new Map;
    for (const item of list) {
      const person = indexPerson(item, generations);
      if (!person || byId.has(person.id))
        continue;
      byId.set(person.id, person);
    }
    return byId;
  }
  function indexPerson(item, generations) {
    if (!isRecord(item))
      return null;
    const raw = item;
    if (typeof raw.id !== "string" || raw.id.length === 0)
      return null;
    const id = raw.id;
    const courtesyName = optionalDisplayName(raw.courtesy_name);
    const birthYear = finiteNumber(raw.birth_year);
    const deathYear = finiteNumber(raw.death_year);
    const birthText = optionalText(raw.birth_text);
    const deathText = optionalText(raw.death_text);
    const birthOrder = finiteNumber(raw.birth_order);
    const rank = rankText(raw.birth_order_text);
    const generation = positiveInteger(raw.generation) ?? generations.ofPerson.get(id);
    const story = optionalText(raw.story);
    const marriedTo = optionalText(raw.married_to);
    return {
      id,
      name: displayName(raw.name),
      gender: raw.gender === "male" ? "男" : "女",
      ...courtesyName ? { courtesyName } : {},
      ...birthYear !== undefined ? { birthYear } : {},
      ...deathYear !== undefined ? { deathYear } : {},
      ...birthText ? { birthText } : {},
      ...deathText ? { deathText } : {},
      ...birthOrder !== undefined ? { birthOrder } : {},
      ...rank ? { rankText: rank } : {},
      ...generation !== undefined ? { generation } : {},
      ...story ? { story } : {},
      ...marriedTo ? { marriedTo } : {},
      photos: photoList(raw.photos)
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
    if (raw.type === "adoption_out") {
      if (!knownId(raw.adoptive_parent, byId) || !knownId(raw.adoptive_child, byId) || raw.adoptive_parent === raw.adoptive_child) {
        return null;
      }
      return { type: "adoption_out", adoptiveParent: raw.adoptive_parent, adoptiveChild: raw.adoptive_child };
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
  function optionalText(value) {
    if (typeof value !== "string")
      return;
    const text = value.trim();
    return text ? text : undefined;
  }
  function photoList(value) {
    const list = Array.isArray(value) ? value : typeof value === "string" ? [value] : [];
    const photos = [];
    for (const item of list) {
      const src = optionalText(item);
      if (src && !photos.includes(src))
        photos.push(src);
    }
    return photos;
  }
  function buildCard(personId, graph) {
    const person = graph.byId.get(personId);
    if (!person)
      return null;
    return {
      personId: person.id,
      name: person.name,
      facts: buildFacts(person, graph),
      kin: kinSections(person, graph),
      ...person.story ? { story: person.story } : {},
      photos: person.photos
    };
  }
  function buildFacts(person, graph) {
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
      } else if (kind === "married" && person.marriedTo) {
        const text = marriedToText(person.marriedTo);
        if (text)
          facts.push({ kind, text });
      } else if (kind === "rank" && person.rankText)
        facts.push({ kind, text: person.rankText });
      else if (kind === "generation") {
        const text = generationText(person, graph);
        if (text)
          facts.push({ kind, text });
      }
    }
    return facts;
  }
  function lifeText(person) {
    const born = person.birthText ?? (person.birthYear !== undefined ? String(person.birthYear) : undefined);
    const died = person.deathText ?? (person.deathYear !== undefined ? String(person.deathYear) : undefined);
    if (!born && !died)
      return;
    if (born && died)
      return `${born} - ${died}`;
    if (born)
      return `${born} - —`;
    return `— - ${died}`;
  }
  function marriedToText(value) {
    const target = value.trim().replace(/^(?:[适適]\s*)+/, "").trim();
    return target ? `适 ${target}` : "";
  }
  function generationText(person, graph) {
    const number = person.generation;
    if (number === undefined)
      return;
    const meta = graph.generations.get(number);
    const parts = [`第${number}世`];
    if (meta?.name)
      parts.push(meta.name);
    if (meta?.char)
      parts.push(`${meta.char}字辈`);
    return parts.join(" · ");
  }
  function kinSections(person, graph) {
    const parents = parentRows(person, graph);
    return {
      parents,
      adoptiveParents: adoptiveParentRows(person, graph),
      spouses: spouseRows(person, graph),
      children: childRows(person, graph),
      adoptiveChildren: adoptiveChildRows(person, graph),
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
  function adoptiveParentRows(person, graph) {
    const rows = [];
    const seen = new Set;
    for (const rel of graph.rels) {
      if (rel.type !== "adoption_out" || rel.adoptiveChild !== person.id || seen.has(rel.adoptiveParent))
        continue;
      seen.add(rel.adoptiveParent);
      const parent = graph.byId.get(rel.adoptiveParent);
      if (!parent)
        continue;
      rows.push({ role: "adoptive_parent", link: toLink(parent) });
    }
    return rows;
  }
  function adoptiveChildRows(person, graph) {
    const rows = [];
    const seen = new Set;
    for (const rel of graph.rels) {
      if (rel.type !== "adoption_out" || rel.adoptiveParent !== person.id || seen.has(rel.adoptiveChild))
        continue;
      seen.add(rel.adoptiveChild);
      const child = graph.byId.get(rel.adoptiveChild);
      if (!child)
        continue;
      rows.push({ role: "adoptive_child", link: toLink(child) });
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
    return children.map((child) => toChildRow(child, graph));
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
  function toChildRow(person, graph) {
    const note = daughterMarriageNote(person, graph);
    return {
      role: "child",
      link: toLink(person),
      prefix: person.rankText ? { kind: "rank", text: person.rankText } : { kind: "mark" },
      ...note ? { note } : {}
    };
  }
  function daughterMarriageNote(person, graph) {
    if (person.gender !== "女")
      return;
    const marriedTo = person.marriedTo ? marriedToText(person.marriedTo) : "";
    if (marriedTo)
      return `· ${marriedTo}`;
    const spouses = spouseRows(person, graph).map((row) => row.link.name);
    if (spouses.length === 0)
      return;
    return `· 已婚（配 ${spouses.join("、")}）`;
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
    return `<li>${renderButton(row.link, row.prefix, row.note)}</li>`;
  }
  function renderButton(link, prefix, note) {
    return `<button type="button" class="${CLASS_NAME.row}" data-person-id="${escapeHtml(link.personId)}">${renderPrefix(prefix)}<span class="${CLASS_NAME.name}">${escapeHtml(link.name)}</span>${renderNote(note)}</button>`;
  }
  function renderNote(note) {
    return note ? `<span class="${CLASS_NAME.note}">${escapeHtml(note)}</span>` : "";
  }
  function renderPrefix(prefix) {
    if (!prefix)
      return "";
    if (prefix.kind === "rank") {
      return `<span class="${CLASS_NAME.prefix}" data-prefix="rank">${escapeHtml(prefix.text)}</span>`;
    }
    return `<span class="${CLASS_NAME.prefix}" data-prefix="mark" aria-hidden="true"></span>`;
  }
  function renderStory(node, story, previous) {
    if (!story) {
      node.hidden = true;
      if (previous !== "")
        node.innerHTML = "";
      return "";
    }
    const html = `<h4>${STORY_TITLE}</h4><p class="story-text">${escapeHtml(story)}</p>`;
    node.hidden = false;
    if (html !== previous)
      node.innerHTML = html;
    return html;
  }
  function renderPhotos(node, photos, name, previous) {
    if (photos.length === 0) {
      node.hidden = true;
      if (previous !== "")
        node.innerHTML = "";
      return "";
    }
    const html = photos.map((src, index) => {
      const alt = photos.length > 1 ? `${name} 照片 ${index + 1}` : `${name} 照片`;
      return `<img class="person-photo" src="${escapeHtml(src)}" alt="${escapeHtml(alt)}" loading="lazy" decoding="async"/>`;
    }).join("");
    if (html === previous)
      return html;
    node.hidden = false;
    node.innerHTML = html;
    return html;
  }
  function escapeHtml(text) {
    return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
  }
})();
