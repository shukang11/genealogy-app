/**
 * TOML Editor Page — web-based editor for genealogy persons.toml files.
 *
 * Uses CodeMirror 6 from CDN with TOML syntax highlighting via
 * @codemirror/legacy-modes. Communicates with the server via /api/editor/*
 * endpoints for listing, reading, and writing TOML files.
 */

export function renderEditor(): string {
  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>TOML Editor</title>
  <style>
    :root {
      --bg: #1a1a2e;
      --bg-secondary: #16213e;
      --bg-editor: #0f0f23;
      --text: #e0e0e0;
      --text-muted: #888;
      --accent: #e94560;
      --accent-hover: #ff6b81;
      --success: #2ecc71;
      --error: #e74c3c;
      --border: #2a2a4a;
      --sidebar-width: 260px;
      --header-height: 48px;
      --font-mono: "Cascadia Code", "Fira Code", "JetBrains Mono", "SF Mono", Consolas, monospace;
      --font-sans: system-ui, -apple-system, sans-serif;
    }

    * { margin: 0; padding: 0; box-sizing: border-box; }

    body {
      font-family: var(--font-sans);
      background: var(--bg);
      color: var(--text);
      height: 100vh;
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    /* ── Header ─────────────────────────────────── */
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      height: var(--header-height);
      padding: 0 1.25rem;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }

    .header h1 {
      font-size: 1rem;
      font-weight: 600;
      letter-spacing: 0.02em;
    }

    .header-actions {
      display: flex;
      gap: 0.75rem;
      align-items: center;
    }

    .status {
      font-size: 0.8125rem;
      color: var(--text-muted);
      max-width: 400px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .status.success { color: var(--success); }
    .status.error { color: var(--error); }

    .btn {
      padding: 0.4rem 1rem;
      border: none;
      border-radius: 6px;
      font-size: 0.8125rem;
      font-weight: 500;
      cursor: pointer;
      letter-spacing: 0.02em;
      transition: background 0.15s ease;
    }

    .btn-primary {
      background: var(--accent);
      color: #fff;
    }

    .btn-primary:hover { background: var(--accent-hover); }
    .btn-primary:disabled { opacity: 0.5; cursor: not-allowed; }

    .btn-secondary {
      background: var(--border);
      color: var(--text);
    }

    .btn-secondary:hover { background: #3a3a5a; }

    /* ── Split layout ───────────────────────────── */
    .split {
      display: flex;
      flex: 1;
      overflow: hidden;
    }

    /* ── Sidebar ────────────────────────────────── */
    .sidebar {
      width: var(--sidebar-width);
      background: var(--bg-secondary);
      border-right: 1px solid var(--border);
      overflow-y: auto;
      flex-shrink: 0;
      padding: 0.75rem 0;
    }

    .sidebar-header {
      padding: 0.5rem 1rem;
      font-size: 0.75rem;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.08em;
      color: var(--text-muted);
    }

    .file-item {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      padding: 0.5rem 1rem;
      cursor: pointer;
      font-size: 0.8125rem;
      color: var(--text);
      transition: background 0.1s ease;
      border-left: 3px solid transparent;
    }

    .file-item:hover {
      background: rgba(233, 69, 96, 0.08);
    }

    .file-item.active {
      background: rgba(233, 69, 96, 0.15);
      border-left-color: var(--accent);
    }

    .file-item .icon {
      font-size: 0.875rem;
      flex-shrink: 0;
    }

    .file-item .name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .file-item .missing {
      font-size: 0.6875rem;
      color: var(--error);
      margin-left: auto;
    }

    .sidebar-loading {
      padding: 1rem;
      color: var(--text-muted);
      font-size: 0.8125rem;
      text-align: center;
    }

    /* ── Editor pane ────────────────────────────── */
    .editor-pane {
      flex: 1;
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }

    .editor-toolbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 0.5rem 1rem;
      background: var(--bg-secondary);
      border-bottom: 1px solid var(--border);
      flex-shrink: 0;
    }

    .editor-filepath {
      font-family: var(--font-mono);
      font-size: 0.75rem;
      color: var(--text-muted);
    }

    .editor-container {
      flex: 1;
      overflow: hidden;
    }

    .editor-container .cm-editor {
      height: 100%;
    }

    .empty-state {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      height: 100%;
      color: var(--text-muted);
      gap: 0.75rem;
    }

    .empty-state .icon {
      font-size: 3rem;
      opacity: 0.3;
    }

    .empty-state p {
      font-size: 0.875rem;
    }

    /* ── CM6 overrides ──────────────────────────── */
    .cm-editor {
      font-family: var(--font-mono) !important;
      font-size: 0.875rem !important;
    }

    .cm-editor .cm-scroller {
      font-family: var(--font-mono) !important;
    }

    .cm-editor.cm-focused { outline: none; }

    .cm-editor .cm-gutters {
      background: var(--bg-editor) !important;
      border-right: 1px solid var(--border) !important;
      color: var(--text-muted) !important;
    }

    .cm-editor .cm-activeLineGutter {
      background: rgba(233, 69, 96, 0.08) !important;
    }

    .cm-editor .cm-activeLine {
      background: rgba(233, 69, 96, 0.05) !important;
    }

    .cm-editor .cm-cursor {
      border-left-color: var(--accent) !important;
    }

    .cm-editor .cm-selectionBackground {
      background: rgba(233, 69, 96, 0.25) !important;
    }
  </style>
</head>
<body>

  <!-- Header -->
  <header class="header">
    <h1>TOML Editor</h1>
    <div class="header-actions">
      <span id="status" class="status"></span>
      <button id="save-btn" class="btn btn-primary" disabled>Save</button>
      <a href="/" class="btn btn-secondary">← Dashboard</a>
    </div>
  </header>

  <!-- Split: sidebar + editor -->
  <div class="split">
    <aside class="sidebar" id="sidebar">
      <div class="sidebar-header">Generations</div>
      <div class="sidebar-loading" id="sidebar-loading">Loading…</div>
    </aside>

    <section class="editor-pane">
      <div class="editor-toolbar">
        <span class="editor-filepath" id="filepath">No file selected</span>
        <span id="dirty-indicator" style="display:none; color:var(--accent); font-size:0.75rem;">● unsaved</span>
      </div>
      <div class="editor-container" id="editor-root">
        <div class="empty-state">
          <div class="icon">📝</div>
          <p>Select a generation file from the sidebar</p>
        </div>
      </div>
    </section>
  </div>

  <!-- CodeMirror 6 CDN -->
  <script type="module">
    import { EditorView, keymap, lineNumbers, highlightActiveLine, highlightActiveLineGutter, drawSelection, highlightSpecialChars } from "https://esm.sh/@codemirror/view@6.35.3";
    import { EditorState } from "https://esm.sh/@codemirror/state@6.5.0";
    import { defaultKeymap, history, historyKeymap, indentWithTab } from "https://esm.sh/@codemirror/commands@6.7.1";
    import { indentOnInput, bracketMatching, foldGutter, foldKeymap } from "https://esm.sh/@codemirror/language@6.10.5";
    import { syntaxHighlighting, defaultHighlightStyle } from "https://esm.sh/@codemirror/language@6.10.5";
    import { toml } from "https://esm.sh/@codemirror/legacy-modes@6.4.1/mode/toml";
    import { StreamLanguage } from "https://esm.sh/@codemirror/language@6.10.5";

    // ── State ───────────────────────────────────────
    const elStatus = document.getElementById("status");
    const elSaveBtn = document.getElementById("save-btn");
    const elSidebar = document.getElementById("sidebar");
    const elSidebarLoading = document.getElementById("sidebar-loading");
    const elEditorRoot = document.getElementById("editor-root");
    const elFilepath = document.getElementById("filepath");
    const elDirtyIndicator = document.getElementById("dirty-indicator");

    let editorView = null;
    let currentPath = null;
    let isDirty = false;

    // ── Status helpers ──────────────────────────────
    function setStatus(msg, type) {
      elStatus.textContent = msg;
      elStatus.className = "status " + (type || "");
      if (type !== "error") {
        setTimeout(() => {
          if (elStatus.textContent === msg) {
            elStatus.textContent = "";
            elStatus.className = "status";
          }
        }, 5000);
      }
    }

    function setDirty(dirty) {
      isDirty = dirty;
      elDirtyIndicator.style.display = dirty ? "inline" : "none";
      elSaveBtn.disabled = !dirty;
    }

    // ── Editor ──────────────────────────────────────
    function createEditor(content) {
      // Remove empty state if present
      const existingEmpty = elEditorRoot.querySelector(".empty-state");
      if (existingEmpty) existingEmpty.remove();

      // Destroy previous editor
      if (editorView) {
        editorView.destroy();
        editorView = null;
      }

      elEditorRoot.innerHTML = "";

      const tomlLanguage = StreamLanguage.define(toml);

      const updateListener = EditorView.updateListener.of((update) => {
        if (update.docChanged) {
          setDirty(true);
        }
      });

      const state = EditorState.create({
        doc: content || "",
        extensions: [
          lineNumbers(),
          highlightActiveLine(),
          highlightActiveLineGutter(),
          drawSelection(),
          highlightSpecialChars(),
          history(),
          foldGutter(),
          bracketMatching(),
          indentOnInput(),
          tomlLanguage,
          syntaxHighlighting(defaultHighlightStyle),
          EditorView.lineWrapping,
          keymap.of([
            ...defaultKeymap,
            ...historyKeymap,
            ...foldKeymap,
            indentWithTab,
            { key: "Ctrl-s", run: () => { saveFile(); return true; }, preventDefault: true },
            { key: "Mod-s", run: () => { saveFile(); return true; }, preventDefault: true },
          ]),
          updateListener,
          EditorView.theme({
            "&": {
              backgroundColor: "#0f0f23",
              color: "#e0e0e0",
            },
            ".cm-content": {
              caretColor: "#e94560",
            },
          }),
        ],
      });

      const view = new EditorView({
        state,
        parent: elEditorRoot,
      });

      editorView = view;
      setDirty(false);
      view.focus();
    }

    // ── API calls ───────────────────────────────────
    async function loadFileList() {
      try {
        const res = await fetch("/api/editor/list");
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load file list");
        }
        return await res.json();
      } catch (err) {
        setStatus(err.message, "error");
        return [];
      }
    }

    async function loadFile(path) {
      try {
        const res = await fetch("/api/editor/file?path=" + encodeURIComponent(path));
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Failed to load file");
        }
        const data = await res.json();
        return data.content;
      } catch (err) {
        setStatus(err.message, "error");
        return null;
      }
    }

    async function saveFile() {
      if (!currentPath || !editorView) return;
      const content = editorView.state.doc.toString();
      try {
        const res = await fetch("/api/editor/save", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ path: currentPath, content }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "Failed to save");
        }
        setDirty(false);
        setStatus("Saved successfully", "success");

        // Auto-trigger validation
        triggerValidation();
      } catch (err) {
        setStatus("Save failed: " + err.message, "error");
      }
    }

    async function triggerValidation() {
      try {
        const res = await fetch("/api/validate", { method: "POST" });
        const data = await res.json();
        if (data.valid) {
          setStatus("Validation passed — " + data.summary.persons + " persons, " + data.summary.generations + " generations", "success");
        } else {
          const msgs = (data.results || []).map((r) => r.message).join("; ");
          setStatus("Validation issues: " + msgs, "error");
        }
      } catch {
        // validation failure is acceptable — the save succeeded
      }
    }

    // ── Sidebar rendering ───────────────────────────
    function renderSidebar(files) {
      elSidebarLoading.remove();
      const existingItems = elSidebar.querySelectorAll(".file-item");
      existingItems.forEach((el) => el.remove());

      if (files.length === 0) {
        const empty = document.createElement("div");
        empty.className = "sidebar-loading";
        empty.textContent = "No generation files found";
        elSidebar.appendChild(empty);
        return;
      }

      files.forEach((f) => {
        const item = document.createElement("div");
        item.className = "file-item";
        if (f.path === currentPath) item.classList.add("active");

        // Extract generation label from dir name (e.g. gen01_第1世 → 第1世)
        const labelMatch = f.name.match(/^gen\\d{2}_(.+)$/);
        const label = labelMatch ? labelMatch[1] : f.name;

        item.innerHTML =
          '<span class="icon">' + (f.exists ? "📄" : "❌") + "</span>" +
          '<span class="name">' + escapeHtml(label) + "</span>" +
          (!f.exists ? '<span class="missing">missing</span>' : "");

        item.addEventListener("click", () => selectFile(f));
        elSidebar.appendChild(item);
      });
    }

    function escapeHtml(s) {
      return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    }

    async function selectFile(f) {
      if (isDirty && !confirm("You have unsaved changes. Discard them?")) {
        return;
      }

      currentPath = f.path;
      elFilepath.textContent = f.path;

      // Update sidebar active state
      elSidebar.querySelectorAll(".file-item").forEach((el) => el.classList.remove("active"));
      const items = elSidebar.querySelectorAll(".file-item");
      items.forEach((el) => {
        const nameEl = el.querySelector(".name");
        if (nameEl) {
          const labelMatch = f.name.match(/^gen\\d{2}_(.+)$/);
          const label = labelMatch ? labelMatch[1] : f.name;
          if (nameEl.textContent === label) el.classList.add("active");
        }
      });

      const content = await loadFile(f.path);
      if (content !== null) {
        createEditor(content);
        setStatus("Loaded " + f.path, "success");
      } else {
        // File does not exist or failed to load
        elEditorRoot.innerHTML =
          '<div class="empty-state"><div class="icon">❌</div><p>Failed to load: ' +
          escapeHtml(f.path) + "</p></div>";
        if (editorView) {
          editorView.destroy();
          editorView = null;
        }
        elSaveBtn.disabled = true;
      }
    }

    // ── Save button ─────────────────────────────────
    elSaveBtn.addEventListener("click", saveFile);

    // ── Ctrl+S / Cmd+S shortcut (handled via CM keymap too) ──
    document.addEventListener("keydown", (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key === "s") {
        // Only handle if not already caught by CodeMirror
        if (!editorView || !editorView.hasFocus) {
          e.preventDefault();
          saveFile();
        }
      }
    });

    // ── Warn on unsaved changes before leaving ──────
    window.addEventListener("beforeunload", (e) => {
      if (isDirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });

    // ── Bootstrap ────────────────────────────────────
    async function init() {
      const files = await loadFileList();
      renderSidebar(files);
    }

    init();
  </script>

</body>
</html>`;
}
