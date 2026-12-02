/* MNP管理 — 完全ローカル型 PWA (ver 3.1)
 * データはこの端末の localStorage にのみ保存します。外部送信は一切ありません。
 * 旧形式 (mnp-manager:v1) のデータは、読み込み時に v2 形式へ自動移行します。
 * 初回は initial-data.js の内蔵データ（直近1案件・9回線＋ネット＋でんき）から始まります。
 */
(function () {
  'use strict';

  var APP_VERSION = '3.1.0';
  var STORAGE_KEY = 'mnp-manager:v2';
  var LEGACY_KEY = 'mnp-manager:v1';
  var DEFAULT_MONTHS = 7;
  var MAX_MONTHS = 36;
  var CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫'];
  var STATUSES = ['検討中', '契約中', '完了'];

  /* キャリア別プリセット（2026年12月時点の目安・税込。実際の請求に合わせて編集してください）
   * price = プラン基本料金（割引前）、amount = オプション月額 / 割引額（マイナス）。
   * def:true は新規テンプレートで最初からチェックされる代表的な割引。 */
  var CARRIERS = [
    {
      name: 'UQモバイル',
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
    { name: 'その他', fees: [], plans: [], options: [], discounts: [], net: '', denki: '' }
  ];

  var state = load();
  var ui = { tab: 'compare', sort: 'updated', sheet: null, report: null };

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
  function carrierFees(name) { var p = carrierPreset(name); return p && p.fees ? p.fees : []; }

  /* ---------------------------------------------------------------- model */

  function emptyRow(kind) {
    return {
      kind: kind,
      contractor: '', user: '', number: '', model: '', reservation: '', expiry: '', yahoo: '',
      carrier: '', plan: '', planBase: 0,
      options: [], discounts: [],
      fee: 0, deviceFirst: 0, firstMonth: 0,
      deviceMonthly: 0, otherInit: 0, otherMonthly: 0,
      cb: 0, saleProfit: 0, saleRealized: false,
      activateDate: '', status: '', note: '',
      payCard: { brand: '', last4: '', memo: '' },
      account: '',
      purchaseDate: '', returnMonths: 0, returnDone: false,
      history: []
    };
  }

  function newCase(name) {
    var lines = [];
    for (var i = 0; i < 9; i++) lines.push(emptyRow('line'));
    return {
      id: uid(), name: name, months: DEFAULT_MONTHS,
      createdAt: Date.now(), updatedAt: Date.now(),
      fromCarrier: '', toCarrier: '', shop: '', contractDate: '', status: '検討中',
      cbDue: '', cbReceived: false,
      lines: lines, net: emptyRow('net'), denki: emptyRow('denki')
    };
  }

  function blankState() {
    return { version: 2, builtin: null, cases: [], currentId: null, mask: true, savedAt: null };
  }

  function readStore(key) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function builtinDataId() {
    var b = window.MNP_BUILTIN_DATA;
    return b && typeof b.id === 'string' ? b.id : '';
  }

  /* 内蔵データの印か（現行 builtin1-v1 と、旧版の anon8-v1）。 */
  function isBuiltinStamp(v) {
    return typeof v === 'string' && /^(anon8|builtin1)-v\d+$/.test(v);
  }

  /* 内蔵の初期データ（直近1案件・9回線＋ネット＋でんき）。初回表示の初期データに使う。 */
  function seedBuiltin() {
    var b = window.MNP_BUILTIN_DATA;
    var out = blankState();
    if (!b || !Array.isArray(b.cases)) return out;
    out.builtin = builtinDataId() || null;
    out.cases = b.cases.map(normalizeCase).filter(Boolean);
    out.currentId = out.cases[0] ? out.cases[0].id : null;
    /* 次回以降も同じIDで開けるよう、ここで保存しておく */
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(out)); } catch (e) { }
    seedBuiltin.seeded = true;
    return out;
  }

  /* 以前の内蔵データ（旧v3の匿名8案件）が、手を加えずにそのまま残っているか。
   * 内蔵案件のIDだけ・件数一致・作成時刻＝更新時刻（編集すると更新時刻が動く）で判定する。
   * 手入力・編集・追加・削除が1つでもあれば false（ユーザーのデータを守る）。 */
  function isPristineOldBuiltin(cases) {
    if (!Array.isArray(cases) || cases.length !== 8) return false;
    for (var i = 0; i < cases.length; i++) {
      var c = cases[i];
      if (!c || typeof c.id !== 'string' || !/^anon8-[1-8]$/.test(c.id)) return false;
      if (toNum(c.createdAt) !== toNum(c.updatedAt)) return false;
    }
    return true;
  }

  /* 旧バージョンが入れた「サンプル」だけの状態か（手入力があれば false） */
  function looksLikeInitialSample(cases) {
    if (!Array.isArray(cases) || !cases.length) return false;
    return cases.every(function (c) {
      return c && typeof c.name === 'string' && c.name.indexOf('サンプル') === 0;
    });
  }

  function load() {
    var raw = readStore(STORAGE_KEY);
    var fromLegacy = false;
    /* 旧 v1 データが残っていて、v2 が空のときは v1 を使う（移行漏れ防止） */
    if (!raw || !Array.isArray(raw.cases) || !raw.cases.length) {
      var old = readStore(LEGACY_KEY);
      if (old && Array.isArray(old.cases) && old.cases.length) { raw = old; fromLegacy = true; }
    }
    var builtinId = builtinDataId();

    /* データが無い端末は、CSV読み込みなしで内蔵の初期データ（直近1案件）から始める。
     * ただし内蔵データを全部消した状態（builtin 印つきで0件）は、消したまま尊重する。 */
    if (!raw || !Array.isArray(raw.cases) || (!raw.cases.length && !isBuiltinStamp(raw.builtin))) {
      return seedBuiltin();
    }
    /* 旧「サンプル3案件」しか保存されていない端末は内蔵データへ入れ替える。
     * 手入力・CSV・テンプレートで作った案件が1件でもあれば触らない。 */
    if (builtinId && !raw.builtin && looksLikeInitialSample(raw.cases)) return seedBuiltin();
    /* 旧v3の内蔵8案件が手つかずで残っている端末は、新しい内蔵データ（直近1案件）へ入れ替える。
     * 手入力・編集・追加があれば isPristineOldBuiltin が false になり、そのまま残す。 */
    if (builtinId && raw.builtin && raw.builtin !== builtinId && isPristineOldBuiltin(raw.cases)) return seedBuiltin();

    var out = {
      version: 2,
      builtin: typeof raw.builtin === 'string' ? raw.builtin : null,
      cases: raw.cases.map(normalizeCase).filter(Boolean),
      currentId: null,
      mask: raw.mask !== false,
      savedAt: toNum(raw.savedAt) || null
    };
    out.currentId = out.cases.some(function (c) { return c.id === raw.currentId; }) ? raw.currentId : (out.cases[0] ? out.cases[0].id : null);
    if (fromLegacy) {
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

    ['fee', 'deviceFirst', 'firstMonth', 'deviceMonthly', 'otherInit', 'otherMonthly', 'cb', 'saleProfit'].forEach(function (k) {
      o[k] = toNum(r[k]);
    });

    /* 旧形式: 月額 → プラン基本料金 / 値引き①〜③ → 割引リスト */
    if (r.planBase != null) o.planBase = toNum(r.planBase);
    else if (r.monthly != null) o.planBase = toNum(r.monthly);

    o.options = normalizeItems(r.options, 'option');

    var disc = normalizeItems(r.discounts, 'discount');
    if (!disc.length) {
      // 旧形式の値引き（名称は値引き①〜③）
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
    while (lines.length < 9) lines.push(emptyRow('line'));
    return {
      id: typeof c.id === 'string' && c.id ? c.id : uid(),
      name: typeof c.name === 'string' && c.name.trim() ? c.name.trim() : '名称未設定',
      months: clamp(toNum(c.months) || DEFAULT_MONTHS, 1, MAX_MONTHS),
      createdAt: toNum(c.createdAt) || Date.now(),
      updatedAt: toNum(c.updatedAt) || Date.now(),
      fromCarrier: typeof c.fromCarrier === 'string' ? c.fromCarrier : '',
      toCarrier: typeof c.toCarrier === 'string' ? c.toCarrier : '',
      shop: typeof c.shop === 'string' ? c.shop : '',
      contractDate: c.contractDate ? normDate(c.contractDate) : '',
      status: STATUSES.indexOf(c.status) >= 0 ? c.status : '検討中',
      cbDue: c.cbDue ? normDate(c.cbDue) : '',
      cbReceived: c.cbReceived === true,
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
    var init = toNum(r.fee) + toNum(r.deviceFirst) + toNum(r.firstMonth) + toNum(r.otherInit);
    var monthlyCharges = planBase + opt + device;
    var eff = monthlyCharges + disc + other;
    var free = optionFreeTotal(r, months);
    var term = eff * months - free;
    var cost = init + term;
    var cb = toNum(r.cb);
    var sale = toNum(r.saleProfit);
    return {
      init: init, monthlyCharges: monthlyCharges, opt: opt, disc: disc, device: device, other: other,
      eff: eff, free: free, term: term, cost: cost, cb: cb, sale: sale, profit: cb + sale - cost
    };
  }

  function isActiveLine(l) {
    return !!(l.contractor || l.number || l.reservation || l.carrier || l.plan ||
      toNum(l.planBase) || toNum(l.monthly) || toNum(l.fee) || toNum(l.cb) ||
      (l.options && l.options.length) || (l.discounts && l.discounts.length));
  }

  function activeLineCount(c) {
    var n = c.lines.filter(isActiveLine).length;
    return n || 9;
  }

  function calcCase(c) {
    var months = c.months || DEFAULT_MONTHS;
    var t = { init: 0, term: 0, cost: 0, cb: 0, sale: 0, profit: 0, eff: 0, free: 0 };
    c.lines.concat([c.net, c.denki]).forEach(function (r) {
      var x = rowCalc(r, months);
      t.init += x.init; t.term += x.term; t.cost += x.cost;
      t.cb += x.cb; t.sale += x.sale; t.profit += x.profit;
      t.eff += x.eff; t.free += x.free;
    });
    var n = activeLineCount(c);
    t.perLine = t.profit / n;
    t.lineCount = n;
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
  function elapsedDays(s) {
    var d = parseDate(s);
    if (!d) return null;
    d.setHours(0, 0, 0, 0);
    return Math.floor((todayStart() - d) / 86400000);
  }
  function addDaysYmd(s, n) {
    var d = parseDate(s);
    if (!d) return '';
    d.setDate(d.getDate() + n);
    return ymd(d);
  }
  function dateLabel(s) {
    var d = parseDate(s);
    if (!d) return s || '—';
    return d.getFullYear() + '/' + pad2(d.getMonth() + 1) + '/' + pad2(d.getDate());
  }
  function cancelDates(base) {
    if (!base) return '';
    return dateLabel(addDaysYmd(base, 180)) + ' / ' + dateLabel(addDaysYmd(base, 210));
  }

  /* 端末返却プログラム期限 = 購入日＋Nヶ月の月末（例: 24ヶ月目） */
  function returnDeadline(l) {
    if (!l || !l.purchaseDate || !toNum(l.returnMonths)) return '';
    var d = parseDate(l.purchaseDate);
    if (!d) return '';
    var total = d.getMonth() + toNum(l.returnMonths);
    var y = d.getFullYear() + Math.floor(total / 12);
    var m = ((total % 12) + 12) % 12;
    return ymd(new Date(y, m + 1, 0));
  }

  function cardLabel(pc) {
    if (!pc) return '';
    var bits = [];
    if (pc.brand) bits.push(pc.brand);
    if (pc.last4) bits.push('****' + pc.last4);
    if (pc.memo) bits.push(pc.memo);
    return bits.join(' ');
  }

  function historyHtml(items) {
    if (!items || !items.length) return '<p class="mini-note">履歴はまだありません</p>';
    return '<div class="timeline">' + items.map(function (h) {
      var txt = [h.carrier, h.plan].filter(Boolean).join(' / ');
      return '<div class="tl-item"><span class="tl-date">' + esc(dateLabel(h.date)) + '</span>' +
        '<span class="tl-text">' + esc(txt || '—') + (h.planBase ? ' ' + yen(h.planBase) : '') +
        (h.note ? ' <small>' + esc(h.note) + '</small>' : '') + '</span></div>';
    }).join('') + '</div>';
  }

  /* 要対応サマリー（比較タブ上部） */
  function scanActions() {
    var s = { monthly: 0, activeCases: 0, cbCount: 0, cbAmount: 0, opt: 0, ret: 0, mnp: 0, cancel: 0, items: [] };
    var active = state.cases.filter(function (c) { return c.status === '契約中'; });
    var base = active.length ? active : state.cases;
    s.activeCases = active.length;
    base.forEach(function (c) { s.monthly += calcCase(c).eff; });

    function push(kind, label, text, due) {
      s.items.push({ kind: kind, label: label, text: text, due: due || '', dl: daysLeft(due) });
    }

    state.cases.forEach(function (c) {
      var t = calcCase(c);
      if (!c.cbReceived && t.cb > 0) {
        s.cbCount++; s.cbAmount += t.cb;
        push('CB', 'CB未受取', c.name, c.cbDue);
      }
      c.lines.concat([c.net, c.denki]).forEach(function (r) {
        (r.options || []).forEach(function (o) {
          if (o.cancelled) return;
          var dl = daysLeft(o.cancelDue);
          if (dl != null && dl <= 30) {
            s.opt++;
            push('OPT', 'オプション解除', c.name + ' ' + (r.contractor || '') + ' / ' + o.name, o.cancelDue);
          }
        });
      });
      c.lines.forEach(function (l) {
        var rd = returnDeadline(l);
        if (rd && !l.returnDone) {
          var dr = daysLeft(rd);
          if (dr != null && dr <= 60) {
            s.ret++;
            push('RET', '端末返却', c.name + ' ' + (l.contractor || '') + ' / ' + (l.model || ''), rd);
          }
        }
        var dm = daysLeft(l.expiry);
        if (dm != null && dm <= 14) {
          s.mnp++;
          push('MNP', '予約番号期限', c.name + ' ' + (l.contractor || ''), l.expiry);
        }
      });
      if (c.contractDate) {
        var d180 = addDaysYmd(c.contractDate, 180);
        var d210 = addDaysYmd(c.contractDate, 210);
        var x180 = daysLeft(d180), x210 = daysLeft(d210);
        if ((x180 != null && x180 >= 0 && x180 <= 30) || (x210 != null && x210 >= 0 && x210 <= 30)) {
          s.cancel++;
          push('CANCEL', '解約目安', c.name, (x180 != null && x180 >= 0 && x180 <= 30) ? d180 : d210);
        }
      }
    });

    s.items.sort(function (a, b) {
      var da = a.dl == null ? 9999 : a.dl;
      var db = b.dl == null ? 9999 : b.dl;
      return da - db;
    });
    s.total = s.cbCount + s.opt + s.ret + s.mnp + s.cancel;
    return s;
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
      : '案件とキャリア別プランを端末内で管理';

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

  function statusBadge(st) {
    if (!st) return '';
    var cls = st === '完了' ? 'done' : (st === '契約中' ? 'active' : 'wait');
    return '<span class="badge status ' + cls + '">' + esc(st) + '</span>';
  }

  function actionItemHtml(it) {
    var dl = it.dl;
    var when = it.due ? dateLabel(it.due) + (dl != null ? '（' + (dl < 0 ? dl + '日超過' : 'あと' + dl + '日') + '）' : '') : '';
    return '<div class="action-item"><span class="badge k-' + it.kind.toLowerCase() + '">' + esc(it.label) + '</span>' +
      '<span class="t">' + esc(it.text) + '</span><span class="d">' + esc(when) + '</span></div>';
  }

  function actionSummaryHtml() {
    var s = scanActions();
    var items = s.items.slice(0, 12);
    return '<div class="card summary-card">' +
      '<div class="row-between"><div><div class="label">現在の月額合計' + (s.activeCases ? '（契約中' + s.activeCases + '件）' : '（全案件）') + '</div>' +
      '<div class="big-profit ' + (s.monthly ? '' : 'zero') + '" style="font-size:26px;margin:4px 0 0">' + yen(s.monthly) + '<small>/月</small></div></div>' +
      '<span class="chip">要対応 ' + s.total + '件</span></div>' +
      '<div class="stat-grid" style="margin-top:10px">' +
      '<div class="stat"><span>CB未受取</span><b>' + s.cbCount + '件 ' + (s.cbAmount ? yen(s.cbAmount) : '') + '</b></div>' +
      '<div class="stat"><span>オプション解除</span><b>' + s.opt + '件</b></div>' +
      '<div class="stat"><span>端末返却</span><b>' + s.ret + '件</b></div>' +
      '<div class="stat"><span>予約番号期限</span><b>' + s.mnp + '件</b></div>' +
      '</div>' +
      '<div class="mini-sum"><span>解約目安（180日/210日）</span><b>' + s.cancel + '件</b></div>' +
      (s.items.length
        ? '<details class="fold"><summary>要対応の内訳（' + s.items.length + '件）</summary><div class="action-list">' + items.map(actionItemHtml).join('') + '</div>' +
        (s.items.length > items.length ? '<p class="hint">ほか' + (s.items.length - items.length) + '件</p>' : '') + '</details>'
        : '<p class="hint">30〜60日以内の期限はありません。</p>') +
      '<p class="hint" style="margin-top:8px">予約番号14日・オプション解除30日・端末返却60日・解約目安30日以内を要対応として表示</p>' +
      '</div>';
  }

  function viewCompare() {
    if (!state.cases.length) {
      return emptyState('📊', 'まだ案件がありません',
        '内蔵の初期データ（直近1案件・9回線＋ネット＋でんき）を入れるか、キャリアプリセット付きテンプレートで始められます。',
        [['📦 内蔵の初期データを入れる', 'load-builtin', 'primary'], ['🧩 テンプレートから作る', 'new-template', '']]);
    }
    var cases = sortedCases();
    var total = cases.reduce(function (s, c) { return s + calcCase(c).profit; }, 0);
    var opts = [['updated', '更新順'], ['profit-desc', '利益が高い順'], ['profit-asc', '利益が低い順'], ['name', '名前順']];
    return '<div class="stack">' +
      actionSummaryHtml() +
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
      '<div class="btn-row"><button class="btn primary block" data-action="new-case" type="button" style="flex:1">＋ 新しい案件</button>' +
      '<button class="btn block" data-action="new-template" type="button" style="flex:1">🧩 テンプレート</button></div>' +
      '</div>';
  }

  function caseCardHtml(c) {
    var t = calcCase(c);
    var active = c.id === state.currentId;
    var meta = [];
    if (c.contractDate) meta.push('契約 ' + dateLabel(c.contractDate) + ' ／ 解約目安 ' + cancelDates(c.contractDate));
    if (c.cbDue) meta.push('CB受取 ' + dateLabel(c.cbDue) + (c.cbReceived ? '（受取済）' : '（未受取）'));
    var route = (c.fromCarrier || c.toCarrier)
      ? '<div class="route">' + esc(c.fromCarrier || '—') + '<span class="arrow">→</span>' + esc(c.toCarrier || '—') + '</div>'
      : '';
    return '<div class="case-card' + (active ? ' active' : '') + '" data-action="select-case" data-id="' + c.id + '">' +
      '<div class="case-head"><span class="case-name">' + esc(c.name) + (active ? ' <span class="badge">編集中</span>' : '') + '</span>' +
      '<span class="chip">' + c.months + 'ヶ月</span></div>' +
      '<div class="case-route">' + route + statusBadge(c.status) + (c.shop ? '<span>' + esc(c.shop) + '</span>' : '') + '</div>' +
      '<div class="big-profit ' + moneyCls(t.profit) + '">' + signedYen(t.profit) + '<small>トータル利益</small></div>' +
      '<div class="metrics">' +
      '<div class="metric"><span>' + (t.sale ? '総CB＋売却益' : '総CB') + '</span><b>' + yen(t.cb + t.sale) + '</b></div>' +
      '<div class="metric"><span>総コスト</span><b>' + yen(t.cost) + '</b></div>' +
      '<div class="metric"><span>1回線あたり利益</span><b class="' + moneyCls(t.perLine) + '">' + signedYen(t.perLine) + '</b></div>' +
      '<div class="metric"><span>回線数</span><b>' + t.lineCount + '台</b></div>' +
      '</div>' +
      (meta.length ? '<div class="case-meta">' + meta.map(function (m) { return '<span>' + esc(m) + '</span>'; }).join('') + '</div>' : '') +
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
        '案件を追加するか、CSVやテンプレートから始めてください。',
        [['データ管理へ', 'go-data', 'primary'], ['テンプレートから作る', 'new-template', '']]);
    }
    var t = calcCase(c);
    return '<div class="stack">' +
      '<div class="card">' +
      '<div class="field" style="margin-bottom:0"><label for="case-select">編集中の案件</label>' +
      '<select id="case-select" class="input">' + state.cases.map(function (x) {
        return '<option value="' + x.id + '"' + (x.id === c.id ? ' selected' : '') + '>' + esc(x.name) + '</option>';
      }).join('') + '</select></div></div>' +

      caseMetaCard(c) +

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
      '<div class="btn-row" style="margin-top:12px">' +
      '<button class="btn" style="flex:1" data-action="bulk-apply" type="button">9回線に一括適用</button>' +
      '<button class="btn" style="flex:1" data-action="copy-plan-all" type="button">①のプランをコピー</button>' +
      '</div>' +
      '</div>' +

      '<div class="summary">' +
      '<div class="label">トータル利益（CB＋売却益 − コスト）</div>' +
      '<div class="amount ' + moneyCls(t.profit) + '" id="sum-profit">' + signedYen(t.profit) + '</div>' +
      '<div class="summary-grid">' +
      '<div><span>値引後月額（基本形）</span><b id="sum-eff">' + yen(t.eff) + '/月</b></div>' +
      '<div><span id="sum-term-label">実質維持費（' + c.months + 'ヶ月）</span><b id="sum-term">' + yen(t.term) + '</b></div>' +
      '<div><span>初期費用</span><b id="sum-init">' + yen(t.init) + '</b></div>' +
      '<div><span>コスト</span><b id="sum-cost">' + yen(t.cost) + '</b></div>' +
      '<div><span>CB</span><b id="sum-cb">' + yen(t.cb) + '</b></div>' +
      '<div><span>端末売却益</span><b id="sum-sale">' + yen(t.sale) + '</b></div>' +
      '</div>' +
      '<p class="summary-note">値引後月額＝プラン料金＋オプション＋端末月額−割引。実質維持費は、オプションの無料期間（' +
      (t.free ? yen(t.free) + '分' : 'なし') + '）を差し引いた累計です。</p>' +
      '</div>' +

      '<div class="row-list" id="row-list">' +
      c.lines.map(function (r, i) { return rowItemHtml(r, c, i, 'line'); }).join('') +
      rowItemHtml(c.net, c, -1, 'net') +
      rowItemHtml(c.denki, c, -1, 'denki') +
      '</div>' +
      '<p class="hint" style="text-align:center;color:var(--muted);font-size:12px">行をタップするとプラン・オプション・割引を編集できます</p>' +
      '</div>';
  }

  function caseMetaCard(c) {
    var rows = [];
    rows.push('<div class="meta"><span>乗り換え</span><b>' + esc(c.fromCarrier || '—') + ' → ' + esc(c.toCarrier || '—') + '</b></div>');
    rows.push('<div class="meta"><span>ステータス</span><b>' + esc(c.status || '—') + '</b></div>');
    rows.push('<div class="meta"><span>店舗名</span><b>' + esc(c.shop || '—') + '</b></div>');
    rows.push('<div class="meta"><span>契約日（開通日）</span><b>' + esc(c.contractDate ? dateLabel(c.contractDate) : '—') + '</b></div>');
    rows.push('<div class="meta" style="grid-column:1/-1"><span>解約可能目安（180日 / 210日）</span><b>' + esc(c.contractDate ? cancelDates(c.contractDate) : '契約日を入れると自動表示') + '</b></div>');
    rows.push('<div class="meta" style="grid-column:1/-1"><span>CB受取</span><b>' + esc((c.cbDue ? dateLabel(c.cbDue) : '予定日未設定') + (c.cbReceived ? '・受取済' : '・未受取')) + '</b></div>');
    return '<div class="card"><div class="row-between">' +
      '<span class="section-title" style="margin:0">案件情報</span>' +
      '<button class="btn small" data-action="edit-case-info" type="button">✏️ 編集</button></div>' +
      '<div class="meta-grid">' + rows.join('') + '</div></div>';
  }

  function rowItemHtml(r, c, i, kind) {
    var x = rowCalc(r, c.months);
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
    var tags = (r.carrier ? '<span class="badge plain">' + esc(r.carrier) + '</span>' : '') +
      (r.plan ? '<span class="plan-tag">' + esc(r.plan) + '</span>' : '');
    return '<button type="button" class="row-item' + (isLine ? '' : ' special') + '" data-action="edit-row" data-kind="' + kind + '" data-i="' + i + '">' +
      '<div class="row-title">' + label + ' ' + title + yb + tags + '</div>' +
      '<div class="row-profit ' + moneyCls(x.profit) + '">' + signedYen(x.profit) + '</div>' +
      '<div class="row-figs"><span>値引後月額 <b>' + yen(x.eff) + '</b></span><span>実質維持（' + c.months + 'ヶ月） <b>' + yen(x.term) + '</b></span><span>初期 <b>' + yen(x.init) + '</b></span><span>CB <b>' + yen(x.cb) + '</b></span></div>' +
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
      '<div class="card" style="padding:14px"><div class="row-between">' +
      '<div><div style="font-weight:700;font-size:15px">' + esc(c.name) + '</div>' +
      '<div class="route" style="margin-top:4px">' + esc(c.fromCarrier || '—') + '<span class="arrow">→</span>' + esc(c.toCarrier || '—') + statusBadge(c.status) + '</div>' +
      (c.contractDate ? '<div class="hint" style="margin-top:4px">契約日 ' + esc(dateLabel(c.contractDate)) + ' ／ 解約目安 ' + esc(cancelDates(c.contractDate)) + '</div>' : '') +
      '</div>' +
      '<button class="btn small" data-action="copy-all" type="button">予約番号をまとめてコピー</button>' +
      '</div></div>' +
      c.lines.map(function (l, i) {
        var d = daysLeft(l.expiry);
        var badge = '';
        if (d != null) {
          if (d < 0) badge = '<span class="badge danger">期限切れ</span>';
          else if (d <= 7) badge = '<span class="badge danger">あと' + d + '日</span>';
          else if (d <= 15) badge = '<span class="badge warn">あと' + d + '日</span>';
        }
        var base = l.activateDate || c.contractDate;
        var elapsed = elapsedDays(base);
        var cancel = base ? '<div class="kv"><span class="k">解約目安</span><span class="v">180日 ' + esc(dateLabel(addDaysYmd(base, 180))) + ' ／ 210日 ' + esc(dateLabel(addDaysYmd(base, 210))) + '</span></div>' : '';
        var rd = returnDeadline(l);
        var rdText = rd ? dateLabel(rd) + (l.returnDone ? '（返却済）' : (daysLeft(rd) >= 0 ? '（あと' + daysLeft(rd) + '日）' : '（期限超過）')) : '未設定';
        var hasExtra = l.payCard.brand || l.payCard.last4 || l.payCard.memo || l.account || rd || (l.history && l.history.length);
        var extra = hasExtra ? '<details class="fold"><summary>カード・返却・履歴</summary>' +
          '<div class="kv"><span class="k">カード</span><span class="v">' + esc(cardLabel(l.payCard) || '—') + '</span></div>' +
          '<div class="kv"><span class="k">アカウント</span><span class="v">' + esc(l.account || '—') + '</span></div>' +
          '<div class="kv"><span class="k">端末返却</span><span class="v">' + esc(rdText) + '</span></div>' +
          (l.history && l.history.length ? historyHtml(l.history.slice(0, 3)) : '') +
          '</details>' : '';
        return '<div class="ledger-item">' +
          '<div class="ledger-head"><div class="ledger-name">' + (CIRCLED[i] || i + 1) + ' <span>' + esc(l.contractor || '未入力') + '</span>' +
          (l.carrier ? '<span class="badge plain">' + esc(l.carrier) + '</span>' : '') + '</div>' +
          (l.yahoo === 'あり' ? '<span class="badge">Yahoo</span>' : (l.yahoo === 'なし' ? '<span class="badge plain">Yahooなし</span>' : '')) + '</div>' +
          (l.user && l.user !== l.contractor ? '<div class="kv"><span class="k">使用者</span><span class="v">' + esc(l.user) + '</span></div>' : '') +
          '<div class="kv"><span class="k">現在キャリア</span><span class="v">' + esc(l.carrier || '—') + (l.plan ? ' ／ ' + esc(l.plan) : '') + '</span></div>' +
          '<div class="kv"><span class="k">契約日</span><span class="v">' + esc(base ? dateLabel(base) : '—') +
          (elapsed != null && elapsed >= 0 ? '（経過' + elapsed + '日）' : '') + '</span></div>' +
          cancel +
          '<div class="kv"><span class="k">電話番号</span><span class="v">' + esc(showNumber(l.number)) + '</span></div>' +
          '<div class="kv"><span class="k">予約番号</span><span class="v">' + esc(showReservation(l.reservation)) + '</span>' +
          (l.reservation ? '<button class="copy" data-action="copy-res" data-i="' + i + '" type="button">コピー</button>' : '') + '</div>' +
          '<div class="kv"><span class="k">機種</span><span class="v">' + esc(l.model || '—') + '</span></div>' +
          '<div class="kv"><span class="k">有効期限</span><span class="v">' + esc(dateLabel(l.expiry)) + '</span>' +
          '<span style="margin-left:auto">' + badge + '</span></div>' +
          extra +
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
      dataItem('📦', '内蔵の初期データ', '匿名化した直近1案件（9回線＋ネット＋でんき）を入れ直します（CSV不要）', '入れる', 'load-builtin') +
      dataItem('🧩', '新DBテンプレート', 'キャリアプリセット付きの9回線＋ネット・でんき案件を作ります', '作る', 'new-template') +
      dataItem('📤', 'JSONバックアップ', '全案件を1つのJSONファイルに書き出します（新形式v2）', '書き出す', 'export-json') +
      dataItem('📂', 'JSON復元', 'バックアップから案件を復元します（旧形式もOK）', '読み込む', 'import-json') +
      dataItem('📥', 'CSV読み込み（補助）', '普段は操作不要。スプレッドシートのCSVで入れ替える時だけ使います', 'CSVを選ぶ', 'import-csv') +
      dataItem('✨', 'サンプルデータ', '架空の3案件を今の案件に追加して試せます', '入れる', 'load-sample') +
      dataItem('🗑', '全データ初期化', '保存した案件を削除して、内蔵の初期データに戻します', '初期化', 'clear-all', true) +
      '</div></div>' +
      '<div class="card"><h2>📦 内蔵の初期データ</h2><p class="privacy">' +
      '最初から入っている<b>「ワイモバイル → UQモバイル（最新）」の1案件</b>（9回線＋ネット＋でんき）は、実在の氏名・電話番号・MNP予約番号・店舗名・住所・メールを含まない<b>匿名データ</b>です（回線名は「回線1」〜「回線9」）。' +
      '初期費用・月額・割引・CB・その他調整・合計利益（<b>' + yen(builtinProfit()) + '</b>）は元のスプレッドシートと1円単位で一致し、維持月数は7ヶ月です。' +
      '自由に編集・追加・削除できます。' +
      '</p></div>' +

      '<div class="card"><h2>保存状況</h2><div class="stat-grid">' +
      '<div class="stat"><span>案件数</span><b>' + state.cases.length + '件</b></div>' +
      '<div class="stat"><span>回線数</span><b>' + totalLines + '回線</b></div>' +
      '<div class="stat"><span>保存サイズ</span><b>' + (bytes ? (bytes / 1024).toFixed(1) + ' KB' : '0 KB') + '</b></div>' +
      '<div class="stat"><span>最終保存</span><b style="font-size:12px">' + esc(saved) + '</b></div>' +
      '</div><p class="hint">この端末のブラウザ内にだけ自動保存されます。アプリ v' + APP_VERSION + '／保存形式 v2（旧v1データは自動移行）。</p></div>' +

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

  function rerenderSheet(body) {
    var sheet = $('#sheet');
    var top = sheet.scrollTop;
    sheet.innerHTML = '<div class="sheet-grip"></div>' + body;
    sheet.scrollTop = top;
  }

  function sheetActions(saveLabel) {
    return '<div class="sheet-actions"><button class="btn" data-action="close-sheet" type="button">キャンセル</button>' +
      '<button class="btn primary" data-action="sheet-save" type="button">' + esc(saveLabel || '保存') + '</button></div>';
  }

  function openNewCaseSheet() {
    ui.sheet = { type: 'new-case' };
    openSheet('<h2>新しい案件</h2><p class="sub">店舗名や案件名を入れてください（あとから変更できます）</p>' +
      '<div class="field"><label>案件名</label><input class="input" data-field="name" placeholder="例）◯◯モバイル_△△店" value=""></div>' +
      sheetActions('追加'));
  }

  function openRenameSheet(id) {
    var c = getCase(id); if (!c) return;
    ui.sheet = { type: 'rename', id: id };
    openSheet('<h2>案件名を変更</h2><p class="sub">' + esc(c.name) + '</p>' +
      '<div class="field"><label>案件名</label><input class="input" data-field="name" value="' + esc(c.name) + '"></div>' +
      sheetActions());
  }

  function readSheetFields() {
    var out = {};
    $$('[data-field]', $('#sheet')).forEach(function (el) { out[el.dataset.field] = el.value; });
    return out;
  }

  function fmtInputVal(v) {
    if (v == null || v === '') return '';
    if (typeof v === 'number') return String(Math.round(v * 100) / 100);
    return String(v);
  }
  function pv(label, value, cls) {
    return '<div><span>' + esc(label) + '</span><b' + (cls ? ' class="' + cls + '"' : '') + '>' + value + '</b></div>';
  }
  function rowPreviewHtml(x, months) {
    return pv('値引後月額（基本形）', yen(x.eff)) +
      (x.free ? pv('オプション無料分', '−' + yen(x.free)) : '') +
      pv('実質維持費（' + months + 'ヶ月）', yen(x.term)) +
      pv('初期費用', yen(x.init)) +
      pv('コスト', yen(x.cost)) +
      pv('CB', yen(x.cb)) +
      (x.sale ? pv('端末売却益', yen(x.sale)) : '') +
      pv('トータル利益', signedYen(x.profit), moneyCls(x.profit));
  }
  function updateRowPreview() {
    var s = ui.sheet; if (!s || s.type !== 'row') return;
    var c = currentCase();
    var months = c ? c.months : DEFAULT_MONTHS;
    var el = $('#sheet-preview'); if (!el) return;
    el.innerHTML = rowPreviewHtml(rowCalc(s.draft, months), months);
  }

  function itemHead(cols) {
    return '<div class="item-head ' + cols + '">' + (cols === 'opt'
      ? '<span>名称</span><span>月額</span><span>無料</span><span></span>'
      : '<span>名称</span><span>割引額</span><span></span>') + '</div>';
  }

  function rowSheetBody() {
    var s = ui.sheet;
    var d = s.draft;
    var c = currentCase();
    var months = c ? c.months : DEFAULT_MONTHS;
    var x = rowCalc(d, months);
    var isLine = s.kind === 'line';
    var title = isLine
      ? (CIRCLED[s.index] || (s.index + 1)) + ' 回線のプランと費用'
      : (s.kind === 'net' ? '🌐 ネット回線のプランと費用' : '⚡ でんきの契約と費用');
    var sub = [];
    if (isLine) {
      if (d.contractor) sub.push(d.contractor);
      if (d.user && d.user !== d.contractor) sub.push(d.user);
    } else if (d.user) sub.push(d.user);
    sub.push('維持月数 ' + months + 'ヶ月で計算');

    var preset = carrierPreset(d.carrier);
    var plans = preset ? preset.plans : [];
    var discPresets = preset ? preset.discounts : [];
    var optPresets = preset ? preset.options : [];

    var h = '';
    h += '<h2>' + esc(title) + '</h2>';
    h += '<p class="sub">' + esc(sub.join('・')) + '</p>';
    h += '<div class="preview" id="sheet-preview">' + rowPreviewHtml(x, months) + '</div>';

    h += '<div class="section-title">キャリアとプラン</div>';
    h += '<div class="form-grid">';
    h += '<div class="field span-2"><label>乗り換え先キャリア</label>' +
      '<input class="input" list="carrier-list" data-draft="carrier" value="' + esc(d.carrier || '') + '" placeholder="例）UQモバイル" autocomplete="off">' +
      '<datalist id="carrier-list">' + carrierNames().map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('') + '</datalist></div>';
    if (plans.length) {
      h += '<div class="field span-2"><label>プラン候補から選ぶ</label><select class="input" id="plan-pick"><option value="">— 選択しない —</option>' +
        plans.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + (p.price != null ? '（' + yen(p.price) + '）' : '（料金を入力）') + '</option>'; }).join('') +
        '</select></div>';
    }
    h += '<div class="field span-2"><label>プラン名</label><input class="input" data-draft="plan" value="' + esc(d.plan || '') + '" placeholder="例）トクトクプラン2 / irumo 0.5GB" autocomplete="off"></div>';
    h += '<div class="field"><label>プラン基本料金 <span class="hint-inline">税込/月</span></label>' +
      '<input class="input num" inputmode="decimal" data-draft="planBase" value="' + esc(val(d.planBase)) + '" placeholder="0"></div>';
    h += '<div class="field"><label>端末分割月額</label>' +
      '<input class="input num" inputmode="decimal" data-draft="deviceMonthly" value="' + esc(val(d.deviceMonthly)) + '" placeholder="0"></div>';
    h += '</div>';

    /* options */
    h += '<details class="fold"' + (d.options.length ? ' open' : '') + '><summary>オプション <span class="hint-inline">' + d.options.length + '件</span></summary>';
    if (d.options.length) {
      h += itemHead('opt');
      h += '<div class="item-list">';
      d.options.forEach(function (o, i) {
        h += '<div class="opt-block">' +
          '<div class="item-row opt">' +
          '<input class="input" data-opt="' + i + '" data-k="name" value="' + esc(o.name || '') + '" placeholder="名称（増量オプションⅡなど）">' +
          '<input class="input num" inputmode="decimal" data-opt="' + i + '" data-k="amount" value="' + esc(val(o.amount)) + '" placeholder="月額" aria-label="オプション月額">' +
          '<input class="input num" inputmode="decimal" data-opt="' + i + '" data-k="freeMonths" value="' + esc(val(o.freeMonths)) + '" placeholder="無料" aria-label="無料期間（ヶ月）">' +
          '<button class="del" data-action="del-option" data-i="' + i + '" type="button" aria-label="オプションを削除">✕</button>' +
          '</div>' +
          '<div class="item-sub"><span class="mini-label">解除予定</span>' +
          '<input class="input date" type="date" data-opt="' + i + '" data-k="cancelDue" value="' + esc(normDate(o.cancelDue)) + '" aria-label="解除予定日">' +
          '<label class="mini-check"><input type="checkbox" data-opt-check="' + i + '"' + (o.cancelled ? ' checked' : '') + '> 解除済</label>' +
          '</div></div>';
      });
      h += '</div>';
    } else {
      h += '<p class="mini-note">オプションなし（「＋ オプションを追加」で自由に追加できます）</p>';
    }
    h += '<div class="btn-row" style="margin:6px 0 4px"><button class="btn small" data-action="add-option" type="button">＋ オプションを追加</button></div>';
    if (optPresets.length) {
      h += '<div class="preset-chips">' + optPresets.map(function (p, i) {
        return '<button type="button" data-action="preset-option" data-i="' + i + '">' + esc(p.name) + ' ' + yen(p.amount) + (p.freeMonths ? '・' + p.freeMonths + 'ヶ月無料' : '') + '</button>';
      }).join('') + '</div>';
    }
    h += '</details>';

    /* discounts */
    h += '<details class="fold"' + (d.discounts.length ? ' open' : '') + '><summary>割引 <span class="hint-inline">' + d.discounts.length + '件・マイナスで入力</span></summary>';
    if (d.discounts.length) {
      h += itemHead('disc');
      h += '<div class="item-list">';
      d.discounts.forEach(function (o, i) {
        h += '<div class="item-row disc">' +
          '<input class="input" data-disc="' + i + '" data-k="name" value="' + esc(o.name || '') + '" placeholder="名称（自宅セット割など）">' +
          '<input class="input num" inputmode="decimal" data-disc="' + i + '" data-k="amount" value="' + esc(val(o.amount)) + '" placeholder="-1,100" aria-label="割引額">' +
          '<button class="del" data-action="del-discount" data-i="' + i + '" type="button" aria-label="割引を削除">✕</button>' +
          '<input class="input cond" data-disc="' + i + '" data-k="cond" value="' + esc(o.cond || '') + '" placeholder="適用条件メモ（例：auひかり加入・家族3人以上）">' +
          '</div>';
      });
      h += '</div>';
    } else {
      h += '<p class="mini-note">割引なし（「＋ 割引を追加」か、下のプリセットからワンタップで入ります）</p>';
    }
    h += '<div class="btn-row" style="margin:6px 0 4px"><button class="btn small" data-action="add-discount" type="button">＋ 割引を追加</button></div>';
    if (discPresets.length) {
      h += '<div class="preset-chips">' + discPresets.map(function (p, i) {
        return '<button type="button" data-action="preset-discount" data-i="' + i + '">' + esc(p.name) + ' ' + signedYen(p.amount) + '</button>';
      }).join('') + '</div>';
    }
    h += '</details>';

    /* initial */
    h += '<div class="section-title" style="margin-top:14px">初期費用</div><div class="form-grid">' +
      '<div class="field"><label>事務手数料</label><input class="input num" inputmode="decimal" data-draft="fee" value="' + esc(val(d.fee)) + '" placeholder="0"></div>' +
      '<div class="field"><label>端末初回</label><input class="input num" inputmode="decimal" data-draft="deviceFirst" value="' + esc(val(d.deviceFirst)) + '" placeholder="0"></div>' +
      '<div class="field"><label>初月</label><input class="input num" inputmode="decimal" data-draft="firstMonth" value="' + esc(val(d.firstMonth)) + '" placeholder="0"></div>' +
      '<div class="field"><label>その他初期 <span class="hint-inline">差額など</span></label><input class="input num" inputmode="decimal" data-draft="otherInit" value="' + esc(val(d.otherInit)) + '" placeholder="0"></div>' +
      '</div>';
    var feePresets = carrierFees(d.carrier);
    if (feePresets.length) {
      h += '<div class="preset-chips" style="margin-top:-4px">' + feePresets.map(function (f) {
        return '<button type="button" data-action="preset-fee" data-amount="' + f.amount + '">事務手数料 ' + esc(f.label) + ' ' + yen(f.amount) + '</button>';
      }).join('') + '</div>';
    }

    /* other + cb */
    h += '<div class="section-title">その他・キャッシュバック</div><div class="form-grid">' +
      '<div class="field"><label>その他月額調整</label><input class="input num" inputmode="decimal" data-draft="otherMonthly" value="' + esc(val(d.otherMonthly)) + '" placeholder="0"></div>' +
      '<div class="field"><label>CB</label><input class="input num" inputmode="decimal" data-draft="cb" value="' + esc(val(d.cb)) + '" placeholder="0"></div>' +
      '<div class="field"><label>端末売却益 <span class="hint-inline">見込/実績</span></label><input class="input num" inputmode="decimal" data-draft="saleProfit" value="' + esc(val(d.saleProfit)) + '" placeholder="0"></div>' +
      '<div class="field"><label>メモ</label><input class="input" data-draft="note" value="' + esc(d.note || '') + '" placeholder="任意"></div>' +
      '</div>';
    h += '<div class="check-line"><input type="checkbox" id="row-sale-realized"' + (d.saleRealized ? ' checked' : '') + '><label for="row-sale-realized">端末売却益は実績（すでに売却済み）</label></div>';

    h += sheetActions();
    return h;
  }

  function openRowSheet(kind, index) {
    var c = currentCase(); if (!c) return;
    var r = kind === 'line' ? c.lines[index] : (kind === 'net' ? c.net : c.denki);
    if (!r) return;
    ui.sheet = { type: 'row', kind: kind, index: index, draft: clone(r) };
    openSheet(rowSheetBody());
  }

  function openLineSheet(index) {
    var c = currentCase(); if (!c) return;
    var l = c.lines[index]; if (!l) return;
    ui.sheet = { type: 'line', index: index };
    var rd = returnDeadline(l);
    var brands = ['', 'Visa', 'Mastercard', 'JCB', 'American Express', 'Diners', 'その他'];
    openSheet('<h2>' + (CIRCLED[index] || index + 1) + ' 回線の情報</h2><p class="sub">端末内にだけ保存されます</p>' +
      '<div class="form-grid">' +
      '<div class="field"><label>契約者</label><input class="input" data-field="contractor" value="' + esc(l.contractor) + '" autocomplete="off"></div>' +
      '<div class="field"><label>使用者</label><input class="input" data-field="user" value="' + esc(l.user) + '" autocomplete="off"></div>' +
      '<div class="field"><label>電話番号</label><input class="input" type="tel" data-field="number" value="' + esc(l.number) + '" autocomplete="off"></div>' +
      '<div class="field"><label>機種</label><input class="input" data-field="model" value="' + esc(l.model) + '" autocomplete="off"></div>' +
      '<div class="field"><label>MNP予約番号</label><input class="input" data-field="reservation" value="' + esc(l.reservation) + '" autocomplete="off"></div>' +
      '<div class="field"><label>有効期限</label><input class="input" type="date" data-field="expiry" value="' + esc(normDate(l.expiry)) + '"></div>' +
      '<div class="field span-2"><label>現在キャリア</label><input class="input" list="carrier-list-2" data-field="carrier" value="' + esc(l.carrier) + '" placeholder="例）ワイモバイル" autocomplete="off">' +
      '<datalist id="carrier-list-2">' + carrierNames().map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('') + '</datalist></div>' +
      '<div class="field span-2"><label>契約日（開通日） <span class="hint-inline">空欄は案件の契約日</span></label><input class="input" type="date" data-field="activateDate" value="' + esc(normDate(l.activateDate)) + '"></div>' +
      '<div class="field span-2"><label>Yahoo!（Yahoo ID連携）</label><select class="input" data-field="yahoo">' +
      ['', 'あり', 'なし'].map(function (v) {
        return '<option value="' + v + '"' + (l.yahoo === v ? ' selected' : '') + '>' + (v || '未設定') + '</option>';
      }).join('') + '</select></div>' +
      '</div>' +

      '<div class="section-title">支払い・アカウント</div><div class="form-grid">' +
      '<div class="field"><label>カードブランド</label><select class="input" data-field="cardBrand">' +
      brands.map(function (b) { return '<option value="' + esc(b) + '"' + (l.payCard.brand === b ? ' selected' : '') + '>' + esc(b || '未設定') + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>カード下4桁</label><input class="input num" inputmode="numeric" maxlength="4" data-field="cardLast4" value="' + esc(l.payCard.last4) + '" placeholder="1234" autocomplete="off"></div>' +
      '<div class="field span-2"><label>カードメモ</label><input class="input" data-field="cardMemo" value="' + esc(l.payCard.memo) + '" placeholder="例）メインのゴールドカード" autocomplete="off"></div>' +
      '<div class="field span-2"><label>紐付けアカウント</label><input class="input" data-field="account" value="' + esc(l.account) + '" placeholder="例）Yahoo ID / au ID / dアカウント（メモ）" autocomplete="off"></div>' +
      '</div><p class="hint">カード番号全体は保存しません（ブランド・下4桁・メモのみ）。</p>' +

      '<div class="section-title">端末返却プログラム</div><div class="form-grid">' +
      '<div class="field"><label>端末購入日</label><input class="input" type="date" data-field="purchaseDate" value="' + esc(normDate(l.purchaseDate)) + '"></div>' +
      '<div class="field"><label>返却月数 <span class="hint-inline">例:24</span></label><input class="input num" inputmode="numeric" data-field="returnMonths" value="' + esc(val(l.returnMonths)) + '" placeholder="0"></div>' +
      '</div>' +
      '<div class="check-line"><input type="checkbox" id="line-return-done"' + (l.returnDone ? ' checked' : '') + '><label for="line-return-done">端末を返却済み</label></div>' +
      '<p class="hint">期限 = 購入日＋Nヶ月の月末（例：24ヶ月目）。' + (rd ? '現在の期限: ' + esc(dateLabel(rd)) : '購入日と月数を入れると自動計算します。') + '</p>' +

      '<div class="section-title">変更履歴</div>' +
      historyHtml(l.history) +
      '<button class="btn block small" data-action="add-history" type="button" style="margin-top:8px">現在の内容を履歴に追加</button>' +
      sheetActions());
  }

  function applyLineFields(l, v) {
    ['contractor', 'user', 'number', 'model', 'reservation', 'carrier'].forEach(function (k) { l[k] = (v[k] || '').trim(); });
    l.expiry = normDate(v.expiry || '');
    l.activateDate = normDate(v.activateDate || '');
    l.yahoo = v.yahoo || '';
    l.payCard = {
      brand: v.cardBrand || '',
      last4: String(v.cardLast4 || '').replace(/\D/g, '').slice(0, 4),
      memo: (v.cardMemo || '').trim()
    };
    l.account = (v.account || '').trim();
    l.purchaseDate = normDate(v.purchaseDate || '');
    l.returnMonths = clamp(toNum(v.returnMonths), 0, 120);
    var rd = $('#line-return-done');
    if (rd) l.returnDone = rd.checked;
  }

  function openBulkSheet() {
    var c = currentCase(); if (!c) return;
    ui.sheet = { type: 'bulk', draft: { fee: '', deviceFirst: '', firstMonth: '', planBase: '', deviceMonthly: '', cb: '', carrier: '', plan: '' } };
    rerenderBulkSheet();
    openSheet(bulkSheetBody());
  }

  function bulkSheetBody() {
    var d = ui.sheet.draft;
    var inputs = [
      ['fee', '事務手数料'], ['deviceFirst', '端末初回'], ['firstMonth', '初月'],
      ['planBase', 'プラン基本料金'], ['deviceMonthly', '端末月額'], ['cb', 'CB']
    ];
    var h = '<h2>9回線に一括適用</h2><p class="sub">入力した項目だけ、9回線すべてに反映します（空欄は変更しません）</p>' +
      '<div class="form-grid">';
    inputs.forEach(function (p) {
      h += '<div class="field"><label>' + esc(p[1]) + '</label><input class="input num" inputmode="decimal" data-bulk="' + p[0] + '" value="' + esc(d[p[0]]) + '" placeholder="変更しない"></div>';
    });
    h += '<div class="field span-2"><label>キャリア（変更するときだけ）</label><input class="input" list="carrier-list-3" data-bulk="carrier" value="' + esc(d.carrier) + '" placeholder="変更しない" autocomplete="off">' +
      '<datalist id="carrier-list-3">' + carrierNames().map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('') + '</datalist></div>' +
      '<div class="field span-2"><label>プラン名（変更するときだけ）</label><input class="input" data-bulk="plan" value="' + esc(d.plan) + '" placeholder="変更しない" autocomplete="off"></div>' +
      '</div>' +
      '<p class="hint">オプション・割引までまとめて同じにしたいときは、計算画面の「①のプランをコピー」を使ってください。</p>' +
      '<button class="btn block" data-action="bulk-fill-first" type="button" style="margin:4px 0 12px">①回線の値を雛形に入れる</button>' +
      sheetActions('9回線に適用');
    return h;
  }

  function rerenderBulkSheet() {
    if (!ui.sheet || ui.sheet.type !== 'bulk') return;
    rerenderSheet(bulkSheetBody());
  }

  function openCaseInfoSheet() {
    var c = currentCase(); if (!c) return;
    ui.sheet = {
      type: 'case-info',
      draft: {
        name: c.name, fromCarrier: c.fromCarrier, toCarrier: c.toCarrier, shop: c.shop,
        contractDate: c.contractDate, status: c.status, cbDue: c.cbDue, cbReceived: c.cbReceived,
        net: { carrier: c.net.carrier, monthly: c.net.planBase, penalty: c.net.otherInit, cb: c.net.cb },
        denki: { carrier: c.denki.carrier, monthly: c.denki.planBase, penalty: c.denki.otherInit, cb: c.denki.cb }
      }
    };
    openSheet(caseInfoBody());
  }

  function caseInfoBody() {
    var d = ui.sheet.draft;
    var h = '<h2>案件情報</h2><p class="sub">キャリア・契約日・CB・光/でんきをまとめて管理します</p>';
    h += '<div class="field"><label>案件名</label><input class="input" data-ci="name" value="' + esc(d.name) + '"></div>';
    h += '<div class="form-grid">' +
      '<div class="field"><label>乗り換え元キャリア</label><input class="input" list="carrier-list-4" data-ci="fromCarrier" value="' + esc(d.fromCarrier) + '" placeholder="例）ワイモバイル" autocomplete="off">' +
      '<datalist id="carrier-list-4">' + carrierNames().map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('') + '</datalist></div>' +
      '<div class="field"><label>乗り換え先キャリア</label><input class="input" list="carrier-list-5" data-ci="toCarrier" value="' + esc(d.toCarrier) + '" placeholder="例）UQモバイル" autocomplete="off">' +
      '<datalist id="carrier-list-5">' + carrierNames().map(function (n) { return '<option value="' + esc(n) + '"></option>'; }).join('') + '</datalist></div>' +
      '<div class="field"><label>店舗名</label><input class="input" data-ci="shop" value="' + esc(d.shop) + '" placeholder="例）◯◯モバイル △△店" autocomplete="off"></div>' +
      '<div class="field"><label>ステータス</label><select class="input" data-ci="status">' +
      STATUSES.map(function (s) { return '<option value="' + s + '"' + (d.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label>契約日（開通日）</label><input class="input" type="date" data-ci="contractDate" value="' + esc(normDate(d.contractDate)) + '"></div>' +
      '<div class="field"><label>CB受取予定日</label><input class="input" type="date" data-ci="cbDue" value="' + esc(normDate(d.cbDue)) + '"></div>' +
      '</div>' +
      '<div class="check-line"><input type="checkbox" id="ci-cb-received"' + (d.cbReceived ? ' checked' : '') + '><label for="ci-cb-received">CBを受け取り済み</label></div>' +
      '<p class="hint">解約可能目安は契約日から自動計算します（' + esc(d.contractDate ? cancelDates(d.contractDate) : '契約日を入れると表示') + '）。</p>';

    h += '<div class="section-title" style="margin-top:16px">光回線（🌐 の行と連動）</div><div class="form-grid">' +
      '<div class="field span-2"><label>乗換先</label><input class="input" data-ci-net="carrier" value="' + esc(d.net.carrier) + '" placeholder="例）auひかり" autocomplete="off"></div>' +
      '<div class="field"><label>月額</label><input class="input num" inputmode="decimal" data-ci-net="monthly" value="' + esc(val(d.net.monthly)) + '" placeholder="0"></div>' +
      '<div class="field"><label>解約違約金/工事費</label><input class="input num" inputmode="decimal" data-ci-net="penalty" value="' + esc(val(d.net.penalty)) + '" placeholder="0"></div>' +
      '<div class="field"><label>CB</label><input class="input num" inputmode="decimal" data-ci-net="cb" value="' + esc(val(d.net.cb)) + '" placeholder="0"></div>' +
      '</div>';

    h += '<div class="section-title" style="margin-top:14px">でんき（⚡ の行と連動）</div><div class="form-grid">' +
      '<div class="field span-2"><label>乗換先</label><input class="input" data-ci-denki="carrier" value="' + esc(d.denki.carrier) + '" placeholder="例）auでんき" autocomplete="off"></div>' +
      '<div class="field"><label>月額</label><input class="input num" inputmode="decimal" data-ci-denki="monthly" value="' + esc(val(d.denki.monthly)) + '" placeholder="0"></div>' +
      '<div class="field"><label>解約違約金/工事費</label><input class="input num" inputmode="decimal" data-ci-denki="penalty" value="' + esc(val(d.denki.penalty)) + '" placeholder="0"></div>' +
      '<div class="field"><label>CB</label><input class="input num" inputmode="decimal" data-ci-denki="cb" value="' + esc(val(d.denki.cb)) + '" placeholder="0"></div>' +
      '</div>';

    h += sheetActions();
    return h;
  }

  function openTemplateSheet() {
    var to = 'UQモバイル';
    ui.sheet = {
      type: 'template',
      draft: { name: '', fromCarrier: '', toCarrier: to, shop: '', contractDate: ymd(todayStart()), plan: '', planBase: '', feeAmount: '4950', discSel: {}, optSel: {} }
    };
    resetTemplateSelection();
    openSheet(templateBody());
  }

  function resetTemplateSelection() {
    var d = ui.sheet.draft;
    var preset = carrierPreset(d.toCarrier);
    d.discSel = {}; d.optSel = {};
    d.feeAmount = preset && preset.fees.length ? String(preset.fees[0].amount) : '';
    if (preset) {
      preset.discounts.forEach(function (x, i) { if (x.def) d.discSel[i] = true; });
    }
  }

  function templateBody() {
    var d = ui.sheet.draft;
    var preset = carrierPreset(d.toCarrier);
    var plans = preset ? preset.plans : [];
    var h = '<h2>新DBテンプレート</h2><p class="sub">キャリアのプリセット（プラン・割引・光/でんき）付きで、9回線の案件を新しく作ります</p>';
    h += '<div class="field"><label>案件名</label><input class="input" data-tpl="name" value="' + esc(d.name) + '" placeholder="例）UQ_◯◯店"></div>';
    h += '<div class="form-grid">' +
      '<div class="field"><label>乗り換え元キャリア</label><select class="input" data-tpl="fromCarrier"><option value="">未設定</option>' +
      carrierNames().map(function (n) { return '<option value="' + esc(n) + '"' + (d.fromCarrier === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>乗り換え先キャリア</label><select class="input" id="tpl-carrier">' +
      carrierNames().map(function (n) { return '<option value="' + esc(n) + '"' + (d.toCarrier === n ? ' selected' : '') + '>' + esc(n) + '</option>'; }).join('') + '</select></div>' +
      '<div class="field"><label>店舗名</label><input class="input" data-tpl="shop" value="' + esc(d.shop) + '" placeholder="例）◯◯店" autocomplete="off"></div>' +
      '<div class="field"><label>契約日（開通日）</label><input class="input" type="date" data-tpl="contractDate" value="' + esc(normDate(d.contractDate)) + '"></div>';
    if (plans.length) {
      h += '<div class="field span-2"><label>プラン候補</label><select class="input" id="tpl-plan"><option value="">— 選択しない —</option>' +
        plans.map(function (p, i) { return '<option value="' + i + '">' + esc(p.name) + (p.price != null ? '（' + yen(p.price) + '）' : '（料金を入力）') + '</option>'; }).join('') + '</select></div>';
    }
    h += '<div class="field span-2"><label>プラン名</label><input class="input" data-tpl="plan" value="' + esc(d.plan) + '" placeholder="例）トクトクプラン2" autocomplete="off"></div>' +
      '<div class="field span-2"><label>プラン基本料金 <span class="hint-inline">税込/月</span></label><input class="input num" inputmode="decimal" data-tpl="planBase" value="' + esc(val(d.planBase)) + '" placeholder="0"></div>';
    if (preset && preset.fees.length) {
      h += '<div class="field span-2"><label>事務手数料（9回線に入れる）</label><select class="input" data-tpl="feeAmount">' +
        preset.fees.map(function (f) {
          return '<option value="' + f.amount + '"' + (String(d.feeAmount) === String(f.amount) ? ' selected' : '') + '>' + esc(f.label) + ' ' + yen(f.amount) + '</option>';
        }).join('') + '</select></div>';
    }
    h += '</div>';

    if (preset && preset.discounts.length) {
      var selCount = Object.keys(d.discSel).filter(function (k) { return d.discSel[k]; }).length;
      h += '<details class="fold" open><summary>9回線に入れる割引 <span class="hint-inline">' + selCount + '件選択</span></summary><div class="check-list">' +
        preset.discounts.map(function (p, i) {
          return '<label><input type="checkbox" data-tpl-disc="' + i + '"' + (d.discSel[i] ? ' checked' : '') + '>' +
            '<span>' + esc(p.name) + ' <b>' + signedYen(p.amount) + '</b><small style="color:var(--muted)">' + esc(p.cond || '') + '</small></span></label>';
        }).join('') + '</div></details>';
    }
    if (preset && preset.options.length) {
      var optCount = Object.keys(d.optSel).filter(function (k) { return d.optSel[k]; }).length;
      h += '<details class="fold"' + (optCount ? ' open' : '') + '><summary>9回線に入れるオプション <span class="hint-inline">' + optCount + '件選択</span></summary><div class="check-list">' +
        preset.options.map(function (p, i) {
          return '<label><input type="checkbox" data-tpl-opt="' + i + '"' + (d.optSel[i] ? ' checked' : '') + '>' +
            '<span>' + esc(p.name) + ' <b>' + yen(p.amount) + '/月</b>' + (p.freeMonths ? '<small style="color:var(--muted)">' + p.freeMonths + 'ヶ月無料</small>' : '') + '</span></label>';
        }).join('') + '</div></details>';
    }
    h += '<p class="hint">金額は2026年12月時点の目安です。実際の請求・条件に合わせて、あとから各回線で編集できます。ネット・でんきは' +
      esc(preset ? (preset.net || '未設定') + ' / ' + (preset.denki || '未設定') : '未設定') + ' で作ります。</p>';
    h += sheetActions('この内容で作る');
    return h;
  }

  function rerenderTemplate() {
    if (!ui.sheet || ui.sheet.type !== 'template') return;
    rerenderSheet(templateBody());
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
    if (a === 'new-template') { openTemplateSheet(); return; }
    if (a === 'edit-case-info') { openCaseInfoSheet(); return; }
    if (a === 'rename-case') { openRenameSheet(t.dataset.id); return; }
    if (a === 'dup-case') {
      var src = getCase(t.dataset.id); if (!src) return;
      var copy = clone(src);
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
      c.months = clamp(Number(t.dataset.m), 1, MAX_MONTHS); c.updatedAt = Date.now();
      save(); render(); return;
    }
    if (a === 'step-months') {
      c = currentCase(); if (!c) return;
      c.months = clamp((c.months || 0) + Number(t.dataset.d), 1, MAX_MONTHS); c.updatedAt = Date.now();
      save(); render(); return;
    }
    if (a === 'bulk-apply') { openBulkSheet(); return; }
    if (a === 'bulk-fill-first') { bulkFillFirst(); return; }
    if (a === 'copy-plan-all') { copyPlanToAll(); return; }
    if (a === 'edit-row') { openRowSheet(t.dataset.kind, Number(t.dataset.i)); return; }
    if (a === 'edit-line') { openLineSheet(Number(t.dataset.i)); return; }
    if (a === 'sheet-save') { saveSheet(); return; }
    if (a === 'close-sheet') { closeSheet(); return; }
    if (a === 'add-option') {
      var s1 = ui.sheet; if (!s1 || s1.type !== 'row') return;
      s1.draft.options.push({ id: uid(), name: '', amount: 0, freeMonths: 0 });
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'del-option') {
      var s2 = ui.sheet; if (!s2 || s2.type !== 'row') return;
      s2.draft.options.splice(Number(t.dataset.i), 1);
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'preset-option') {
      var s3 = ui.sheet; if (!s3 || s3.type !== 'row') return;
      var po = carrierPreset(s3.draft.carrier);
      if (!po) return;
      var srcO = po.options[Number(t.dataset.i)]; if (!srcO) return;
      s3.draft.options.push({ id: uid(), name: srcO.name, amount: srcO.amount, freeMonths: srcO.freeMonths || 0 });
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'add-discount') {
      var s4 = ui.sheet; if (!s4 || s4.type !== 'row') return;
      s4.draft.discounts.push({ id: uid(), name: '', amount: -1000, cond: '' });
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'del-discount') {
      var s5 = ui.sheet; if (!s5 || s5.type !== 'row') return;
      s5.draft.discounts.splice(Number(t.dataset.i), 1);
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'preset-discount') {
      var s6 = ui.sheet; if (!s6 || s6.type !== 'row') return;
      var pd = carrierPreset(s6.draft.carrier);
      if (!pd) return;
      var srcD = pd.discounts[Number(t.dataset.i)]; if (!srcD) return;
      s6.draft.discounts.push({ id: uid(), name: srcD.name, amount: srcD.amount, cond: srcD.cond || '' });
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'preset-fee') {
      var s7 = ui.sheet; if (!s7 || s7.type !== 'row') return;
      s7.draft.fee = Number(t.dataset.amount) || 0;
      rerenderSheet(rowSheetBody()); return;
    }
    if (a === 'add-history') {
      var ch = currentCase(); var s8 = ui.sheet;
      if (!ch || !s8 || s8.type !== 'line') return;
      var lh = ch.lines[s8.index]; if (!lh) return;
      applyLineFields(lh, readSheetFields());
      lh.history.unshift({
        id: uid(), date: ymd(todayStart()), carrier: lh.carrier, plan: lh.plan,
        planBase: lh.planBase, activateDate: lh.activateDate, note: '手動追加'
      });
      ch.updatedAt = Date.now();
      save(); openLineSheet(s8.index); toast('履歴に追加しました'); return;
    }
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
    if (a === 'load-builtin') { loadBuiltin(); return; }
    if (a === 'clear-all') { clearAll(); return; }
  });

  document.addEventListener('input', function (e) {
    var t = e.target;

    if (t.id === 'months-input') {
      var c = currentCase(); if (!c) return;
      var v = String(t.value).replace(/[^\d]/g, '');
      if (v === '') return;
      c.months = clamp(Number(v), 1, MAX_MONTHS);
      c.updatedAt = Date.now();
      save();
      updateLiveSummary(c);
      return;
    }

    var s = ui.sheet;
    if (!s || !t.closest('#sheet')) return;

    if (s.type === 'row') {
      if (t.dataset.draft != null) {
        s.draft[t.dataset.draft] = t.value;
        updateRowPreview();
      } else if (t.dataset.opt != null) {
        var o = s.draft.options[Number(t.dataset.opt)];
        if (o) { o[t.dataset.k] = t.value; updateRowPreview(); }
      } else if (t.dataset.disc != null) {
        var dd = s.draft.discounts[Number(t.dataset.disc)];
        if (dd) { dd[t.dataset.k] = t.value; updateRowPreview(); }
      }
      return;
    }
    if (s.type === 'bulk') {
      if (t.dataset.bulk != null) s.draft[t.dataset.bulk] = t.value;
      return;
    }
    if (s.type === 'case-info') {
      if (t.dataset.ci != null) s.draft[t.dataset.ci] = t.value;
      else if (t.dataset.ciNet != null) s.draft.net[t.dataset.ciNet] = t.value;
      else if (t.dataset.ciDenki != null) s.draft.denki[t.dataset.ciDenki] = t.value;
      return;
    }
    if (s.type === 'template') {
      if (t.dataset.tpl != null) s.draft[t.dataset.tpl] = t.value;
      return;
    }
  });

  document.addEventListener('change', function (e) {
    var t = e.target;

    if (t.id === 'months-input') {
      var c = currentCase(); if (!c) return;
      c.months = clamp(Number(String(t.value).replace(/[^\d]/g, '')) || DEFAULT_MONTHS, 1, MAX_MONTHS);
      save(); render(); return;
    }
    if (t.id === 'case-select') {
      state.currentId = t.value; save(); render(); return;
    }
    if (t.id === 'sort-select') {
      ui.sort = t.value; render(); return;
    }
    if (t.id === 'mask-toggle') {
      state.mask = t.checked; save(); render(); return;
    }

    var s = ui.sheet;
    if (!s || !t.closest('#sheet')) return;

    if (s.type === 'row') {
      if (t.id === 'plan-pick') {
        var pr = carrierPreset(s.draft.carrier);
        var p = pr ? pr.plans[Number(t.value)] : null;
        if (p) {
          s.draft.plan = p.name;
          if (p.price != null) s.draft.planBase = p.price;
          rerenderSheet(rowSheetBody());
        }
        return;
      }
      if (t.dataset.draft === 'carrier') { rerenderSheet(rowSheetBody()); return; }
      if (t.id === 'row-sale-realized') { s.draft.saleRealized = t.checked; updateRowPreview(); return; }
      if (t.dataset.optCheck != null) {
        var oc = s.draft.options[Number(t.dataset.optCheck)];
        if (oc) oc.cancelled = t.checked;
        return;
      }
      return;
    }

    if (s.type === 'bulk') {
      if (t.dataset.bulk === 'carrier') { s.draft.carrier = t.value; }
      return;
    }

    if (s.type === 'case-info') {
      if (t.id === 'ci-cb-received') s.draft.cbReceived = t.checked;
      return;
    }

    if (s.type === 'template') {
      if (t.dataset.tpl != null && t.tagName === 'SELECT') { s.draft[t.dataset.tpl] = t.value; return; }
      if (t.id === 'tpl-carrier') {
        s.draft.toCarrier = t.value;
        s.draft.plan = ''; s.draft.planBase = '';
        resetTemplateSelection();
        rerenderTemplate();
        return;
      }
      if (t.id === 'tpl-plan') {
        var tp = carrierPreset(s.draft.toCarrier);
        var pp = tp ? tp.plans[Number(t.value)] : null;
        if (pp) {
          s.draft.plan = pp.name;
          if (pp.price != null) s.draft.planBase = pp.price;
          rerenderTemplate();
        }
        return;
      }
      if (t.dataset.tplDisc != null) {
        var di = t.dataset.tplDisc;
        if (t.checked) s.draft.discSel[di] = true; else delete s.draft.discSel[di];
        return;
      }
      if (t.dataset.tplOpt != null) {
        var oi = t.dataset.tplOpt;
        if (t.checked) s.draft.optSel[oi] = true; else delete s.draft.optSel[oi];
        return;
      }
      return;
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
    var map = { 'sum-eff': t.eff, 'sum-term': t.term, 'sum-init': t.init, 'sum-cost': t.cost, 'sum-cb': t.cb, 'sum-sale': t.sale };
    Object.keys(map).forEach(function (id) {
      var el = $('#' + id);
      if (el) el.textContent = yen(map[id]);
    });
    var termLabel = $('#sum-term-label');
    if (termLabel) termLabel.textContent = '実質維持費（' + c.months + 'ヶ月）';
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

  function bulkFillFirst() {
    var c = currentCase(); if (!c || !ui.sheet || ui.sheet.type !== 'bulk') return;
    var f = c.lines[0];
    ['fee', 'deviceFirst', 'firstMonth', 'planBase', 'deviceMonthly', 'cb'].forEach(function (k) {
      ui.sheet.draft[k] = fmtInputVal(f[k]);
    });
    ui.sheet.draft.carrier = f.carrier || '';
    ui.sheet.draft.plan = f.plan || '';
    rerenderBulkSheet();
    toast('①回線の値を入れました');
  }

  function copyPlanToAll() {
    var c = currentCase(); if (!c) return;
    var src = c.lines[0];
    if (!window.confirm('①回線のキャリア・プラン・オプション・割引を、9回線すべてにコピーします。よろしいですか？')) return;
    c.lines.forEach(function (l) {
      l.carrier = src.carrier;
      l.plan = src.plan;
      l.planBase = src.planBase;
      l.options = clone(src.options);
      l.discounts = clone(src.discounts);
    });
    c.updatedAt = Date.now();
    save(); render(); toast('①回線のプランを9回線にコピーしました');
  }

  function saveSheet() {
    var s = ui.sheet; if (!s) return;
    var c;

    if (s.type === 'new-case') {
      var v0 = readSheetFields();
      var name0 = (v0.name || '').trim();
      if (!name0) { toast('案件名を入れてください'); return; }
      c = newCase(name0);
      state.cases.unshift(c);
      state.currentId = c.id;
      save(); closeSheet(); ui.tab = 'calc'; render(); toast('案件を追加しました');
      return;
    }

    if (s.type === 'rename') {
      var v1 = readSheetFields();
      c = getCase(s.id); if (!c) { closeSheet(); return; }
      var nn = (v1.name || '').trim();
      if (!nn) { toast('案件名を入れてください'); return; }
      c.name = nn; c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('案件名を変更しました');
      return;
    }

    if (s.type === 'template') {
      var d0 = s.draft;
      var nm = String(d0.name || '').trim();
      if (!nm) { toast('案件名を入れてください'); return; }
      var preset0 = carrierPreset(d0.toCarrier);
      var discs = [], opts = [];
      if (preset0) {
        preset0.discounts.forEach(function (p, i) {
          if (d0.discSel[i]) discs.push({ id: uid(), name: p.name, amount: p.amount, cond: p.cond || '' });
        });
        preset0.options.forEach(function (p, i) {
          if (d0.optSel[i]) opts.push({ id: uid(), name: p.name, amount: p.amount, freeMonths: p.freeMonths || 0 });
        });
      }
      c = newCase(nm);
      c.fromCarrier = String(d0.fromCarrier || '');
      c.toCarrier = String(d0.toCarrier || '');
      c.shop = String(d0.shop || '').trim();
      c.contractDate = normDate(d0.contractDate || '');
      c.status = '検討中';
      c.lines.forEach(function (l) {
        l.carrier = c.toCarrier;
        l.plan = String(d0.plan || '').trim();
        l.planBase = toNum(d0.planBase);
        l.activateDate = c.contractDate;
        l.fee = toNum(d0.feeAmount);
        l.discounts = clone(discs);
        l.options = clone(opts);
        l.history = [{
          id: uid(), date: c.contractDate || ymd(todayStart()), carrier: c.toCarrier,
          plan: l.plan, planBase: l.planBase, activateDate: c.contractDate, note: '契約開始'
        }];
      });
      if (preset0) {
        c.net.carrier = preset0.net || '';
        c.denki.carrier = preset0.denki || '';
      }
      state.cases.unshift(c);
      state.currentId = c.id;
      save(); closeSheet(); ui.tab = 'calc'; render();
      toast('テンプレートから案件を作成しました');
      return;
    }

    c = currentCase(); if (!c) { closeSheet(); return; }

    if (s.type === 'row') {
      var r = s.kind === 'line' ? c.lines[s.index] : (s.kind === 'net' ? c.net : c.denki);
      if (!r) { closeSheet(); return; }
      var before = { carrier: r.carrier, plan: r.plan, planBase: r.planBase, activateDate: r.activateDate };
      var nd = normalizeRow(s.draft, s.kind);
      Object.keys(nd).forEach(function (k) { r[k] = nd[k]; });
      if (before.carrier !== r.carrier || before.plan !== r.plan ||
        toNum(before.planBase) !== toNum(r.planBase) || before.activateDate !== r.activateDate) {
        r.history = r.history || [];
        r.history.unshift({
          id: uid(), date: ymd(todayStart()), carrier: r.carrier, plan: r.plan,
          planBase: r.planBase, activateDate: r.activateDate, note: '変更'
        });
      }
      c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('保存しました');
      return;
    }

    if (s.type === 'line') {
      var v2 = readSheetFields();
      var l = c.lines[s.index]; if (!l) { closeSheet(); return; }
      applyLineFields(l, v2);
      c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('回線情報を保存しました');
      return;
    }

    if (s.type === 'bulk') {
      var d1 = s.draft;
      var keys = ['fee', 'deviceFirst', 'firstMonth', 'planBase', 'deviceMonthly', 'cb'];
      var applied = 0;
      c.lines.forEach(function (line) {
        keys.forEach(function (k) {
          var raw = (d1[k] == null ? '' : String(d1[k])).trim();
          if (raw === '') return;
          line[k] = toNum(raw);
          applied++;
        });
        var car = String(d1.carrier || '').trim();
        if (car) { line.carrier = car; applied++; }
        var pl = String(d1.plan || '').trim();
        if (pl) { line.plan = pl; applied++; }
      });
      c.updatedAt = Date.now();
      save(); closeSheet(); render();
      toast(applied ? '9回線に適用しました' : '変更はありませんでした');
      return;
    }

    if (s.type === 'case-info') {
      var d2 = s.draft;
      var name2 = String(d2.name || '').trim();
      if (!name2) { toast('案件名を入れてください'); return; }
      c.name = name2;
      var oldContractDate = c.contractDate;
      c.fromCarrier = String(d2.fromCarrier || '').trim();
      c.toCarrier = String(d2.toCarrier || '').trim();
      c.shop = String(d2.shop || '').trim();
      c.status = STATUSES.indexOf(d2.status) >= 0 ? d2.status : '検討中';
      c.contractDate = normDate(d2.contractDate || '');
      if (oldContractDate !== c.contractDate) {
        c.lines.forEach(function (l) {
          if (!l.activateDate || l.activateDate === oldContractDate) l.activateDate = c.contractDate;
        });
      }
      c.cbDue = normDate(d2.cbDue || '');
      c.cbReceived = $('#ci-cb-received') ? $('#ci-cb-received').checked : !!d2.cbReceived;
      c.net.carrier = String(d2.net.carrier || '').trim();
      c.net.planBase = toNum(d2.net.monthly);
      c.net.otherInit = toNum(d2.net.penalty);
      c.net.cb = toNum(d2.net.cb);
      c.denki.carrier = String(d2.denki.carrier || '').trim();
      c.denki.planBase = toNum(d2.denki.monthly);
      c.denki.otherInit = toNum(d2.denki.penalty);
      c.denki.cb = toNum(d2.denki.cb);
      c.updatedAt = Date.now();
      save(); closeSheet(); render(); toast('案件情報を保存しました');
      return;
    }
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
      item.planBase = num(g('monthly')) || 0;
      item.deviceMonthly = num(g('deviceMonthly')) || 0;
      item.fee = num(g('fee')) || 0;
      item.deviceFirst = num(g('deviceFirst')) || 0;
      item.firstMonth = num(g('firstMonth')) || 0;
      item.cb = num(g('cb')) || 0;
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
      var lines = rc.lines.slice(0, 12);
      while (lines.length < 9) lines.push(emptyRow('line'));
      return {
        id: uid(),
        name: rc.name,
        months: DEFAULT_MONTHS,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        fromCarrier: '', toCarrier: '', shop: '', contractDate: '', status: '検討中', cbDue: '', cbReceived: false,
        lines: lines,
        net: rc.net || emptyRow('net'),
        denki: rc.denki || emptyRow('denki')
      };
    });

    // シートの手入力値との差額を「その他」に保持（合計行と1円まで合わせる）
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
        ui.report = { cls: '', text: '✅ ' + cases.length + '案件を復元しました（形式 v2 で保存）' };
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
      app: 'mnp-manager', version: 2, exportedAt: new Date().toISOString(),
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
    ui.report = { cls: '', text: '📤 バックアップを書き出しました（mnp-backup-' + stamp + '.json・形式v2）' };
    render();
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
    ui.report = { cls: '', text: '📦 内蔵の初期データ（直近1案件）を入れました（合計利益 ' + yen(builtinProfit()) + '）' };
    ui.tab = 'compare';
    render();
    toast('内蔵の初期データを入れました');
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
    if (!window.confirm('この端末に保存した案件を削除して、内蔵の初期データ（直近1案件）に戻します。よろしいですか？\n（先にJSONバックアップを取っておくと安心です）')) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      localStorage.removeItem(LEGACY_KEY);
    } catch (e) { }
    state = seedBuiltin();
    ui.report = { cls: 'warn', text: '🗑 初期化しました（内蔵の初期データに戻しました）' };
    render();
    toast('初期化しました');
  }

  function buildSamples() {
    var names = ['サンプル太郎', 'サンプル花子', 'サンプル一郎', 'サンプル二郎', 'サンプル三郎', 'サンプル四郎', 'サンプル五月', 'サンプル六実', 'サンプル七海'];
    var models = ['サンプルA', 'サンプルB', 'サンプルC', 'サンプルD', 'サンプルE', 'サンプルF', 'サンプルG', 'サンプルH', 'サンプルI'];
    var d1 = new Date(); d1.setDate(d1.getDate() + 9);
    var d2 = new Date(); d2.setDate(d2.getDate() + 41);
    var iso = function (x) { return ymd(x); };
    function rel(n) { var x = new Date(); x.setDate(x.getDate() + n); return iso(x); }

    function mk(name, opt) {
      var c = newCase(name);
      c.fromCarrier = opt.from || '';
      c.toCarrier = opt.carrier;
      c.shop = opt.shop || '';
      c.contractDate = rel(opt.contractOffset == null ? -30 : opt.contractOffset);
      c.status = opt.status || '契約中';
      c.cbDue = rel(45);
      c.cbReceived = !!opt.cbReceived;
      c.lines.forEach(function (l, i) {
        l.contractor = names[i];
        l.user = names[i];
        l.number = '090-0000-000' + (i + 1);
        l.model = models[i];
        l.reservation = '0000-0000-000' + (i + 1);
        l.expiry = i === 0 ? iso(d1) : iso(d2);
        l.yahoo = (i === 7) ? 'なし' : 'あり';
        l.carrier = opt.carrier;
        l.plan = opt.plan;
        l.planBase = opt.planBase;
        l.activateDate = c.contractDate;
        l.purchaseDate = rel(opt.purchaseOffset == null ? (opt.contractOffset == null ? -30 : opt.contractOffset) : opt.purchaseOffset);
        l.returnMonths = opt.returnMonths || 0;
        l.payCard = { brand: i % 2 ? 'Mastercard' : 'Visa', last4: '000' + (i + 1), memo: i === 0 ? 'メインカード' : '' };
        l.account = i === 0 ? 'サンプルID' : '';
        l.history = [{
          id: uid(), date: c.contractDate, carrier: opt.from || '旧キャリア', plan: '旧プラン',
          planBase: 0, activateDate: c.contractDate, note: '乗り換え前'
        }];
        l.fee = opt.fee;
        l.firstMonth = opt.firstMonth || 0;
        l.deviceMonthly = opt.deviceMonthly || 0;
        l.discounts = (opt.discounts || []).map(function (x) { return { id: uid(), name: x[0], amount: x[1], cond: x[2] || '' }; });
        l.options = (opt.options || []).map(function (x) { return { id: uid(), name: x[0], amount: x[1], freeMonths: x[2] || 0 }; });
        if (i === 0 && l.options.length) l.options[0].cancelDue = rel(10);
        l.cb = opt.cb - (i >= 3 ? 5000 : 0);
        l.saleProfit = i % 4 === 0 ? 8000 : 0;
        l.saleRealized = i % 8 === 0;
      });
      c.net.carrier = opt.netCarrier || '';
      c.net.monthly = 0;
      c.net.planBase = opt.net || 0;
      c.net.cb = opt.netCb || 0;
      c.net.user = opt.netCarrier || '';
      c.denki.carrier = opt.denkiCarrier || '';
      c.denki.cb = opt.denkiCb || 0;
      return c;
    }

    return [
      mk('サンプル_UQモバイル店', {
        from: 'ワイモバイル', carrier: 'UQモバイル', shop: 'サンプルモール店', plan: 'トクトクプラン2', planBase: 4048,
        fee: 4950, firstMonth: 0, cb: 44444, net: 6272, netCarrier: 'auひかり', netCb: 20000, denkiCarrier: 'auでんき',
        returnMonths: 24, purchaseOffset: -730,
        discounts: [['自宅セット割', -1100, 'auひかり'], ['au PAYカードお支払い割', -220, 'カード払い'], ['家族セット割', -550, '家族']],
        options: [['増量オプションⅡ', 550, 7]]
      }),
      mk('サンプル_ワイモバイル店', {
        from: 'docomo', carrier: 'ワイモバイル', shop: 'サンプル駅前店', plan: 'シンプル3 M', planBase: 4378,
        fee: 4950, firstMonth: 0, cb: 35000, net: 5720, netCarrier: 'ソフトバンク光', denkiCarrier: 'ソフトバンクでんき',
        returnMonths: 12,
        discounts: [['おうち割 光セット(A)', -1650, '光セット'], ['PayPayカード割', -330, 'カード払い']],
        options: [['データ増量オプション', 550, 6]], status: '契約中'
      }),
      mk('サンプル_docomo店', {
        from: '楽天モバイル', carrier: 'docomo', shop: 'サンプル西店', plan: 'ドコモ mini2（〜6GB）', planBase: 3278,
        fee: 3850, firstMonth: 0, cb: 30000, net: 5500, netCarrier: 'ドコモ光', denkiCarrier: 'ドコモでんき', denkiCb: 5000,
        discounts: [['ドコモ光セット割', -1100, 'ドコモ光'], ['dカードお支払割', -550, 'dカード'], ['みんなドコモ割', -550, '2回線']],
        options: [], status: '検討中', contractOffset: -5
      })
    ];
  }

  /* ---------------------------------------------------------------- startup */

  window.addEventListener('pagehide', function () {
    clearTimeout(saveTimer);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { }
  });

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
    importCSVText: importCSVText
  };
  window.__mnpReady = true;
})();
