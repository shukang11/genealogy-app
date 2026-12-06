/** @jsxImportSource hono/jsx */
/**
 * New Person Wizard — 三步向导（本人 → 关系 → 预览确认）。
 *
 * 第 1/2 步只在浏览器内存里维护草稿；第 3 步 dry-run 预览；点确定才写盘。
 * 页面是 SSR 壳，交互在 assets/new-person-wizard.js。
 */
import { html } from "hono/html";
import { Layout } from "../components/Layout";
import { IssueBanner } from "../components/IssueBanner";
import { getProjectPath } from "../lib/state";
import { loadProject } from "../lib/project";
import { escapeHtml } from "../lib/util";

export default function NewPersonPage() {
  const projectPath = getProjectPath();
  if (!projectPath) {
    return (
      <Layout title="新增族人" currentPage="persons">
        <div class="empty-state"><i class="fa-solid fa-user-plus"></i><p>请加载项目后查看</p></div>
      </Layout>
    );
  }

  const { project, error, issues } = loadProject();
  if (!project) {
    return (
      <Layout title="新增族人" currentPage="persons">
        <div class="error-banner" style="margin: var(--sa-space-md);">
          <i class="fa-solid fa-circle-exclamation"></i>
          项目文件无法加载新增页。
          {error ? <div style="font-size: var(--sa-text-sm); margin-top: var(--sa-space-sm);">{escapeHtml(error)}</div> : null}
        </div>
      </Layout>
    );
  }

  const existing = project.getGenerations().map((g) => ({
    number: g.number,
    name: g.generationName,
    isNew: false,
  }));
  const nextNumber = existing.length > 0 ? Math.max(...existing.map((g) => g.number)) + 1 : 1;
  if (!existing.some((g) => g.number === nextNumber)) {
    existing.push({ number: nextNumber, name: `第${nextNumber}世（新建）`, isNew: true });
  }
  const defaultGeneration = existing[existing.length - 1]?.number ?? 1;

  return (
    <Layout title="新增族人" currentPage="persons">
      <div class="detail-page">
        <IssueBanner issues={issues} />
        <div class="page-header">
          <div>
            <h1>新增族人</h1>
            <div class="meta">三步向导 · 确定前不会保存</div>
          </div>
          <a href="/persons" class="back-link"><i class="fa-solid fa-arrow-left"></i> 返回族人</a>
        </div>

        <div
          id="new-person-wizard"
          data-generations={JSON.stringify(existing)}
          data-default-generation={defaultGeneration}
        >
          <ol class="wizard-steps">
            <li class="active" data-step="1"><span>1</span> 本人信息</li>
            <li data-step="2"><span>2</span> 关系</li>
            <li data-step="3"><span>3</span> 预览确认</li>
          </ol>

          <section class="wizard-step active" id="wiz-step-1">
            <div class="card">
              <h2>第 1 步 · 本人信息</h2>
              <p class="wizard-note">这一步只写浏览器内存；关闭或刷新会丢失草稿。</p>

              <div class="form-row">
                <div class="field">
                  <label class="required-label" for="wiz-gen">世代 <span class="required">*</span></label>
                  <select id="wiz-gen" class="input">
                    {existing.map((g) => (
                      <option value={String(g.number)} selected={g.number === defaultGeneration}>
                        第{g.number}世 · {escapeHtml(g.name)}
                      </option>
                    ))}
                  </select>
                </div>
                <div class="field">
                  <label class="required-label" for="wiz-name">姓名 <span class="required">*</span></label>
                  <input type="text" id="wiz-name" class="input" />
                </div>
                <div class="field">
                  <label class="required-label" for="wiz-sex">性别 <span class="required">*</span></label>
                  <select id="wiz-sex" class="input">
                    <option value="">—</option>
                    <option value="m">男</option>
                    <option value="f">女</option>
                  </select>
                </div>
              </div>

              <div class="form-row">
                <div class="field">
                  <label for="wiz-zi">字 <span class="optional">（可选）</span></label>
                  <input type="text" id="wiz-zi" class="input" />
                </div>
                <div class="field">
                  <label for="wiz-order">排行 <span class="optional">（可选）</span></label>
                  <input type="number" id="wiz-order" class="input" min="1" />
                  <p class="field-hint" id="wiz-order-hint"></p>
                </div>
              </div>

              <div class="form-row">
                <div class="field">
                  <label for="wiz-born">生 <span class="optional">（可选）</span></label>
                  <input type="text" id="wiz-born" class="input" placeholder="如 乾隆十年" />
                </div>
                <div class="field">
                  <label for="wiz-died">卒 <span class="optional">（可选）</span></label>
                  <input type="text" id="wiz-died" class="input" placeholder="如 道光三年" />
                </div>
              </div>

              <div class="field">
                <label for="wiz-note">生平 <span class="optional">（可选）</span></label>
                <textarea id="wiz-note" class="input" rows={3} placeholder="人物故事 / 简介"></textarea>
              </div>

              <div class="field">
                <label for="wiz-photo">照片 <span class="optional">（可选）</span></label>
                <input type="file" id="wiz-photo" accept="image/*" />
                <div id="wiz-photo-preview" class="wizard-photo-preview"></div>
                <p class="field-hint">照片在点「确定并保存」时才会上传。</p>
              </div>

              <p class="modal-error" id="wiz-step1-error"></p>
              <div class="wizard-actions">
                <span></span>
                <button type="button" class="btn btn-primary" id="wiz-next-1">下一步</button>
              </div>
            </div>
          </section>

          <section class="wizard-step" id="wiz-step-2">
            <div class="card">
              <h2>第 2 步 · 关系</h2>
              <p class="wizard-note">可跳过，也可加多条。父母只能选择已有族人；新建女儿时显示出嫁。</p>
              <div class="wizard-add-row">
                <button type="button" class="btn btn-sm" id="wiz-add-spouse"><i class="fa-solid fa-plus"></i> 配偶</button>
                <button type="button" class="btn btn-sm" id="wiz-add-child"><i class="fa-solid fa-plus"></i> 子女</button>
                <button type="button" class="btn btn-sm" id="wiz-add-parent"><i class="fa-solid fa-plus"></i> 父亲/母亲</button>
              </div>
              <div id="wiz-relations" class="wizard-relations"></div>
              <p class="modal-error" id="wiz-step2-error"></p>
              <div class="wizard-actions">
                <button type="button" class="btn btn-ghost" id="wiz-prev-2">上一步</button>
                <button type="button" class="btn btn-primary" id="wiz-next-2">下一步</button>
              </div>
            </div>
          </section>

          <section class="wizard-step" id="wiz-step-3">
            <div class="card">
              <h2>第 3 步 · 预览与确认</h2>
              <p class="wizard-note">以下只是摘要；点「确定并保存」才会写 family.toml。</p>
              <div id="wiz-summary" class="wizard-summary"></div>
              <div id="wiz-errors" class="wizard-errors"></div>
              <div id="wiz-warnings" class="wizard-warnings"></div>
              <p class="modal-error" id="wiz-step3-error"></p>
              <div class="wizard-actions">
                <button type="button" class="btn btn-ghost" id="wiz-prev-3">上一步</button>
                <button type="button" class="btn btn-primary" id="wiz-commit">确定并保存</button>
              </div>
            </div>
          </section>
        </div>
      </div>

      {html`
<script src="/assets/new-person-wizard.js"></script>
      `}
    </Layout>
  );
}

