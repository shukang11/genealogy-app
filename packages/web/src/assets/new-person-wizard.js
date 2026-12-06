/**
 * 三步新增族人向导（无框架）。
 *
 * 第 1/2 步只在内存里维护 state；第 3 步 POST /api/persons/draft dryRun:true
 * 预览；点确定再 POST dryRun:false。任何失败都不写 family.toml。
 */
(function () {
  'use strict';

  var root = document.getElementById('new-person-wizard');
  if (!root) return;

  var gens = [];
  try {
    gens = JSON.parse(root.getAttribute('data-generations') || '[]');
  } catch (_err) {
    gens = [];
  }
  var defaultGeneration = parseInt(root.getAttribute('data-default-generation') || '', 10);
  if (!Number.isInteger(defaultGeneration)) {
    defaultGeneration = gens.length ? Number(gens[gens.length - 1].number) : 1;
  }

  var state = {
    step: 1,
    person: {
      generation: defaultGeneration,
      name: '',
      sex: '',
      zi: '',
      born: '',
      died: '',
      rank: '',
      note: '',
      photo: '',
      photoFile: null,
    },
    relations: [],
    dryRunSummary: null,
  };
  var relSeq = 0;
  var formStartedAt = Date.now();

  function $(id) {
    return document.getElementById(id);
  }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function track(action, options) {
    try {
      if (window.GenTelemetry) window.GenTelemetry.track(action, options);
    } catch (_err) {
      // 遥测失败不影响向导
    }
  }
  function genderText(g) {
    return g === 'female' || g === 'f' ? '女' : g === 'male' || g === 'm' ? '男' : '';
  }
  function kindLabel(kind) {
    return kind === 'parent' ? '父亲/母亲' : kind === 'spouse' ? '配偶' : '子女';
  }
  function rankText(order, sex) {
    if (!order || order < 1) return '';
    var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
    var prefix = order === 1 ? '长' : order === 2 ? '次' : CN[order] || String(order);
    return prefix + (sex === 'm' ? '子' : sex === 'f' ? '女' : '');
  }
  function generationFor(kind) {
    var gen = Number(state.person.generation);
    if (kind === 'parent') return gen - 1;
    if (kind === 'child') return gen + 1;
    return gen;
  }

  function showStep(n) {
    state.step = n;
    Array.prototype.forEach.call(document.querySelectorAll('.wizard-step'), function (el) {
      el.classList.toggle('active', el.id === 'wiz-step-' + n);
    });
    Array.prototype.forEach.call(document.querySelectorAll('.wizard-steps li'), function (li) {
      li.classList.toggle('active', Number(li.getAttribute('data-step')) === n);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function updateOrderHint() {
    var order = parseInt($('wiz-order').value, 10);
    var text = rankText(order, $('wiz-sex').value);
    $('wiz-order-hint').textContent = text ? '排行文字：' + text : '';
  }

  function syncPerson() {
    var gen = parseInt($('wiz-gen').value, 10);
    var order = parseInt($('wiz-order').value, 10);
    state.person.generation = Number.isInteger(gen) ? gen : defaultGeneration;
    state.person.name = $('wiz-name').value.trim();
    state.person.sex = $('wiz-sex').value;
    state.person.zi = $('wiz-zi').value.trim();
    state.person.born = $('wiz-born').value.trim();
    state.person.died = $('wiz-died').value.trim();
    state.person.note = $('wiz-note').value.trim();
    state.person.rank = rankText(order, state.person.sex);
  }

  function validateStep1() {
    syncPerson();
    var error = '';
    if (!Number.isInteger(state.person.generation) || state.person.generation < 1) {
      error = '请选择世代。';
    } else if (!state.person.name) {
      error = '请填写姓名。';
    } else if (!state.person.sex) {
      error = '请选择性别。';
    }
    $('wiz-step1-error').textContent = error;
    return !error;
  }

  function updateAddButtons() {
    var gen = Number(state.person.generation);
    $('wiz-add-parent').disabled = gen <= 1;
    $('wiz-add-parent').title = gen <= 1 ? '第 1 世没有上一世' : '';
  }

  function addRelation(kind) {
    var rel = {
      uid: 'r' + ++relSeq,
      kind: kind,
      mode: kind === 'parent' ? 'existing' : 'new',
      name: '',
      sex: '',
      order: '',
      marriedTo: '',
      targetId: '',
      targetName: '',
      note: '',
    };
    state.relations.push(rel);
    track('relation_flow_start', {
      route: location.pathname,
      payload: { relationType: kind },
    });
    renderRelations();
    var rows = document.querySelectorAll('.wizard-relation');
    var last = rows[rows.length - 1];
    if (last) last.scrollIntoView({ behavior: 'smooth', block: 'center' });
  }

  function relationRowHtml(rel) {
    var modeRow = '';
    if (rel.kind === 'parent') {
      modeRow =
        '<div class="relative-mode-row"><label><input type="radio" checked disabled /> 选择已有族人</label>' +
        '<span class="field-hint">父母只能选择已有族人</span></div>';
    } else {
      modeRow =
        '<div class="relative-mode-row">' +
        '<label><input type="radio" name="mode-' +
        rel.uid +
        '" value="new" ' +
        (rel.mode === 'new' ? 'checked' : '') +
        ' /> 新建族人</label>' +
        '<label><input type="radio" name="mode-' +
        rel.uid +
        '" value="existing" ' +
        (rel.mode === 'existing' ? 'checked' : '') +
        ' /> 选择已有</label></div>';
    }

    var showNew = rel.mode === 'new' && rel.kind !== 'parent';
    var showMarried = rel.kind === 'child' && rel.sex === 'f';
    var newFields =
      '<div class="wiz-rel-new" style="' +
      (showNew ? '' : 'display:none;') +
      '">' +
      '<div class="form-row">' +
      '<div class="field"><label class="required-label">姓名 <span class="required">*</span></label>' +
      '<input type="text" class="field wiz-rel-name" value="' +
      esc(rel.name) +
      '" /></div>' +
      '<div class="field"><label class="required-label">性别 <span class="required">*</span></label>' +
      '<select class="field wiz-rel-sex"><option value="">—</option>' +
      '<option value="m" ' +
      (rel.sex === 'm' ? 'selected' : '') +
      '>男</option><option value="f" ' +
      (rel.sex === 'f' ? 'selected' : '') +
      '>女</option></select></div></div>' +
      '<div class="form-row">' +
      '<div class="field"><label>排行 <span class="optional">（可选）</span></label>' +
      '<input type="number" min="1" class="field wiz-rel-order" value="' +
      esc(rel.order) +
      '" /><p class="field-hint wiz-rel-order-hint">' +
      (rel.order ? '排行文字：' + esc(rankText(parseInt(rel.order, 10), rel.sex)) : '') +
      '</p></div>' +
      '<div class="field wiz-rel-married" style="' +
      (showMarried ? '' : 'display:none;') +
      '"><label>出嫁 <span class="optional">（可选）</span></label>' +
      '<input type="text" class="field wiz-rel-married-to" value="' +
      esc(rel.marriedTo) +
      '" placeholder="如 王门王守义" /></div>' +
      '</div></div>';

    var existingFields =
      '<div class="wiz-rel-existing" style="' +
      (rel.mode === 'existing' || rel.kind === 'parent' ? '' : 'display:none;') +
      '">' +
      '<div class="field"><label class="required-label">' +
      (rel.kind === 'parent' ? '父母' : '对方') +
      ' <span class="required">*</span></label>' +
      '<input type="text" class="field wiz-rel-search" placeholder="姓名 / ID / 字 / 父名" value="" /></div>' +
      '<div class="relative-search-results wiz-rel-results"></div>' +
      '<p class="field-hint wiz-rel-selected">' +
      (rel.targetId ? '已选：' + esc(rel.targetName) + '（' + esc(rel.targetId) + '）' : '') +
      '</p></div>';

    return (
      '<div class="wizard-relation" data-uid="' +
      rel.uid +
      '">' +
      '<div class="wizard-relation-head"><strong>' +
      kindLabel(rel.kind) +
      '</strong><button type="button" class="btn btn-sm btn-ghost wiz-rel-remove">移除</button></div>' +
      modeRow +
      newFields +
      existingFields +
      '<p class="field-error wiz-rel-error"></p>' +
      '</div>'
    );
  }

  function renderRelations() {
    var container = $('wiz-relations');
    if (state.relations.length === 0) {
      container.innerHTML =
        '<div class="wizard-empty">还没有关系。可跳过，也可用上方按钮添加。</div>';
    } else {
      container.innerHTML = state.relations.map(relationRowHtml).join('');
    }
    Array.prototype.forEach.call(container.querySelectorAll('.wizard-relation'), bindRelationRow);
    updateAddButtons();
  }

  function bindRelationRow(rowEl) {
    var uid = rowEl.getAttribute('data-uid');
    var rel = state.relations.find(function (r) { return r.uid === uid; });
    if (!rel) return;

    rowEl.querySelector('.wiz-rel-remove').addEventListener('click', function () {
      state.relations = state.relations.filter(function (r) { return r.uid !== uid; });
      renderRelations();
    });

    Array.prototype.forEach.call(
      rowEl.querySelectorAll('input[name="mode-' + uid + '"]'),
      function (radio) {
        radio.addEventListener('change', function () {
          if (!this.checked) return;
          rel.mode = this.value;
          rowEl.querySelector('.wiz-rel-new').style.display =
            rel.mode === 'new' ? '' : 'none';
          rowEl.querySelector('.wiz-rel-existing').style.display =
            rel.mode === 'existing' ? '' : 'none';
        });
      },
    );

    var nameEl = rowEl.querySelector('.wiz-rel-name');
    if (nameEl) {
      nameEl.addEventListener('input', function () {
        rel.name = this.value;
      });
    }
    var sexEl = rowEl.querySelector('.wiz-rel-sex');
    if (sexEl) {
      sexEl.addEventListener('change', function () {
        rel.sex = this.value;
        var order = parseInt(rowEl.querySelector('.wiz-rel-order').value, 10);
        var hint = rowEl.querySelector('.wiz-rel-order-hint');
        if (hint) hint.textContent = order ? '排行文字：' + rankText(order, rel.sex) : '';
        var married = rowEl.querySelector('.wiz-rel-married');
        if (married) married.style.display = rel.kind === 'child' && rel.sex === 'f' ? '' : 'none';
      });
    }
    var orderEl = rowEl.querySelector('.wiz-rel-order');
    if (orderEl) {
      orderEl.addEventListener('input', function () {
        rel.order = this.value;
        var hint = rowEl.querySelector('.wiz-rel-order-hint');
        if (hint) {
          hint.textContent = this.value
            ? '排行文字：' + rankText(parseInt(this.value, 10), rel.sex)
            : '';
        }
      });
    }
    var marriedEl = rowEl.querySelector('.wiz-rel-married-to');
    if (marriedEl) {
      marriedEl.addEventListener('input', function () {
        rel.marriedTo = this.value;
      });
    }
    var searchEl = rowEl.querySelector('.wiz-rel-search');
    if (searchEl) {
      var timer = null;
      searchEl.addEventListener('input', function () {
        var value = this.value;
        clearTimeout(timer);
        timer = setTimeout(function () {
          runSearch(rel, rowEl, value.trim());
        }, 250);
      });
    }
  }

  function runSearch(rel, rowEl, q) {
    var resultsEl = rowEl.querySelector('.wiz-rel-results');
    var selectedEl = rowEl.querySelector('.wiz-rel-selected');
    if (!q) {
      resultsEl.innerHTML = '';
      return;
    }
    var gen = generationFor(rel.kind);
    if (gen < 1) {
      resultsEl.innerHTML = '<div class="relative-search-result">第 1 世没有上一世</div>';
      return;
    }
    var exclude = state.relations
      .filter(function (r) { return r.targetId; })
      .map(function (r) { return r.targetId; })
      .join(',');
    var params = new URLSearchParams({ q: q, generation: String(gen) });
    if (exclude) params.set('exclude', exclude);
    fetch('/api/search?' + params.toString())
      .then(function (res) { return res.json(); })
      .then(function (list) {
        track('search', {
          route: location.pathname,
          payload: { resultCount: Array.isArray(list) ? list.length : 0 },
        });
        if (!Array.isArray(list) || list.length === 0) {
          resultsEl.innerHTML = '<div class="relative-search-result">没有匹配的族人</div>';
          return;
        }
        resultsEl.innerHTML = list
          .map(function (p) {
            var parents = (p.parents || []).map(function (x) { return x.name; }).join('、');
            var spouses = (p.spouses || []).map(function (x) { return x.name; }).join('、');
            var bits = ['第' + p.generation + '世'];
            if (parents) bits.push('父母：' + parents);
            if (spouses) bits.push('配偶：' + spouses);
            return (
              '<button type="button" class="relative-search-result" data-id="' +
              esc(p.id) +
              '" data-name="' +
              esc(p.name) +
              '" data-gender="' +
              esc(p.gender || '') +
              '"><strong>' +
              esc(p.name) +
              '</strong> <span class="rr-meta">' +
              esc(bits.join(' · ')) +
              '</span></button>'
            );
          })
          .join('');
        Array.prototype.forEach.call(
          resultsEl.querySelectorAll('button.relative-search-result'),
          function (btn) {
            btn.addEventListener('click', function () {
              rel.targetId = btn.getAttribute('data-id');
              rel.targetName = btn.getAttribute('data-name');
              rel.targetSex = btn.getAttribute('data-gender') || '';
              selectedEl.textContent = '已选：' + rel.targetName + '（' + rel.targetId + '）';
              resultsEl.innerHTML = '';
            });
          },
        );
      })
      .catch(function () {
        resultsEl.innerHTML = '<div class="relative-search-result">搜索失败</div>';
      });
  }

  function validateStep2() {
    var ok = true;
    Array.prototype.forEach.call(document.querySelectorAll('.wizard-relation'), function (rowEl) {
      var uid = rowEl.getAttribute('data-uid');
      var rel = state.relations.find(function (r) { return r.uid === uid; });
      var errorEl = rowEl.querySelector('.wiz-rel-error');
      errorEl.textContent = '';
      if (!rel) return;
      if (rel.kind === 'parent') {
        if (!rel.targetId) {
          errorEl.textContent = '请选择父亲/母亲。';
          ok = false;
        }
      } else if (rel.mode === 'new') {
        if (!rel.name.trim()) {
          errorEl.textContent = '请填写姓名。';
          ok = false;
        } else if (!rel.sex) {
          errorEl.textContent = '请选择性别。';
          ok = false;
        }
      } else if (!rel.targetId) {
        errorEl.textContent = '请选择一位已有族人。';
        ok = false;
      }
    });
    $('wiz-step2-error').textContent = ok ? '' : '请先补全标红的关系行。';
    return ok;
  }

  function buildPerson() {
    return {
      generation: Number(state.person.generation),
      name: state.person.name,
      sex: state.person.sex,
      rank: state.person.rank || undefined,
      zi: state.person.zi || undefined,
      born: state.person.born || undefined,
      died: state.person.died || undefined,
      note: state.person.note || undefined,
      photo: state.person.photo || undefined,
    };
  }

  function buildRelations() {
    return state.relations.map(function (rel) {
      if (rel.kind === 'parent') {
        return { kind: 'parent', target: { mode: 'existing', id: rel.targetId } };
      }
      if (rel.mode === 'existing') {
        return { kind: rel.kind, target: { mode: 'existing', id: rel.targetId } };
      }
      var person = {
        name: rel.name.trim(),
        sex: rel.sex,
        rank: rankText(parseInt(rel.order, 10), rel.sex) || undefined,
      };
      var out = { kind: rel.kind, target: { mode: 'new', person: person } };
      if (rel.kind === 'child' && rel.sex === 'f' && rel.marriedTo.trim()) {
        out.marriedTo = rel.marriedTo.trim();
      }
      return out;
    });
  }

  function renderSummary(data) {
    var person = data.person || {};
    var html =
      '<h3>新增人物</h3><p><strong>' +
      esc(person.name || state.person.name) +
      '</strong>（第' +
      esc(person.generation || state.person.generation) +
      '世，' +
      genderText(person.gender || state.person.sex) +
      '）</p><h3>关系</h3>';
    if (!data.addedRelations || data.addedRelations.length === 0) {
      html += '<p class="wizard-note">没有登记关系。</p>';
    } else {
      html += '<ul>';
      data.addedRelations.forEach(function (rel, index) {
        var mode = rel.targetMode === 'new' ? '新建' : '已有';
        if (rel.kind === 'parent') {
          var parentDraft = state.relations[index];
          var parentLabel =
            parentDraft && parentDraft.targetSex === 'female'
              ? '母亲'
              : parentDraft && parentDraft.targetSex === 'male'
                ? '父亲'
                : '父母';
          html += '<li>+ ' + parentLabel + ' ' + esc(rel.targetName) + '（已有）</li>';
        } else if (rel.kind === 'spouse') {
          html += '<li>+ 配偶 ' + esc(rel.targetName) + '（' + mode + '）</li>';
        } else {
          var draft = state.relations[index];
          var rank = draft ? rankText(parseInt(draft.order, 10), draft.sex) : '';
          html +=
            '<li>+ 子女 ' +
            esc(rel.targetName) +
            '（' +
            mode +
            '，第' +
            esc(rel.generation) +
            '世' +
            (rank ? '，' + esc(rank) : '') +
            '）</li>';
        }
      });
      html += '</ul>';
    }
    $('wiz-summary').innerHTML = html;

    if (data.warnings && data.warnings.length > 0) {
      $('wiz-warnings').innerHTML =
        '<div class="wizard-warning"><strong>警告</strong><ul>' +
        data.warnings.map(function (w) { return '<li>' + esc(w) + '</li>'; }).join('') +
        '</ul></div>';
    } else {
      $('wiz-warnings').innerHTML = '';
    }
  }

  function runDryRun() {
    if (!validateStep2()) return;
    $('wiz-step3-error').textContent = '';
    $('wiz-summary').textContent = '正在校验…';
    $('wiz-warnings').innerHTML = '';
    showStep(3);
    $('wiz-next-2').disabled = true;
    fetch('/api/persons/draft', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        person: buildPerson(),
        relations: buildRelations(),
        dryRun: true,
      }),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (out) {
        if (!out.ok || out.data.error) {
          throw new Error(out.data.error || '校验失败');
        }
        state.dryRunSummary = out.data;
        renderSummary(out.data);
        track('validation_run', {
          route: location.pathname,
          type: 'validate',
          ok: true,
          payload: { errors: 0, warnings: (out.data.warnings || []).length },
        });
      })
      .catch(function (err) {
        track('validation_run', {
          route: location.pathname,
          type: 'validate',
          ok: false,
          payload: { errors: 1, warnings: 0 },
        });
        showStep(2);
        $('wiz-step2-error').textContent = err && err.message ? err.message : '校验失败';
      })
      .then(function () {
        $('wiz-next-2').disabled = false;
      });
  }

  function uploadPhoto() {
    if (!state.person.photoFile) return Promise.resolve(state.person.photo || undefined);
    var fd = new FormData();
    fd.append('file', state.person.photoFile);
    return fetch('/api/resources', { method: 'POST', body: fd }).then(function (res) {
      return res.json().then(function (data) {
        if (!res.ok || data.error) throw new Error(data.error || '照片上传失败');
        state.person.photo = data.path;
        return data.path;
      });
    });
  }

  function cleanupPhoto(path) {
    if (!path) return;
    var name = String(path).replace(/^resources\//, '');
    fetch('/api/resources/' + encodeURIComponent(name), { method: 'DELETE' }).catch(function () {});
  }

  function commit() {
    $('wiz-step3-error').textContent = '';
    $('wiz-commit').disabled = true;
    $('wiz-commit').textContent = '保存中…';
    track('form.submit', {
      route: location.pathname,
      durationMs: Date.now() - formStartedAt,
      payload: { generation: Number(state.person.generation) },
    });
    var uploaded = null;
    uploadPhoto()
      .then(function (path) {
        uploaded = path;
        var person = buildPerson();
        if (path) person.photo = path;
        return fetch('/api/persons/draft', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            person: person,
            relations: buildRelations(),
            dryRun: false,
          }),
        });
      })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (out) {
        if (!out.ok || out.data.error) throw new Error(out.data.error || '保存失败');
        window.location.href = '/person/' + encodeURIComponent(out.data.personId) + '?added=1';
      })
      .catch(function (err) {
        cleanupPhoto(uploaded);
        var message = err && err.message ? err.message : '保存失败';
        if (/世代|姓名|性别|Missing person/i.test(message)) {
          showStep(1);
          $('wiz-step1-error').textContent = message;
        } else {
          showStep(2);
          $('wiz-step2-error').textContent = message;
        }
        $('wiz-commit').disabled = false;
        $('wiz-commit').textContent = '确定并保存';
      });
  }

  // ── 绑定 ───────────────────────────────────────────────────────────
  $('wiz-gen').addEventListener('change', function () {
    var next = parseInt(this.value, 10);
    if (Number.isInteger(next) && next !== state.person.generation && state.relations.length > 0) {
      state.relations = [];
      renderRelations();
      $('wiz-step1-error').textContent = '世代已改变，第 2 步的关系已清空，请重新添加。';
    }
    state.person.generation = next;
    updateAddButtons();
  });
  $('wiz-sex').addEventListener('change', updateOrderHint);
  $('wiz-order').addEventListener('input', updateOrderHint);

  $('wiz-next-1').addEventListener('click', function () {
    if (!validateStep1()) return;
    updateAddButtons();
    renderRelations();
    showStep(2);
  });
  $('wiz-prev-2').addEventListener('click', function () {
    showStep(1);
  });
  $('wiz-next-2').addEventListener('click', runDryRun);
  $('wiz-prev-3').addEventListener('click', function () {
    showStep(2);
  });
  $('wiz-commit').addEventListener('click', commit);

  $('wiz-add-spouse').addEventListener('click', function () { addRelation('spouse'); });
  $('wiz-add-child').addEventListener('click', function () { addRelation('child'); });
  $('wiz-add-parent').addEventListener('click', function () { addRelation('parent'); });

  $('wiz-photo').addEventListener('change', function () {
    var file = (this.files || [])[0];
    state.person.photoFile = file || null;
    var preview = $('wiz-photo-preview');
    preview.innerHTML = '';
    if (file) {
      var img = document.createElement('img');
      img.src = URL.createObjectURL(file);
      img.alt = '';
      img.className = 'photo-thumb';
      preview.appendChild(img);
    }
  });

  updateOrderHint();
  updateAddButtons();
  renderRelations();
  track('form.open', {
    route: location.pathname,
    payload: { stepCount: 3 },
  });
})();
