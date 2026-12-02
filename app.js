/* MNP管理 — 完全ローカル型 PWA (ver 4.1.0)
 * 画面は「📋 9回線」「📊 一覧表」「🧮 損益計算」の3タブ、設定は右上の⚙️だけ。
 * 案件データはこの端末の localStorage にのみ保存します。外部送信は一切ありません。
 * 旧形式（mnp-manager:v1 / v2）のデータは、読み込み時に自動で新形式へ移行します。
 */
(function () {
  'use strict';

  var APP_VERSION = '4.1.0';
  var STORAGE_KEY = 'mnp-manager:v2';
  var LEGACY_KEY = 'mnp-manager:v1';
  var DEFAULT_MONTHS = 7;
  var DEFAULT_LINES = 9;
  var MAX_MONTHS = 36;
  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫'];
  var STATUSES = ['検討中', '契約中', '完了'];

  /* キャリア別プリセット（2026年12月時点の目安・税込。実際の請求に合わせて編集してください）
   * price = プラン基本料金（割引前）、amount = オプション月額 / 割引額（マイナス）。
   * def:true は新規テンプレートで最初からチェックされる代表的な割引。 */
  var CARRIERS = [
    {
      name: 'UQモバイル',
      short: 'UQ',
      fees: [{ label: '店頭', amount: 4950 }, { label: 'オンライン', amount: 3850 }],
      plans: [
        { name: 'トクトクプラン2', price: 4048 },
        { name: 'コミコミプランバリュー', price: 3828 },
        { name: 'トクトクプラン（旧）', price: 3465 },
        { name: 'ミニミニプラン（旧）', price: null },
        { name: 'コミコミプラン＋（旧）', price: 3278 }
      ],
      options: [
        { name: '増量オプションⅡ', amount: 550, freeMonths: 7 },
        { name: '通話放題', amount: 1980, freeMonths: 0 },
        { name: '通話放題ライト（10分かけ放題）', amount: 880, freeMonths: 0 },
        { name: '通話パック60', amount: 660, freeMonths: 0 }
      ],
      discounts: [
        { name: '自宅セット割', amount: -1100, cond: 'auひかり/auでんき等', def: true },
        { name: '家族セット割', amount: -550, cond: '自宅セット割と併用不可' },
        { name: 'au PAYカードお支払い割', amount: -220, cond: 'au PAYカード払い', def: true },
        { name: 'トクトク2 ～5GB利用時割引', amount: -1100, cond: '月5GB以下の月だけ' }
      ],
      net: 'auひかり', denki: 'auでんき'
    },
    {
      name: 'ワイモバイル',
      short: 'ワイモバ',
      fees: [{ label: '店頭', amount: 4950 }, { label: 'オンライン', amount: 3850 }],
      plans: [
        { name: 'シンプル3 S', price: 3278 },
        { name: 'シンプル3 M', price: 4378 },
        { name: 'シンプル3 L', price: 5478 },
        { name: 'シンプル2 S（旧）', price: 2365 },
        { name: 'シンプル2 M（旧）', price: 4015 },
        { name: 'シンプル2 L（旧）', price: 5115 }
      ],
      options: [
        { name: 'データ増量オプション', amount: 550, freeMonths: 6 },
        { name: 'セキュリティパックプレミアム', amount: 770, freeMonths: 1 },
        { name: 'だれとでも定額＋（10分）', amount: 880, freeMonths: 0 },
        { name: 'スーパーだれとでも定額＋', amount: 1980, freeMonths: 0 }
      ],
      discounts: [
        { name: 'おうち割 光セット(A)', amount: -1650, cond: 'ソフトバンク光等', def: true },
        { name: '家族割引サービス', amount: -1100, cond: '2回線目以降・おうち割と併用不可' },
        { name: 'おうち割 でんきセット(E)', amount: -1100, cond: 'M/Lのみ・24ヶ月' },
        { name: '超！おトク割', amount: -1100, cond: 'M/Lのみ・12ヶ月' },
        { name: 'ワイモバ親子割', amount: -1100, cond: 'M/L・5〜18歳＋家族・12ヶ月' },
        { name: 'PayPayカード割', amount: -330, cond: 'PayPayカード払い', def: true },
        { name: 'PayPayカード割（ゴールド）', amount: -770, cond: '内訳 550＋増額220' }
      ],
      net: 'ソフトバンク光', denki: 'ソフトバンクでんき'
    },
    {
      name: 'docomo',
      short: 'docomo',
      fees: [{ label: '店頭', amount: 4950 }, { label: 'オンライン', amount: 0 }],
      plans: [
        { name: 'ドコモ mini2（～6GB）', price: 3278 },
        { name: 'ドコモ mini2（～12GB）', price: 4598 },
        { name: 'ドコモ MAX（～1GB）', price: 5698 },
        { name: 'ドコモ MAX（～3GB）', price: 6798 },
        { name: 'ドコモ MAX（無制限）', price: 8448 },
        { name: 'ahamo（30GB）', price: 2970 },
        { name: 'ドコモ mini（4GB・旧）', price: 2750 },
        { name: 'ドコモ mini（10GB・旧）', price: 3850 },
        { name: 'irumo 0.5GB', price: 660 },
        { name: 'irumo 3GB', price: 2497 },
        { name: 'irumo 6GB', price: 3157 },
        { name: 'irumo 9GB', price: 3707 },
        { name: 'eximo（無制限・旧）', price: 7865 }
      ],
      options: [
        { name: 'かけ放題オプション', amount: 1980, freeMonths: 0 },
        { name: '5分通話無料オプション', amount: 880, freeMonths: 0 }
      ],
      discounts: [
        { name: 'ドコモ光セット割（MAX/mini2）', amount: -1210, cond: 'ドコモ光等', def: true },
        { name: 'ドコモ光セット割（eximo/irumo）', amount: -1100, cond: 'ドコモ光等' },
        { name: 'みんなドコモ割（3回線以上）', amount: -1210, cond: '家族3回線以上' },
        { name: 'みんなドコモ割（2回線）', amount: -550, cond: '家族2回線' },
        { name: 'dカードお支払割', amount: -220, cond: 'dカード払い', def: true },
        { name: 'dカードお支払割（GOLD等）', amount: -550, cond: 'GOLD/PLATINUM等' },
        { name: 'dカードお支払割（旧プラン）', amount: -187, cond: '旧プラン' },
        { name: 'ドコモでんきセット割', amount: -110, cond: 'ドコモでんき' },
        { name: '長期利用割（10年以上）', amount: -110, cond: '10年以上' },
        { name: '長期利用割（20年以上）', amount: -220, cond: '20年以上' }
      ],
      net: 'ドコモ光', denki: 'ドコモでんき'
    },
    {
      name: 'au',
      short: 'au',
      fees: [{ label: '店頭', amount: 4950 }, { label: 'オンライン', amount: 3850 }],
      plans: [
        { name: '使い放題MAX＋ 5G/4G', price: 7788 },
        { name: 'auバリューリンクプラン', price: 8008 },
        { name: 'スマホミニプラン＋ 5G/4G', price: null },
        { name: 'U18バリュープラン', price: null },
        { name: 'シニアバリュープラン', price: null }
      ],
      options: [
        { name: '通話定額2', amount: 1980, freeMonths: 0 },
        { name: '通話定額ライト2（5分）', amount: 880, freeMonths: 0 }
      ],
      discounts: [
        { name: 'auスマートバリュー', amount: -1100, cond: 'auひかり等', def: true },
        { name: '家族割プラス（3回線以上）', amount: -1210, cond: '家族3回線以上' },
        { name: '家族割プラス（2回線）', amount: -660, cond: '家族2回線' },
        { name: 'au PAYカードお支払い割', amount: -220, cond: 'au PAYカード払い', def: true }
      ],
      net: 'auひかり', denki: 'auでんき'
    },
    {
      name: 'ソフトバンク',
      short: 'SoftBank',
      fees: [{ label: '店頭', amount: 4950 }, { label: 'オンライン', amount: 3850 }],
      plans: [
        { name: 'テイガク無制限', price: 8008 },
        { name: 'ペイトク2', price: 10538 },
        { name: 'ミニフィット2（～2GB）', price: 5258 },
        { name: 'ミニフィット2（～5GB）', price: 6358 },
        { name: 'スマホデビュープラン2（～3GB）', price: 1958 },
        { name: 'スマホデビュープラン2（～30GB）', price: 4246 }
      ],
      options: [
        { name: '定額オプション＋', amount: 1980, freeMonths: 0 },
        { name: '準定額オプション＋（5分）', amount: 880, freeMonths: 0 }
      ],
      discounts: [
        { name: 'おうち割 光セット', amount: -1100, cond: 'SoftBank 光/Air', def: true },
        { name: '新みんな家族割（3回線以上）', amount: -1210, cond: '家族3回線以上' },
        { name: '新みんな家族割（ミニフィット）', amount: -550, cond: 'ミニフィット2のみ' },
        { name: 'PayPayカード割', amount: -550, cond: 'PayPayカード払い', def: true }
      ],
      net: 'ソフトバンク光', denki: 'ソフトバンクでんき'
    },
    {
      name: '楽天モバイル',
      short: '楽天',
      fees: [{ label: '通常', amount: 0 }, { label: '5回線目以降', amount: 3850 }],
      plans: [
        { name: 'Rakuten最強プラン（～3GB）', price: 1078 },
        { name: 'Rakuten最強プラン（～20GB）', price: 2178 },
        { name: 'Rakuten最強プラン（無制限）', price: 3278 },
        { name: 'Rakuten最強U-NEXT', price: 4378 }
      ],
      options: [
        { name: '15分（標準）通話かけ放題', amount: 1100, freeMonths: 0 }
      ],
      discounts: [
        { name: '最強家族割', amount: -110, cond: '家族で楽天モバイル', def: true },
        { name: '最強こども割（12歳以下・～3GB）', amount: -440, cond: '12歳以下' },
        { name: '最強こども割（3GB超）', amount: -110, cond: '12歳以下' },
        { name: '最強青春割（13〜22歳）', amount: -110, cond: '13〜22歳' },
        { name: '最強シニアプログラム（65歳以上）', amount: -110, cond: '65歳以上' }
      ],
      net: '楽天ひかり', denki: '楽天でんき'
    },
    { name: 'その他', short: 'その他', fees: [], plans: [], options: [], discounts: [], net: '', denki: '' }
  ];

  /* ---------------------------------------------------------------- utils */

  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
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
  function val(v) { return v == null || v === '' ? '' : String(v); }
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
  function isBlank(v) { return String(v == null ? '' : v).trim() === ''; }
  function setText(id, text) { var el = document.getElementById(id); if (el) el.textContent = text; }
  function setHtml(id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; }

  function toast(msg) {
    var el = $('#toast');
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(function () { el.hidden = true; }, 2200);
  }

  function carrierPreset(name) {
    for (var i = 0; i < CARRIERS.length; i++) if (CARRIERS[i].name === name) return CARRIERS[i];
    return null;
  }
  function carrierNames() { return CARRIERS.map(function (c) { return c.name; }); }

  /* ---------------------------------------------------------------- model */

  function emptyRow(kind) {
    return {
      kind: kind,
      contractor: '', user: '', number: '', model: '', carrier: '', plan: '', planBase: 0,
      reservation: '', expiry: '', activateDate: '', note: '', yahoo: '',
      options: [], discounts: [],
      fee: 0, deviceFirst: 0, firstMonth: 0, firstOpt: 0, firstDiscount: 0, otherInit: 0,
      deviceMonthly: 0, otherMonthly: 0,
      cbCash: 0, cbPoints: 0, saleProfit: 0, saleRealized: false,
      payCard: { brand: '', last4: '', memo: '' }, account: '',
      purchaseDate: '', returnMonths: 0, returnDone: false, history: []
    };
  }

  function newCase(name) {
    var lines = [];
    for (var i = 0; i < DEFAULT_LINES; i++) lines.push(emptyRow('line'));
    return {
      id: uid(), name: name, months: DEFAULT_MONTHS, lineCount: DEFAULT_LINES,
      createdAt: Date.now(), updatedAt: Date.now(),
      fromCarrier: '', toCarrier: '', shop: '', contractDate: '', status: '検討中',
      cbDue: '', cbReceived: false, nextMnpDate: '', memo: '',
      lines: lines, net: emptyRow('net'), denki: emptyRow('denki')
    };
  }

  function blankState() {
    return { version: 3, builtin: null, cases: [], currentId: null, mask: true, savedAt: null };
  }

  function readStore(key) {
    try { var raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; } catch (e) { return null; }
  }
  function builtinDataId() {
    var b = window.MNP_BUILTIN_DATA;
    return b && typeof b.id === 'string' ? b.id : '';
  }
  function isBuiltinStamp(v) { return typeof v === 'string' && /^(anon8|builtin1)-v\d+$/.test(v); }

  function seedBuiltin() {
    var b = window.MNP_BUILTIN_DATA;
    var out = blankState();
    if (!b || !Array.isArray(b.cases)) return out;
    out.builtin = builtinDataId() || null;
    out.cases = b.cases.map(normalizeCase).filter(Boolean);
    out.currentId = out.cases[0] ? out.cases[0].id : null;
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(out)); } catch (e) { }
    seedBuiltin.seeded = true;
    return out;
  }

  /* 旧内蔵データ（匿名8案件）が手つかずで残っているか。編集していれば false。 */
  function isPristineOldBuiltin(cases) {
    if (!Array.isArray(cases) || !cases.length) return false;
    if (cases.length === 1 && cases[0] && cases[0].id === 'builtin1-1') {
      return toNum(cases[0].createdAt) === toNum(cases[0].updatedAt);
    }
    if (cases.length !== 8) return false;
    for (var i = 0; i < cases.length; i++) {
      var c = cases[i];
      if (!c || typeof c.id !== 'string' || !/^anon8-[1-8]$/.test(c.id)) return false;
      if (toNum(c.createdAt) !== toNum(c.updatedAt)) return false;
    }
    return true;
  }
  function looksLikeInitialSample(cases) {
    if (!Array.isArray(cases) || !cases.length) return false;
    return cases.every(function (c) {
      return c && typeof c.name === 'string' && c.name.indexOf('サンプル') === 0;
    });
  }

  function load() {
    var raw = readStore(STORAGE_KEY);
    var fromLegacy = false;
    if (!raw || !Array.isArray(raw.cases) || !raw.cases.length) {
      var old = readStore(LEGACY_KEY);
      if (old && Array.isArray(old.cases) && old.cases.length) { raw = old; fromLegacy = true; }
    }
    var builtinId = builtinDataId();
    if (!raw || !Array.isArray(raw.cases) || (!raw.cases.length && !isBuiltinStamp(raw.builtin))) {
      return seedBuiltin();
    }
    if (builtinId && !raw.builtin && looksLikeInitialSample(raw.cases)) return seedBuiltin();
    if (builtinId && raw.builtin && raw.builtin !== builtinId && isPristineOldBuiltin(raw.cases)) return seedBuiltin();

    var out = {
      version: 3,
      builtin: typeof raw.builtin === 'string' ? raw.builtin : null,
      cases: raw.cases.map(normalizeCase).filter(Boolean),
      currentId: null,
      mask: raw.mask !== false,
      savedAt: toNum(raw.savedAt) || null
    };
    out.currentId = out.cases.some(function (c) { return c.id === raw.currentId; })
      ? raw.currentId : (out.cases[0] ? out.cases[0].id : null);
    /* 旧形式・旧バージョンのデータは、新形式で書き戻して自動移行を完了させる */
    if (fromLegacy || toNum(raw.version) !== 3) {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(out)); } catch (e) { }
    }
    return out;
  }

  function normalizeItems(list, kind) {
    if (!Array.isArray(list)) return [];
    return list.map(function (x) {
      if (!x || typeof x !== 'object') return null;
      if (kind === 'option') {
        return {
          id: typeof x.id === 'string' && x.id ? x.id : uid(),
          name: typeof x.name === 'string' ? x.name : '',
          amount: toNum(x.amount),
          freeMonths: clamp(toNum(x.freeMonths), 0, MAX_MONTHS),
          cancelDue: x.cancelDue ? normDate(x.cancelDue) : '',
          cancelled: x.cancelled === true
        };
      }
      return {
        id: typeof x.id === 'string' && x.id ? x.id : uid(),
        name: typeof x.name === 'string' ? x.name : '',
        amount: toNum(x.amount),
        cond: typeof x.cond === 'string' ? x.cond : ''
      };
    }).filter(Boolean);
  }

  function normalizeRow(r, kind) {
    var o = emptyRow(kind || (r && r.kind) || 'line');
    if (!r || typeof r !== 'object') return o;

    ['contractor', 'user', 'number', 'model', 'reservation', 'expiry', 'yahoo', 'note', 'carrier', 'plan', 'activateDate'].forEach(function (k) {
      if (typeof r[k] === 'string') o[k] = r[k];
    });

    ['fee', 'deviceFirst', 'firstMonth', 'firstOpt', 'firstDiscount', 'otherInit',
      'deviceMonthly', 'otherMonthly', 'saleProfit'].forEach(function (k) {
        o[k] = toNum(r[k]);
      });

    if (r.planBase != null) o.planBase = toNum(r.planBase);
    else if (r.monthly != null) o.planBase = toNum(r.monthly);

    /* CB: 旧形式は cb 1本 → 現金CBとして引き継ぐ */
    o.cbCash = r.cbCash != null ? toNum(r.cbCash) : (r.cb != null ? toNum(r.cb) : 0);
    o.cbPoints = toNum(r.cbPoints);

    o.options = normalizeItems(r.options, 'option');

    var disc = normalizeItems(r.discounts, 'discount');
    if (!disc.length) {
      [['d1', '値引き①'], ['d2', '値引き②'], ['d3', '値引き③']].forEach(function (pair) {
        var v = num(r[pair[0]]);
        if (v != null && v !== 0) disc.push({ id: uid(), name: pair[1], amount: v, cond: '' });
      });
    }
    if (disc.length) o.discounts = disc;

    o.saleRealized = r.saleRealized === true;

    if (r.payCard && typeof r.payCard === 'object') {
      o.payCard = {
        brand: typeof r.payCard.brand === 'string' ? r.payCard.brand : '',
        last4: String(r.payCard.last4 == null ? '' : r.payCard.last4).replace(/\D/g, '').slice(0, 4),
        memo: typeof r.payCard.memo === 'string' ? r.payCard.memo : ''
      };
    }
    if (typeof r.account === 'string') o.account = r.account;
    if (r.purchaseDate) o.purchaseDate = normDate(r.purchaseDate);
    o.returnMonths = clamp(toNum(r.returnMonths), 0, 120);
    o.returnDone = r.returnDone === true;

    if (Array.isArray(r.history)) {
      o.history = r.history.map(function (h) {
        if (!h || typeof h !== 'object') return null;
        return {
          id: typeof h.id === 'string' && h.id ? h.id : uid(),
          date: h.date ? normDate(h.date) : '',
          carrier: typeof h.carrier === 'string' ? h.carrier : '',
          plan: typeof h.plan === 'string' ? h.plan : '',
          planBase: toNum(h.planBase),
          activateDate: h.activateDate ? normDate(h.activateDate) : '',
          note: typeof h.note === 'string' ? h.note : ''
        };
      }).filter(Boolean);
    }

    if (o.expiry) o.expiry = normDate(o.expiry);
    if (o.activateDate) o.activateDate = normDate(o.activateDate);
    return o;
  }

  function normalizeCase(c) {
    if (!c || typeof c !== 'object') return null;
    var lines = Array.isArray(c.lines) ? c.lines.map(function (l) { return normalizeRow(l, 'line'); }) : [];
    while (lines.length < DEFAULT_LINES) lines.push(emptyRow('line'));
    return {
      id: typeof c.id === 'string' && c.id ? c.id : uid(),
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '名称未設定',
      months: clamp(toNum(c.months) || DEFAULT_MONTHS, 1, MAX_MONTHS),
      lineCount: clamp(toNum(c.lineCount) || DEFAULT_LINES, 1, DEFAULT_LINES + 3),
      createdAt: toNum(c.createdAt) || Date.now(),
      updatedAt: toNum(c.updatedAt) || Date.now(),
      fromCarrier: typeof c.fromCarrier === 'string' ? c.fromCarrier : '',
      toCarrier: typeof c.toCarrier === 'string' ? c.toCarrier : '',
      shop: typeof c.shop === 'string' ? c.shop : '',
      contractDate: c.contractDate ? normDate(c.contractDate) : '',
      status: STATUSES.indexOf(c.status) >= 0 ? c.status : '検討中',
      cbDue: c.cbDue ? normDate(c.cbDue) : '',
      cbReceived: c.cbReceived === true,
      nextMnpDate: c.nextMnpDate ? normDate(c.nextMnpDate) : '',
      memo: typeof c.memo === 'string' ? c.memo : '',
      lines: lines,
      net: normalizeRow(c.net, 'net'),
      denki: normalizeRow(c.denki, 'denki')
    };
  }

  var state = load();
  var ui = { tab: 'lines', sel: 'line0', openLine: null, sheet: null, preset: null };

  var saveTimer = null;
  function save() {
    state.savedAt = Date.now();
    clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
      catch (e) { toast('保存できませんでした（空き容量をご確認ください）'); }
    }, 120);
  }
  function flushSave() {
    clearTimeout(saveTimer);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { }
  }

  function getCase(id) {
    for (var i = 0; i < state.cases.length; i++) if (state.cases[i].id === id) return state.cases[i];
    return null;
  }
  function currentCase() { return getCase(state.currentId); }
  function touch(c) { if (c) c.updatedAt = Date.now(); }

  /* ------------------------------------------------------------ calculation */

  function cbCashOf(r) { return toNum(r.cbCash); }
  function cbPointsOf(r) { return toNum(r.cbPoints); }
  function cbOf(r) { return cbCashOf(r) + cbPointsOf(r); }

  function optionTotal(r) {
    var t = 0;
    (r.options || []).forEach(function (o) { if (!o.cancelled) t += toNum(o.amount); });
    return t;
  }
  function optionFreeTotal(r, months) {
    var t = 0;
    (r.options || []).forEach(function (o) {
      if (o.cancelled) return;
      var a = toNum(o.amount);
      var f = clamp(toNum(o.freeMonths), 0, MAX_MONTHS);
      if (a > 0 && f > 0) t += a * Math.min(f, months);
    });
    return t;
  }
  function discountTotal(r) {
    var t = 0;
    (r.discounts || []).forEach(function (d) { t -= Math.abs(toNum(d.amount)); });
    return t;
  }

  function rowCalc(r, months) {
    months = months || DEFAULT_MONTHS;
    var planBase = toNum(r.planBase);
    var opt = optionTotal(r);
    var disc = discountTotal(r);
    var device = toNum(r.deviceMonthly);
    var other = toNum(r.otherMonthly);
    var init = toNum(r.fee) + toNum(r.deviceFirst) + toNum(r.firstMonth) + toNum(r.firstOpt)
      - Math.abs(toNum(r.firstDiscount)) + toNum(r.otherInit);
    var monthlyCharges = planBase + opt + device;
    var eff = monthlyCharges + disc + other;
    var free = optionFreeTotal(r, months);
    var term = eff * months - free;
    var cost = init + term;
    var cbCash = cbCashOf(r), cbPoints = cbPointsOf(r);
    var cb = cbCash + cbPoints;
    var sale = toNum(r.saleProfit);
    return {
      init: init, monthlyCharges: monthlyCharges, opt: opt, disc: disc, device: device, other: other,
      eff: eff, free: free, term: term, cost: cost, cb: cb, cbCash: cbCash, cbPoints: cbPoints,
      sale: sale, profit: cb + sale - cost
    };
  }

  function isActiveLine(l) {
    return !!(l.contractor || l.user || l.number || l.reservation || l.carrier || l.plan ||
      toNum(l.planBase) || toNum(l.fee) || toNum(l.cbCash) || toNum(l.cbPoints) ||
      (l.options && l.options.length) || (l.discounts && l.discounts.length));
  }
  function activeLineCount(c) {
    var n = c.lines.filter(isActiveLine).length;
    return n || DEFAULT_LINES;
  }

  function calcCase(c) {
    var months = c.months || DEFAULT_MONTHS;
    var t = {
      init: 0, term: 0, cost: 0, cb: 0, cbCash: 0, cbPoints: 0, sale: 0, profit: 0, eff: 0, free: 0
    };
    c.lines.concat([c.net, c.denki]).forEach(function (r) {
      var x = rowCalc(r, months);
      t.init += x.init; t.term += x.term; t.cost += x.cost;
      t.cb += x.cb; t.cbCash += x.cbCash; t.cbPoints += x.cbPoints;
      t.sale += x.sale; t.profit += x.profit;
      t.eff += x.eff; t.free += x.free;
    });
    t.lineCount = c.lineCount || activeLineCount(c);
    t.perLine = t.profit / t.lineCount;
    return t;
  }

  /* ---------------------------------------------------------------- dates */

  function pad2(n) { return ('0' + n).slice(-2); }
  function ymd(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }
  function todayStart() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function normDate(s) {
    if (!s) return '';
    var m = String(s).match(/(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})/);
    if (!m) return String(s).trim();
    return m[1] + '-' + pad2(m[2]) + '-' + pad2(m[3]);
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
    d.setHours(0, 0, 0, 0);
    return Math.round((d - todayStart()) / 86400000);
  }
  function addDaysYmd(s, n) {
    var d = parseDate(s);
    if (!d) return '';
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function addMonthsYmd(s, n) {
    var d = parseDate(s);
    if (!d) return '';
    var total = d.getMonth() + n;
    var y = d.getFullYear() + Math.floor(total / 12);
    var m = ((total % 12) + 12) % 12;
    return ymd(new Date(y, m + 1, 0));
  }
  function dateLabel(s) {
    var d = parseDate(s);
    if (!d) return s || '—';
    return d.getFullYear() + '/' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate());
  }
  function shortDate(s) {
    var d = parseDate(s);
    if (!d) return s || '—';
    return (d.getMonth() + 1) + '/' + d.getDate();
  }
  function dueText(s) {
    var dl = daysLeft(s);
    if (dl == null) return '';
    if (dl < 0) return '期限切れ';
    if (dl === 0) return '今日';
    return 'あと' + dl + '日';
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

  /* -------------------------------------------------------------- actions-lite */

  function optionAutoDate(r, o, c) {
    var base = r.activateDate || c.contractDate;
    if (!base || !toNum(o.freeMonths)) return '';
    return addMonthsYmd(base, toNum(o.freeMonths));
  }

  /* 契約後やることの抽出（未完了だけ） */
  function scanActions(c) {
    var items = [], done = 0;
    var rows = c.lines.map(function (r, i) {
      return { r: r, kind: 'line', i: i, label: CIRCLED[i] || String(i + 1) };
    }).concat([
      { r: c.net, kind: 'net', i: -1, label: '🌐' },
      { r: c.denki, kind: 'denki', i: -1, label: '⚡' }
    ]);

    rows.forEach(function (row) {
      var r = row.r;
      (r.options || []).forEach(function (o, oi) {
        if (o.cancelled) { done++; return; }
        var due = o.cancelDue || optionAutoDate(r, o, c);
        if (!due) return;
        items.push({
          type: 'opt', kind: row.kind, i: row.i, oi: oi,
          title: o.name || 'オプション解除',
          sub: o.freeMonths ? o.freeMonths + 'ヶ月無料' : '',
          where: row.label + ' ' + (r.contractor || (row.kind === 'line' ? '回線' + (row.i + 1) : (row.kind === 'net' ? 'ネット回線' : 'でんき'))),
          due: due,
          auto: !o.cancelDue
        });
      });
    });

    c.lines.forEach(function (l, i) {
      if (!l.reservation) return;
      var dl = daysLeft(l.expiry);
      if (l.expiry && dl != null && dl < -7) return; /* 期限切れから1週間以上たった番号は表示しない */
      items.push({
        type: 'mnp', i: i, where: (CIRCLED[i] || String(i + 1)) + ' ' + (l.contractor || '回線' + (i + 1)),
        value: l.reservation, due: l.expiry || ''
      });
    });

    var cbTotal = 0;
    c.lines.concat([c.net, c.denki]).forEach(function (r) { cbTotal += cbOf(r); });
    if (c.cbReceived) done++;
    else if (cbTotal > 0) {
      items.push({
        type: 'cb', title: 'CB受取 ' + yen(cbTotal), where: '案件全体',
        sub: c.cbReceived ? '受取済み' : '未受取', due: c.cbDue || ''
      });
    }

    items.sort(function (a, b) {
      var da = a.due ? daysLeft(a.due) : null;
      var db = b.due ? daysLeft(b.due) : null;
      if (da == null && db == null) return 0;
      if (da == null) return 1;
      if (db == null) return -1;
      return da - db;
    });
    return { items: items, done: done, total: items.length };
  }

  function nextMnp(c) {
    if (c.nextMnpDate) return { date: c.nextMnpDate, auto: false };
    var base = c.contractDate;
    if (!base) {
      var dates = c.lines.map(function (l) { return l.activateDate; }).filter(Boolean).sort();
      base = dates[0] || '';
    }
    if (!base) return null;
    return { date: addDaysYmd(base, 180), auto: true, base: base };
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

    var c = currentCase();
    var sub = $('#app-sub');
    if (sub) sub.textContent = c ? c.name : '9回線をひと目で';

    $$('.tab').forEach(function (b) { b.classList.toggle('active', b.dataset.tab === ui.tab); });
    var main = $('#main');
    if (ui.tab === 'calc') main.innerHTML = viewCalc();
    else if (ui.tab === 'list') main.innerHTML = viewTable();
    else main.innerHTML = viewLines();
  }

  function emptyState(emoji, title, text, buttons) {
    return '<div class="empty"><div class="empty-emoji">' + emoji + '</div><h2>' + esc(title) + '</h2><p>' + esc(text) + '</p>' +
      (buttons || []).map(function (b) {
        return '<button class="btn ' + (b[2] || '') + '" data-action="' + b[1] + '" type="button">' + esc(b[0]) + '</button>';
      }).join(' ') + '</div>';
  }

  /* ------------------------------------------------------------ tab 1 view */

  function viewLines() {
    var c = currentCase();
    if (!c) {
      return '<div class="stack">' + emptyState('📋', '案件がありません',
        '内蔵の初期データを入れるか、新しい案件を作ってください。',
        [['📦 内蔵データを入れる', 'load-builtin', 'primary'], ['＋ 新しい案件', 'add-case', '']]) + '</div>';
    }
    var s = scanActions(c);
    var pendingOpt = 0;
    c.lines.forEach(function (l) {
      (l.options || []).forEach(function (o) { if (!o.cancelled && (o.cancelDue || optionAutoDate(l, o, c))) pendingOpt++; });
    });

    return '<div class="stack">' +
      todoCard(c, s) +
      nextCard(c) +
      '<section class="card lines-card">' +
      '<div class="card-head"><h2>9回線</h2>' +
      '<div class="head-tools">' +
      '<span class="muted-sm">' + (c.lineCount || DEFAULT_LINES) + '台</span>' +
      '<button class="mini-btn" data-action="copy-all-res" type="button">予約番号コピー</button>' +
      '</div></div>' +
      '<div class="line-list">' + c.lines.map(function (l, i) { return lineRow(c, l, i); }).join('') + '</div>' +
      '<div class="special-list">' +
      specialRow(c, c.net, 'net') +
      specialRow(c, c.denki, 'denki') +
      '</div>' +
      '</section>' +
      '</div>';
  }

  function todoCard(c, s) {
    var items = s.items.slice(0, 6);
    var empty = !items.length;
    return '<section class="card todo-card">' +
      '<div class="card-head"><h2>やること</h2>' +
      (empty ? '<span class="pill ok">なし</span>' : '<span class="pill">' + s.total + '件</span>') +
      '</div>' +
      (empty
        ? '<p class="ok-line"><span>✓</span> いま対応が必要なものはありません</p>'
        : '<ul class="todo-list">' + items.map(todoHtml).join('') + '</ul>') +
      (s.items.length > items.length ? '<p class="more">ほか ' + (s.items.length - items.length) + '件</p>' : '') +
      (s.done ? '<p class="done-note">完了済み ' + s.done + '件</p>' : '') +
      '</section>';
  }

  function todoHtml(it) {
    var dl = it.due ? daysLeft(it.due) : null;
    var when = it.due ? dateLabel(it.due) + (dl != null ? '（' + (dl < 0 ? '期限切れ' : dl === 0 ? '今日' : 'あと' + dl + '日') + '）' : '') : '日付未設定';
    var warn = dl != null && dl <= 7;
    var dueChip = dl == null ? '' : (dl < 0 ? '切れ' : dl === 0 ? '今日' : 'あと' + dl + '日');
    if (it.type === 'mnp') {
      return '<li class="todo mnp">' +
        '<span class="todo-kind mnp">MNP</span>' +
        '<button class="todo-txt tap" data-action="open-line" data-i="' + it.i + '" type="button">' +
        '<b>予約番号 ' + esc(showReservation(it.value)) + '</b><span>' + esc(it.where) + ' ・ ' + esc(when) + '</span></button>' +
        '<span class="todo-due ' + (warn ? 'warn' : '') + '">' + dueChip + '</span></li>';
    }
    return '<li class="todo">' +
      '<button class="tick" data-action="done-item" data-type="' + it.type + '" data-kind="' + (it.kind || '') + '" data-i="' + it.i + '" data-oi="' + (it.oi == null ? '' : it.oi) + '" aria-label="完了にする" type="button"></button>' +
      '<div class="todo-txt"><b>' + esc(it.title) + '</b><span>' + esc(it.where) + (it.sub ? ' ・ ' + esc(it.sub) : '') + ' ・ ' + esc(when) + '</span></div>' +
      '<span class="todo-due ' + (warn ? 'warn' : '') + '">' + dueChip + '</span></li>';
  }

  function nextCard(c) {
    var n = nextMnp(c);
    if (!n) {
      return '<section class="card next-card" data-action="edit-mnp-date" role="button" tabindex="0">' +
        '<div class="next-left"><span class="kicker">次のMNP予定</span>' +
        '<b class="next-date">未設定</b>' +
        '<span class="next-note">契約日を入れると180日後を自動計算</span></div>' +
        '<div class="next-count"><b>＋</b><span>設定</span></div></section>';
    }
    var dl = daysLeft(n.date);
    var past = dl != null && dl < 0;
    return '<section class="card next-card" data-action="edit-mnp-date" role="button" tabindex="0">' +
      '<div class="next-left"><span class="kicker">次のMNP予定</span>' +
      '<b class="next-date">' + dateLabel(n.date) + '</b>' +
      '<span class="next-note">' + (n.auto ? '開通日 ' + dateLabel(n.base) + ' ＋180日' : '指定日（タップで変更）') + '</span></div>' +
      '<div class="next-count ' + (past ? 'past' : '') + '"><b>' + (dl == null ? '—' : Math.abs(dl)) + '</b><span>' + (past ? '日経過' : '日後') + '</span></div>' +
      '</section>';
  }

  function lineRow(c, l, i) {
    var open = ui.openLine === i;
    var optCount = (l.options || []).filter(function (o) { return !o.cancelled && (o.cancelDue || optionAutoDate(l, o, c)); }).length;
    var dl = daysLeft(l.expiry);
    var expiryChip = l.expiry ? '<i class="' + (dl != null && dl < 0 ? 'exp' : dl != null && dl <= 7 ? 'warn' : '') + '">期限 ' + shortDate(l.expiry) + (dl != null ? '（' + dueText(l.expiry) + '）' : '') + '</i>' : '';
    var meta = [];
    if (l.number) meta.push(esc(showNumber(l.number)));
    if (l.model) meta.push(esc(l.model));
    var line2 = meta.length ? '<span class="line-2">' + meta.join('<i>・</i>') + '</span>' : '';
    var line3parts = [];
    if (l.reservation) line3parts.push('予約 ' + esc(showReservation(l.reservation)));
    if (expiryChip) line3parts.push(expiryChip);
    var line3 = line3parts.length ? '<span class="line-3">' + line3parts.join(' ') + '</span>' : '';
    return '<article class="line' + (open ? ' open' : '') + '">' +
      '<button class="line-main" data-action="toggle-line" data-i="' + i + '" type="button" aria-expanded="' + open + '">' +
      '<span class="line-no">' + (CIRCLED[i] || (i + 1)) + '</span>' +
      '<span class="line-body">' +
      '<span class="line-1"><b>' + esc(l.contractor || ('回線' + (i + 1))) + '</b>' +
      (l.user && l.user !== l.contractor ? '<em>／' + esc(l.user) + '</em>' : '') +
      '<span class="tag">' + esc(l.carrier || c.toCarrier || 'キャリア未設定') + '</span>' +
      (optCount ? '<span class="tag warn">解除' + optCount + '</span>' : '') + '</span>' +
      line2 + line3 +
      '</span>' +
      '<span class="chev" aria-hidden="true">' + (open ? '⌃' : '⌄') + '</span>' +
      '</button>' +
      (open ? lineEditor(c, l, i) : '') +
      '</article>';
  }

  function lineEditor(c, l, i) {
    var opts = l.options || [];
    return '<div class="line-edit">' +
      '<div class="edit-grid">' +
      fld('キャリア', '<input list="carrier-list" data-line="' + i + '" data-k="carrier" value="' + esc(l.carrier) + '" placeholder="例）UQモバイル" autocomplete="off">') +
      fld('契約者', '<input data-line="' + i + '" data-k="contractor" value="' + esc(l.contractor) + '" placeholder="例）本人" autocomplete="off">') +
      fld('使用者', '<input data-line="' + i + '" data-k="user" value="' + esc(l.user) + '" placeholder="例）家族" autocomplete="off">') +
      fld('電話番号', '<input type="tel" data-line="' + i + '" data-k="number" value="' + esc(l.number) + '" placeholder="090-0000-0000" autocomplete="off">') +
      fld('端末', '<input data-line="' + i + '" data-k="model" value="' + esc(l.model) + '" placeholder="例）iPhone 15" autocomplete="off">') +
      fld('開通日', '<input type="date" data-line="' + i + '" data-k="activateDate" value="' + esc(normDate(l.activateDate)) + '">') +
      fld('MNP予約番号', '<input data-line="' + i + '" data-k="reservation" value="' + esc(l.reservation) + '" placeholder="例）1234-5678-9012" autocomplete="off">', 'span2') +
      fld('有効期限', '<input type="date" data-line="' + i + '" data-k="expiry" value="' + esc(normDate(l.expiry)) + '">') +
      '<div class="fld"><span>予約番号</span><button class="btn small" data-action="copy-res" data-i="' + i + '" type="button">コピー</button></div>' +
      fld('メモ', '<input data-line="' + i + '" data-k="note" value="' + esc(l.note) + '" placeholder="この回線のメモ（任意）" autocomplete="off">', 'span2') +
      '</div>' +
      '<div class="opt-box">' +
      '<div class="opt-head"><span>オプション解除</span><span>' + opts.length + '件</span></div>' +
      (opts.length
        ? opts.map(function (o, oi) {
          var auto = !o.cancelDue && optionAutoDate(l, o, c);
          return '<div class="opt-line' + (o.cancelled ? ' done' : '') + '">' +
            '<span class="opt-name">' + esc(o.name || 'オプション') +
            '<small>' + (o.amount ? yen(o.amount) + '/月' : '') + (o.freeMonths ? '・' + o.freeMonths + 'ヶ月無料' : '') + '</small></span>' +
            '<input type="date" data-optline="' + i + '" data-oi="' + oi + '" data-k="cancelDue" value="' + esc(normDate(o.cancelDue)) + '" aria-label="解除予定日">' +
            (auto ? '<span class="auto">目安 ' + shortDate(auto) + '</span>' : '') +
            '<label class="mini-check"><input type="checkbox" data-optline="' + i + '" data-oi="' + oi + '" data-k="cancelled"' + (o.cancelled ? ' checked' : '') + '> 解除済</label>' +
            '</div>';
        }).join('')
        : '<p class="mini-note">オプションなし（損益計算タブで追加できます）</p>') +
      '</div>' +
      '<div class="line-actions">' +
      '<button class="btn primary" data-action="close-line" type="button">閉じる</button>' +
      '<button class="btn" data-action="open-calc-row" data-i="' + i + '" type="button">損益計算で編集</button>' +
      '</div>' +
      '</div>';
  }

  function fld(label, input, cls) {
    return '<label class="fld' + (cls ? ' ' + cls : '') + '"><span>' + esc(label) + '</span>' + input + '</label>';
  }

  function specialRow(c, r, kind) {
    var isNet = kind === 'net';
    var name = isNet ? 'ネット回線' : 'でんき';
    var icon = isNet ? '🌐' : '⚡';
    var x = rowCalc(r, c.months);
    var has = !!(toNum(r.planBase) || toNum(r.fee) || toNum(r.deviceFirst) || cbOf(r));
    var sub = !has ? '未設定（タップで入力）' : (r.carrier ? r.carrier + ' ・ ' + yen(x.eff) + '/月' : yen(x.eff) + '/月');
    return '<button class="special-row" data-action="open-calc-row" data-kind="' + kind + '" type="button">' +
      '<span class="sp-ico">' + icon + '</span>' +
      '<span class="sp-txt"><b>' + name + '</b><span>' + esc(sub) + '</span></span>' +
      '<span class="chev">›</span></button>';
  }

  /* ---------------------------------------------------------- tab 2: 一覧表 */

  function tblDash() { return '<span class="tbl-muted">—</span>'; }
  function tblText(v, ell) {
    if (isBlank(v)) return tblDash();
    return ell ? '<span class="ell">' + esc(v) + '</span>' : esc(v);
  }
  function tblStack(main, sub, cls) {
    return '<span class="cell2"><b>' + main + '</b>' +
      (sub ? '<small class="' + (cls || '') + '">' + sub + '</small>' : '') + '</span>';
  }
  /* 解除予定日のあるオプション（未解除）を早い順に1件＋残り件数で表示 */
  function optionDueCell(c, r) {
    var dues = [], open = 0;
    (r.options || []).forEach(function (o) {
      if (o.cancelled) return;
      open++;
      var d = o.cancelDue || optionAutoDate(r, o, c);
      if (d) dues.push(d);
    });
    if (dues.length) {
      dues.sort();
      var dl = daysLeft(dues[0]);
      var cls = dl != null && dl < 0 ? 'exp' : (dl != null && dl <= 7 ? 'warn' : '');
      return tblStack(esc(shortDate(dues[0])),
        dues.length > 1 ? 'ほか' + (dues.length - 1) + '件' : (dl != null ? dueText(dues[0]) : ''), cls);
    }
    if (open) return '<span class="tbl-muted">OP' + open + '件</span>';
    return tblDash();
  }
  function hasMonthly(r) {
    return !!(toNum(r.planBase) || toNum(r.deviceMonthly) || toNum(r.otherMonthly) ||
      (r.options && r.options.length) || (r.discounts && r.discounts.length));
  }

  function viewTable() {
    var c = currentCase();
    if (!c) {
      return '<div class="stack">' + emptyState('📊', '一覧にする案件がありません',
        '内蔵の初期データを入れるか、新しい案件を作ってください。',
        [['📦 内蔵の初期データを入れる', 'load-builtin', 'primary'], ['＋ 新しい案件', 'add-case', '']]) + '</div>';
    }
    var t = calcCase(c);
    return '<div class="stack">' +
      '<section class="card table-card">' +
      '<div class="card-head"><h2>9回線 一覧表</h2>' +
      '<div class="head-tools">' +
      (state.mask ? '<span class="pill">🔒 マスク</span>' : '') +
      '<span class="muted-sm">' + (c.lineCount || DEFAULT_LINES) + '台</span>' +
      '</div></div>' +
      '<div class="table-scroll">' + linesTable(c) + '</div>' +
      '<p class="table-note">行をタップすると編集 ・ 横スクロールで全項目</p>' +
      '</section>' +
      '<section class="card table-card">' +
      '<div class="card-head"><h2>損益サマリー</h2>' +
      '<div class="head-fig"><span>利益</span><b class="' + moneyCls(t.profit) + '">' + signedYen(t.profit) + '</b></div>' +
      '</div>' +
      '<div class="table-scroll">' + summaryTable(c) + '</div>' +
      '<p class="table-note">維持費は' + c.months + 'ヶ月分 ・ 行をタップで損益計算へ</p>' +
      '</section>' +
      '</div>';
  }

  function linesTable(c) {
    var h = '<table class="tbl tbl-lines"><thead><tr>' +
      '<th class="c-no">回線</th><th>キャリア</th><th>契約者</th><th>使用者</th><th>電話番号</th>' +
      '<th>端末</th><th>MNP予約番号</th><th class="num">値引後月額</th><th>OP解除予定</th><th>メモ</th>' +
      '</tr></thead><tbody>';

    c.lines.forEach(function (l, i) {
      var x = rowCalc(l, c.months);
      var resCell = tblDash();
      if (l.reservation || l.expiry) {
        var dl = l.expiry ? daysLeft(l.expiry) : null;
        var cls = dl == null ? '' : (dl < 0 ? 'exp' : (dl <= 7 ? 'warn' : ''));
        resCell = tblStack(
          l.reservation ? esc(showReservation(l.reservation)) : '<span class="tbl-muted">期限のみ</span>',
          l.expiry ? '〜' + shortDate(l.expiry) + (dl != null ? '（' + dueText(l.expiry) + '）' : '') : '', cls);
      }
      h += '<tr data-action="open-line" data-i="' + i + '"' + (isActiveLine(l) ? '' : ' class="dim"') + '>' +
        '<td class="c-no">' + (CIRCLED[i] || (i + 1)) + '</td>' +
        '<td>' + tblText(l.carrier) + '</td>' +
        '<td>' + tblText(l.contractor, true) + '</td>' +
        '<td>' + tblText(l.user, true) + '</td>' +
        '<td class="num">' + (l.number ? esc(showNumber(l.number)) : tblDash()) + '</td>' +
        '<td>' + tblText(l.model, true) + '</td>' +
        '<td>' + resCell + '</td>' +
        '<td class="num">' + (hasMonthly(l) ? yen(x.eff) : tblDash()) + '</td>' +
        '<td>' + optionDueCell(c, l) + '</td>' +
        '<td>' + tblText(l.note, true) + '</td>' +
        '</tr>';
    });

    [['net', c.net, '🌐', 'ネット回線'], ['denki', c.denki, '⚡', 'でんき']].forEach(function (p) {
      var kind = p[0], r = p[1], icon = p[2], nm = p[3];
      var x = rowCalc(r, c.months);
      h += '<tr class="tbl-special" data-action="open-calc-row" data-kind="' + kind + '">' +
        '<td class="c-no">' + icon + '</td>' +
        '<td>' + tblText(r.carrier) + '</td>' +
        '<td>' + esc(nm) + '</td>' +
        '<td>' + tblText(r.user, true) + '</td>' +
        '<td class="num">' + (r.number ? esc(showNumber(r.number)) : tblDash()) + '</td>' +
        '<td>' + tblText(r.plan, true) + '</td>' +
        '<td>' + tblDash() + '</td>' +
        '<td class="num">' + (hasMonthly(r) ? yen(x.eff) : tblDash()) + '</td>' +
        '<td>' + optionDueCell(c, r) + '</td>' +
        '<td>' + tblText(r.note, true) + '</td>' +
        '</tr>';
    });

    return h + '</tbody></table>';
  }

  function summaryTable(c) {
    var h = '<table class="tbl tbl-sum"><thead><tr>' +
      '<th class="c-no">回線</th><th class="num">利益</th><th class="num">初期費用</th><th class="num">実質月額</th>' +
      '<th class="num">維持費（' + c.months + 'ヶ月）</th><th class="num">コスト</th><th class="num">現金CB</th><th class="num">ポイントCB</th>' +
      '</tr></thead><tbody>';

    function row(icon, r, attrs, cls) {
      var x = rowCalc(r, c.months);
      return '<tr' + (attrs || '') + (cls ? ' class="' + cls + '"' : '') + '>' +
        '<td class="c-no">' + icon + '</td>' +
        '<td class="num ' + moneyCls(x.profit) + '">' + signedYen(x.profit) + '</td>' +
        '<td class="num">' + yen(x.init) + '</td>' +
        '<td class="num">' + yen(x.eff) + '</td>' +
        '<td class="num">' + yen(x.term) + '</td>' +
        '<td class="num">' + yen(x.cost) + '</td>' +
        '<td class="num">' + yen(x.cbCash) + '</td>' +
        '<td class="num">' + yen(x.cbPoints) + '</td>' +
        '</tr>';
    }

    c.lines.forEach(function (l, i) {
      h += row(CIRCLED[i] || (i + 1), l, ' data-action="open-calc-row" data-i="' + i + '"', isActiveLine(l) ? '' : 'dim');
    });
    h += row('🌐', c.net, ' data-action="open-calc-row" data-kind="net"', 'tbl-special');
    h += row('⚡', c.denki, ' data-action="open-calc-row" data-kind="denki"', 'tbl-special');

    var t = calcCase(c);
    h += '<tr class="total-row"><td class="c-no">合計</td>' +
      '<td class="num ' + moneyCls(t.profit) + '">' + signedYen(t.profit) + '</td>' +
      '<td class="num">' + yen(t.init) + '</td>' +
      '<td class="num">' + yen(t.eff) + '</td>' +
      '<td class="num">' + yen(t.term) + '</td>' +
      '<td class="num">' + yen(t.cost) + '</td>' +
      '<td class="num">' + yen(t.cbCash) + '</td>' +
      '<td class="num">' + yen(t.cbPoints) + '</td></tr>';

    return h + '</tbody></table>';
  }

  /* ------------------------------------------------------------ tab 3 view */

  function selInfo(c) {
    var s = ui.sel || 'line0';
    if (s === 'net' || s === 'denki') {
      var isNet = s === 'net';
      return {
        row: isNet ? c.net : c.denki, kind: s, index: -1,
        label: isNet ? '🌐' : '⚡',
        name: isNet ? 'ネット回線' : 'でんき'
      };
    }
    var m = /^line(\d+)$/.exec(s);
    var i = m ? Number(m[1]) : 0;
    if (!c.lines[i]) i = 0;
    var who = c.lines[i].contractor;
    return {
      row: c.lines[i], kind: 'line', index: i,
      label: CIRCLED[i] || String(i + 1),
      name: '回線' + (i + 1) + (who && who !== '回線' + (i + 1) ? '・' + who : '')
    };
  }

  function rowLabels(kind) {
    if (kind === 'net') return {
      fee: '初期費用（工事費など）', deviceFirst: '機器代（一括）', firstMonth: '初月利用料',
      firstOpt: '初月オプション', firstDiscount: '初月割引', planBase: '月額利用料',
      deviceMonthly: '機器代（分割）', otherInit: '解約金・工事費', otherMonthly: 'その他月額'
    };
    if (kind === 'denki') return {
      fee: '初期費用', deviceFirst: '機器代（一括）', firstMonth: '初月利用料',
      firstOpt: '初月オプション', firstDiscount: '初月割引', planBase: '月額利用料',
      deviceMonthly: '機器代（分割）', otherInit: '解約金・工事費', otherMonthly: 'その他月額'
    };
    return {
      fee: '事務手数料', deviceFirst: '端末代（一括）', firstMonth: '初月プラン料金',
      firstOpt: '初月オプション', firstDiscount: '初月割引', planBase: 'プラン月額',
      deviceMonthly: '端末代（分割）', otherInit: 'その他初期（差額）', otherMonthly: 'その他月額'
    };
  }

  function moneyInput(key, value, extra) {
    return '<input class="inp num" inputmode="decimal" data-row="' + key + '" value="' + esc(val(value)) + '" placeholder="0"' + (extra || '') + '>';
  }

  function viewCalc() {
    var c = currentCase();
    if (!c) {
      return '<div class="stack">' + emptyState('🧮', '計算する案件がありません',
        '内蔵の初期データを入れるか、新しい案件を作ってください。',
        [['📦 内蔵データを入れる', 'load-builtin', 'primary'], ['＋ 新しい案件', 'add-case', '']]) + '</div>';
    }
    var t = calcCase(c);
    var s = selInfo(c);
    var r = s.row;
    var x = rowCalc(r, c.months);
    var L = rowLabels(s.kind);

    return '<div class="stack calc">' +
      '<section class="profit-bar">' +
      '<div class="pb-top">' +
      '<div class="pb-main"><span>トータル利益</span><b id="pv-profit" class="' + moneyCls(t.profit) + '">' + signedYen(t.profit) + '</b></div>' +
      '<div class="pb-side"><span>1回線あたり</span><b id="pv-perline" class="' + moneyCls(t.perLine) + '">' + signedYen(t.perLine) + '</b></div>' +
      '</div>' +
      '<div class="pb-sub"><span>CB <b id="pv-cb">' + yen(t.cb) + '</b></span><span>コスト <b id="pv-cost">' + yen(t.cost) + '</b></span></div>' +
      '</section>' +

      caseCard(c) +

      '<section class="card pick-card">' +
      '<div class="card-head"><h2>編集する回線</h2>' +
      '<div class="head-fig"><span>この回線</span><b class="' + moneyCls(x.profit) + '" id="sel-profit">' + signedYen(x.profit) + '</b></div></div>' +
      '<div class="chips">' +
      c.lines.map(function (l, i) {
        return '<button class="chip' + (ui.sel === 'line' + i ? ' on' : '') + '" data-action="sel" data-sel="line' + i + '" type="button">' + (CIRCLED[i] || (i + 1)) + '</button>';
      }).join('') +
      '<button class="chip' + (ui.sel === 'net' ? ' on' : '') + '" data-action="sel" data-sel="net" type="button">🌐</button>' +
      '<button class="chip' + (ui.sel === 'denki' ? ' on' : '') + '" data-action="sel" data-sel="denki" type="button">⚡</button>' +
      '</div>' +
      '<p class="hint">' + esc(s.name) + ' の費用を下で編集（自動保存）</p>' +
      '</section>' +

      presetCard(c, s) +

      '<section class="card money-card">' +
      '<div class="card-head"><h2>イニシャル</h2><div class="head-fig"><span>小計</span><b id="init-subtotal">' + yen(x.init) + '</b></div></div>' +
      '<div class="money-grid">' +
      moneyFld(L.fee, moneyInput('fee', r.fee)) +
      moneyFld(L.deviceFirst, moneyInput('deviceFirst', r.deviceFirst)) +
      moneyFld(L.firstMonth, moneyInput('firstMonth', r.firstMonth)) +
      moneyFld(L.firstOpt, moneyInput('firstOpt', r.firstOpt)) +
      moneyFld(L.firstDiscount + '（−）', moneyInput('firstDiscount', r.firstDiscount)) +
      moneyFld(L.otherInit, moneyInput('otherInit', r.otherInit)) +
      '</div>' +
      '</section>' +

      '<section class="card money-card">' +
      '<div class="card-head"><h2>ランニング</h2><div class="head-fig"><span>実質維持費</span><b id="run-term">' + yen(x.term) + '</b></div></div>' +
      '<div class="money-grid">' +
      '<label class="fld span2"><span>プラン名</span><input class="inp" data-row="plan" value="' + esc(r.plan) + '" placeholder="例）トクトクプラン2" autocomplete="off"></label>' +
      moneyFld(L.planBase, moneyInput('planBase', r.planBase)) +
      moneyFld(L.deviceMonthly, moneyInput('deviceMonthly', r.deviceMonthly)) +
      moneyFld('その他月額', moneyInput('otherMonthly', r.otherMonthly)) +
      '</div>' +
      '<div class="subhead"><h3>オプション <small id="opt-total">' + (optionTotal(r) ? '+' + yen(optionTotal(r)) + '/月' : '') + '</small></h3>' +
      '<button class="mini-btn" data-action="add-option" type="button">＋ 追加</button></div>' +
      (r.options && r.options.length
        ? '<div class="item-list">' + r.options.map(function (o, oi) { return optionItem(o, oi); }).join('') + '</div>'
        : '<p class="mini-note">なし（プリセットから1タップで追加できます）</p>') +
      '<div class="subhead"><h3>割引 <small id="disc-total">' + (discountTotal(r) ? signedYen(discountTotal(r)) + '/月' : '') + '</small></h3>' +
      '<button class="mini-btn" data-action="add-discount" type="button">＋ 追加</button></div>' +
      (r.discounts && r.discounts.length
        ? '<div class="item-list">' + r.discounts.map(function (d, di) { return discountItem(d, di); }).join('') + '</div>'
        : '<p class="mini-note">なし（光セット・カード割などはプリセットから）</p>') +
      '<div class="term-box"><span>' + (c.months) + 'ヶ月の実質維持費<small>オプション無料分を自動控除</small></span><b id="run-total">' + yen(x.term) + '</b>' +
      (x.free ? '<em id="run-free">無料分 −' + yen(x.free) + '</em>' : '<em id="run-free"></em>') + '</div>' +
      '</section>' +

      '<section class="card money-card">' +
      '<div class="card-head"><h2>キャッシュバック</h2><b class="head-money" id="cb-sum">' + yen(x.cb) + '</b></div>' +
      '<div class="money-grid">' +
      moneyFld('現金CB', moneyInput('cbCash', r.cbCash)) +
      moneyFld('ポイントCB', moneyInput('cbPoints', r.cbPoints)) +
      '</div>' +
      '<p class="hint">ポイントは PayPay / au PAY / dポイント などをまとめて入力</p>' +
      '<details class="adv"><summary>端末売却益</summary><div class="money-grid">' +
      moneyFld('売却益', moneyInput('saleProfit', r.saleProfit)) +
      '</div></details>' +
      '</section>' +

      memoCard(c, r, s) +

      totalCard(c, t) +
      '</div>';
  }

  function moneyFld(label, input) {
    return '<label class="fld"><span>' + esc(label) + '</span>' + input + '</label>';
  }

  function caseCard(c) {
    var sel = '<select id="case-select" class="inp" aria-label="案件を切り替え">' + state.cases.map(function (x) {
      return '<option value="' + x.id + '"' + (x.id === c.id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
    }).join('') + '</select>';
    var carriers = '<option value="">未設定</option>' + carrierNames().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === c.toCarrier ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
    var froms = '<option value="">未設定</option>' + carrierNames().map(function (n) {
      return '<option value="' + esc(n) + '"' + (n === c.fromCarrier ? ' selected' : '') + '>' + esc(n) + '</option>';
    }).join('');
    return '<section class="card case-card">' +
      '<div class="card-head"><h2>案件</h2>' +
      (state.cases.length > 1 ? sel : '<span class="muted-sm">' + esc(c.status) + '</span>') +
      '</div>' +
      '<div class="route-grid">' +
      '<label class="fld"><span>乗り換え元</span><select class="inp" data-case="fromCarrier">' + froms + '</select></label>' +
      '<span class="route-arrow" aria-hidden="true">→</span>' +
      '<label class="fld"><span>乗り換え先</span><select class="inp" data-case="toCarrier">' + carriers + '</select></label>' +
      '</div>' +
      '<div class="three-grid">' +
      '<label class="fld"><span>契約日</span><input class="inp" type="date" data-case="contractDate" value="' + esc(normDate(c.contractDate)) + '"></label>' +
      '<label class="fld"><span>回線数（台）</span><input class="inp num" inputmode="numeric" data-case="lineCount" value="' + esc(val(c.lineCount)) + '"></label>' +
      '<label class="fld"><span>最低維持（ヶ月）</span><input class="inp num" inputmode="numeric" data-case="months" value="' + esc(val(c.months)) + '"></label>' +
      '</div>' +
      '<p class="hint">維持月数は初期値7ヶ月。変えると下の利益がすぐ再計算されます。</p>' +
      '</section>';
  }

  function presetCard(c, s) {
    return '<section class="card preset-card">' +
      '<div class="card-head"><h2>プリセットから入れる</h2><span class="muted-sm">2026年12月</span></div>' +
      '<p class="hint">' + esc(s.label + ' ' + s.name) + ' に、プラン・オプション・割引・事務手数料を1タップで挿入</p>' +
      '<div class="carrier-grid">' +
      CARRIERS.filter(function (x) { return x.name !== 'その他'; }).map(function (x) {
        return '<button class="carrier-btn" data-action="open-preset" data-carrier="' + esc(x.name) + '" type="button">' +
          '<b>' + esc(x.short) + '</b><span>' + x.plans.length + 'プラン</span></button>';
      }).join('') +
      '</div></section>';
  }

  function optionItem(o, i) {
    return '<div class="item' + (o.cancelled ? ' done' : '') + '">' +
      '<div class="item-row">' +
      '<input class="inp" data-opt="' + i + '" data-k="name" value="' + esc(o.name) + '" placeholder="オプション名" autocomplete="off">' +
      '<input class="inp num" inputmode="decimal" data-opt="' + i + '" data-k="amount" value="' + esc(val(o.amount)) + '" placeholder="月額" aria-label="月額">' +
      '<input class="inp num" inputmode="numeric" data-opt="' + i + '" data-k="freeMonths" value="' + esc(val(o.freeMonths)) + '" placeholder="無料" aria-label="無料期間（ヶ月）">' +
      '<button class="del" data-action="del-option" data-i="' + i + '" type="button" aria-label="削除">✕</button>' +
      '</div>' +
      '<div class="item-row sub">' +
      '<span class="mini-k">解除予定</span>' +
      '<input class="inp" type="date" data-opt="' + i + '" data-k="cancelDue" value="' + esc(normDate(o.cancelDue)) + '" aria-label="解除予定日">' +
      '<label class="mini-check"><input type="checkbox" data-opt="' + i + '" data-k="cancelled"' + (o.cancelled ? ' checked' : '') + '> 解除済</label>' +
      '</div></div>';
  }

  function discountItem(d, i) {
    return '<div class="item">' +
      '<div class="item-row">' +
      '<input class="inp" data-disc="' + i + '" data-k="name" value="' + esc(d.name) + '" placeholder="割引名" autocomplete="off">' +
      '<input class="inp num" inputmode="decimal" data-disc="' + i + '" data-k="amount" value="' + esc(val(d.amount)) + '" placeholder="-1,100" aria-label="割引額">' +
      '<button class="del" data-action="del-discount" data-i="' + i + '" type="button" aria-label="削除">✕</button>' +
      '</div>' +
      '<div class="item-row sub"><input class="inp" data-disc="' + i + '" data-k="cond" value="' + esc(d.cond) + '" placeholder="適用条件メモ（例：auひかり加入）" autocomplete="off"></div>' +
      '</div>';
  }

  function memoCard(c, r, s) {
    return '<section class="card">' +
      '<div class="card-head"><h2>契約後やることメモ</h2></div>' +
      '<label class="fld"><span>メモ</span><textarea class="inp" data-case="memo" rows="3" placeholder="例）増量OPは12/10までに解除／CBは3ヶ月後に入金確認">' + esc(c.memo) + '</textarea></label>' +
      '<label class="fld"><span>' + esc(s.name) + ' のメモ</span><input class="inp" data-row="note" value="' + esc(r.note) + '" placeholder="この回線のメモ（任意）" autocomplete="off"></label>' +
      '<div class="two-grid">' +
      '<label class="fld"><span>CB受取予定日</span><input class="inp" type="date" data-case="cbDue" value="' + esc(normDate(c.cbDue)) + '"></label>' +
      '<label class="switch-line"><span>CB受取済</span><input type="checkbox" data-case="cbReceived"' + (c.cbReceived ? ' checked' : '') + '><i class="track"></i></label>' +
      '</div>' +
      '</section>';
  }

  function totalCard(c, t) {
    return '<section class="card total-card">' +
      '<div class="card-head"><h2>合計</h2><span class="muted-sm">' + t.lineCount + '回線＋ネット・でんき</span></div>' +
      '<div class="kv-list">' +
      '<div><span>イニシャル合計</span><b id="tot-init">' + yen(t.init) + '</b></div>' +
      '<div><span>実質維持費（' + c.months + 'ヶ月）</span><b id="tot-term">' + yen(t.term) + '</b></div>' +
      '<div><span>総コスト</span><b id="tot-cost">' + yen(t.cost) + '</b></div>' +
      '<div><span>現金CB</span><b id="tot-cbcash">' + yen(t.cbCash) + '</b></div>' +
      '<div><span>ポイントCB</span><b id="tot-cbpoints">' + yen(t.cbPoints) + '</b></div>' +
      (t.sale ? '<div><span>端末売却益</span><b id="tot-sale">' + yen(t.sale) + '</b></div>' : '') +
      '<div class="strong"><span>トータル利益</span><b id="tot-profit" class="' + moneyCls(t.profit) + '">' + signedYen(t.profit) + '</b></div>' +
      '</div>' +
      '<p class="hint">＝（現金CB＋ポイントCB＋売却益）−（イニシャル＋' + c.months + 'ヶ月の実質維持費）</p>' +
      '</section>';
  }

  /* ------------------------------------------------------- live recalculation */

  function refreshLive() {
    var c = currentCase(); if (!c) return;
    var t = calcCase(c);
    var s = selInfo(c);
    var x = rowCalc(s.row, c.months);
    var p = document.getElementById('pv-profit');
    if (p) { p.textContent = signedYen(t.profit); p.className = moneyCls(t.profit); }
    var pl = document.getElementById('pv-perline');
    if (pl) { pl.textContent = signedYen(t.perLine); pl.className = moneyCls(t.perLine); }
    setText('pv-cb', yen(t.cb));
    setText('pv-cost', yen(t.cost));
    var sp = document.getElementById('sel-profit');
    if (sp) { sp.textContent = signedYen(x.profit); sp.className = moneyCls(x.profit); }
    setText('init-subtotal', yen(x.init));
    setText('run-term', yen(x.term));
    setText('run-total', yen(x.term));
    setText('opt-total', optionTotal(s.row) ? '+' + yen(optionTotal(s.row)) + '/月' : '');
    setText('disc-total', discountTotal(s.row) ? signedYen(discountTotal(s.row)) + '/月' : '');
    setText('cb-sum', yen(x.cb));
    setText('tot-init', yen(t.init));
    setText('tot-term', yen(t.term));
    setText('tot-cost', yen(t.cost));
    setText('tot-cbcash', yen(t.cbCash));
    setText('tot-cbpoints', yen(t.cbPoints));
    setText('tot-profit', signedYen(t.profit));
    var tp = document.getElementById('tot-profit');
    if (tp) tp.className = moneyCls(t.profit);
    var totSale = document.getElementById('tot-sale');
    if (totSale) totSale.textContent = yen(t.sale);
    var freeEl = document.getElementById('run-free');
    if (freeEl) freeEl.textContent = x.free ? '無料分 −' + yen(x.free) : '';
  }

  /* ---------------------------------------------------------------- sheets */

  function openSheet(html) {
    var sheet = $('#sheet');
    sheet.innerHTML = '<div class="sheet-grip"></div>' + html;
    sheet.hidden = false;
    $('#overlay').hidden = false;
    document.body.style.overflow = 'hidden';
    sheet.scrollTop = 0;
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
    var changed = !!ui.sheetChanged;
    ui.sheet = null;
    ui.preset = null;
    ui.sheetChanged = false;
    if (changed) render();
  }
  function rerenderSheet(html) {
    var sheet = $('#sheet');
    var top = sheet.scrollTop;
    sheet.innerHTML = '<div class="sheet-grip"></div>' + html;
    sheet.scrollTop = top;
  }
  function sheetActions(saveLabel) {
    return '<div class="sheet-actions">' +
      '<button class="btn" data-action="close-sheet" type="button">閉じる</button>' +
      (saveLabel ? '<button class="btn primary" data-action="sheet-save" type="button">' + esc(saveLabel) + '</button>' : '') +
      '</div>';
  }

  /* 設定 */
  function openSettings() {
    ui.sheet = { type: 'settings' };
    openSheet('<h2 id="sheet-title">設定</h2><p class="sub">データはこの端末の中だけに保存されます</p>' +
      '<div class="set-list">' +
      '<div class="set-row"><div class="set-txt"><b>番号をマスク表示</b><span>一覧では電話番号・予約番号を伏せます</span></div>' +
      '<label class="switch"><input type="checkbox" id="set-mask"' + (state.mask ? ' checked' : '') + '><i class="track"></i></label></div>' +
      '<button class="set-row tap" data-action="export-json" type="button"><span class="ico">📤</span><div class="set-txt"><b>バックアップを書き出す</b><span>全案件をJSONファイルに保存</span></div><span class="chev">›</span></button>' +
      '<button class="set-row tap" data-action="import-json" type="button"><span class="ico">📂</span><div class="set-txt"><b>バックアップから復元</b><span>JSONファイルを読み込み</span></div><span class="chev">›</span></button>' +
      '<button class="set-row tap" data-action="import-csv" type="button"><span class="ico">📥</span><div class="set-txt"><b>CSVを読み込む</b><span>スプレッドシートから入れ替えるとき（補助）</span></div><span class="chev">›</span></button>' +
      '</div>' +
      '<div class="set-list">' +
      '<button class="set-row tap" data-action="add-case" type="button"><span class="ico">＋</span><div class="set-txt"><b>新しい案件を作る</b><span>空の9回線＋ネット＋でんき</span></div><span class="chev">›</span></button>' +
      '<button class="set-row tap" data-action="del-case" type="button"><span class="ico">🗑</span><div class="set-txt"><b>この案件を削除</b><span>「' + esc(currentCase() ? currentCase().name : '') + '」</span></div><span class="chev">›</span></button>' +
      '<button class="set-row tap danger" data-action="clear-all" type="button"><span class="ico">♻️</span><div class="set-txt"><b>全データ初期化</b><span>内蔵の初期データ（直近1案件）に戻す</span></div><span class="chev">›</span></button>' +
      '</div>' +
      '<p class="sheet-note">アプリ v' + APP_VERSION + '／データは端末のブラウザ内（localStorage）にだけ自動保存されます。機種変更の前はバックアップを書き出してください。</p>' +
      sheetActions());
  }

  /* プリセット挿入 */
  function openPreset(name) {
    var c = currentCase(); if (!c) return;
    ui.preset = name;
    ui.sheet = { type: 'preset' };
    openSheet(presetBody(name));
  }

  function presetBody(name) {
    var c = currentCase();
    var s = selInfo(c);
    var r = s.row;
    var p = carrierPreset(name);
    if (!p) return '<h2 id="sheet-title">プリセット</h2>';
    var applied = function (kind, item) {
      if (kind === 'plan') return r.plan === item.name && toNum(r.planBase) === toNum(item.price);
      if (kind === 'opt') return (r.options || []).some(function (o) { return o.name === item.name; });
      return (r.discounts || []).some(function (d) { return d.name === item.name; });
    };
    var h = '<h2 id="sheet-title">' + esc(p.name) + ' プリセット</h2>' +
      '<p class="sub">' + esc(s.label + ' ' + s.name) + ' に入れる項目をタップ（2026年12月・税込の目安）</p>';

    h += '<div class="preset-sec"><h3>プラン</h3><div class="p-list">' +
      p.plans.map(function (pl, i) {
        var on = applied('plan', pl);
        return '<div class="p-row' + (on ? ' on' : '') + '">' +
          '<div class="p-txt"><b>' + esc(pl.name) + '</b><span>' + (pl.price != null ? yen(pl.price) + '/月' : '料金を入力') + '</span></div>' +
          '<button class="p-btn' + (on ? ' done' : '') + '" data-action="preset-plan" data-i="' + i + '" type="button">' + (on ? '✓' : '入れる') + '</button>' +
          '</div>';
      }).join('') + '</div></div>';

    if (p.options.length) {
      h += '<div class="preset-sec"><h3>オプション</h3><div class="p-list">' +
        p.options.map(function (op, i) {
          var on = applied('opt', op);
          return '<div class="p-row' + (on ? ' on' : '') + '">' +
            '<div class="p-txt"><b>' + esc(op.name) + '</b><span>' + yen(op.amount) + '/月' + (op.freeMonths ? '・' + op.freeMonths + 'ヶ月無料' : '') + '</span></div>' +
            '<button class="p-btn' + (on ? ' done' : '') + '" data-action="preset-opt" data-i="' + i + '" type="button">' + (on ? '✓' : '＋') + '</button>' +
            '</div>';
        }).join('') + '</div></div>';
    }

    if (p.discounts.length) {
      h += '<div class="preset-sec"><h3>割引</h3><div class="p-list">' +
        p.discounts.map(function (d, i) {
          var on = applied('disc', d);
          return '<div class="p-row' + (on ? ' on' : '') + '">' +
            '<div class="p-txt"><b>' + esc(d.name) + '</b><span>' + signedYen(d.amount) + '/月' + (d.cond ? '・' + esc(d.cond) : '') + '</span></div>' +
            '<button class="p-btn' + (on ? ' done' : '') + '" data-action="preset-disc" data-i="' + i + '" type="button">' + (on ? '✓' : '＋') + '</button>' +
            '</div>';
        }).join('') + '</div></div>';
    }

    if (p.fees.length) {
      h += '<div class="preset-sec"><h3>事務手数料</h3><div class="p-list">' +
        p.fees.map(function (f, i) {
          return '<div class="p-row">' +
            '<div class="p-txt"><b>' + esc(f.label) + '</b><span>' + yen(f.amount) + '</span></div>' +
            '<button class="p-btn" data-action="preset-fee" data-i="' + i + '" type="button">入れる</button>' +
            '</div>';
        }).join('') + '</div></div>';
    }

    h += '<p class="sheet-note">金額・条件は目安です。入れたあと、この画面の下の欄で自由に編集できます。</p>';
    h += sheetActions();
    return h;
  }

  function refreshPreset() {
    if (!ui.preset) return;
    rerenderSheet(presetBody(ui.preset));
  }

  /* 次のMNP予定 */
  function openMnpDate() {
    var c = currentCase(); if (!c) return;
    ui.sheet = { type: 'mnp' };
    var n = nextMnp(c);
    openSheet('<h2 id="sheet-title">次のMNP予定</h2><p class="sub">次回の乗り換え目安日を決めます</p>' +
      '<label class="fld"><span>指定日（空欄なら開通日＋180日で自動）</span>' +
      '<input class="inp" type="date" id="mnp-date" value="' + esc(normDate(c.nextMnpDate)) + '"></label>' +
      '<p class="hint">' + (n ? (n.auto ? 'いまは開通日 ' + dateLabel(n.base) + ' ＋180日 → ' + dateLabel(n.date) + ' で計算中' : 'いまは指定日 ' + dateLabel(n.date) + ' を使用中') : '契約日（開通日）を入れると自動計算されます') + '</p>' +
      '<div class="btn-row" style="margin-top:14px">' +
      '<button class="btn" data-action="clear-mnp-date" type="button">自動に戻す</button>' +
      '<button class="btn primary" data-action="save-mnp-date" type="button">保存</button></div>');
  }

  /* ---------------------------------------------------------------- actions */

  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-action]');
    if (!t) return;
    var a = t.dataset.action;
    var c = currentCase();

    if (a === 'tab') { ui.tab = t.dataset.tab; render(); window.scrollTo(0, 0); return; }
    if (a === 'open-settings') { openSettings(); return; }
    if (a === 'close-sheet') { closeSheet(); return; }

    if (a === 'toggle-line') {
      var i = Number(t.dataset.i);
      ui.openLine = ui.openLine === i ? null : i;
      render();
      if (ui.openLine != null) {
        var el = $('.line.open');
        if (el) el.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (a === 'close-line') { ui.openLine = null; render(); return; }
    if (a === 'open-line') {
      ui.tab = 'lines'; ui.openLine = Number(t.dataset.i); render();
      var le = $('.line.open'); if (le) le.scrollIntoView({ block: 'center' });
      return;
    }
    if (a === 'open-calc-row') {
      var kind = t.dataset.kind;
      if (kind) ui.sel = kind; else ui.sel = 'line' + Number(t.dataset.i);
      ui.tab = 'calc'; render(); window.scrollTo(0, 0);
      return;
    }
    if (a === 'sel') { ui.sel = t.dataset.sel; render(); return; }

    if (a === 'done-item') {
      var type = t.dataset.type;
      if (!c) return;
      if (type === 'opt') {
        var row = t.dataset.kind === 'net' ? c.net : t.dataset.kind === 'denki' ? c.denki : c.lines[Number(t.dataset.i)];
        var o = row && row.options && row.options[Number(t.dataset.oi)];
        if (o) { o.cancelled = true; touch(c); save(); render(); toast('解除済みにしました'); }
      } else if (type === 'cb') {
        c.cbReceived = true; touch(c); save(); render(); toast('CB受取済みにしました');
      }
      return;
    }

    if (a === 'copy-all-res') {
      if (!c) return;
      var lines = c.lines.map(function (l, i) {
        return (CIRCLED[i] || (i + 1)) + ' ' + (l.contractor || '') + ' ' + (l.reservation || 'なし') + (l.expiry ? '（〜' + dateLabel(l.expiry) + '）' : '');
      });
      copyText(lines.join('\n'), '9回線分の予約番号をコピーしました');
      return;
    }
    if (a === 'copy-res') {
      if (!c) return;
      var li = Number(t.dataset.i);
      var line = c.lines[li];
      if (line) copyText(line.reservation, '予約番号をコピーしました');
      return;
    }

    if (a === 'edit-mnp-date') { openMnpDate(); return; }
    if (a === 'save-mnp-date') {
      var el = $('#mnp-date');
      if (c && el) { c.nextMnpDate = normDate(el.value); touch(c); save(); closeSheet(); render(); toast('次のMNP予定を保存しました'); }
      return;
    }
    if (a === 'clear-mnp-date') {
      if (c) { c.nextMnpDate = ''; touch(c); save(); closeSheet(); render(); toast('自動計算に戻しました'); }
      return;
    }

    if (a === 'open-preset') { openPreset(t.dataset.carrier); return; }
    if (a === 'preset-plan') {
      if (!c || !ui.preset) return;
      var pp = carrierPreset(ui.preset);
      var plan = pp && pp.plans[Number(t.dataset.i)];
      if (!plan) return;
      var sr = selInfo(c);
      if (!sr.row.carrier) sr.row.carrier = ui.preset;
      sr.row.plan = plan.name;
      if (plan.price != null) sr.row.planBase = plan.price;
      if (!sr.row.activateDate && c.contractDate) sr.row.activateDate = c.contractDate;
      touch(c); save(); ui.sheetChanged = true; refreshPreset(); render(); toast(plan.name + ' を入れました');
      return;
    }
    if (a === 'preset-opt') {
      if (!c || !ui.preset) return;
      var po = carrierPreset(ui.preset);
      var opt = po && po.options[Number(t.dataset.i)];
      if (!opt) return;
      var so = selInfo(c);
      so.row.options = so.row.options || [];
      if (so.row.options.some(function (o2) { return o2.name === opt.name; })) { toast('すでに入っています'); return; }
      so.row.options.push({ id: uid(), name: opt.name, amount: opt.amount, freeMonths: opt.freeMonths || 0, cancelDue: '', cancelled: false });
      touch(c); save(); ui.sheetChanged = true; refreshPreset(); render(); toast(opt.name + ' を追加しました');
      return;
    }
    if (a === 'preset-disc') {
      if (!c || !ui.preset) return;
      var pd = carrierPreset(ui.preset);
      var disc = pd && pd.discounts[Number(t.dataset.i)];
      if (!disc) return;
      var sd = selInfo(c);
      sd.row.discounts = sd.row.discounts || [];
      if (sd.row.discounts.some(function (d2) { return d2.name === disc.name; })) { toast('すでに入っています'); return; }
      sd.row.discounts.push({ id: uid(), name: disc.name, amount: disc.amount, cond: disc.cond || '' });
      touch(c); save(); ui.sheetChanged = true; refreshPreset(); render(); toast(disc.name + ' を追加しました');
      return;
    }
    if (a === 'preset-fee') {
      if (!c || !ui.preset) return;
      var pf = carrierPreset(ui.preset);
      var fee = pf && pf.fees[Number(t.dataset.i)];
      if (!fee) return;
      var sf = selInfo(c);
      sf.row.fee = fee.amount;
      touch(c); save(); ui.sheetChanged = true; refreshPreset(); render(); toast('事務手数料 ' + yen(fee.amount) + ' を入れました');
      return;
    }

    if (a === 'add-option') {
      if (!c) return;
      var rt = selInfo(c).row;
      rt.options = rt.options || [];
      rt.options.push({ id: uid(), name: '', amount: 0, freeMonths: 0, cancelDue: '', cancelled: false });
      touch(c); save(); render();
      var last = $$('[data-opt][data-k="name"]').pop();
      if (last) setTimeout(function () { last.focus(); }, 30);
      return;
    }
    if (a === 'del-option') {
      if (!c) return;
      var ro = selInfo(c).row;
      if (ro.options) ro.options.splice(Number(t.dataset.i), 1);
      touch(c); save(); render(); return;
    }
    if (a === 'add-discount') {
      if (!c) return;
      var rd = selInfo(c).row;
      rd.discounts = rd.discounts || [];
      rd.discounts.push({ id: uid(), name: '', amount: -1000, cond: '' });
      touch(c); save(); render();
      var lastD = $$('[data-disc][data-k="name"]').pop();
      if (lastD) setTimeout(function () { lastD.focus(); }, 30);
      return;
    }
    if (a === 'del-discount') {
      if (!c) return;
      var rd0 = selInfo(c).row;
      if (rd0.discounts) rd0.discounts.splice(Number(t.dataset.i), 1);
      touch(c); save(); render(); return;
    }

    if (a === 'export-json') { exportJson(); return; }
    if (a === 'import-json') { $('#json-input').click(); return; }
    if (a === 'import-csv') { $('#csv-input').click(); return; }
    if (a === 'load-builtin') { loadBuiltin(); return; }
    if (a === 'add-case') { createCase(); return; }
    if (a === 'del-case') { deleteCase(); return; }
    if (a === 'clear-all') { clearAll(); return; }
  });

  /* 入力（モデルに即時反映→自動保存、画面は数字だけ更新） */
  document.addEventListener('input', function (e) {
    var t = e.target;
    var c = currentCase(); if (!c) return;

    if (t.dataset.case != null) {
      var k = t.dataset.case;
      if (k === 'lineCount' || k === 'months') {
        c[k] = clamp(toNum(t.value) || (k === 'months' ? DEFAULT_MONTHS : DEFAULT_LINES), 1, k === 'months' ? MAX_MONTHS : DEFAULT_LINES + 3);
      } else if (k === 'cbReceived') {
        c.cbReceived = t.checked;
      } else {
        c[k] = t.value;
      }
      touch(c); save(); refreshLive();
      return;
    }

    if (t.dataset.line != null) {
      var li = Number(t.dataset.line);
      var l = c.lines[li]; if (!l) return;
      var k2 = t.dataset.k;
      l[k2] = t.value;
      if (k2 === 'expiry' || k2 === 'activateDate') l[k2] = normDate(t.value);
      touch(c); save();
      return;
    }

    if (t.dataset.optline != null) {
      var oi2 = Number(t.dataset.oi);
      var rowO = c.lines[Number(t.dataset.optline)];
      var o2 = rowO && rowO.options && rowO.options[oi2];
      if (!o2) return;
      if (t.dataset.k === 'cancelled') o2.cancelled = t.checked;
      else o2[t.dataset.k] = t.dataset.k === 'cancelDue' ? normDate(t.value) : t.value;
      touch(c); save();
      return;
    }

    if (ui.tab === 'calc') {
      var sr = selInfo(c);
      if (t.dataset.row != null) {
        sr.row[t.dataset.row] = t.value;
        touch(c); save(); refreshLive();
        return;
      }
      if (t.dataset.opt != null) {
        var op = sr.row.options[Number(t.dataset.opt)];
        if (!op) return;
        if (t.dataset.k === 'cancelled') op.cancelled = t.checked;
        else op[t.dataset.k] = t.dataset.k === 'cancelDue' ? normDate(t.value) : t.value;
        touch(c); save(); refreshLive();
        return;
      }
      if (t.dataset.disc != null) {
        var dp = sr.row.discounts[Number(t.dataset.disc)];
        if (!dp) return;
        dp[t.dataset.k] = t.value;
        touch(c); save(); refreshLive();
        return;
      }
    }

    if (t.id === 'mnp-date' && ui.sheet && ui.sheet.type === 'mnp') return;
  });

  /* 変更（select・チェック・日付の確定） */
  document.addEventListener('change', function (e) {
    var t = e.target;

    if (t.id === 'set-mask') {
      state.mask = t.checked; save(); render(); return;
    }

    var c = currentCase(); if (!c) return;

    if (t.id === 'case-select') {
      state.currentId = t.value; ui.openLine = null; save(); render(); return;
    }
    if (t.id === 'mnp-date' && ui.sheet && ui.sheet.type === 'mnp') return;

    var needsRender = t.tagName === 'SELECT' || t.type === 'date' || t.type === 'checkbox';

    if (t.dataset.case != null) {
      var k = t.dataset.case;
      if (k === 'contractDate') c.contractDate = normDate(t.value);
      else if (k === 'cbDue') c.cbDue = normDate(t.value);
      else if (k === 'cbReceived') c.cbReceived = t.checked;
      else if (k === 'lineCount' || k === 'months') c[k] = clamp(toNum(t.value) || (k === 'months' ? DEFAULT_MONTHS : DEFAULT_LINES), 1, k === 'months' ? MAX_MONTHS : DEFAULT_LINES + 3);
      else c[k] = t.value;
      touch(c); save();
      if (needsRender || k === 'lineCount' || k === 'months') render();
      return;
    }

    if (t.dataset.line != null) {
      var l = c.lines[Number(t.dataset.line)];
      if (l) {
        if (t.dataset.k === 'expiry' || t.dataset.k === 'activateDate') l[t.dataset.k] = normDate(t.value);
        else l[t.dataset.k] = t.value;
        touch(c); save();
        if (needsRender) render();
      }
      return;
    }

    if (t.dataset.optline != null) {
      var rowO = c.lines[Number(t.dataset.optline)];
      var o = rowO && rowO.options && rowO.options[Number(t.dataset.oi)];
      if (o) {
        if (t.dataset.k === 'cancelled') o.cancelled = t.checked;
        else o[t.dataset.k] = t.dataset.k === 'cancelDue' ? normDate(t.value) : t.value;
        touch(c); save();
        if (needsRender) render();
      }
      return;
    }

    if (ui.tab === 'calc') {
      var sr = selInfo(c);
      if (t.dataset.opt != null) {
        var op = sr.row.options && sr.row.options[Number(t.dataset.opt)];
        if (op) {
          if (t.dataset.k === 'cancelled') op.cancelled = t.checked;
          else op[t.dataset.k] = t.dataset.k === 'cancelDue' ? normDate(t.value) : t.value;
          touch(c); save();
          if (needsRender) render();
        }
        return;
      }
      if (t.dataset.disc != null) {
        var dp = sr.row.discounts && sr.row.discounts[Number(t.dataset.disc)];
        if (dp) { dp[t.dataset.k] = t.value; touch(c); save(); if (needsRender) render(); }
        return;
      }
      if (t.dataset.row != null) { refreshLive(); return; }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      if (!$('#sheet').hidden) closeSheet();
      else if (ui.openLine != null) { ui.openLine = null; render(); }
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('.next-card[role="button"]')) {
      e.preventDefault(); openMnpDate();
    }
  });
  $('#overlay').addEventListener('click', closeSheet);

  /* --------------------------------------------------------------- clipboard */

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

  /* ------------------------------------------------------------ case actions */

  function createCase() {
    var c = newCase('新しい案件');
    state.cases.unshift(c);
    state.currentId = c.id;
    ui.sel = 'line0'; ui.openLine = null;
    save();
    if (!$('#sheet').hidden) { ui.sheetChanged = false; closeSheet(); }
    ui.tab = 'calc';
    render();
    toast('新しい案件を作りました');
  }

  function deleteCase() {
    var c = currentCase(); if (!c) return;
    if (state.cases.length <= 1) {
      if (!window.confirm('最後の案件です。削除すると内蔵の初期データ（直近1案件）に戻ります。よろしいですか？\n（先にJSONバックアップを取っておくと安心です）')) return;
      clearAll();
      return;
    }
    if (!window.confirm('「' + c.name + '」を削除します。元に戻せません。よろしいですか？')) return;
    state.cases = state.cases.filter(function (x) { return x.id !== c.id; });
    state.currentId = state.cases[0].id;
    ui.openLine = null;
    save();
    if (!$('#sheet').hidden) { ui.sheetChanged = false; closeSheet(); }
    render(); toast('削除しました');
  }

  /* ------------------------------------------------------------ CSV import */

  function decodeBuffer(buf) {
    if (typeof buf === 'string') return buf;
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buf); }
    catch (e) {
      try { return new TextDecoder('shift_jis').decode(buf); }
      catch (e2) { return new TextDecoder('utf-8').decode(buf); }
    }
  }

  function parseCSV(text) {
    if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
    var rows = [], row = [], field = '', inQ = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (inQ) {
        if (ch === '"') {
          if (text[i + 1] === '"') { field += '"'; i++; } else inQ = false;
        } else field += ch;
      } else {
        if (ch === '"') inQ = true;
        else if (ch === ',') { row.push(field); field = ''; }
        else if (ch === '\n') { row.push(field); field = ''; rows.push(row); row = []; }
        else if (ch === '\r') { }
        else field += ch;
      }
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }

  function mapHeader(cells) {
    var m = { labels: {} };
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
      else if (/^値引き①/.test(c)) { m.d1 = i; m.labels.d1 = c; }
      else if (/^値引き②/.test(c)) { m.d2 = i; m.labels.d2 = c; }
      else if (/^値引き③/.test(c)) { m.d3 = i; m.labels.d3 = c; }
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
        cur = { name: first, lines: [], net: null, denki: null, header: null, sheetTotal: null };
        raw.push(cur);
        header = null; body = false;
        return;
      }
      if (!cur) return;
      if (r[1].trim() === '契約者') {
        header = mapHeader(r);
        cur.header = header;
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
      item.planBase = num(g('monthly')) || 0;
      item.deviceMonthly = num(g('deviceMonthly')) || 0;
      item.fee = num(g('fee')) || 0;
      item.deviceFirst = num(g('deviceFirst')) || 0;
      item.firstMonth = num(g('firstMonth')) || 0;
      item.cbCash = num(g('cb')) || 0;
      [['d1', '値引き①'], ['d2', '値引き②'], ['d3', '値引き③']].forEach(function (pair) {
        var dv = num(g(pair[0]));
        if (dv != null && dv !== 0) {
          item.discounts.push({ id: uid(), name: header.labels[pair[0]] || pair[1], amount: -Math.abs(dv), cond: '' });
        }
      });
      item._statedInit = num(g('init'));
      item._statedEff = num(g('effMonthly'));
      if (kind === 'net') cur.net = item;
      else if (kind === 'denki') cur.denki = item;
      else cur.lines.push(item);
    });

    if (!raw.length) throw new Error('案件ブロックが見つかりませんでした（1列目が案件名の行が必要です）');

    var cases = raw.map(function (rc) {
      var lines = rc.lines.slice(0, DEFAULT_LINES);
      while (lines.length < DEFAULT_LINES) lines.push(emptyRow('line'));
      return {
        id: uid(), name: rc.name, months: DEFAULT_MONTHS,
        createdAt: Date.now(), updatedAt: Date.now(),
        fromCarrier: '', toCarrier: '', shop: '', contractDate: '', status: '検討中',
        cbDue: '', cbReceived: false,
        lines: lines,
        net: rc.net || emptyRow('net'),
        denki: rc.denki || emptyRow('denki')
      };
    });

    var adjustRows = {};
    cases.forEach(function (c) {
      c.lines.concat([c.net, c.denki]).forEach(function (item, idx) {
        var base = rowCalc(item, c.months);
        if (item._statedInit != null && Math.abs(item._statedInit - (base.init - toNum(item.otherInit))) > 0.5) {
          item.otherInit = Math.round(item._statedInit - (base.init - toNum(item.otherInit)));
          adjustRows[c.name + '|' + idx] = true;
        } else item.otherInit = 0;
        if (item._statedEff != null && Math.abs(item._statedEff - (base.eff - toNum(item.otherMonthly))) > 0.5) {
          item.otherMonthly = Math.round(item._statedEff - (base.eff - toNum(item.otherMonthly)));
          adjustRows[c.name + '|' + idx] = true;
        } else item.otherMonthly = 0;
        delete item._statedInit;
        delete item._statedEff;
      });
    });

    cases = cases.map(normalizeCase).filter(Boolean);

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
      if (d.length) diffs.push(c.name + ': ' + d.join('、')); else matched++;
    });

    var used = {};
    cases.forEach(function (c) {
      if (used[c.name]) { used[c.name]++; c.name = c.name + '（' + used[c.name] + '）'; }
      else used[c.name] = 1;
    });

    var msg = '✅ ' + cases.length + '案件・' + cases.reduce(function (s, c) { return s + c.lines.length; }, 0) + '回線を読み込みました';
    if (checked) msg += '\nシート合計との一致: ' + matched + '/' + checked + '案件';
    if (Object.keys(adjustRows).length) msg += '\nシートの手入力値に合わせて「その他」に差額を保持: ' + Object.keys(adjustRows).length + '行';
    if (diffs.length) msg += '\n⚠️ 計算が合わない案件:\n' + diffs.join('\n');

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
        state.cases = res.cases.map(normalizeCase).filter(Boolean);
        state.currentId = state.cases[0].id;
        ui.sel = 'line0'; ui.openLine = null;
        save();
        closeSheet();
        ui.tab = 'calc'; render();
        openSheet('<h2 id="sheet-title">CSV読み込み結果</h2><p class="sub">' + esc(res.message) + '</p>' + sheetActions());
      } catch (err) {
        openSheet('<h2 id="sheet-title">CSV読み込み結果</h2><p class="sub">読み込めませんでした: ' + esc(err && err.message ? err.message : err) + '</p>' + sheetActions());
      }
    };
    reader.onerror = function () { toast('ファイルを読み込めませんでした'); };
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
        ui.sel = 'line0'; ui.openLine = null;
        save(); closeSheet(); render();
        toast(cases.length + '案件を復元しました');
      } catch (err) {
        toast('復元できませんでした: ' + (err && err.message ? err.message : err));
      }
    };
    reader.readAsText(f, 'utf-8');
  });

  function exportJson() {
    if (!state.cases.length) { toast('書き出す案件がありません'); return; }
    var payload = {
      app: 'mnp-manager', version: 3, exportedAt: new Date().toISOString(),
      data: { cases: state.cases, mask: state.mask }
    };
    var d = new Date();
    var stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + pad2(d.getHours()) + pad2(d.getMinutes());
    var blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'mnp-backup-' + stamp + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
    toast('バックアップを書き出しました');
  }

  function builtinProfit() {
    var b = window.MNP_BUILTIN_DATA;
    if (!b || !Array.isArray(b.cases)) return 0;
    return b.cases.reduce(function (s, c) {
      var n = normalizeCase(c);
      return s + (n ? calcCase(n).profit : 0);
    }, 0);
  }

  function loadBuiltin() {
    var b = window.MNP_BUILTIN_DATA;
    if (!b || !Array.isArray(b.cases) || !b.cases.length) { toast('内蔵データがありません'); return; }
    if (state.cases.length && !window.confirm('いまの' + state.cases.length + '案件を、内蔵の初期データ（直近1案件・9回線＋ネット＋でんき）で置き換えます。よろしいですか？\n（先にJSONバックアップを取っておくと安心です）')) return;
    state = seedBuiltin();
    ui.sel = 'line0'; ui.openLine = null; ui.tab = 'lines';
    save(); closeSheet(); render();
    toast('内蔵の初期データを入れました（' + yen(builtinProfit()) + '）');
  }

  function clearAll() {
    if (!window.confirm('この端末に保存した案件を削除して、内蔵の初期データ（直近1案件）に戻します。よろしいですか？\n（先にJSONバックアップを取っておくと安心です）')) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_KEY);
    } catch (e) { }
    state = seedBuiltin();
    ui.sel = 'line0'; ui.openLine = null; ui.tab = 'lines';
    save(); closeSheet(); render();
    toast('内蔵の初期データに戻しました');
  }

  /* ---------------------------------------------------------------- startup */

  window.addEventListener('pagehide', flushSave);

  render();
  if (seedBuiltin.seeded) toast('内蔵の初期データ（直近1案件）を入れました');

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js').catch(function () { });
    });
  }

  window.__mnp = {
    version: APP_VERSION,
    builtinId: builtinDataId(),
    builtinProfit: builtinProfit,
    carriers: CARRIERS,
    getState: function () { return state; },
    calcCase: calcCase,
    rowCalc: rowCalc,
    scanActions: scanActions,
    viewTable: viewTable,
    importCSVText: importCSVText,
    render: render
  };
  window.__mnpReady = true;
})();
