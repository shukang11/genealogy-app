/** @jsxImportSource hono/jsx */
/**
 * Editor Page — add/edit/delete workflow for a person.
 *
 * Two modes controlled by the `editId` prop:
 *   - add mode (editId null): full form + optional relation card, generation select.
 *   - edit mode (editId set): identity locked (name/generation static), editable
 *     fields + photos, save + delete buttons. No relation card.
 *
 * All writes go through core-backed endpoints (/api/editor/*, /api/persons/:id).
 */

import { html } from "hono/html";
import { Layout } from "../components/Layout";

export default function EditorPage({ editId }: { editId?: string | null }) {
  const isEdit = Boolean(editId);
  return (
    <Layout title={isEdit ? "编辑资料" : "编辑"} currentPage="editor" activePage="persons" extraHead={`
<style>
  #editor-app { display: flex; flex-direction: column; height: 100%; max-width: 960px; margin: 0 auto; }
  .editor-pane { display: none; }
  .editor-pane.active { display: block; }
  .form-section { margin-bottom: var(--sa-space-md); }
  .form-row { display: flex; gap: var(--sa-space-sm); flex-wrap: wrap; }
  .form-row .field { flex: 1; min-width: 80px; }
  .life-row { display: flex; gap: var(--sa-space-md); flex-wrap: wrap; }
  .life-row .life-group {
    flex: 1; min-width: 280px; background: var(--sa-bg); border: 1px solid var(--sa-border-light);
    border-radius: var(--sa-radius); padding: var(--sa-space-sm) var(--sa-space-md);
  }
  .life-title { font-size: var(--sa-text-sm); font-weight: 600; color: var(--sa-text-secondary); margin-bottom: var(--sa-space-xs); }
  .direction-row { display: flex; gap: var(--sa-space-md); align-items: center; margin-bottom: var(--sa-space-sm); }
  .direction-row label { display: flex; align-items: center; gap: var(--sa-space-2xs); font-size: var(--sa-text-sm); cursor: pointer; }
  .static-field { font-size: var(--sa-text-base); padding: var(--sa-space-xs) 0; color: var(--sa-text); }
  .static-field .muted { color: var(--sa-text-muted); font-size: var(--sa-text-sm); }
  .identity-hint { color: var(--sa-text-muted); font-size: var(--sa-text-sm); margin-bottom: var(--sa-space-md); }
  label.required-label { font-weight: 600; }
</style>
    `}>
      <div class="page-header">
        <h1>{isEdit ? "编辑资料" : "编辑"}</h1>
      </div>
      <div id="editor-app">
        <div class="card">
          {isEdit ? (
            <>
              <h3 id="edit-person-name"></h3>
              <div class="static-field" id="edit-person-gen"></div>
              <div class="static-field">姓名 <span class="muted" id="edit-person-id-static"></span></div>
              <p class="identity-hint">修改姓名或世代请删除后重新添加</p>
            </>
          ) : (
            <h3>新增族人</h3>
          )}
          <div class="form-section">
            <h4 class="form-section-title">身份</h4>
            {!isEdit && (
              <div class="form-row">
                <div class="field">
                  <label class="required-label" for="add-gen">世代 <span class="required">*</span></label>
                  <p class="field-hint">必填。第几世；第1世（始祖）由系统自动创建，登记关系时可自动推导</p>
                  <select id="add-gen" class="input"></select>
                  <p id="gen-hint" class="field-hint"></p>
                </div>
                <div class="field">
                  <label class="required-label" for="add-name">姓名 <span class="required">*</span></label>
                  <p class="field-hint">必填。族人姓名</p>
                  <input type="text" id="add-name" class="input" />
                </div>
              </div>
            )}
            <div class="form-row">
              <div class="field">
                <label class="required-label" for="add-gender">性别 {isEdit ? "" : <span class="required">*</span>}</label>
                <p class="field-hint">必填。男 / 女</p>
                <select id="add-gender" class="input">
                  <option value="">—</option>
                  <option value="男">男</option>
                  <option value="女">女</option>
                </select>
              </div>
              <div class="field">
                <label for="add-zi">字</label>
                <p class="field-hint">表字（古人的字），如诸葛亮字孔明；现代可不填</p>
                <input type="text" id="add-zi" class="input" />
              </div>
            </div>
            <div class="field" id="married-wrap" style="display: none;">
              <label for="add-married-to">出嫁信息</label>
              <p class="field-hint">女儿出嫁去向（适），性别为女时显示</p>
              <input type="text" id="add-married-to" class="input" placeholder="如 赵氏" />
            </div>
          </div>

          <div class="form-section">
            <h4 class="form-section-title">生卒</h4>
            <p class="field-hint">写谱面原话即可，如「乾隆十年」「光緒甲辰」；一个自由文本，不拆年月日。</p>
            <div class="life-row">
              <div class="life-group">
                <label class="life-title" for="add-birth-text">生</label>
                <input type="text" id="add-birth-text" class="input" placeholder="如 乾隆十年" />
              </div>
              <div class="life-group">
                <label class="life-title" for="add-death-text">卒</label>
                <input type="text" id="add-death-text" class="input" placeholder="如 道光三年" />
              </div>
            </div>
            <div class="form-row">
              <div class="field">
                <label for="add-birth-order">排行</label>
                <input type="number" id="add-birth-order" class="input" min="1" />
              </div>
              <div class="field">
                <label for="add-birth-order-text">排行文字</label>
                <input type="text" id="add-birth-order-text" class="input" />
              </div>
            </div>
            <p class="field-hint">排行 = 出生顺序数字（1=老大、2=老二…）；填了数字，排行文字自动带出，可手动修改。</p>
          </div>

          <div class="form-section">
            <h4 class="form-section-title">生平与照片</h4>
            <div class="field">
              <label for="add-story">生平</label>
              <p class="field-hint">人物故事 / 简介，显示在详情页</p>
              <textarea id="add-story" class="input" rows={3} placeholder="人物故事…"></textarea>
            </div>
            <div class="field">
              <label for="photo-input">照片</label>
              <p class="field-hint">单张照片（可选），点缩略图右上角 × 移除</p>
              <input type="file" id="photo-input" accept="image/*" />
              <div class="photo-grid" id="photo-preview"></div>
            </div>
          </div>
        </div>

        <div id="form-error" class="error-banner" style="display: none; margin-top: var(--sa-space-sm);"></div>
        <div class="form-actions-sticky">
          <button id="submit-btn" class="btn btn-primary" onclick={isEdit ? "submitEdit()" : "submitForm()"}>
            {isEdit ? <><i class="fa-solid fa-floppy-disk"></i> 保存修改</> : <><i class="fa-solid fa-user-plus"></i> 添加</>}
          </button>
          {isEdit && (
            <button id="delete-btn" class="btn btn-ghost" style="color: var(--sa-danger);" onclick="confirmDeletePerson()">
              <i class="fa-solid fa-trash-can"></i> 删除…
            </button>
          )}
          {isEdit ? (
            <button id="cancel-btn" class="btn btn-ghost" onclick="cancelEdit()">
              <i class="fa-solid fa-rotate-left"></i> 取消
            </button>
          ) : (
            <button id="reset-btn" class="btn btn-ghost" onclick="resetForm()">
              <i class="fa-solid fa-rotate-left"></i> 重置
            </button>
          )}
        </div>
      </div>

      <div id="editor-state" data-edit-id={editId ?? ""} style="display: none;"></div>

      {html`
<script src="/assets/editor.js"></script>
      `}
    </Layout>
  );
}

