/* 拍账 · 数据层：本地存储、分类、统计、导入导出 */
(function (PZ) {
  'use strict';
  var KEY = 'paizhang.state.v2';

  var COLORS = ['#C2472D', '#D08A3E', '#3E7C8A', '#7C8F5A', '#8A6A8E', '#4E6A9E', '#B5576B', '#5C8A7A', '#C97A4A', '#6E7B8B', '#A0784F', '#7D74B5', '#2F8F9D', '#8E8578'];

  var DEFAULT_CATS = {
    expense: [
      { id: 'food', name: '餐饮', icon: 'bowl', color: '#C2472D' },
      { id: 'transit', name: '交通', icon: 'train', color: '#3E7C8A' },
      { id: 'shopping', name: '购物', icon: 'bag', color: '#D08A3E' },
      { id: 'daily', name: '日用', icon: 'bottle', color: '#7C8F5A' },
      { id: 'home', name: '居家', icon: 'home', color: '#8A6A8E' },
      { id: 'fun', name: '娱乐', icon: 'ticket', color: '#4E6A9E' },
      { id: 'health', name: '医疗', icon: 'cross', color: '#B5576B' },
      { id: 'study', name: '学习', icon: 'book', color: '#5C8A7A' },
      { id: 'gift', name: '人情', icon: 'gift', color: '#C97A4A' },
      { id: 'telecom', name: '通讯', icon: 'phone', color: '#6E7B8B' },
      { id: 'pet', name: '宠物', icon: 'paw', color: '#A0784F' },
      { id: 'sport', name: '运动', icon: 'dumbbell', color: '#7D74B5' },
      { id: 'travel', name: '旅行', icon: 'plane', color: '#2F8F9D' },
      { id: 'other', name: '其他', icon: 'dots', color: '#8E8578' }
    ],
    income: [
      { id: 'salary', name: '工资', icon: 'banknote', color: '#1F6B58' },
      { id: 'bonus', name: '奖金', icon: 'medal', color: '#C08A2E' },
      { id: 'invest', name: '理财', icon: 'trend', color: '#3E7C8A' },
      { id: 'refund', name: '退款', icon: 'refund', color: '#7C8F5A' },
      { id: 'redpacket', name: '红包', icon: 'envelope', color: '#C2472D' },
      { id: 'other_in', name: '其他收入', icon: 'coins', color: '#8E8578' }
    ]
  };

  var SOURCE_LABEL = { ocr: '截图识别', manual: '手动记账', text: '文字识别' };

  function pad2(n) { return n < 10 ? '0' + n : '' + n; }
  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function round2(n) { return Math.round((Number(n) || 0) * 100) / 100; }

  /* ---------------- 格式化 ---------------- */
  var fmt = {
    pad2: pad2,
    money: function (n) {
      n = round2(Math.abs(Number(n) || 0));
      var s = n.toFixed(2), parts = s.split('.');
      return parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',') + '.' + parts[1];
    },
    split: function (n) {
      var s = fmt.money(n).split('.');
      return { int: s[0], dec: s[1] };
    },
    monthOf: function (ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1); },
    monthLabel: function (key) { var p = String(key).split('-'); return p[0] + '年' + (parseInt(p[1], 10)) + '月'; },
    monthShort: function (key) { var p = String(key).split('-'); return (parseInt(p[1], 10)) + '月'; },
    dateKey: function (ts) { var d = new Date(ts); return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); },
    hm: function (ts) { var d = new Date(ts); return pad2(d.getHours()) + ':' + pad2(d.getMinutes()); },
    mdhm: function (ts) { var d = new Date(ts); return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + fmt.hm(ts); },
    datetimeLocal: function (ts) {
      var d = new Date(ts);
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()) + 'T' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    },
    shiftMonth: function (key, delta) {
      var p = String(key).split('-');
      var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1 + delta, 1);
      return d.getFullYear() + '-' + pad2(d.getMonth() + 1);
    },
    daysInMonth: function (key) { var p = key.split('-'); return new Date(parseInt(p[0], 10), parseInt(p[1], 10), 0).getDate(); },
    weekday: function (d) { return '日一二三四五六'.charAt(d.getDay()); },
    dayTitle: function (dateKey) {
      var now = new Date(), todayKey = fmt.dateKey(now.getTime());
      var y = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
      var p = dateKey.split('-');
      var d = new Date(parseInt(p[0], 10), parseInt(p[1], 10) - 1, parseInt(p[2], 10));
      var base = (parseInt(p[1], 10)) + '月' + (parseInt(p[2], 10)) + '日';
      if (dateKey === todayKey) return { main: '今天', sub: base + ' 周' + fmt.weekday(d) };
      if (dateKey === fmt.dateKey(y.getTime())) return { main: '昨天', sub: base + ' 周' + fmt.weekday(d) };
      return { main: base, sub: '周' + fmt.weekday(d) };
    }
  };

  /* ---------------- 状态 ---------------- */
  function defaultState() {
    return {
      version: 2,
      txs: [],
      categories: clone(DEFAULT_CATS),
      settings: { monthlyBudget: 0, learned: {}, seeded: false },
      meta: { createdAt: Date.now() }
    };
  }
  var state = defaultState();

  function normalizeState(raw) {
    var s = defaultState();
    if (!raw || typeof raw !== 'object') return s;
    s.txs = (Array.isArray(raw.txs) ? raw.txs : []).map(function (t) {
      return {
        id: t.id || uid(),
        type: t.type === 'income' ? 'income' : 'expense',
        amount: round2(t.amount),
        category: t.category || (t.type === 'income' ? 'other_in' : 'other'),
        merchant: String(t.merchant || ''),
        note: String(t.note || ''),
        time: Number(t.time) || Date.now(),
        account: String(t.account || ''),
        channel: t.channel || 'other',
        channelName: t.channelName || '',
        orderNo: String(t.orderNo || ''),
        source: t.source || 'manual',
        autoCategory: t.autoCategory || '',
        createdAt: Number(t.createdAt) || Date.now()
      };
    }).filter(function (t) { return t.amount > 0; });
    if (raw.categories) {
      ['expense', 'income'].forEach(function (type) {
        var list = Array.isArray(raw.categories[type]) ? raw.categories[type] : [];
        var merged = list.map(function (c) {
          return { id: c.id, name: String(c.name || '未命名'), icon: PZ.ICONS[c.icon] ? c.icon : 'dots', color: /^#[0-9a-fA-F]{6}$/.test(c.color || '') ? c.color : '#8E8578' };
        }).filter(function (c) { return c.id; });
        // 保底分类必须存在
        var guard = type === 'income' ? 'other_in' : 'other';
        if (!merged.some(function (c) { return c.id === guard; })) {
          var def = DEFAULT_CATS[type].filter(function (c) { return c.id === guard; })[0];
          merged.push(clone(def));
        }
        s.categories[type] = merged.length ? merged : clone(DEFAULT_CATS[type]);
      });
    }
    if (raw.settings) {
      s.settings.monthlyBudget = Math.max(0, Number(raw.settings.monthlyBudget) || 0);
      s.settings.learned = raw.settings.learned && typeof raw.settings.learned === 'object' ? raw.settings.learned : {};
      s.settings.seeded = !!raw.settings.seeded;
    }
    return s;
  }

  function load() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) { state = defaultState(); return state; }
      state = normalizeState(JSON.parse(raw));
    } catch (e) {
      console.warn('读取本地数据失败，已重置', e);
      state = defaultState();
    }
    return state;
  }
  var saveTimer = null;
  function save() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = setTimeout(function () {
      try { localStorage.setItem(KEY, JSON.stringify(state)); }
      catch (e) { console.warn('保存失败（可能是存储空间不足）', e); }
    }, 60);
  }
  function saveNow() {
    if (saveTimer) { clearTimeout(saveTimer); saveTimer = null; }
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn(e); }
  }

  /* ---------------- 分类 ---------------- */
  function cats(type) { return state.categories[type === 'income' ? 'income' : 'expense']; }
  function getCat(type, id) {
    var list = cats(type);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    // 兜底：可能在另一类里
    var other = cats(type === 'income' ? 'expense' : 'income');
    for (var j = 0; j < other.length; j++) if (other[j].id === id) return other[j];
    var g = type === 'income' ? 'other_in' : 'other';
    for (var k = 0; k < list.length; k++) if (list[k].id === g) return list[k];
    return { id: 'other', name: '其他', icon: 'dots', color: '#8E8578' };
  }
  function addCategory(type, data) {
    var c = { id: 'c_' + uid(), name: String(data.name || '').trim().slice(0, 8) || '新分类', icon: data.icon || 'star', color: data.color || COLORS[0] };
    cats(type).push(c); save(); return c;
  }
  function updateCategory(type, id, data) {
    var list = cats(type);
    for (var i = 0; i < list.length; i++) if (list[i].id === id) {
      if (data.name != null) list[i].name = String(data.name).trim().slice(0, 8) || list[i].name;
      if (data.icon) list[i].icon = data.icon;
      if (data.color) list[i].color = data.color;
      break;
    }
    save();
  }
  function deleteCategory(type, id) {
    var guard = type === 'income' ? 'other_in' : 'other';
    if (id === guard) return { ok: false, moved: 0, reason: 'guard' };
    var list = cats(type);
    var idx = -1;
    for (var i = 0; i < list.length; i++) if (list[i].id === id) { idx = i; break; }
    if (idx < 0) return { ok: false, moved: 0, reason: 'missing' };
    list.splice(idx, 1);
    var moved = 0;
    state.txs.forEach(function (t) {
      if (t.type === type && t.category === id) { t.category = guard; moved++; }
    });
    // 清理学习规则
    var learned = state.settings.learned;
    Object.keys(learned).forEach(function (k) { if (learned[k] === id) delete learned[k]; });
    save();
    return { ok: true, moved: moved };
  }

  /* ---------------- 账目 ---------------- */
  function addTx(tx) {
    var t = {
      id: tx.id || uid(),
      type: tx.type === 'income' ? 'income' : 'expense',
      amount: round2(tx.amount),
      category: tx.category || (tx.type === 'income' ? 'other_in' : 'other'),
      merchant: String(tx.merchant || '').trim(),
      note: String(tx.note || '').trim(),
      time: Number(tx.time) || Date.now(),
      account: String(tx.account || '').trim(),
      channel: tx.channel || 'other',
      channelName: tx.channelName || '',
      orderNo: String(tx.orderNo || ''),
      source: tx.source || 'ocr',
      autoCategory: tx.autoCategory || '',
      createdAt: Date.now()
    };
    state.txs.push(t); save();
    return t;
  }
  function updateTx(id, patch) {
    var t = getTx(id);
    if (!t) return null;
    Object.keys(patch).forEach(function (k) {
      if (k === 'id' || k === 'createdAt') return;
      t[k] = patch[k];
    });
    t.amount = round2(t.amount);
    if (!(t.amount > 0)) return null;
    if (t.type !== 'income') t.type = 'expense';
    save();
    return t;
  }
  function deleteTx(id) {
    var before = state.txs.length;
    state.txs = state.txs.filter(function (t) { return t.id !== id; });
    if (state.txs.length !== before) { save(); return true; }
    return false;
  }
  function getTx(id) {
    for (var i = 0; i < state.txs.length; i++) if (state.txs[i].id === id) return state.txs[i];
    return null;
  }
  function monthTxs(key) {
    return state.txs.filter(function (t) { return fmt.monthOf(t.time) === key; }).sort(function (a, b) { return b.time - a.time || b.createdAt - a.createdAt; });
  }

  /* ---------------- 学习用户习惯 ---------------- */
  function learnFrom(merchant, type, chosen, auto) {
    var key = PZ.parser.merchantKey(merchant);
    if (!key || key === '未知商户') return;
    if (chosen && auto && chosen !== auto) state.settings.learned[key] = chosen;
    save();
  }

  /* ---------------- 查重 ---------------- */
  function findDup(draft, pool, skipIds) {
    pool = pool || state.txs;
    skipIds = skipIds || {};
    for (var i = 0; i < pool.length; i++) {
      var t = pool[i];
      if (skipIds[t.id] || skipIds[t._did]) continue;
      if (draft.orderNo && t.orderNo && draft.orderNo === t.orderNo) return { tx: t, why: 'order' };
      if (draft.orderNo && t.orderNo && draft.orderNo !== t.orderNo) continue;
      if (t.type !== draft.type) continue;
      if (Math.abs((t.amount || 0) - (draft.amount || 0)) > 0.005) continue;
      if (Math.abs((t.time || 0) - (draft.time || 0)) > 10 * 60 * 1000) continue;
      var m1 = PZ.parser.merchantKey(draft.merchant), m2 = PZ.parser.merchantKey(t.merchant);
      if (!m1 || !m2 || m1 === m2 || m1.indexOf(m2) >= 0 || m2.indexOf(m1) >= 0) return { tx: t, why: 'similar' };
    }
    return null;
  }

  /* ---------------- 统计 ---------------- */
  function breakdown(list, type) {
    var total = 0, map = {}, i;
    for (i = 0; i < list.length; i++) {
      var t = list[i];
      if (t.type !== type) continue;
      total += t.amount;
      if (!map[t.category]) map[t.category] = { cat: getCat(type, t.category), amount: 0, count: 0 };
      map[t.category].amount += t.amount;
      map[t.category].count++;
    }
    var arr = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return b.amount - a.amount; });
    arr.forEach(function (x) { x.pct = total > 0 ? x.amount / total : 0; x.amount = round2(x.amount); });
    return { total: round2(total), items: arr };
  }

  function computeMonth(key) {
    var list = monthTxs(key);
    var expense = 0, income = 0;
    list.forEach(function (t) { if (t.type === 'income') income += t.amount; else expense += t.amount; });
    var nDays = fmt.daysInMonth(key);
    var days = [];
    for (var d = 1; d <= nDays; d++) days.push({ d: d, expense: 0, income: 0 });
    var mSet = {};
    list.forEach(function (t) {
      var day = new Date(t.time).getDate();
      if (days[day - 1]) { if (t.type === 'income') days[day - 1].income += t.amount; else days[day - 1].expense += t.amount; }
    });
    days.forEach(function (x) { x.expense = round2(x.expense); x.income = round2(x.income); });

    // 商家排行
    var mmap = {};
    list.forEach(function (t) {
      if (t.type !== 'expense') return;
      var name = t.merchant || '未知商户';
      if (!mmap[name]) mmap[name] = { name: name, amount: 0, count: 0 };
      mmap[name].amount += t.amount; mmap[name].count++;
    });
    var merchants = Object.keys(mmap).map(function (k) { return mmap[k]; }).sort(function (a, b) { return b.amount - a.amount; }).slice(0, 5);
    merchants.forEach(function (x) { x.amount = round2(x.amount); });

    return {
      key: key, txs: list, count: list.length,
      expense: round2(expense), income: round2(income), balance: round2(income - expense),
      days: days,
      expenseBreak: breakdown(list, 'expense'),
      incomeBreak: breakdown(list, 'income'),
      merchants: merchants
    };
  }

  /* ---------------- 导出 / 导入 ---------------- */
  function csvCell(v) {
    v = String(v == null ? '' : v);
    return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
  }
  function exportCsv() {
    var rows = [['日期', '时间', '收支', '金额', '分类', '商户', '备注', '账户', '来源', '订单号']];
    state.txs.slice().sort(function (a, b) { return a.time - b.time; }).forEach(function (t) {
      var d = new Date(t.time);
      rows.push([
        fmt.dateKey(t.time), fmt.hm(t.time), t.type === 'income' ? '收入' : '支出', t.amount.toFixed(2),
        getCat(t.type, t.category).name, t.merchant, t.note, t.account || t.channelName, SOURCE_LABEL[t.source] || t.source || '', t.orderNo
      ]);
    });
    return '\uFEFF' + rows.map(function (r) { return r.map(csvCell).join(','); }).join('\r\n');
  }
  function exportJson() {
    return JSON.stringify({ app: 'paizhang', version: 2, exportedAt: new Date().toISOString(), state: state }, null, 2);
  }
  function importJson(obj) {
    var raw = obj && obj.state ? obj.state : obj;
    if (!raw || !Array.isArray(raw.txs)) throw new Error('备份文件格式不正确');
    var incoming = normalizeState(raw);
    var added = 0, updated = 0;
    var index = {};
    state.txs.forEach(function (t, i) { index[t.id] = i; });
    incoming.txs.forEach(function (t) {
      if (index[t.id] != null) { state.txs[index[t.id]] = t; updated++; }
      else { state.txs.push(t); index[t.id] = state.txs.length - 1; added++; }
    });
    // 合并自定义分类（保留本机默认分类）
    ['expense', 'income'].forEach(function (type) {
      var have = {};
      cats(type).forEach(function (c) { have[c.id] = 1; });
      incoming.categories[type].forEach(function (c) { if (!have[c.id]) cats(type).push(c); });
    });
    if (incoming.settings.monthlyBudget) state.settings.monthlyBudget = incoming.settings.monthlyBudget;
    Object.keys(incoming.settings.learned).forEach(function (k) { state.settings.learned[k] = incoming.settings.learned[k]; });
    save();
    return { added: added, updated: updated };
  }
  function clearAll() {
    state = defaultState();
    saveNow();
  }

  /* ---------------- 示例数据 ---------------- */
  function seedDemo() {
    var now = new Date();
    var defs = [
      // [daysAgo, hh, mm, type, amount, merchant, category, account, channel, note]
      [0, 12, 25, 'expense', 32.5, '美团外卖', 'food', '微信零钱', 'wechat', ''],
      [0, 8, 12, 'expense', 18, '滴滴出行', 'transit', '花呗', 'alipay', ''],
      [0, 9, 30, 'expense', 9.9, '瑞幸咖啡', 'food', '微信零钱', 'wechat', ''],
      [1, 19, 2, 'expense', 126.4, '盒马鲜生', 'shopping', '支付宝余额', 'alipay', ''],
      [1, 18, 40, 'expense', 238, '海底捞火锅', 'food', '招商银行信用卡 3721', 'bank', ''],
      [1, 8, 5, 'expense', 4, '地铁', 'transit', '微信零钱', 'wechat', ''],
      [2, 21, 15, 'expense', 89, '淘宝', 'shopping', '花呗', 'alipay', '日用品补货'],
      [2, 16, 30, 'expense', 18, '顺丰速运', 'daily', '微信零钱', 'wechat', ''],
      [3, 20, 0, 'expense', 76, '猫眼电影', 'fun', '微信零钱', 'wechat', ''],
      [3, 15, 20, 'expense', 19, '喜茶', 'food', '微信零钱', 'wechat', ''],
      [4, 9, 0, 'expense', 100, '中国移动', 'telecom', '支付宝余额', 'alipay', '话费充值'],
      [5, 8, 45, 'expense', 26.5, '滴滴出行', 'transit', '微信零钱', 'wechat', ''],
      [5, 12, 10, 'expense', 28.9, '美团外卖', 'food', '微信零钱', 'wechat', ''],
      [6, 20, 10, 'expense', 45, '西西弗书店', 'study', '微信零钱', 'wechat', ''],
      [7, 22, 0, 'expense', 199, '京东', 'shopping', '花呗', 'alipay', ''],
      [8, 10, 0, 'expense', 2600, '房租', 'home', '招行储蓄卡 8888', 'bank', '12月房租'],
      [8, 11, 0, 'expense', 86.2, '电费', 'home', '支付宝余额', 'alipay', ''],
      [9, 10, 0, 'income', 12500, '工资', 'salary', '招行储蓄卡 8888', 'bank', ''],
      [10, 9, 15, 'expense', 36, '星巴克', 'food', '微信零钱', 'wechat', ''],
      [10, 17, 40, 'expense', 300, '中国石化', 'transit', '招商银行信用卡 3721', 'bank', '加油'],
      [11, 19, 30, 'expense', 299, '乐刻健身', 'sport', '花呗', 'alipay', '月卡'],
      [12, 18, 10, 'expense', 67.3, '永辉超市', 'shopping', '微信零钱', 'wechat', ''],
      [12, 11, 0, 'expense', 45, '理发', 'daily', '微信零钱', 'wechat', ''],
      [13, 8, 0, 'expense', 15, '网易云音乐', 'fun', '支付宝余额', 'alipay', '会员续费'],
      [13, 12, 40, 'expense', 35, '美团外卖', 'food', '微信零钱', 'wechat', ''],
      [14, 16, 20, 'expense', 42.5, '海王星辰药店', 'health', '微信零钱', 'wechat', ''],
      [15, 13, 0, 'expense', 68, '新华书店', 'study', '微信零钱', 'wechat', ''],
      [16, 14, 0, 'expense', 680, '亚朵酒店', 'travel', '花呗', 'alipay', '周末出行'],
      [17, 22, 30, 'expense', 129, '淘宝', 'shopping', '支付宝余额', 'alipay', ''],
      [18, 8, 20, 'expense', 22, '滴滴出行', 'transit', '微信零钱', 'wechat', ''],
      [18, 20, 0, 'income', 88, '微信红包', 'redpacket', '微信零钱', 'wechat', ''],
      [19, 19, 45, 'expense', 54, '猫眼电影', 'fun', '微信零钱', 'wechat', ''],
      [20, 9, 0, 'expense', 59, '中国联通', 'telecom', '支付宝余额', 'alipay', ''],
      [21, 12, 30, 'expense', 41.8, '美团外卖', 'food', '微信零钱', 'wechat', ''],
      [22, 10, 10, 'income', 129, '淘宝', 'refund', '支付宝余额', 'alipay', '退货退款'],
      [23, 21, 0, 'expense', 39.9, '拼多多', 'shopping', '微信零钱', 'wechat', ''],
      [24, 15, 30, 'expense', 380, '瑞鹏宠物医院', 'pet', '花呗', 'alipay', '疫苗'],
      [25, 11, 0, 'expense', 60, '燃气费', 'home', '微信零钱', 'wechat', ''],
      [26, 8, 30, 'expense', 31, '滴滴出行', 'transit', '微信零钱', 'wechat', ''],
      [27, 15, 0, 'expense', 22, '喜茶', 'food', '微信零钱', 'wechat', ''],
      [28, 10, 0, 'income', 2000, '奖金', 'bonus', '招行储蓄卡 8888', 'bank', '季度奖金'],
      [29, 18, 30, 'expense', 88.6, '永辉超市', 'shopping', '微信零钱', 'wechat', ''],
      [30, 10, 30, 'expense', 50, '理发', 'daily', '微信零钱', 'wechat', ''],
      [31, 19, 0, 'expense', 312, '海底捞火锅', 'food', '招商银行信用卡 3721', 'bank', ''],
      [32, 10, 0, 'expense', 2600, '房租', 'home', '招行储蓄卡 8888', 'bank', '上月房租'],
      [33, 10, 0, 'income', 12500, '工资', 'salary', '招行储蓄卡 8888', 'bank', ''],
      [34, 12, 20, 'expense', 36.5, '美团外卖', 'food', '微信零钱', 'wechat', ''],
      [35, 8, 10, 'expense', 21, '滴滴出行', 'transit', '花呗', 'alipay', ''],
      [36, 20, 0, 'expense', 58, '猫眼电影', 'fun', '微信零钱', 'wechat', ''],
      [37, 14, 0, 'expense', 268, '优衣库', 'shopping', '支付宝余额', 'alipay', ''],
      [38, 9, 30, 'expense', 15, '瑞幸咖啡', 'food', '微信零钱', 'wechat', ''],
      [39, 19, 0, 'expense', 156, '盒马鲜生', 'shopping', '支付宝余额', 'alipay', ''],
      [40, 10, 0, 'expense', 100, '中国移动', 'telecom', '支付宝余额', 'alipay', ''],
      [41, 12, 0, 'expense', 27, '美团外卖', 'food', '微信零钱', 'wechat', ''],
      [42, 16, 0, 'expense', 48, '海王星辰药店', 'health', '微信零钱', 'wechat', ''],
      [43, 8, 0, 'expense', 19, '滴滴出行', 'transit', '微信零钱', 'wechat', ''],
      [44, 20, 30, 'expense', 42, '喜茶', 'food', '微信零钱', 'wechat', '']
    ];
    var created = [];
    defs.forEach(function (x) {
      var d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - x[0], x[1], x[2], 0, 0);
      var catList = cats(x[3]);
      if (!catList.some(function (c) { return c.id === x[6]; })) return;
      var auto = PZ.parser.classify({ type: x[3], merchant: x[5], note: x[9] || '', text: '', learned: {} });
      created.push(addTx({
        type: x[3], amount: x[4], merchant: x[5], category: x[6], time: d.getTime(), account: x[7], channel: x[8],
        channelName: x[8] === 'wechat' ? '微信支付' : x[8] === 'alipay' ? '支付宝' : '招商银行', note: x[9] || '',
        source: 'manual', autoCategory: auto
      }));
    });
    state.settings.seeded = true;
    if (!state.settings.monthlyBudget) state.settings.monthlyBudget = 5000;
    save();
    return created.length;
  }

  PZ.fmt = fmt;
  PZ.store = {
    COLORS: COLORS, DEFAULT_CATS: DEFAULT_CATS, SOURCE_LABEL: SOURCE_LABEL,
    get state() { return state; },
    load: load, save: save, saveNow: saveNow, normalizeState: normalizeState, defaultState: defaultState,
    cats: cats, getCat: getCat, addCategory: addCategory, updateCategory: updateCategory, deleteCategory: deleteCategory,
    addTx: addTx, updateTx: updateTx, deleteTx: deleteTx, getTx: getTx, monthTxs: monthTxs,
    learnFrom: learnFrom, findDup: findDup, computeMonth: computeMonth, breakdown: breakdown,
    exportCsv: exportCsv, exportJson: exportJson, importJson: importJson, clearAll: clearAll, seedDemo: seedDemo,
    uid: uid, round2: round2
  };
})(window.PZ = window.PZ || {});
