/**
 * 人物页就地加亲属（无框架，沿用维护台现有样式与遥测）。
 *
 * - 新建 / 选择已有；一次 POST /api/persons/:id/relatives 原子落盘；
 * - 子女/配偶支持「保存并继续」：成功后不刷新，清空姓名、排行 +1、保留 anchor；
 * - 关闭弹窗时若有新增，location.reload() 同步关系卡片；
 * - 关系删除复用 DELETE /api/editor/relation。
 */
(function () {
  'use strict';

  var stateEl = document.getElementById('relative-state');
  if (!stateEl) return;

  var anchorId = stateEl.getAttribute('data-anchor-id') || '';
  var anchorName = stateEl.getAttribute('data-anchor-name') || '';
  var anchorGen = parseInt(stateEl.getAttribute('data-anchor-gen') || '', 10);
  var anchorSexRaw = stateEl.getAttribute('data-anchor-sex') || '';
  var anchorSex =
    anchorSexRaw === 'male' || anchorSexRaw === 'm' || anchorSexRaw === '男'
      ? 'm'
      : anchorSexRaw === 'female' || anchorSexRaw === 'f' || anchorSexRaw === '女'
        ? 'f'
        : '';
  var modal = document.getElementById('relative-modal');
  var titleEl = document.getElementById('relative-modal-title');
  var descEl = document.getElementById('relative-modal-desc');
  var newFields = document.getElementById('relative-new-fields');
  var existingFields = document.getElementById('relative-existing-fields');
  var nameEl = document.getElementById('relative-name');
  var sexEl = document.getElementById('relative-sex');
  var genEl = document.getElementById('relative-generation');
  var orderEl = document.getElementById('relative-order');
  var orderHint = document.getElementById('relative-order-hint');
  var noteEl = document.getElementById('relative-note');
  var marriedWrap = document.getElementById('relative-married-wrap');
  var marriedToEl = document.getElementById('relative-married-to');
  var searchEl = document.getElementById('relative-search');
  var resultsEl = document.getElementById('relative-search-results');
  var selectedEl = document.getElementById('relative-selected');
  var errorEl = document.getElementById('relative-error');
  var recentEl = document.getElementById('relative-recent');
  var saveBtn = document.getElementById('relative-save');
  var continueBtn = document.getElementById('relative-save-continue');

  var kind = null;
  var mode = 'new';
  var selectedExisting = null;
  var sexTouched = false;
  var savedCount = 0;
  var formStartedAt = 0;
  var searchTimer = null;
  var recent = [];

  var CN = ['', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];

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
      // 遥测失败不影响表单
    }
  }

  function generationFor(k) {
    if (!Number.isFinite(anchorGen)) return null;
    if (k === 'parent') return anchorGen - 1;
    if (k === 'child') return anchorGen + 1;
    return anchorGen;
  }

  function oppositeSex(sex) {
    return sex === 'm' ? 'f' : sex === 'f' ? 'm' : '';
  }

  function titleFor(k) {
    if (k === 'parent') return '添加父亲 / 母亲';
    if (k === 'spouse') return '添加配偶';
    return '添加子女';
  }

  function descFor(k) {
    if (k === 'parent') return '新人在「' + anchorName + '」的上一世；也可选择已有族人。';
    if (k === 'spouse') return '新人与「' + anchorName + '」同世；按性别自动排丈夫/妻子，可连续添加多配。';
    return '新人在「' + anchorName + '」的下一世；也可选择已有族人。';
  }

  function rankText(order, sex) {
    if (!order || order < 1) return '';
    var prefix = order === 1 ? '长' : order === 2 ? '次' : CN[order] || String(order);
    return prefix + (sex === 'm' ? '子' : sex === 'f' ? '女' : '');
  }

  function updateOrderHint() {
    var order = parseInt(orderEl.value, 10);
    var text = rankText(order, sexEl.value);
    orderHint.textContent = text ? '排行文字：' + text : '';
  }

  function updateMarriedField() {
    var show = kind === 'child' && sexEl.value === 'f';
    marriedWrap.style.display = show ? '' : 'none';
    if (!show) marriedToEl.value = '';
  }

  function setMode(next) {
    mode = next;
    newFields.style.display = mode === 'new' ? '' : 'none';
    existingFields.style.display = mode === 'existing' ? '' : 'none';
    errorEl.textContent = '';
    updateSaveState();
  }

  function updateSaveState() {
    saveBtn.disabled = false;
    if (mode === 'existing' && !selectedExisting) saveBtn.disabled = true;
    if (kind === 'parent' && generationFor(kind) !== null && generationFor(kind) < 1) {
      saveBtn.disabled = true;
    }
  }

  function renderRecent() {
    if (recent.length === 0) {
      recentEl.innerHTML = '';
      return;
    }
    recentEl.innerHTML =
      '<p class="relative-recent">刚刚添加：' +
      recent
        .map(function (r) {
          return esc(r.name) + '（第' + esc(r.generation) + '世）';
        })
        .join('、') +
      '</p>';
  }

  function resetFields() {
    nameEl.value = '';
    sexEl.value = '';
    orderEl.value = '';
    noteEl.value = '';
    marriedToEl.value = '';
    searchEl.value = '';
    resultsEl.innerHTML = '';
    selectedEl.textContent = '';
    selectedExisting = null;
    errorEl.textContent = '';
    var gen = generationFor(kind);
    genEl.value = gen === null ? '—' : '第' + gen + '世';
    updateOrderHint();
    updateMarriedField();
    setMode('new');
  }

  function openRelativeModal(k) {
    if (!k) return;
    kind = k;
    savedCount = 0;
    recent = [];
    formStartedAt = Date.now();
    titleEl.textContent = titleFor(k);
    descEl.textContent = descFor(k);
    continueBtn.style.display = k === 'spouse' || k === 'child' ? '' : 'none';
    sexTouched = false;
    resetFields();
    if (k === 'spouse' && anchorSex && !sexTouched) {
      sexEl.value = oppositeSex(anchorSex);
      updateOrderHint();
      updateMarriedField();
    }
    renderRecent();
    if (k === 'parent' && generationFor(k) < 1) {
      errorEl.textContent = '第 1 世没有上一世，不能加父/母。';
    }
    modal.classList.add('show');
    track('form.open', {
      route: location.pathname,
      target: { kind: 'person', id: anchorId },
      payload: { relationType: k },
    });
    track('relation_flow_start', {
      route: location.pathname,
      target: { kind: 'person', id: anchorId },
      payload: { relationType: k },
    });
    setTimeout(function () {
      nameEl.focus();
    }, 50);
  }

  function closeRelativeModal(fromSave) {
    modal.classList.remove('show');
    if (savedCount > 0) {
      window.location.reload();
      return;
    }
    if (!fromSave) {
      track('form.cancel', {
        route: location.pathname,
        target: { kind: 'person', id: anchorId },
      });
    }
  }

  function renderResults(list) {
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
          '"><strong>' +
          esc(p.name) +
          '</strong> <span class="rr-meta">' +
          esc(bits.join(' · ')) +
          '</span></button>'
        );
      })
      .join('');
    Array.prototype.forEach.call(resultsEl.querySelectorAll('button'), function (btn) {
      btn.addEventListener('click', function () {
        selectExisting(btn.getAttribute('data-id'), btn.getAttribute('data-name'));
      });
    });
  }

  function selectExisting(id, name) {
    selectedExisting = id;
    selectedEl.textContent = '已选：' + name + '（' + id + '）';
    errorEl.textContent = '';
    updateSaveState();
  }

  function runSearch() {
    var q = searchEl.value.trim();
    if (!q) {
      resultsEl.innerHTML = '';
      selectedEl.textContent = '';
      selectedExisting = null;
      updateSaveState();
      return;
    }
    var gen = generationFor(kind);
    var params = new URLSearchParams({ q: q, exclude: anchorId });
    if (gen !== null && gen >= 1) params.set('generation', String(gen));
    if (kind === 'spouse' && anchorSex) {
      params.set('sex', oppositeSex(anchorSex));
    }
    fetch('/api/search?' + params.toString())
      .then(function (res) { return res.json(); })
      .then(function (list) {
        renderResults(list);
        track('search', {
          route: location.pathname,
          payload: { resultCount: Array.isArray(list) ? list.length : 0 },
        });
      })
      .catch(function () {
        resultsEl.innerHTML = '<div class="relative-search-result">搜索失败</div>';
      });
  }

  function setBusy(busy) {
    saveBtn.disabled = busy;
    continueBtn.disabled = busy;
    saveBtn.textContent = busy ? '保存中…' : '保存';
    continueBtn.textContent = busy ? '保存中…' : '保存并继续';
  }

  function saveRelative(continueAfter) {
    errorEl.textContent = '';
    var payload;
    var gen = generationFor(kind);
    if (mode === 'new') {
      var name = nameEl.value.trim();
      var sex = sexEl.value;
      if (!name) {
        errorEl.textContent = '请填写姓名。';
        nameEl.focus();
        return;
      }
      if (!sex) {
        errorEl.textContent = '请选择性别。';
        sexEl.focus();
        return;
      }
      var order = parseInt(orderEl.value, 10);
      payload = {
        kind: kind,
        target: {
          mode: 'new',
          person: {
            name: name,
            sex: sex,
            rank: rankText(order, sex) || undefined,
            note: noteEl.value.trim() || undefined,
            marriedTo:
              kind === 'child' && sex === 'f' ? marriedToEl.value.trim() || undefined : undefined,
          },
        },
      };
    } else {
      if (!selectedExisting) {
        errorEl.textContent = '请先选择一位已有族人。';
        return;
      }
      payload = { kind: kind, target: { mode: 'existing', id: selectedExisting } };
    }

    track('form.submit', {
      route: location.pathname,
      target: { kind: 'person', id: anchorId },
      payload: { relationType: kind, generation: gen === null ? undefined : gen },
      durationMs: Date.now() - formStartedAt,
    });

    setBusy(true);
    fetch('/api/persons/' + encodeURIComponent(anchorId) + '/relatives', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (out) {
        if (!out.ok || out.data.error) {
          throw new Error(out.data.error || '保存失败');
        }
        savedCount += 1;
        var added = out.data.person || {};
        recent.unshift({
          name: added.name || (payload.target.person && payload.target.person.name) || '',
          generation: added.generation == null ? gen : added.generation,
        });
        recent = recent.slice(0, 3);
        renderRecent();

        if (continueAfter) {
          nameEl.value = '';
          noteEl.value = '';
          marriedToEl.value = '';
          var current = parseInt(orderEl.value, 10);
          if (current >= 1) orderEl.value = String(current + 1);
          updateOrderHint();
          selectedExisting = null;
          searchEl.value = '';
          resultsEl.innerHTML = '';
          selectedEl.textContent = '';
          formStartedAt = Date.now();
          track('form.open', {
            route: location.pathname,
            target: { kind: 'person', id: anchorId },
            payload: { relationType: kind },
          });
          setBusy(false);
          updateSaveState();
          nameEl.focus();
        } else {
          closeRelativeModal(true);
        }
      })
      .catch(function (err) {
        errorEl.textContent = err && err.message ? err.message : '保存失败';
        setBusy(false);
        updateSaveState();
      });
  }

  function deleteRelative(btn) {
    var type = btn.getAttribute('data-rel-type');
    var body = null;
    if (type === 'spouse') {
      body = {
        type: 'spouse',
        person1: btn.getAttribute('data-person1'),
        person2: btn.getAttribute('data-person2'),
      };
    } else if (type === 'parent_child') {
      body = {
        type: 'parent_child',
        parent: btn.getAttribute('data-parent'),
        child: btn.getAttribute('data-child'),
      };
    }
    if (!body) return;
    if (!window.confirm('确定删除这条关系？')) return;
    fetch('/api/editor/relation', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    })
      .then(function (res) {
        return res.json().then(function (data) {
          return { ok: res.ok, data: data };
        });
      })
      .then(function (out) {
        if (!out.ok || out.data.error) throw new Error(out.data.error || '删除失败');
        window.location.reload();
      })
      .catch(function (err) {
        window.alert(err && err.message ? err.message : '删除失败');
      });
  }

  Array.prototype.forEach.call(
    document.querySelectorAll('input[name="relative-mode"]'),
    function (radio) {
      radio.addEventListener('change', function () {
        if (this.checked) setMode(this.value);
      });
    },
  );
  sexEl.addEventListener('change', function () {
    sexTouched = true;
    updateOrderHint();
    updateMarriedField();
  });
  orderEl.addEventListener('input', updateOrderHint);
  searchEl.addEventListener('input', function () {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(runSearch, 250);
  });
  modal.addEventListener('click', function (e) {
    if (e.target === modal) closeRelativeModal(false);
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && modal.classList.contains('show')) closeRelativeModal(false);
  });

  window.openRelativeModal = openRelativeModal;
  window.closeRelativeModal = closeRelativeModal;
  window.saveRelative = saveRelative;
  window.deleteRelative = deleteRelative;
})();
