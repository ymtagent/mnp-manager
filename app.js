/* MNP管理 — 完全ローカル型 PWA
 * すべての案件データはこの端末の localStorage にのみ保存します。
 * 外部送信は一切ありません。
 */
(function () {
  'use strict';

  var STORAGE_KEY = 'mnp-manager:v1';
  var DEFAULT_MONTHS = 7;
  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫'];

  var state = load();
  var ui = { tab: 'compare', sort: 'updated', sheet: null, report: null };

  /* ---------------------------------------------------------------- utils */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }

  var nf = new Intl.NumberFormat('ja-JP');

  function yen(n) {
    n = Math.round(Number(n) || 0);
    return (n < 0 ? '-' : '') + '¥' + nf.format(Math.abs(n));
  }
  function signedYen(n) {
    n = Math.round(Number(n) || 0);
    if (n === 0) return '¥0';
    return (n > 0 ? '+' : '-') + '¥' + nf.format(Math.abs(n));
  }
  function moneyCls(n) { return n > 0 ? 'pos' : (n < 0 ? 'neg' : 'zero'); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function uid() {
    return 'c' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  }
  function num(v) {
    if (v == null) return null;
    var t = String(v)
      .replace(/[,\s¥￥]/g, '')
      .replace(/[−－ー]/g, '-')
      .replace(/[＋]/g, '+');
    if (t === '' || t === '-') return null;
    var n = Number(t);
    return isFinite(n) ? n : null;
  }
  function toNum(v) { var n = num(v); return n == null ? 0 : n; }
  function clamp(v, lo, hi) { return Math.min(hi, Math.max(lo, v)); }

  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 2200);
  }

  /* ---------------------------------------------------------------- model */

  function emptyRow(kind) {
    return {
      kind: kind,
      contractor: '', user: '', number: '', model: '', reservation: '', expiry: '', yahoo: '',
      fee: 0, deviceFirst: 0, firstMonth: 0,
      monthly: 0, deviceMonthly: 0,
      d1: 0, d2: 0, d3: 0,
      otherInit: 0, otherMonthly: 0,
      cb: 0, note: ''
    };
  }

  function newCase(name) {
    var lines = [];
    for (var i = 0; i < 9; i++) lines.push(emptyRow('line'));
    return {
      id: uid(), name: name, months: DEFAULT_MONTHS,
      createdAt: Date.now(), updatedAt: Date.now(),
      lines: lines, net: emptyRow('net'), denki: emptyRow('denki')
    };
  }

  function blankState() {
    return { version: 1, cases: [], currentId: null, mask: true, savedAt: null };
  }

  function load() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return blankState();
      var d = JSON.parse(raw);
      if (!d || !Array.isArray(d.cases)) return blankState();
      d.cases = d.cases.map(normalizeCase).filter(Boolean);
      d.currentId = d.cases.some(function (c) { return c.id === d.currentId; }) ? d.currentId : (d.cases[0] ? d.cases[0].id : null);
      d.mask = d.mask !== false;
      d.savedAt = toNum(d.savedAt) || null;
      d.version = 1;
      return d;
    } catch (e) {
      return blankState();
    }
  }

  function normalizeRow(r, kind) {
    var o = emptyRow(kind || (r && r.kind) || 'line');
    if (!r || typeof r !== 'object') return o;
    ['contractor', 'user', 'number', 'model', 'reservation', 'expiry', 'yahoo', 'note'].forEach(function (k) {
      if (typeof r[k] === 'string') o[k] = r[k];
    });
    ['fee', 'deviceFirst', 'firstMonth', 'monthly', 'deviceMonthly', 'd1', 'd2', 'd3', 'otherInit', 'otherMonthly', 'cb'].forEach(function (k) {
      var n = num(r[k]);
      o[k] = n == null ? 0 : n;
    });
    if (o.expiry) o.expiry = normDate(o.expiry);
    return o;
  }

  function normalizeCase(c) {
    if (!c || typeof c !== 'object') return null;
    var lines = Array.isArray(c.lines) ? c.lines.map(function (l) { return normalizeRow(l, 'line'); }) : [];
    while (lines.length < 9) lines.push(emptyRow('line'));
    return {
      id: typeof c.id === 'string' && c.id ? c.id : uid(),
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '名称未設定',
      months: clamp(toNum(c.months) || DEFAULT_MONTHS, 1, 36),
      createdAt: toNum(c.createdAt) || Date.now(),
      updatedAt: toNum(c.updatedAt) || Date.now(),
      lines: lines,
      net: normalizeRow(c.net, 'net'),
      denki: normalizeRow(c.denki, 'denki')
    };
  }

  var saveTimer = null;
  function save() {
    state.savedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      } catch (e) {
        toast('保存できませんでした（空き容量をご確認ください）');
      }
    }, 120);
  }

  function getCase(id) {
    for (var i = 0; i < state.cases.length; i++) if (state.cases[i].id === id) return state.cases[i];
    return null;
  }
  function currentCase() { return getCase(state.currentId); }

  /* ------------------------------------------------------------ calculation */

  function calcRow(r, months) {
    var init = (r.fee || 0) + (r.deviceFirst || 0) + (r.firstMonth || 0) + (r.otherInit || 0);
    var eff = (r.monthly || 0) + (r.deviceMonthly || 0) + (r.d1 || 0) + (r.d2 || 0) + (r.d3 || 0) + (r.otherMonthly || 0);
    var term = eff * months;
    var cost = init + term;
    var cb = r.cb || 0;
    return { init: init, eff: eff, term: term, cost: cost, cb: cb, profit: cb - cost };
  }

  function activeLineCount(c) {
    var n = c.lines.filter(function (l) {
      return l.contractor || l.number || l.reservation || l.monthly || l.fee || l.cb;
    }).length;
    return n || 9;
  }

  function calcCase(c) {
    var months = c.months || DEFAULT_MONTHS;
    var t = { init: 0, term: 0, cost: 0, cb: 0, profit: 0 };
    c.lines.concat([c.net, c.denki]).forEach(function (r) {
      var x = calcRow(r, months);
      t.init += x.init; t.term += x.term; t.cost += x.cost; t.cb += x.cb; t.profit += x.profit;
    });
    var n = activeLineCount(c);
    t.perLine = t.profit / n;
    t.lineCount = n;
    return t;
  }

  /* ---------------------------------------------------------------- dates */

  function normDate(s) {
    if (!s) return '';
    var m = String(s).match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return String(s).trim();
    return m[1] + '-' + ('0' + m[2]).slice(-2) + '-' + ('0' + m[3]).slice(-2);
  }
  function parseDate(s) {
    if (!s) return null;
    var m = String(s).match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }
  function daysLeft(s) {
    var d = parseDate(s);
    if (!d) return null;
    var t = new Date(); t.setHours(0, 0, 0, 0); d.setHours(0, 0, 0, 0);
    return Math.round((d - t) / 86400000);
  }
  function dateLabel(s) {
    var d = parseDate(s);
    if (!d) return s || '—';
    return d.getFullYear() + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + ('0' + d.getDate()).slice(-2);
  }

  /* --------------------------------------------------------------- masking */

  function maskPhone(s) {
    var digits = String(s).replace(/\D/g, '');
    if (!digits) return s;
    if (digits.length === 11) return digits.slice(0, 3) + '-****-' + digits.slice(7);
    if (digits.length > 7) return digits.slice(0, 2) + '-****-' + digits.slice(-4);
    return '****';
  }
  function maskTail(s) {
    var total = (String(s).match(/\d/g) || []).length;
    var seen = 0;
    return String(s).replace(/\d/g, function (ch) {
      seen++;
      return seen <= total - 4 ? '*' : ch;
    });
  }
  function showNumber(v) {
    if (!v) return '—';
    return state.mask ? maskPhone(v) : v;
  }
  function showReservation(v) {
    if (!v) return '—';
    return state.mask ? maskTail(v) : v;
  }

  /* ------------------------------------------------------------- rendering */

  function render() {
    var active = document.activeElement;
    var mainEl = $('#main');
    if (active && active !== document.body && mainEl && mainEl.contains(active) && typeof active.blur === 'function') {
      try { active.blur(); } catch (e) { }
    }
    if (state.currentId && !getCase(state.currentId)) state.currentId = null;
    if (!state.currentId && state.cases.length) state.currentId = state.cases[0].id;

    $('#app-sub').textContent = state.cases.length
      ? state.cases.length + '案件・' + (state.mask ? '番号マスク中' : '番号表示中')
      : '9回線の案件を端末内で管理';

    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === ui.tab); });

    var main = $('#main');
    if (ui.tab === 'compare') main.innerHTML = viewCompare();
    else if (ui.tab === 'calc') main.innerHTML = viewCalc();
    else if (ui.tab === 'ledger') main.innerHTML = viewLedger();
    else main.innerHTML = viewData();
  }

  function emptyState(emoji, title, text, buttons) {
    return '<div class="empty"><div class="emoji">' + emoji + '</div><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>' +
      (buttons || []).map(function (b) {
        return '<button class="btn ' + (b[2] || '') + '" data-action="' + b[1] + '" type="button">' + esc(b[0]) + '</button>';
      }).join(' ') + '</div>';
  }

  function sortedCases() {
    var arr = state.cases.slice();
    var s = ui.sort;
    if (s === 'profit-desc') arr.sort(function (a, b) { return calcCase(b).profit - calcCase(a).profit; });
    else if (s === 'profit-asc') arr.sort(function (a, b) { return calcCase(a).profit - calcCase(b).profit; });
    else if (s === 'name') arr.sort(function (a, b) { return a.name.localeCompare(b.name, 'ja'); });
    else arr.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
    return arr;
  }

  function viewCompare() {
    if (!state.cases.length) {
      return emptyState('📊', 'まだ案件がありません',
        'スプレッドシートのCSVを取り込むか、サンプルデータで試せます。',
        [['💾 CSVを読み込む', 'go-data', 'primary'], ['案件を追加', 'new-case', '']]);
    }
    var cases = sortedCases();
    var total = cases.reduce(function (s, c) { return s + calcCase(c).profit; }, 0);
    var opts = [['updated', '更新順'], ['profit-desc', '利益が高い順'], ['profit-asc', '利益が低い順'], ['name', '名前順']];
    return '<div class="stack">' +
      '<div class="card">' +
      '<div class="row-between"><div><div class="label" style="font-size:12px;color:var(--muted);font-weight:700">全案件の合計利益</div>' +
      '<div class="big-profit ' + moneyCls(total) + '" style="margin:4px 0 0">' + yen(total) + '</div></div>' +
      '<span class="chip">' + cases.length + '案件</span></div></div>' +
      '<div class="row-between" style="padding:0 4px">' +
      '<span class="section-title" style="margin:0">案件一覧</span>' +
      '<select id="sort-select" class="input" style="width:auto;min-height:34px;padding:4px 10px;font-size:13px;border-radius:10px" aria-label="並び替え">' +
      opts.map(function (o) { return '<option value="' + o[0] + '"' + (ui.sort === o[0] ? ' selected' : '') + '>' + o[1] + '</option>'; }).join('') +
      '</select></div>' +
      cases.map(function (c) { return caseCardHtml(c); }).join('') +
      '<button class="btn primary block" data-action="new-case" type="button">＋ 新しい案件を追加</button>' +
      '</div>';
  }

  function caseCardHtml(c) {
    var t = calcCase(c);
    var active = c.id === state.currentId;
    return '<div class="case-card' + (active ? ' active' : '') + '" data-action="select-case" data-id="' + c.id + '">' +
      '<div class="case-head"><span class="case-name">' + esc(c.name) + (active ? ' <span class="badge">編集中</span>' : '') + '</span>' +
      '<span class="chip">' + c.months + 'ヶ月</span></div>' +
      '<div class="big-profit ' + moneyCls(t.profit) + '">' + signedYen(t.profit) + '<small>トータル利益</small></div>' +
      '<div class="metrics">' +
      '<div class="metric"><span>総CB</span><b>' + yen(t.cb) + '</b></div>' +
      '<div class="metric"><span>総コスト</span><b>' + yen(t.cost) + '</b></div>' +
      '<div class="metric"><span>1回線あたり利益</span><b class="' + moneyCls(t.perLine) + '">' + signedYen(t.perLine) + '</b></div>' +
      '<div class="metric"><span>回線数</span><b>' + t.lineCount + '台</b></div>' +
      '</div>' +
      '<div class="case-actions">' +
      '<button class="btn small" data-action="open-case" data-id="' + c.id + '" type="button">計算する</button>' +
      '<button class="btn small icon-btn" data-action="rename-case" data-id="' + c.id + '" type="button" aria-label="名前を変更">✏️</button>' +
      '<button class="btn small icon-btn" data-action="dup-case" data-id="' + c.id + '" type="button" aria-label="複製">⧉</button>' +
      '<button class="btn small icon-btn danger" data-action="del-case" data-id="' + c.id + '" type="button" aria-label="削除">🗑</button>' +
      '</div></div>';
  }

  function viewCalc() {
    var c = currentCase();
    if (!c) {
      return emptyState('🧮', '計算する案件がありません',
        'まず案件を追加するか、CSVを取り込んでください。',
        [['データ管理へ', 'go-data', 'primary'], ['案件を追加', 'new-case', '']]);
    }
    var t = calcCase(c);
    return '<div class="stack">' +
      '<div class="card">' +
      '<div class="field" style="margin-bottom:0"><label for="case-select">編集中の案件</label>' +
      '<select id="case-select" class="input">' + state.cases.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === c.id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
      }).join('') + '</select></div></div>' +

      '<div class="card">' +
      '<div class="row-between"><div style="font-weight:700;font-size:14px">維持月数</div>' +
      '<div class="quick-chips">' + [6, 7, 12].map(function (m) {
        return '<button type="button" data-action="set-months" data-m="' + m + '" class="' + (c.months === m ? 'on' : '') + '">' + m + 'ヶ月</button>';
      }).join('') + '</div></div>' +
      '<div class="months-row">' +
      '<button class="stepper" data-action="step-months" data-d="-1" type="button" aria-label="1ヶ月減らす">−</button>' +
      '<input id="months-input" class="input" inputmode="numeric" value="' + c.months + '" aria-label="維持月数">' +
      '<button class="stepper" data-action="step-months" data-d="1" type="button" aria-label="1ヶ月増やす">＋</button>' +
      '</div>' +
      '<button class="btn block" style="margin-top:12px" data-action="bulk-apply" type="button">9回線に一括適用</button>' +
      '</div>' +

      '<div class="summary">' +
      '<div class="label">トータル利益</div>' +
      '<div class="amount ' + moneyCls(t.profit) + '" id="sum-profit">' + signedYen(t.profit) + '</div>' +
      '<div class="summary-grid">' +
      '<div><span>初期費用</span><b id="sum-init">' + yen(t.init) + '</b></div>' +
      '<div><span id="sum-term-label">維持費（' + c.months + 'ヶ月）</span><b id="sum-term">' + yen(t.term) + '</b></div>' +
      '<div><span>コスト</span><b id="sum-cost">' + yen(t.cost) + '</b></div>' +
      '<div><span>CB</span><b id="sum-cb">' + yen(t.cb) + '</b></div>' +
      '</div></div>' +

      '<div class="row-list" id="row-list">' +
      c.lines.map(function (r, i) { return rowItemHtml(r, c, i, 'line'); }).join('') +
      rowItemHtml(c.net, c, -1, 'net') +
      rowItemHtml(c.denki, c, -1, 'denki') +
      '</div>' +
      '<p class="hint" style="text-align:center;color:var(--muted);font-size:12px">行をタップすると内訳を編集できます</p>' +
      '</div>';
  }

  function rowItemHtml(r, c, i, kind) {
    var x = calcRow(r, c.months);
    var isLine = kind === 'line';
    var label = isLine ? (CIRCLED[i] || String(i + 1)) : (kind === 'net' ? '🌐' : '⚡');
    var title;
    if (isLine) {
      var who = r.contractor || '未入力';
      title = '<span class="name">' + esc(who) + '</span>' +
        (r.user && r.user !== r.contractor ? '<small style="color:var(--muted);font-weight:500">／' + esc(r.user) + '</small>' : '');
    } else {
      title = '<span class="name">' + (kind === 'net' ? 'ネット回線' : 'でんき') + '</span>' +
        (r.user ? '<small style="color:var(--muted);font-weight:500">／' + esc(r.user) + '</small>' : '');
    }
    var yb = r.yahoo === 'あり' ? '<span class="badge">Yahoo</span>' : (r.yahoo === 'なし' ? '<span class="badge plain">Yahooなし</span>' : '');
    return '<button type="button" class="row-item' + (isLine ? '' : ' special') + '" data-action="edit-row" data-kind="' + kind + '" data-i="' + i + '">' +
      '<div class="row-title">' + label + ' ' + title + yb + '</div>' +
      '<div class="row-profit ' + moneyCls(x.profit) + '">' + signedYen(x.profit) + '</div>' +
      '<div class="row-figs"><span>初期 <b>' + yen(x.init) + '</b></span><span>月額 <b>' + yen(x.eff) + '</b></span><span>コスト <b>' + yen(x.cost) + '</b></span><span>CB <b>' + yen(x.cb) + '</b></span></div>' +
      '</button>';
  }

  function viewLedger() {
    var c = currentCase();
    if (!c) {
      return emptyState('📱', '台帳に表示する案件がありません',
        '案件を追加するか、CSVを取り込んでください。',
        [['データ管理へ', 'go-data', 'primary'], ['案件を追加', 'new-case', '']]);
    }
    var soon = [], expired = [];
    c.lines.forEach(function (l, i) {
      var d = daysLeft(l.expiry);
      if (d == null) return;
      if (d < 0) expired.push(CIRCLED[i] + ' ' + (l.contractor || '未入力'));
      else if (d <= 15) soon.push(CIRCLED[i] + ' ' + (l.contractor || '未入力') + '（あと' + d + '日）');
    });
    var alerts = '';
    function brief(list) {
      return list.slice(0, 3).join(' / ') + (list.length > 3 ? ' ほか' + (list.length - 3) + '回線' : '');
    }
    if (expired.length) alerts += '<div class="alert danger">⚠️ MNP予約番号の期限切れ: ' + esc(brief(expired)) + '</div>';
    if (soon.length) alerts += '<div class="alert">⏳ 有効期限が近い: ' + esc(brief(soon)) + '</div>';

    return '<div class="stack">' +
      '<div class="card"><div class="row-between">' +
      '<div><div style="font-weight:700;font-size:14px">🔒 番号をマスク表示</div>' +
      '<div class="hint" style="margin-top:2px">電話番号・予約番号を伏せて表示します</div></div>' +
      '<label class="switch"><input type="checkbox" id="mask-toggle"' + (state.mask ? ' checked' : '') + '><span class="track"></span></label>' +
      '</div></div>' +
      (alerts ? alerts : '') +
      '<div style="display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 4px;flex-wrap:wrap">' +
      '<span style="font-weight:700;font-size:15px">' + esc(c.name) + '</span>' +
      '<button class="btn small" data-action="copy-all" type="button">予約番号をまとめてコピー</button></div>' +
      c.lines.map(function (l, i) {
        var d = daysLeft(l.expiry);
        var badge = '';
        if (d != null) {
          if (d < 0) badge = '<span class="badge danger">期限切れ</span>';
          else if (d <= 7) badge = '<span class="badge danger">あと' + d + '日</span>';
          else if (d <= 15) badge = '<span class="badge warn">あと' + d + '日</span>';
        }
        return '<div class="ledger-item">' +
          '<div class="ledger-head"><div class="ledger-name">' + (CIRCLED[i] || i + 1) + ' <span>' + esc(l.contractor || '未入力') + '</span></div>' +
          (l.yahoo === 'あり' ? '<span class="badge">Yahoo</span>' : (l.yahoo === 'なし' ? '<span class="badge plain">Yahooなし</span>' : '')) + '</div>' +
          (l.user && l.user !== l.contractor ? '<div class="kv"><span class="k">使用者</span><span class="v">' + esc(l.user) + '</span></div>' : '') +
          '<div class="kv"><span class="k">電話番号</span><span class="v">' + esc(showNumber(l.number)) + '</span></div>' +
          '<div class="kv"><span class="k">予約番号</span><span class="v">' + esc(showReservation(l.reservation)) + '</span>' +
          (l.reservation ? '<button class="copy" data-action="copy-res" data-i="' + i + '" type="button">コピー</button>' : '') + '</div>' +
          '<div class="kv"><span class="k">機種</span><span class="v">' + esc(l.model || '—') + '</span></div>' +
          '<div class="kv"><span class="k">有効期限</span><span class="v">' + esc(dateLabel(l.expiry)) + '</span>' +
          '<span style="margin-left:auto">' + badge + '</span></div>' +
          '<div class="ledger-foot"><span>' + (l.reservation ? '予約番号あり' : '予約番号なし') + '</span>' +
          '<button class="btn small" data-action="edit-line" data-i="' + i + '" type="button">編集</button></div>' +
          '</div>';
      }).join('') +
      '</div>';
  }

  function viewData() {
    var totalLines = state.cases.reduce(function (s, c) { return s + c.lines.length; }, 0);
    var bytes = 0;
    try { bytes = new Blob([JSON.stringify(state)]).size; } catch (e) { bytes = 0; }
    var saved = state.savedAt ? new Date(state.savedAt).toLocaleString('ja-JP') : '—';
    return '<div class="stack">' +
      '<div id="report-slot">' + reportHtml() + '</div>' +
      '<div class="card"><h2>データの読み書き</h2><div class="data-list">' +
      dataItem('📥', 'CSV読み込み', 'スプレッドシートから書き出したCSVを取り込みます', 'CSVを選ぶ', 'import-csv') +
      dataItem('📤', 'JSONバックアップ', '全案件を1つのJSONファイルに書き出します', '書き出す', 'export-json') +
      dataItem('📂', 'JSON復元', 'バックアップから案件を復元します', '読み込む', 'import-json') +
      dataItem('✨', 'サンプルデータ', '架空の3案件を入れて動作を試せます', '入れる', 'load-sample') +
      dataItem('🗑', '全データ初期化', 'この端末に保存した全案件を削除します', '初期化', 'clear-all', true) +
      '</div></div>' +

      '<div class="card"><h2>保存状況</h2><div class="stat-grid">' +
      '<div class="stat"><span>案件数</span><b>' + state.cases.length + '件</b></div>' +
      '<div class="stat"><span>回線数</span><b>' + totalLines + '回線</b></div>' +
      '<div class="stat"><span>保存サイズ</span><b>' + (bytes ? (bytes / 1024).toFixed(1) + ' KB' : '0 KB') + '</b></div>' +
      '<div class="stat"><span>最終保存</span><b style="font-size:12px">' + esc(saved) + '</b></div>' +
      '</div><p class="hint">この端末のブラウザ内にだけ自動保存されます。</p></div>' +

      '<div class="card"><h2>🔒 プライバシー</h2><p class="privacy">' +
      '案件データは<b>この端末のブラウザ内（localStorage）</b>にだけ保存され、外部のサーバーには送信されません。' +
      'アプリ本体（画面のプログラム）だけが公開されています。' +
      '端末を替えるときは「JSONバックアップ」で書き出してから、新しい端末の「JSON復元」で読み込んでください。' +
      '</p></div>' +
      '</div>';
  }

  function dataItem(icon, title, desc, go, action, danger) {
    return '<div class="data-item"><span class="ico">' + icon + '</span>' +
      '<div class="txt"><b>' + esc(title) + '</b><span>' + esc(desc) + '</span></div>' +
      '<button class="go" style="' + (danger ? 'color:var(--red)' : '') + '" data-action="' + action + '" type="button">' + esc(go) + '</button></div>';
  }

  function reportHtml() {
    if (!ui.report) return '';
    return '<div class="report ' + (ui.report.cls || '') + '">' + esc(ui.report.text) + '</div>';
  }

  /* ---------------------------------------------------------------- sheets */

  function openSheet(html) {
    var sheet = $('#sheet');
    sheet.innerHTML = '<div class="sheet-grip"></div>' + html;
    sheet.hidden = false;
    $('#overlay').hidden = false;
    document.body.style.overflow = 'hidden';
    sheet.scrollTop = 0;
    var first = sheet.querySelector('input,select,textarea');
    if (first && window.matchMedia('(pointer:fine)').matches) setTimeout(function () { first.focus(); }, 60);
  }

  function closeSheet() {
    var active = document.activeElement;
    var sheetEl = $('#sheet');
    if (active && sheetEl.contains(active) && typeof active.blur === 'function') {
      try { active.blur(); } catch (e) { }
    }
    sheetEl.hidden = true;
    sheetEl.innerHTML = '';
    $('#overlay').hidden = true;
    document.body.style.overflow = '';
    ui.sheet = null;
  }

  function fieldInput(key, label, value, opts) {
    opts = opts || {};
    var input = '<input class="input" data-field="' + key + '" inputmode="' + (opts.text ? 'text' : 'decimal') + '" value="' + esc(value == null ? '' : value) + '"' +
      (opts.placeholder ? ' placeholder="' + esc(opts.placeholder) + '"' : '') + '>';
    if (opts.sign) {
      input = '<div style="display:flex;gap:6px">' + input +
        '<button class="btn" type="button" data-action="flip-sign" data-key="' + key + '" aria-label="プラスマイナスを切り替え" style="flex:none;width:44px;padding:0;font-size:17px">±</button></div>';
    }
    return '<div class="field' + (opts.span ? ' span-2' : '') + '"><label>' + esc(label) +
      (opts.hint ? ' <span class="hint-inline">' + esc(opts.hint) + '</span>' : '') + '</label>' + input + '</div>';
  }

  function openNewCaseSheet() {
    ui.sheet = { type: 'new-case' };
    openSheet('<h2>新しい案件</h2><p class="sub">店舗名や案件名を入れてください（あとから変更できます）</p>' +
      '<div class="field"><label>案件名</label><input class="input" data-field="name" placeholder="例）◯◯モバイル_△△店" value=""></div>' +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet" type="button">キャンセル</button>' +
      '<button class="btn primary" data-action="sheet-save" type="button">追加</button></div>');
  }

  function openRenameSheet(id) {
    var c = getCase(id); if (!c) return;
    ui.sheet = { type: 'rename', id: id };
    openSheet('<h2>案件名を変更</h2><p class="sub">' + esc(c.name) + '</p>' +
      '<div class="field"><label>案件名</label><input class="input" data-field="name" value="' + esc(c.name) + '"></div>' +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet" type="button">キャンセル</button>' +
      '<button class="btn primary" data-action="sheet-save" type="button">保存</button></div>');
  }

  function openRowSheet(kind, index) {
    var c = currentCase(); if (!c) return;
    var r = kind === 'line' ? c.lines[index] : (kind === 'net' ? c.net : c.denki);
    if (!r) return;
    ui.sheet = { type: 'row', kind: kind, index: index };
    var title = kind === 'line'
      ? (CIRCLED[index] || index + 1) + ' ' + (r.contractor || '未入力')
      : (kind === 'net' ? '🌐 ネット回線' : '⚡ でんき');
    var body = '<h2>' + esc(title) + '</h2><p class="sub">金額を入れると下に再計算が出ます</p>' +
      '<div class="preview" id="sheet-preview"></div>' +
      '<div class="section-title" style="margin:0 0 8px">初期費用</div>' +
      '<div class="form-grid">' +
      fieldInput('fee', '事務手数料', fmtInputVal(r.fee)) +
      fieldInput('deviceFirst', '端末初回', fmtInputVal(r.deviceFirst)) +
      fieldInput('firstMonth', '初月', fmtInputVal(r.firstMonth)) +
      fieldInput('otherInit', 'その他初期', fmtInputVal(r.otherInit), { hint: 'シート差額など' }) +
      '</div>' +
      '<div class="section-title" style="margin:16px 0 8px">月額・値引き</div>' +
      '<div class="form-grid">' +
      fieldInput('monthly', '月額', fmtInputVal(r.monthly)) +
      fieldInput('deviceMonthly', '端末月額', fmtInputVal(r.deviceMonthly)) +
      fieldInput('d1', '値引き①', fmtInputVal(r.d1), { sign: true }) +
      fieldInput('d2', '値引き②', fmtInputVal(r.d2), { sign: true }) +
      fieldInput('d3', '値引き③', fmtInputVal(r.d3), { sign: true }) +
      fieldInput('otherMonthly', 'その他月額', fmtInputVal(r.otherMonthly), { sign: true, hint: 'シート差額など' }) +
      '</div>' +
      '<div class="section-title" style="margin:16px 0 8px">キャッシュバック</div>' +
      '<div class="form-grid">' +
      fieldInput('cb', 'CB', fmtInputVal(r.cb)) +
      fieldInput('note', 'メモ', r.note || '', { text: true, placeholder: '任意' }) +
      '</div>' +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet" type="button">キャンセル</button>' +
      '<button class="btn primary" data-action="sheet-save" type="button">保存</button></div>';
    openSheet(body);
    updateRowPreview();
  }

  function openLineSheet(index) {
    var c = currentCase(); if (!c) return;
    var l = c.lines[index]; if (!l) return;
    ui.sheet = { type: 'line', index: index };
    openSheet('<h2>' + (CIRCLED[index] || index + 1) + ' 回線の情報</h2><p class="sub">端末内にだけ保存されます</p>' +
      '<div class="form-grid">' +
      '<div class="field"><label>契約者</label><input class="input" data-field="contractor" value="' + esc(l.contractor) + '" autocomplete="off"></div>' +
      '<div class="field"><label>使用者</label><input class="input" data-field="user" value="' + esc(l.user) + '" autocomplete="off"></div>' +
      '<div class="field"><label>電話番号</label><input class="input" type="tel" data-field="number" value="' + esc(l.number) + '" autocomplete="off"></div>' +
      '<div class="field"><label>機種</label><input class="input" data-field="model" value="' + esc(l.model) + '" autocomplete="off"></div>' +
      '<div class="field"><label>MNP予約番号</label><input class="input" data-field="reservation" value="' + esc(l.reservation) + '" autocomplete="off"></div>' +
      '<div class="field"><label>有効期限</label><input class="input" type="date" data-field="expiry" value="' + esc(normDate(l.expiry)) + '"></div>' +
      '<div class="field span-2"><label>Yahoo!（Yahoo ID連携）</label><select class="input" data-field="yahoo">' +
      ['', 'あり', 'なし'].map(function (v) {
        return '<option value="' + v + '"' + (l.yahoo === v ? ' selected' : '') + '>' + (v || '未設定') + '</option>';
      }).join('') + '</select></div>' +
      '</div>' +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet" type="button">キャンセル</button>' +
      '<button class="btn primary" data-action="sheet-save" type="button">保存</button></div>');
  }

  function openBulkSheet() {
    var c = currentCase(); if (!c) return;
    ui.sheet = { type: 'bulk' };
    var first = c.lines[0] || emptyRow('line');
    openSheet('<h2>9回線に一括適用</h2><p class="sub">入力した項目だけ、9回線すべてに反映します（空欄は変更しません）</p>' +
      '<div class="form-grid">' +
      fieldInput('fee', '事務手数料', '', { placeholder: '変更しない' }) +
      fieldInput('deviceFirst', '端末初回', '', { placeholder: '変更しない' }) +
      fieldInput('firstMonth', '初月', '', { placeholder: '変更しない' }) +
      fieldInput('monthly', '月額', '', { placeholder: '変更しない' }) +
      fieldInput('deviceMonthly', '端末月額', '', { placeholder: '変更しない' }) +
      fieldInput('d1', '値引き①', '', { placeholder: '変更しない', sign: true }) +
      fieldInput('d2', '値引き②', '', { placeholder: '変更しない', sign: true }) +
      fieldInput('d3', '値引き③', '', { placeholder: '変更しない', sign: true }) +
      fieldInput('cb', 'CB', '', { placeholder: '変更しない' }) +
      '</div>' +
      '<p class="hint">ヒント: いまの①回線の値（' + yen(calcRow(first, c.months).init) + ' / 月' + yen(calcRow(first, c.months).eff) + '）を入れたいときは、下のボタンで雛形を入れられます。</p>' +
      '<button class="btn block" data-action="bulk-fill-first" type="button" style="margin-bottom:12px">①回線の値を雛形に入れる</button>' +
      '<div class="sheet-actions"><button class="btn" data-action="close-sheet" type="button">キャンセル</button>' +
      '<button class="btn primary" data-action="sheet-save" type="button">9回線に適用</button></div>');
  }

  function fmtInputVal(v) {
    if (v == null || v === 0) return '0';
    return String(Math.round(v * 100) / 100);
  }

  function readSheetFields() {
    var out = {};
    $$('[data-field]', $('#sheet')).forEach(function (el) { out[el.dataset.field] = el.value; });
    return out;
  }

  function updateRowPreview() {
    var s = ui.sheet; if (!s || s.type !== 'row') return;
    var c = currentCase(); if (!c) return;
    var v = readSheetFields();
    var draft = {
      fee: toNum(v.fee), deviceFirst: toNum(v.deviceFirst), firstMonth: toNum(v.firstMonth), otherInit: toNum(v.otherInit),
      monthly: toNum(v.monthly), deviceMonthly: toNum(v.deviceMonthly),
      d1: toNum(v.d1), d2: toNum(v.d2), d3: toNum(v.d3), otherMonthly: toNum(v.otherMonthly),
      cb: toNum(v.cb)
    };
    var x = calcRow(draft, c.months);
    var p = $('#sheet-preview');
    if (!p) return;
    p.innerHTML =
      '<div><span>イニシャル</span><b>' + yen(x.init) + '</b></div>' +
      '<div><span>値引後月額</span><b>' + yen(x.eff) + '</b></div>' +
      '<div><span>維持費（' + c.months + 'ヶ月）</span><b>' + yen(x.term) + '</b></div>' +
      '<div><span>コスト</span><b>' + yen(x.cost) + '</b></div>' +
      '<div><span>トータル利益</span><b class="' + moneyCls(x.profit) + '">' + signedYen(x.profit) + '</b></div>';
  }

  function saveSheet() {
    var s = ui.sheet; if (!s) return;
    var v = readSheetFields();
    var c;

    if (s.type === 'new-case') {
      var name = (v.name || '').trim();
      if (!name) { toast('案件名を入れてください'); return; }
      c = newCase(name);
      state.cases.unshift(c);
      state.currentId = c.id;
      save(); closeSheet(); ui.tab = 'calc'; render(); toast('案件を追加しました');
      return;
    }

    if (s.type === 'rename') {
      c = getCase(s.id); if (!c) { closeSheet(); return; }
      var nn = (v.name || '').trim();
      if (!nn) { toast('案件名を入れてください'); return; }
      c.name = nn; c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('案件名を変更しました');
      return;
    }

    c = currentCase(); if (!c) { closeSheet(); return; }

    if (s.type === 'row') {
      var r = s.kind === 'line' ? c.lines[s.index] : (s.kind === 'net' ? c.net : c.denki);
      if (!r) { closeSheet(); return; }
      ['fee', 'deviceFirst', 'firstMonth', 'monthly', 'deviceMonthly', 'd1', 'd2', 'd3', 'otherInit', 'otherMonthly', 'cb'].forEach(function (k) {
        r[k] = toNum(v[k]);
      });
      r.note = v.note || '';
      c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('保存しました');
      return;
    }

    if (s.type === 'line') {
      var l = c.lines[s.index]; if (!l) { closeSheet(); return; }
      ['contractor', 'user', 'number', 'model', 'reservation'].forEach(function (k) { l[k] = (v[k] || '').trim(); });
      l.expiry = normDate(v.expiry || '');
      l.yahoo = v.yahoo || '';
      c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('回線情報を保存しました');
      return;
    }

    if (s.type === 'bulk') {
      var keys = ['fee', 'deviceFirst', 'firstMonth', 'monthly', 'deviceMonthly', 'd1', 'd2', 'd3', 'cb'];
      var applied = 0;
      c.lines.forEach(function (line) {
        keys.forEach(function (k) {
          var raw = (v[k] == null ? '' : String(v[k])).trim();
          if (raw === '') return;
          line[k] = toNum(raw);
          applied++;
        });
      });
      c.updatedAt = Date.now();
      save(); closeSheet(); render();
      toast(applied ? '9回線に適用しました' : '変更はありませんでした');
      return;
    }
  }

  function bulkFillFirst() {
    var c = currentCase(); if (!c) return;
    var f = c.lines[0];
    ['fee', 'deviceFirst', 'firstMonth', 'monthly', 'deviceMonthly', 'd1', 'd2', 'd3', 'cb'].forEach(function (k) {
      var el = $('[data-field="' + k + '"]', $('#sheet'));
      if (el) el.value = fmtInputVal(f[k]);
    });
    toast('①回線の値を入れました');
  }

  /* ---------------------------------------------------------------- actions */

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t) return;
    var a = t.dataset.action;
    var c;

    if (a === 'tab') {
      ui.tab = t.dataset.tab;
      render();
      window.scrollTo(0, 0);
      return;
    }
    if (a === 'go-data') { ui.tab = 'data'; render(); window.scrollTo(0, 0); return; }
    if (a === 'select-case') {
      state.currentId = t.dataset.id; save(); render(); return;
    }
    if (a === 'open-case') {
      state.currentId = t.dataset.id; ui.tab = 'calc'; save(); render(); return;
    }
    if (a === 'new-case') { openNewCaseSheet(); return; }
    if (a === 'rename-case') { openRenameSheet(t.dataset.id); return; }
    if (a === 'dup-case') {
      var src = getCase(t.dataset.id); if (!src) return;
      var copy = JSON.parse(JSON.stringify(src));
      copy.id = uid(); copy.name = src.name + '（コピー）'; copy.createdAt = Date.now(); copy.updatedAt = Date.now();
      state.cases.unshift(copy);
      state.currentId = copy.id;
      save(); render(); toast('複製しました');
      return;
    }
    if (a === 'del-case') {
      var dc = getCase(t.dataset.id); if (!dc) return;
      if (!window.confirm('「' + dc.name + '」を削除します。元に戻せません。よろしいですか？')) return;
      state.cases = state.cases.filter(function (x) { return x.id !== dc.id; });
      if (state.currentId === dc.id) state.currentId = state.cases[0] ? state.cases[0].id : null;
      save(); render(); toast('削除しました');
      return;
    }
    if (a === 'set-months') {
      c = currentCase(); if (!c) return;
      c.months = clamp(Number(t.dataset.m), 1, 36); c.updatedAt = Date.now();
      save(); render(); return;
    }
    if (a === 'step-months') {
      c = currentCase(); if (!c) return;
      c.months = clamp((c.months || 0) + Number(t.dataset.d), 1, 36); c.updatedAt = Date.now();
      save(); render(); return;
    }
    if (a === 'bulk-apply') { openBulkSheet(); return; }
    if (a === 'bulk-fill-first') { bulkFillFirst(); return; }
    if (a === 'flip-sign') {
      var inp = $('[data-field="' + t.dataset.key + '"]', $('#sheet'));
      if (!inp) return;
      var n = toNum(inp.value);
      inp.value = String(n === 0 ? '-' : (n > 0 ? -n : Math.abs(n)));
      inp.dispatchEvent(new Event('input', { bubbles: true }));
      return;
    }
    if (a === 'edit-row') { openRowSheet(t.dataset.kind, Number(t.dataset.i)); return; }
    if (a === 'edit-line') { openLineSheet(Number(t.dataset.i)); return; }
    if (a === 'sheet-save') { saveSheet(); return; }
    if (a === 'close-sheet') { closeSheet(); return; }
    if (a === 'copy-res') {
      var cc = currentCase(); if (!cc) return;
      var line = cc.lines[Number(t.dataset.i)];
      if (line) copyText(line.reservation, '予約番号をコピーしました');
      return;
    }
    if (a === 'copy-all') {
      var cl = currentCase(); if (!cl) return;
      var txt = cl.lines.map(function (l, i) {
        return (CIRCLED[i] || i + 1) + ' ' + (l.contractor || '') + ' ' + (l.reservation || 'なし');
      }).join('\n');
      copyText(txt, '9回線分をコピーしました');
      return;
    }
    if (a === 'import-csv') { $('#csv-input').click(); return; }
    if (a === 'export-json') { exportJson(); return; }
    if (a === 'import-json') { $('#json-input').click(); return; }
    if (a === 'load-sample') { loadSample(); return; }
    if (a === 'clear-all') { clearAll(); return; }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'months-input') {
      var c = currentCase(); if (!c) return;
      var v = String(e.target.value).replace(/[^\d]/g, '');
      if (v === '') return;
      c.months = clamp(Number(v), 1, 36);
      c.updatedAt = Date.now();
      save();
      updateLiveSummary(c);
      return;
    }
    if (e.target.closest('#sheet') && ui.sheet && ui.sheet.type === 'row') updateRowPreview();
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'months-input') {
      var c = currentCase(); if (!c) return;
      c.months = clamp(Number(String(e.target.value).replace(/[^\d]/g, '')) || DEFAULT_MONTHS, 1, 36);
      save(); render(); return;
    }
    if (e.target.id === 'case-select') {
      state.currentId = e.target.value; save(); render(); return;
    }
    if (e.target.id === 'sort-select') {
      ui.sort = e.target.value; render(); return;
    }
    if (e.target.id === 'mask-toggle') {
      state.mask = e.target.checked; save(); render(); return;
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet();
  });

  $('#overlay').addEventListener('click', closeSheet);

  function updateLiveSummary(c) {
    var t = calcCase(c);
    var p = $('#sum-profit');
    if (p) {
      p.textContent = signedYen(t.profit);
      p.className = 'amount ' + moneyCls(t.profit);
    }
    var map = { 'sum-init': t.init, 'sum-term': t.term, 'sum-cost': t.cost, 'sum-cb': t.cb };
    Object.keys(map).forEach(function (id) {
      var el = $('#' + id);
      if (el) el.textContent = yen(map[id]);
    });
    var termLabel = $('#sum-term-label');
    if (termLabel) termLabel.textContent = '維持費（' + c.months + 'ヶ月）';
  }

  function copyText(text, okMsg) {
    if (!text) { toast('コピーする内容がありません'); return; }
    var done = function () { toast(okMsg || 'コピーしました'); };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { fallbackCopy(text, done); });
    } else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    var ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); done(); } catch (e) { toast('コピーできませんでした'); }
    document.body.removeChild(ta);
  }

  function decodeBuffer(buf) {
    if (typeof buf === 'string') return buf;
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(buf);
    } catch (e) {
      try { return new TextDecoder('shift_jis').decode(buf); } catch (e2) { return new TextDecoder('utf-8').decode(buf); }
    }
  }

  /* ------------------------------------------------------------ CSV import */

  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; }
          else inQ = false;
        } else field += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(field); field = ''; }
        else if (ch === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
        else if (ch === '\r') { /* skip */ }
        else field += ch;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function mapHeader(cells) {
    var m = {};
    cells.forEach(function (raw, i) {
      var c = String(raw).trim();
      if (!c) return;
      if (c === '契約者') m.contractor = i;
      else if (c === '使用者') m.user = i;
      else if (c === '番号') m.number = i;
      else if (c === '機種') m.model = i;
      else if (c === 'MNP予約番号' || c === '予約番号') m.reservation = i;
      else if (c === '有効期間' || c === '有効期限') m.expiry = i;
      else if (c === 'Yahoo') m.yahoo = i;
      else if (c === '事務手数料') m.fee = i;
      else if (c === '端末初回') m.deviceFirst = i;
      else if (c === '初月') m.firstMonth = i;
      else if (c === 'イニシャル') m.init = i;
      else if (c === '月額') m.monthly = i;
      else if (c === '端末月額') m.deviceMonthly = i;
      else if (/^値引き①/.test(c)) m.d1 = i;
      else if (/^値引き②/.test(c)) m.d2 = i;
      else if (/^値引き③/.test(c)) m.d3 = i;
      else if (c === '値引後月額') m.effMonthly = i;
      else if (/^\d+ヶ月$/.test(c)) m.term = i;
      else if (c === 'コスト') m.cost = i;
      else if (c === 'CB') m.cb = i;
      else if (c === 'トータル') m.profit = i;
    });
    return m;
  }

  function importCSVText(text) {
    var rows = parseCSV(text);
    var raw = [], cur = null, header = null, body = false;

    rows.forEach(function (r0) {
      var r = r0.concat(['', '', '', '', '', '', '', '', '', '', '']).slice(0, 30);
      var first = r[0].trim();
      if (first && first !== '契約者') {
        cur = { name: first, lines: [], net: null, denki: null, header: null, pattern: '', sheetTotal: null };
        raw.push(cur);
        header = null; body = false;
        return;
      }
      if (!cur) return;
      if (r[1].trim() === '契約者') {
        header = mapHeader(r);
        cur.header = header;
        cur.pattern = ('user' in header) ? 'B' : 'A';
        body = true;
        return;
      }
      if (!body || !header) return;
      var g = function (k) { return header[k] != null ? String(r[header[k]] == null ? '' : r[header[k]]).trim() : ''; };
      var label = r[1].trim();
      var isTotal = label === '' && (num(g('init')) != null || num(g('cost')) != null || num(g('profit')) != null);
      if (isTotal) {
        cur.sheetTotal = {
          init: num(g('init')), term: num(g('term')), cost: num(g('cost')),
          cb: num(g('cb')), profit: num(g('profit'))
        };
        body = false;
        return;
      }
      if (label === '') return;
      var kind = label === 'ネット' ? 'net' : (label === 'でんき' ? 'denki' : 'line');
      var item = emptyRow(kind);
      item.contractor = g('contractor');
      item.user = g('user');
      item.number = g('number');
      item.model = g('model');
      item.reservation = g('reservation');
      item.expiry = normDate(g('expiry'));
      item.yahoo = g('yahoo');
      ['fee', 'deviceFirst', 'firstMonth', 'monthly', 'deviceMonthly', 'd1', 'd2', 'd3', 'cb'].forEach(function (k) {
        item[k] = num(g(k)) || 0;
      });
      item._statedInit = num(g('init'));
      item._statedEff = num(g('effMonthly'));
      if (kind === 'net') cur.net = item;
      else if (kind === 'denki') cur.denki = item;
      else cur.lines.push(item);
    });

    if (!raw.length) throw new Error('案件ブロックが見つかりませんでした（1列目が案件名の行が必要です）');

    var cases = raw.map(function (rc) {
      var lines = rc.lines.slice(0, 12);
      while (lines.length < 9) lines.push(emptyRow('line'));
      var c = {
        id: uid(),
        name: rc.name,
        months: DEFAULT_MONTHS,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        lines: lines,
        net: rc.net || emptyRow('net'),
        denki: rc.denki || emptyRow('denki')
      };
      return c;
    });

    // シートの手入力値との差額を「その他」に保持（合計行と1円まで合わせる）
    var adjustRows = {};
    cases.forEach(function (c) {
      c.lines.concat([c.net, c.denki]).forEach(function (item, idx) {
        var base = calcRow({ fee: item.fee, deviceFirst: item.deviceFirst, firstMonth: item.firstMonth, otherInit: 0,
          monthly: item.monthly, deviceMonthly: item.deviceMonthly, d1: item.d1, d2: item.d2, d3: item.d3, otherMonthly: 0 }, c.months);
        if (item._statedInit != null && Math.abs(item._statedInit - base.init) > 0.5) {
          item.otherInit = Math.round(item._statedInit - base.init);
          adjustRows[c.name + '|' + idx] = true;
        } else item.otherInit = 0;
        if (item._statedEff != null && Math.abs(item._statedEff - base.eff) > 0.5) {
          item.otherMonthly = Math.round(item._statedEff - base.eff);
          adjustRows[c.name + '|' + idx] = true;
        } else item.otherMonthly = 0;
        delete item._statedInit;
        delete item._statedEff;
      });
    });

    // 検証: シートの合計行と突合
    var checked = 0, matched = 0, diffs = [];
    cases.forEach(function (c, i) {
      var st = raw[i].sheetTotal;
      if (!st) return;
      checked++;
      var t = calcCase(c);
      var d = [];
      if (st.init != null && Math.abs(t.init - st.init) > 0.5) d.push('初期 ' + yen(t.init) + '/シート' + yen(st.init));
      if (st.term != null && Math.abs(t.term - st.term) > 0.5) d.push('維持費 ' + yen(t.term) + '/シート' + yen(st.term));
      if (st.cost != null && Math.abs(t.cost - st.cost) > 0.5) d.push('コスト ' + yen(t.cost) + '/シート' + yen(st.cost));
      if (st.cb != null && Math.abs(t.cb - st.cb) > 0.5) d.push('CB ' + yen(t.cb) + '/シート' + yen(st.cb));
      if (st.profit != null && Math.abs(t.profit - st.profit) > 0.5) d.push('利益 ' + yen(t.profit) + '/シート' + yen(st.profit));
      if (d.length) diffs.push(c.name + ': ' + d.join('、'));
      else matched++;
    });

    // 同名案件は区別できるようにする
    var used = {};
    cases.forEach(function (c) {
      if (used[c.name]) {
        used[c.name]++;
        c.name = c.name + '（' + used[c.name] + '）';
      } else used[c.name] = 1;
    });

    var linesTotal = cases.reduce(function (s, c) { return s + c.lines.length; }, 0);
    var msg = '✅ ' + cases.length + '案件・' + linesTotal + '回線を読み込みました\n';
    if (checked) msg += 'シート合計との一致: ' + matched + '/' + checked + '案件\n';
    var adjustCount = Object.keys(adjustRows).length;
    if (adjustCount) msg += 'シートの手入力値に合わせて「その他」に差額を保持: ' + adjustCount + '行\n';
    if (diffs.length) msg += '⚠️ 計算が合わない案件:\n' + diffs.join('\n');

    return { cases: cases, message: msg, mismatched: diffs.length };
  }

  /* ------------------------------------------------------------- data flows */

  $('#csv-input').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var text = decodeBuffer(reader.result);
        if (state.cases.length && !window.confirm('いまの' + state.cases.length + '案件を置き換えてCSVを取り込みます。よろしいですか？\n（先にJSONバックアップを取っておくと安心です）')) return;
        var res = importCSVText(text);
        state.cases = res.cases;
        state.currentId = res.cases[0].id;
        save();
        ui.report = { cls: res.mismatched ? 'warn' : '', text: res.message };
        ui.tab = 'data';
        render();
        toast(res.cases.length + '案件を取り込みました');
      } catch (err) {
        ui.report = { cls: 'err', text: '読み込めませんでした: ' + (err && err.message ? err.message : err) };
        ui.tab = 'data';
        render();
      }
    };
    reader.onerror = function () {
      ui.report = { cls: 'err', text: 'ファイルを読み込めませんでした' };
      render();
    };
    reader.readAsArrayBuffer(f);
  });

  $('#json-input').addEventListener('change', function (e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      try {
        var d = JSON.parse(String(reader.result || ''));
        var arr = Array.isArray(d) ? d : (d && d.data && Array.isArray(d.data.cases) ? d.data.cases : (d && Array.isArray(d.cases) ? d.cases : null));
        if (!arr) throw new Error('バックアップ形式ではありません');
        var cases = arr.map(normalizeCase).filter(Boolean);
        if (!cases.length) throw new Error('案件が入っていません');
        if (state.cases.length && !window.confirm('いまの' + state.cases.length + '案件を置き換えて復元します。よろしいですか？')) return;
        state.cases = cases;
        state.currentId = cases[0].id;
        if (d && d.data && typeof d.data.mask === 'boolean') state.mask = d.data.mask;
        save();
        ui.report = { cls: '', text: '✅ ' + cases.length + '案件を復元しました' };
        render();
        toast('復元しました');
      } catch (err) {
        ui.report = { cls: 'err', text: '復元できませんでした: ' + (err && err.message ? err.message : err) };
        render();
      }
    };
    reader.readAsText(f, 'utf-8');
  });

  function exportJson() {
    if (!state.cases.length) { toast('書き出す案件がありません'); return; }
    var payload = {
      app: 'mnp-manager', version: 1, exportedAt: new Date().toISOString(),
      data: { cases: state.cases, mask: state.mask }
    };
    var d = new Date();
    var stamp = d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '-' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2);
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'mnp-backup-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    ui.report = { cls: '', text: '📤 バックアップを書き出しました（mnp-backup-' + stamp + '.json）' };
    render();
  }

  function loadSample() {
    if (state.cases.length && !window.confirm('いまのデータに、架空のサンプル3案件を追加します。よろしいですか？')) return;
    var samples = buildSamples();
    state.cases = samples.concat(state.cases);
    state.currentId = samples[0].id;
    save();
    ui.report = { cls: '', text: '✨ 架空のサンプル3案件を追加しました（実在の人物・番号ではありません）' };
    ui.tab = 'calc';
    render();
    toast('サンプルを追加しました');
  }

  function clearAll() {
    if (!state.cases.length) { toast('消すデータがありません'); return; }
    if (!window.confirm('この端末に保存した全案件（' + state.cases.length + '件）を削除します。元に戻せません。よろしいですか？')) return;
    if (!window.confirm('本当に削除しますか？（最後の確認です）')) return;
    state = blankState();
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { }
    ui.report = { cls: 'warn', text: '🗑 全データを削除しました' };
    render();
    toast('初期化しました');
  }

  function buildSamples() {
    var names = ['サンプル太郎', 'サンプル花子', 'サンプル一郎', 'サンプル二郎', 'サンプル三郎', 'サンプル四郎', 'サンプル五月', 'サンプル六実', 'サンプル七海'];
    var models = ['サンプルA', 'サンプルB', 'サンプルC', 'サンプルD', 'サンプルE', 'サンプルF', 'サンプルG', 'サンプルH', 'サンプルI'];
    var d1 = new Date(); d1.setDate(d1.getDate() + 9);
    var d2 = new Date(); d2.setDate(d2.getDate() + 41);
    var iso = function (d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); };

    function mk(name, opt) {
      var c = newCase(name);
      c.lines.forEach(function (l, i) {
        l.contractor = names[i];
        l.user = names[i];
        l.number = '090-0000-000' + (i + 1);
        l.model = models[i];
        l.reservation = '0000-0000-000' + (i + 1);
        l.expiry = i === 0 ? iso(d1) : iso(d2);
        l.yahoo = (i === 7) ? 'なし' : 'あり';
        l.fee = opt.fee;
        l.firstMonth = opt.firstMonth;
        l.monthly = opt.monthly;
        l.deviceMonthly = opt.deviceMonthly || 0;
        l.d1 = opt.d1;
        l.d2 = opt.d2;
        l.d3 = opt.d3;
        l.cb = opt.cb - (i >= 3 ? 5000 : 0);
      });
      c.net.monthly = opt.net || 0;
      c.net.user = 'サンプル光回線';
      c.denki.monthly = 0;
      c.denki.cb = opt.denkiCb || 0;
      return c;
    }

    return [
      mk('サンプル_モバイルA店', { fee: 4950, firstMonth: 138, monthly: 4160, d1: -330, d2: -1650, d3: -1100, cb: 55000, net: 6272, denkiCb: 5000 }),
      mk('サンプル_モバイルB店', { fee: 4950, firstMonth: 0, monthly: 4060, d1: -330, d2: -1650, d3: -1100, cb: 30000, net: 6272 }),
      mk('サンプル_光セット店', { fee: 4950, firstMonth: 1300, monthly: 4048, deviceMonthly: 0, d1: -220, d2: -1100, d3: 0, cb: 9444, net: 6272 })
    ];
  }

  /* ---------------------------------------------------------------- startup */

  window.addEventListener('pagehide', function () {
    clearTimeout(saveTimer);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { }
  });

  render();

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { });
    });
  }

  window.__mnpReady = true;
})();
