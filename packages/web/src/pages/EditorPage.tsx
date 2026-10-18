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
    <Layout title={isEdit ? "编辑资料" : "编辑"} currentPage="editor" extraHead={`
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
  .date-row { display: flex; gap: var(--sa-space-2xs); margin-bottom: var(--sa-space-xs); }
  .date-row .date-year { flex: 1.6; }
  .date-row .date-md { flex: 1; }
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
            {!isEdit && (
              <div class="form-row">
                <div class="field">
                  <label class="required-label">世代 <span style="color: var(--sa-danger);">*</span></label>
                  <p class="field-hint">必填。第几世；第1世（始祖）由系统自动创建，登记关系时可自动推导</p>
                  <select id="add-gen" class="field" style="margin-bottom: var(--sa-space-sm);"></select>
                  <p id="gen-hint" class="field-hint"></p>
                </div>
                <div class="field">
                  <label class="required-label">姓名 <span style="color: var(--sa-danger);">*</span></label>
                  <p class="field-hint">必填。族人姓名</p>
                  <input type="text" id="add-name" class="field" style="margin-bottom: var(--sa-space-sm);" />
                </div>
              </div>
            )}
            <div class="form-row">
              <div class="field">
                <label class="required-label">性别 {isEdit ? "" : <span style="color: var(--sa-danger);">*</span>}</label>
                <p class="field-hint">必填。男 / 女</p>
                <select id="add-gender" class="field" style="margin-bottom: var(--sa-space-sm);">
                  <option value="">—</option>
                  <option value="男">男</option>
                  <option value="女">女</option>
                </select>
              </div>
              <div class="field">
                <label>字</label>
                <p class="field-hint">表字（古人的字），如诸葛亮字孔明；现代可不填</p>
                <input type="text" id="add-zi" class="field" style="margin-bottom: var(--sa-space-sm);" />
              </div>
            </div>
            <div class="field" id="married-wrap" style="display: none;">
              <label>出嫁信息</label>
              <p class="field-hint">女儿出嫁去向（适），性别为女时显示</p>
              <input type="text" id="add-married-to" class="field" placeholder="如 赵氏" style="margin-bottom: var(--sa-space-sm);" />
            </div>
            <p class="field-hint">出生日期（可选）：可只填年，填了"日"必须同时填"月"；不知精确年月，可改填纪年文字（如"乾隆十年"）</p>
            <div class="life-row">
              <div class="life-group">
                <div class="life-title">出生</div>
                <div class="date-row">
                  <input type="number" id="add-birth-year" class="field date-year" placeholder="年" min="1" />
                  <input type="number" id="add-birth-month" class="field date-md" placeholder="月" min="1" max="12" />
                  <input type="number" id="add-birth-day" class="field date-md" placeholder="日" min="1" max="31" />
                </div>
                <label class="field-hint" style="display:block; margin-bottom: var(--sa-space-2xs);">纪年（文字）</label>
                <input type="text" id="add-birth-text" class="field" placeholder="如 乾隆十年" />
              </div>
              <div class="life-group">
                <div class="life-title">逝世</div>
                <div class="date-row">
                  <input type="number" id="add-death-year" class="field date-year" placeholder="年" min="1" />
                  <input type="number" id="add-death-month" class="field date-md" placeholder="月" min="1" max="12" />
                  <input type="number" id="add-death-day" class="field date-md" placeholder="日" min="1" max="31" />
                </div>
                <label class="field-hint" style="display:block; margin-bottom: var(--sa-space-2xs);">纪年（文字）</label>
                <input type="text" id="add-death-text" class="field" placeholder="如 道光三年" />
              </div>
            </div>
            <p class="field-hint">排行 = 出生顺序数字（1=老大、2=老二…）；填了数字，排行文字自动带出，可手动修改</p>
            <div class="form-row">
              <div class="field">
                <label>排行</label>
                <input type="number" id="add-birth-order" class="field" min="1" />
              </div>
              <div class="field">
                <label>排行文字</label>
                <input type="text" id="add-birth-order-text" class="field" />
              </div>
            </div>
            <div class="field">
              <label>生平</label>
              <p class="field-hint">人物故事 / 简介，显示在详情页</p>
              <textarea id="add-story" class="field" rows={3} placeholder="人物故事…" style="margin-bottom: var(--sa-space-sm);"></textarea>
            </div>
            <div class="field">
              <label>照片</label>
              <p class="field-hint">可一次多选上传，点缩略图右上角 × 移除</p>
              <input type="file" id="photo-input" multiple accept="image/*" style="margin-bottom: var(--sa-space-xs);" />
              <div class="photo-grid" id="photo-preview"></div>
            </div>
          </div>
        </div>

        {!isEdit && (
          <div class="card" style="margin-top: var(--sa-space-md);">
            <h3>登记关系</h3>
            <p style="color: var(--sa-text-muted); font-size: var(--sa-text-sm); margin-bottom: var(--sa-space-md);">可选：同时将此人与已有族人关联</p>
            <div class="form-section">
              <div class="form-row">
                <div class="field">
                  <label>关系类型</label>
                  <p class="field-hint">可选。父母（需指定方向）/ 兄弟 / 夫妻</p>
                  <select id="rel-type" class="field" style="margin-bottom: var(--sa-space-sm);">
                    <option value="">—</option>
                    <option value="parent_child">父母</option>
                    <option value="sibling">兄弟</option>
                    <option value="spouse">夫妻</option>
                  </select>
                </div>
                <div class="field">
                  <label>备注</label>
                  <p class="field-hint">如：继子、养女、入赘…</p>
                  <input type="text" id="rel-notes" class="field" style="margin-bottom: var(--sa-space-sm);" />
                </div>
              </div>
              <div id="direction-wrap" style="display: none;">
                <div class="direction-row">
                  <label><input type="radio" name="rel-direction" value="parent" /> 新人是父/母</label>
                  <label><input type="radio" name="rel-direction" value="child" id="rel-direction-child" checked /> 新人是子/女</label>
                </div>
                <p class="field-hint" style="margin-bottom: var(--sa-space-sm);">"新人是父/母" = 新人是对方的长辈；"新人是子/女" = 新人是对方的晚辈</p>
              </div>
              <div class="field">
                <label>对方</label>
                <p class="field-hint">从列表中选择（可输入筛选），选项格式：第N世 · 姓名 (ID)</p>
                <input type="text" id="rel-counterpart" class="field" list="persons-list" style="margin-bottom: var(--sa-space-sm);" />
                <p id="rel-counterpart-display" class="field-hint" style="color: var(--sa-primary);"></p>
                <datalist id="persons-list"></datalist>
              </div>
            </div>
          </div>
        )}

        <div id="form-error" class="error-banner" style="display: none; margin-top: var(--sa-space-sm);"></div>
        <div style="display: flex; gap: var(--sa-space-sm); margin-top: var(--sa-space-sm);">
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
