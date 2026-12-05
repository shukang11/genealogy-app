/**
 * 维护台 UI 遥测（轻量、无依赖）。
 *
 * - 首次访问生成会话 id（cookie `gen_session`），每个请求用 `X-Gen-Session` 回传；
 * - 事件先在内存里攒批，800ms 或页面隐藏时 POST /api/telemetry；
 * - 只上报事件名、路由、目标 id、字段计数；不读表单里的文本。
 */
(function () {
  'use strict';

  function uuid() {
    if (window.crypto && typeof window.crypto.randomUUID === 'function') {
      return window.crypto.randomUUID();
    }
    return 'sess-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }

  function readSession() {
    var match = document.cookie.match(/(?:^|;\s*)gen_session=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
    var session = uuid();
    document.cookie = 'gen_session=' + encodeURIComponent(session) + '; Path=/; Max-Age=31536000; SameSite=Lax';
    return session;
  }

  var session = readSession();
  var buffer = [];
  var timer = null;

  function flush() {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    if (buffer.length === 0) return;
    var batch = buffer.slice(0, 100);
    buffer = buffer.slice(100);
    try {
      fetch('/api/telemetry', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Gen-Session': session,
        },
        body: JSON.stringify({ events: batch }),
        keepalive: true,
      }).catch(function () {});
    } catch (_err) {
      // 遥测失败不影响页面
    }
    if (buffer.length > 0) schedule();
  }

  function schedule() {
    if (timer) return;
    timer = setTimeout(flush, 800);
  }

  /**
   * 记录一个 UI 事件。
   * @param {string} action 事件名（可白名单内）
   * @param {{type?:string, route?:string, target?:object, payload?:object, durationMs?:number, ok?:boolean}} [options]
   */
  function track(action, options) {
    var opts = options || {};
    buffer.push({
      type: opts.type || 'ui',
      action: action,
      route: opts.route || location.pathname,
      target: opts.target,
      payload: opts.payload,
      durationMs: opts.durationMs,
      ok: opts.ok !== false,
      ts: new Date().toISOString(),
    });
    schedule();
  }

  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') flush();
  });
  window.addEventListener('pagehide', flush);

  window.GenTelemetry = {
    track: track,
    flush: flush,
    session: session,
  };

  track('page.view', { route: location.pathname });
})();
