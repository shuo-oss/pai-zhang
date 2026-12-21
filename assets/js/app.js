/* 拍账 · 应用层：视图渲染、交互与识别流程 */
(function (PZ) {
  'use strict';
  var store = PZ.store, parser = PZ.parser, fmt = PZ.fmt;
  function ic(n, s, w) { return PZ.icon(n, s, w); }
  function $(sel) { return document.querySelector(sel); }
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }
  function tint(hex, a) {
    var h = String(hex || '#8E8578').replace('#', '');
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    var r = parseInt(h.slice(0, 2), 16), g = parseInt(h.slice(2, 4), 16), b = parseInt(h.slice(4, 6), 16);
    return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
  }
  function monthOfNow() { return fmt.monthOf(Date.now()); }

  var view, layer, tabbar, toastEl, toastTimer = null, hlTimer = null;

  var ui = {
    route: 'ledger',
    month: monthOfNow(),
    statsType: 'expense',
    catTab: 'expense',
    search: { q: '', type: 'all' },
    scan: freshScan(),
    sheet: null,
    confirm: null,
    highlight: {},
    installEvent: null
  };

  function freshScan() {
    return {
      phase: 'idle', jobs: [], drafts: [], activeJob: -1, pct: 0, stage: '',
      pasteOpen: false, pasteText: '', errors: 0,
      runId: ((ui && ui.scan && ui.scan.runId) || 0) + 1
    };
  }

  /* ============================================================
   *  主渲染
   * ============================================================ */
  function render() {
    if (!view) return;
    document.body.dataset.route = ui.route;
    var html = '';
    switch (ui.route) {
      case 'ledger': html = viewLedger(); break;
      case 'stats': html = viewStats(); break;
      case 'settings': html = viewSettings(); break;
      case 'search': html = viewSearch(); break;
      case 'scan': html = viewScan(); break;
      default: html = viewLedger();
    }
    view.innerHTML = html;
    renderTabbar();
    if (ui.sheet || ui.confirm) renderLayer();
  }

  function renderTabbar() {
    var tabs = [['ledger', '账本', 'bookTab'], ['stats', '统计', 'chart'], ['settings', '设置', 'sliders']];
    tabbar.innerHTML = tabs.map(function (t) {
      var on = ui.route === t[0];
      return '<button class="tab' + (on ? ' on' : '') + '" data-act="nav" data-tab="' + t[0] + '"' + (on ? ' aria-current="page"' : '') + '>' +
        '<span class="tab-ico">' + ic(t[2], 21) + '</span><span>' + t[1] + '</span></button>';
    }).join('');
    tabbar.style.display = (ui.route === 'scan') ? 'none' : '';
  }

  function toast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2400);
  }

  /* ============================================================
   *  账本
   * ============================================================ */
  function txRowHtml(t) {
    var cat = store.getCat(t.type, t.category);
    var isInc = t.type === 'income';
    var account = t.account || t.channelName || '';
    var sub = [fmt.hm(t.time), cat.name, t.note, account].filter(Boolean).join(' · ');
    return '<li class="' + (ui.highlight[t.id] ? 'is-new' : '') + '">' +
      '<button class="tx" data-act="open-tx" data-id="' + t.id + '">' +
        '<span class="tx-ico" style="background:' + tint(cat.color, .15) + ';color:' + cat.color + '">' + ic(cat.icon, 20) + '</span>' +
        '<span class="tx-body"><span class="tx-title">' + esc(t.merchant || cat.name) + '</span>' +
        '<span class="tx-sub">' + esc(sub) + '</span></span>' +
        '<span class="tx-amt ' + (isInc ? 'income' : 'expense') + '">' + (isInc ? '+' : '-') + fmt.money(t.amount) + '</span>' +
      '</button></li>';
  }

  function groupByDay(list) {
    var groups = [], map = {};
    list.forEach(function (t) {
      var k = fmt.dateKey(t.time);
      if (!map[k]) { map[k] = { key: k, list: [] }; groups.push(map[k]); }
      map[k].list.push(t);
    });
    return groups;
  }

  function dayGroupHtml(g) {
    var exp = 0, inc = 0;
    g.list.forEach(function (t) { if (t.type === 'income') inc += t.amount; else exp += t.amount; });
    var dt = fmt.dayTitle(g.key);
    var sums = [];
    if (exp > 0) sums.push('支出 ¥' + fmt.money(exp));
    if (inc > 0) sums.push('收入 ¥' + fmt.money(inc));
    return '<section class="day"><div class="day-head"><span class="dt"><b>' + dt.main + '</b><span>' + dt.sub + '</span></span>' +
      '<span class="sum">' + sums.join(' · ') + '</span></div>' +
      '<ul class="tx-list">' + g.list.map(txRowHtml).join('') + '</ul></section>';
  }

  function monthNavHtml(sub) {
    var curKey = monthOfNow();
    return '<div class="month-nav">' +
      '<button class="icon-btn round" data-act="month-prev" aria-label="上个月">' + ic('left', 17) + '</button>' +
      '<button class="month-label" data-act="month-current" title="回到本月"><b>' + fmt.monthLabel(ui.month) + '</b>' + (sub ? '<span>' + sub + '</span>' : '') + '</button>' +
      '<button class="icon-btn round" data-act="month-next" aria-label="下个月"' + (ui.month >= curKey ? ' disabled' : '') + '>' + ic('right', 17) + '</button>' +
      '</div>';
  }

  function ctaHtml(hasList) {
    return '<button class="scan-cta" data-act="go-scan">' +
      '<span class="scan-cta-ico">' + ic('scan', 25) + '</span>' +
      '<span class="scan-cta-txt"><b>上传支付截图</b><i>自动识别金额、商户与分类</i></span>' +
      '<span class="scan-cta-go">' + ic('right', 18) + '</span>' +
      '</button>' +
      (hasList ? '<div class="quick-row"><button class="quick-link" data-act="add-manual">' + ic('plus', 14) + ' 手动记一笔</button>' +
      '<span class="quick-tip">微信 / 支付宝 / 银行短信都认得</span></div>' : '');
  }

  function viewLedger() {
    var m = store.computeMonth(ui.month);
    var budget = store.state.settings.monthlyBudget;
    var now = new Date(), curKey = monthOfNow();
    var elapsed = ui.month === curKey ? now.getDate() : (ui.month < curKey ? fmt.daysInMonth(ui.month) : 0);
    var avg = elapsed > 0 ? m.expense / elapsed : 0;
    var parts = fmt.split(m.expense);
    var pct = budget > 0 ? m.expense / budget : 0;
    var over = budget > 0 && m.expense > budget;

    var slip = '<div class="slip-wrap"><article class="slip">' +
      '<div class="slip-head"><span>' + (ui.month === curKey ? '本月支出' : '当月支出') + '</span><span class="no">No.' + ui.month.replace('-', '.') + '</span></div>' +
      '<div class="slip-amount"><i>¥</i><b>' + parts.int + '</b><em>.' + parts.dec + '</em></div>' +
      '<div class="slip-meta">' +
        '<div><span>收入</span><b>' + (m.income > 0 ? '+' : '') + '¥' + fmt.money(m.income) + '</b></div>' +
        '<div><span>结余</span><b' + (m.balance < 0 ? ' class="neg"' : '') + '>' + (m.balance < 0 ? '-' : '') + '¥' + fmt.money(m.balance) + '</b></div>' +
        '<div><span>日均</span><b>¥' + fmt.money(avg) + '</b></div>' +
      '</div>' +
      (budget > 0 ? '<div class="slip-budget"><span>月预算 ¥' + fmt.money(budget) + '</span><span>' +
        (over ? '已超支 ¥' + fmt.money(m.expense - budget) : '已用 ' + Math.round(pct * 100) + '% · 还剩 ¥' + fmt.money(budget - m.expense)) +
        '</span><div class="bar"><i class="' + (pct >= 0.9 ? 'warn' : '') + '" style="width:' + Math.min(100, pct * 100) + '%"></i></div></div>' : '') +
      '</article></div>';

    var empty = '<div class="empty">' +
      '<svg class="empty-art" viewBox="0 0 180 150" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
        '<path d="M50 20h80v110l-10-7-10 7-10-7-10 7-10-7-10 7-10-7-10 7V20Z" fill="#FCF8EF" stroke="rgba(34,30,24,.16)" stroke-dasharray="5 5" stroke-width="2"/>' +
        '<path d="M66 44h36M66 60h50M66 76h24" stroke="rgba(34,30,24,.15)" stroke-width="5"/>' +
        '<circle cx="114" cy="98" r="22" fill="#C1462C"/>' +
        '<text x="114" y="107" text-anchor="middle" font-family="Noto Serif SC, Noto Serif CJK SC, serif" font-weight="900" font-size="25" fill="#FFF3E6" stroke="none">¥</text>' +
        '<path d="M28 56c-5-1-8-4-9-9M152 56c5-1 8-4 9-9M30 100h-7M150 100h7" stroke="rgba(34,30,24,.22)" stroke-width="2.5"/>' +
      '</svg>' +
      '<h3>' + (ui.month === curKey ? '这个月还没有记账' : '这个月没有账目') + '</h3>' +
      '<p>付完款截个图，剩下的交给拍账。<br>金额、商户、分类都会自动填好，你只要看一眼、点确认。</p>' +
      '<div class="empty-acts">' +
        '<button class="btn primary" data-act="go-scan">' + ic('scan', 17) + ' 识别第一张截图</button>' +
        '<button class="btn ghost" data-act="try-sample">' + ic('spark', 16) + ' 示例体验</button>' +
      '</div>' +
      '<div class="empty-sub"><button class="quick-link" data-act="add-manual">' + ic('plus', 14) + ' 手动记一笔</button></div>' +
      '</div>';

    var listHtml = m.txs.length
      ? groupByDay(m.txs).map(dayGroupHtml).join('')
      : empty;

    return '<div class="page ledger">' +
      '<header class="masthead">' +
        '<div class="brand"><span class="seal">账</span><div><h1>拍账</h1><p>截个图 · 记一笔</p></div></div>' +
        '<button class="icon-btn" data-act="open-search" aria-label="搜索账目">' + ic('search', 21) + '</button>' +
      '</header>' +
      monthNavHtml(m.count + ' 笔') +
      slip + ctaHtml(m.txs.length > 0) + listHtml +
      '</div>';
  }

  /* ============================================================
   *  统计
   * ============================================================ */
  function donutSvg(items) {
    var cx = 94, r = 68, sw = 24, C = 2 * Math.PI * r, gap = 3;
    if (!items.length) {
      return '<svg viewBox="0 0 188 188" class="donut" aria-hidden="true"><circle cx="94" cy="94" r="' + r + '" fill="none" stroke="rgba(34,30,24,.08)" stroke-width="' + sw + '"/></svg>';
    }
    var segs = '', acc = 0;
    items.forEach(function (it) {
      var len = it.pct * C;
      var dash = Math.max(1.5, len - (items.length > 1 ? gap : 0));
      var off = -(acc * C) + (items.length > 1 ? gap / 2 : 0);
      segs += '<circle cx="94" cy="94" r="' + r + '" fill="none" stroke="' + it.cat.color + '" stroke-width="' + sw + '" stroke-dasharray="' + dash.toFixed(2) + ' ' + (C - dash).toFixed(2) + '" stroke-dashoffset="' + off.toFixed(2) + '" transform="rotate(-90 94 94)"/>';
      acc += it.pct;
    });
    return '<svg viewBox="0 0 188 188" class="donut" role="img" aria-label="分类占比">' + segs + '</svg>';
  }

  function compareHtml(cur, prev, type) {
    if (prev <= 0) return cur > 0 ? '<span class="cmp-pill">上月没有' + (type === 'expense' ? '支出' : '收入') + '记录</span>' : '';
    var diff = cur - prev;
    if (Math.abs(diff) < 0.005) return '<span class="cmp-pill">与上月持平</span>';
    var up = diff > 0, pct = Math.round(Math.abs(diff) / prev * 100);
    var good = type === 'expense' ? !up : up;
    return '<span class="cmp-pill ' + (good ? 'good' : 'bad') + '">' + ic(up ? 'up' : 'down', 14, 2.2) +
      ' 比上月' + (up ? '多' : '少') + ' ¥' + fmt.money(Math.abs(diff)) + ' · ' + pct + '%</span>';
  }

  function viewStats() {
    var m = store.computeMonth(ui.month);
    var prevKey = fmt.shiftMonth(ui.month, -1);
    var prev = store.computeMonth(prevKey);
    var type = ui.statsType, isInc = type === 'income';
    var br = isInc ? m.incomeBreak : m.expenseBreak;
    var total = isInc ? m.income : m.expense;
    var prevTotal = isInc ? prev.income : prev.expense;
    var parts = fmt.split(total);
    var daysData = m.days.map(function (d) { return { d: d.d, v: isInc ? d.income : d.expense }; });
    var maxDay = null, sumV = 0;
    daysData.forEach(function (x) { sumV += x.v; if (x.v > 0 && (!maxDay || x.v > maxDay.v)) maxDay = x; });
    var now = new Date(), curKey = monthOfNow();
    var todayD = ui.month === curKey ? now.getDate() : -1;
    var elapsed = ui.month === curKey ? now.getDate() : (ui.month < curKey ? fmt.daysInMonth(ui.month) : 0);
    var maxV = maxDay ? maxDay.v : 0;
    var nDays = daysData.length;

    // 柱状图
    var bars = daysData.map(function (x) {
      var pct = maxV > 0 ? Math.max(0, x.v / maxV * 100) : 0;
      var h = x.v > 0 ? Math.max(4, pct) : 0;
      var cls = 'tb' + (maxDay && x.d === maxDay.d ? ' max' : '') + (x.d === todayD ? ' today' : '');
      return '<div class="' + cls + '" title="' + x.d + '日 ¥' + fmt.money(x.v) + '"><i style="height:' + h + '%"></i></div>';
    }).join('');
    var labels = daysData.map(function (x) {
      var show = x.d === 1 || x.d % 5 === 0;
      return '<span>' + (show ? x.d : '') + '</span>';
    }).join('');
    var trendNote = maxDay
      ? '日均 ¥' + fmt.money(elapsed > 0 ? sumV / elapsed : 0) + ' · 最高 ' + maxDay.d + ' 日 ¥' + fmt.money(maxDay.v)
      : '这个月还没有' + (isInc ? '收入' : '支出') + '记录';

    // 分类构成
    var catRows = br.items.map(function (it) {
      var c = it.cat, p = Math.round(it.pct * 100);
      return '<li class="cat-row" style="--c:' + c.color + '">' +
        '<div class="cr-top"><span class="dot"></span><b class="nm">' + esc(c.name) + '</b><span class="pc">' + p + '%</span><span class="am">¥' + fmt.money(it.amount) + '</span></div>' +
        '<div class="cr-bar"><i style="width:' + Math.max(3, it.pct * 100) + '%"></i></div>' +
        '</li>';
    }).join('');
    var catBlock = br.items.length
      ? '<div class="donut-wrap">' + donutSvg(br.items) + '<div class="donut-c"><span>' + (isInc ? '总收入' : '总支出') + '</span><b>¥' + fmt.money(total) + '</b></div></div>' +
        '<ul class="cat-rows">' + catRows + '</ul>'
      : '<div class="mini-empty">' + (isInc ? '本月还没有收入' : '本月还没有支出') + '，记一笔就能看到分类占比。</div>';

    // 消费排行
    var rankHtml = m.merchants.length
      ? '<ol class="rank">' + m.merchants.map(function (x, i) {
          return '<li><i>' + (i + 1 < 10 ? '0' : '') + (i + 1) + '</i><b>' + esc(x.name) + '</b><span>' + x.count + ' 笔</span><em>¥' + fmt.money(x.amount) + '</em></li>';
        }).join('') + '</ol>'
      : '<div class="mini-empty">还没有消费记录</div>';

    // 预算
    var budget = store.state.settings.monthlyBudget;
    var budgetHtml;
    if (budget > 0) {
      var rest = budget - m.expense, bpct = m.expense / budget;
      budgetHtml = '<div class="budget-main"><b class="' + (rest < 0 ? 'over' : '') + '">' + (rest < 0 ? '-¥' + fmt.money(-rest) : '¥' + fmt.money(rest)) + '</b><span>' + (rest < 0 ? '已超支' : '本月还能花') + '</span></div>' +
        '<div class="budget-bar"><i class="' + (bpct >= 0.9 ? 'warn' : '') + '" style="width:' + Math.min(100, bpct * 100) + '%"></i></div>' +
        '<div class="budget-foot"><span>已花 ¥' + fmt.money(m.expense) + '</span><span>预算 ¥' + fmt.money(budget) + '</span></div>';
    } else {
      budgetHtml = '<div class="mini-empty">设一个月度预算，花到哪儿了心里更有数。</div><button class="btn ghost sm" data-act="edit-budget" style="margin-top:10px">' + ic('plus', 15) + ' 设置月预算</button>';
    }

    return '<div class="page stats">' +
      '<header class="page-head"><h1>统计</h1><p>看懂每一笔钱的去向</p></header>' +
      monthNavHtml('') +
      '<section class="panel hero">' +
        '<div class="hero-top">' +
          '<div class="hero-label">' + fmt.monthLabel(ui.month) + (isInc ? '收入' : '支出') + '</div>' +
          '<div class="seg seg-type">' +
            '<button class="' + (!isInc ? 'on' : '') + '" data-act="stats-type" data-type="expense">支出</button>' +
            '<button class="' + (isInc ? 'on inc' : '') + '" data-act="stats-type" data-type="income">收入</button>' +
          '</div>' +
        '</div>' +
        '<div class="hero-amount"><i>¥</i><b>' + parts.int + '</b><em>.' + parts.dec + '</em></div>' +
        '<div>' + compareHtml(total, prevTotal, type) + '</div>' +
        '<div class="hero-stats">' +
          '<div><span>收入</span><b>¥' + fmt.money(m.income) + '</b></div>' +
          '<div><span>支出</span><b>¥' + fmt.money(m.expense) + '</b></div>' +
          '<div><span>结余</span><b' + (m.balance < 0 ? ' class="neg"' : '') + '>' + (m.balance < 0 ? '-' : '') + '¥' + fmt.money(m.balance) + '</b></div>' +
        '</div>' +
      '</section>' +
      '<section class="panel block">' +
        '<div class="block-head"><h3>' + (isInc ? '钱从哪来' : '钱花在哪了') + '</h3><span>' + (br.items.length ? br.items.length + ' 个分类' : '') + '</span></div>' +
        catBlock +
      '</section>' +
      '<section class="panel block">' +
        '<div class="block-head"><h3>每日' + (isInc ? '收入' : '支出') + '</h3><span>' + (ui.month === curKey ? '截至今天' : '全月') + '</span></div>' +
        '<div class="trend-sum">' + trendNote + '</div>' +
        '<div class="trend"><div class="trend-bars">' + bars + '</div><div class="trend-labels">' + labels + '</div></div>' +
      '</section>' +
      '<section class="panel block">' +
        '<div class="block-head"><h3>消费排行</h3><span>Top 5</span></div>' +
        rankHtml +
      '</section>' +
      '<section class="panel block">' +
        '<div class="block-head"><h3>本月预算</h3><button class="link" data-act="edit-budget">' + (budget > 0 ? '修改' : '') + '</button></div>' +
        budgetHtml +
      '</section>' +
      '</div>';
  }

  /* ============================================================
   *  设置
   * ============================================================ */
  function viewSettings() {
    var st = store.state, budget = st.settings.monthlyBudget;
    var type = ui.catTab;
    var list = st.categories[type];
    var guardId = type === 'income' ? 'other_in' : 'other';
    var catRows = list.map(function (c) {
      return '<button class="row-btn cat-row-btn" data-act="cat-edit" data-id="' + c.id + '">' +
        '<span class="tx-ico sm" style="background:' + tint(c.color, .15) + ';color:' + c.color + '">' + ic(c.icon, 18) + '</span>' +
        '<span class="rb-name">' + esc(c.name) + '</span>' +
        (c.id === guardId ? '<span class="tag">默认</span>' : '') +
        '<span class="val">' + ic('right', 16) + '</span></button>';
    }).join('');

    return '<div class="page settings">' +
      '<header class="page-head"><h1>设置</h1><p>让拍账更合你的习惯</p></header>' +
      '<section class="group">' +
        '<h2 class="group-title">预算</h2>' +
        '<div class="card-list"><button class="row-btn" data-act="edit-budget">' + ic('wallet', 19) +
          '<span class="rb-main">月度预算</span><span class="val">' + (budget > 0 ? '¥' + fmt.money(budget) : '未设置') + ' ' + ic('right', 16) + '</span></button></div>' +
      '</section>' +
      '<section class="group">' +
        '<h2 class="group-title">分类管理</h2>' +
        '<div class="seg seg-cat">' +
          '<button class="' + (type === 'expense' ? 'on' : '') + '" data-act="cat-tab" data-type="expense">支出分类</button>' +
          '<button class="' + (type === 'income' ? 'on' : '') + '" data-act="cat-tab" data-type="income">收入分类</button>' +
        '</div>' +
        '<div class="card-list" style="margin-top:10px">' + catRows + '</div>' +
        '<button class="btn ghost block add-cat" data-act="cat-add">' + ic('plus', 16) + ' 新建' + (type === 'expense' ? '支出' : '收入') + '分类</button>' +
      '</section>' +
      '<section class="group">' +
        '<h2 class="group-title">数据</h2>' +
        '<div class="card-list">' +
          '<button class="row-btn" data-act="export-csv">' + ic('download', 19) + '<span class="rb-main">导出账单 CSV</span><span class="val">Excel 可打开 ' + ic('right', 16) + '</span></button>' +
          '<button class="row-btn" data-act="export-json">' + ic('download', 19) + '<span class="rb-main">备份全部数据</span><span class="val">JSON ' + ic('right', 16) + '</span></button>' +
          '<label class="row-btn file-tap">' + ic('upload', 19) + '<span class="rb-main">从备份恢复</span><span class="val">' + ic('right', 16) + '</span>' +
            '<input type="file" class="file-over" data-pick="json" accept=".json,application/json" aria-label="选择备份文件"></label>' +
          '<button class="row-btn" data-act="seed-demo">' + ic('spark', 19) + '<span class="rb-main">载入示例数据</span><span class="val">' + ic('right', 16) + '</span></button>' +
        '</div>' +
      '</section>' +
      '<section class="group">' +
        '<h2 class="group-title">关于</h2>' +
        '<div class="about-card">' +
          '<div class="about-brand"><span class="seal">账</span><div><b>拍账</b><span>v1.1 · 截图记账</span></div></div>' +
          '<p>付完款截个图，打开拍账上传，金额、商户、分类就自动填好了。你只需要看一眼、点一下确认。</p>' +
          '<ul class="about-list">' +
            '<li>' + ic('shield', 15) + '<span>所有账目只保存在这台设备的浏览器里，不上传、不注册</span></li>' +
            '<li>' + ic('scan', 15) + '<span>文字识别在本机完成，截图不会离开你的设备</span></li>' +
            '<li>' + ic('download', 15) + '<span>建议定期「备份全部数据」，换手机也不丢</span></li>' +
          '</ul>' +
          '<button class="btn ghost block" data-act="install">' + ic('down', 16) + ' 安装到桌面，像 App 一样使用</button>' +
          '<p class="env-line">离线包 v6 · ' + esc(envLabel()) + '</p>' +
        '</div>' +
        '<button class="danger-link" data-act="clear-all">清空全部数据</button>' +
        '<p class="foot-note">拍账 · 截个图，记一笔</p>' +
      '</section>' +
      '</div>';
  }

  /* ============================================================
   *  搜索
   * ============================================================ */
  function searchResultsHtml() {
    var q = ui.search.q.trim(), type = ui.search.type;
    var ql = q.toLowerCase();
    var list = store.state.txs.filter(function (t) {
      if (type !== 'all' && t.type !== type) return false;
      if (!ql) return true;
      var cat = store.getCat(t.type, t.category);
      var hay = [t.merchant, t.note, cat.name, t.account, t.channelName, t.amount.toFixed(2), fmt.mdhm(t.time)].join(' ').toLowerCase();
      return hay.indexOf(ql) >= 0;
    }).sort(function (a, b) { return b.time - a.time; });
    if (!list.length) {
      return '<div class="mini-empty" style="margin-top:26px">' + (q ? '没有找到与「' + esc(q) + '」相关的账目' : '还没有账目') + '</div>';
    }
    var exp = 0, inc = 0;
    list.forEach(function (t) { if (t.type === 'income') inc += t.amount; else exp += t.amount; });
    var sums = [];
    if (exp > 0) sums.push('支出 ¥' + fmt.money(exp));
    if (inc > 0) sums.push('收入 ¥' + fmt.money(inc));
    return '<div class="search-sum">共 <b>' + list.length + '</b> 笔' + (sums.length ? ' · ' + sums.join(' · ') : '') + '</div>' +
      groupByDay(list).map(dayGroupHtml).join('');
  }

  function viewSearch() {
    var q = ui.search.q, type = ui.search.type;
    var chips = [['all', '全部'], ['expense', '支出'], ['income', '收入']].map(function (x) {
      return '<button class="fchip' + (type === x[0] ? ' on' : '') + '" data-act="search-type" data-type="' + x[0] + '">' + x[1] + '</button>';
    }).join('');
    return '<div class="page search-page">' +
      '<div class="search-head">' +
        '<button class="icon-btn" data-act="search-close" aria-label="返回账本">' + ic('left', 22) + '</button>' +
        '<div class="search-field">' + ic('search', 17) + '<input id="search-input" type="search" placeholder="搜商户、备注、分类、金额" value="' + esc(q) + '" autocomplete="off" enterkeyhint="search"></div>' +
      '</div>' +
      '<div class="search-chips">' + chips + '</div>' +
      '<div id="search-results">' + searchResultsHtml() + '</div>' +
      '</div>';
  }

  /* ============================================================
   *  识别截图（扫描）
   * ============================================================ */
  function viewScan() {
    var s = ui.scan;
    var title = s.phase === 'review' ? '核对账目' : (s.phase === 'working' ? '正在识别' : '识别截图');
    var right = s.phase === 'idle'
      ? '<button class="text-btn" data-act="scan-paste">' + (s.pasteOpen ? '收起' : '粘贴文字') + '</button>'
      : '<span class="head-pad"></span>';
    var head = '<header class="scan-head"><button class="icon-btn" data-act="scan-close" aria-label="返回">' + ic('left', 22) + '</button><h2>' + title + '</h2>' + right + '</header>';
    var body = '';
    if (s.phase === 'idle') body = scanIdleHtml();
    else if (s.phase === 'working') body = scanWorkingHtml();
    else body = scanReviewHtml();
    return '<div class="scan-page">' + head + body + '</div>';
  }

  function scanIdleHtml() {
    var s = ui.scan;
    return '<div class="scan-idle">' +
      '<label class="dropzone" id="dropzone" tabindex="0" aria-label="选择支付截图">' +
        '<input type="file" class="file-over" data-pick="image" accept="image/*" multiple aria-label="选择支付截图">' +
        '<div class="dz-art" aria-hidden="true"><div class="dz-sheet"><span class="dz-yen">¥</span><i></i><i></i><i></i></div><div class="dz-ring"></div></div>' +
        '<b>选择或拖入支付截图</b>' +
        '<span>微信 / 支付宝账单详情 · 账单列表 · 银行短信<br>支持一次多选，识别后逐笔核对</span>' +
      '</label>' +
      '<div class="scan-actions">' +
        '<label class="btn primary file-tap">' + ic('image', 18) + ' 从相册选择' +
          '<input type="file" class="file-over" data-pick="image" accept="image/*" multiple aria-label="从相册选择截图"></label>' +
        '<label class="btn ghost file-tap">' + ic('camera', 18) + ' 拍照' +
          '<input type="file" class="file-over" data-pick="image" accept="image/*" capture="environment" aria-label="拍照"></label>' +
      '</div>' +
      '<button class="sample-link" data-act="use-sample">' + ic('spark', 16) + ' 没有现成截图？用示例截图体验 ' + ic('right', 14) + '</button>' +
      (s.pasteOpen ? '<div class="paste-box"><textarea id="paste-area" placeholder="长按粘贴账单文字，例如：&#10;美团外卖&#10;-32.50&#10;支付时间 2026年12月20日 12:25">' + esc(s.pasteText) + '</textarea>' +
        '<button class="btn primary" data-act="parse-paste">' + ic('spark', 16) + ' 解析这段文字</button></div>' : '') +
      '<p class="privacy-note">' + ic('shield', 14) + ' 识别全程在本机完成，截图不会上传到任何服务器</p>' +
      '</div>';
  }

  function scanWorkingHtml() {
    var s = ui.scan;
    var job = s.jobs[s.activeJob] || s.jobs[0];
    if (!job) return '';
    var pct = Math.round(s.pct || 0);
    var thumbs = s.jobs.map(function (j) {
      var badge = j.state === 'done' ? ic('check', 11, 3) : (j.state === 'error' ? ic('close', 11, 3) : '');
      return '<div class="wthumb ' + j.state + '"><img src="' + esc(j.url) + '" alt=""><span class="wbadge">' + badge + '</span></div>';
    }).join('');
    return '<div class="scan-work">' +
      '<div class="work-count">第 <b>' + (s.activeJob + 1) + '</b> / ' + s.jobs.length + ' 张截图</div>' +
      '<div class="work-preview"><img src="' + esc(job.url) + '" alt="正在识别的截图">' + (job.state === 'working' ? '<div class="scan-beam"></div>' : '') + '</div>' +
      '<div class="work-stage"><b id="work-stage">' + esc(s.stage || '准备识别引擎') + '</b><span id="work-pct">' + pct + '%</span></div>' +
      '<div class="work-bar"><i id="work-bar" style="width:' + pct + '%"></i></div>' +
      '<div class="work-thumbs">' + thumbs + '</div>' +
      '<p class="privacy-note" style="margin-top:20px">' + ic('shield', 14) + ' 正在本机识别，截图不会上传</p>' +
      '</div>';
  }

  function warnText(w) {
    switch (w) {
      case 'no-amount': return ['danger', '没有识别到金额，请点上面的金额处手动填写'];
      case 'no-merchant': return ['', '没有识别到商户，可以在下方输入框补充'];
      case 'time-guessed': return ['', '没找到支付时间，已先按当前时间填入，可在「调整」里修改'];
      case 'low-confidence': return ['', '这张图的识别把握一般，建议核对一下'];
      default: return null;
    }
  }
  function draftWarnHtml(d) {
    var out = '';
    if (d.dup) {
      out += '<div class="warn dup">' + ic('alert', 14) + '<span>与' + (d.dup.fromBatch ? '本批另一笔' : '已记的') + '「' + esc(d.dup.label) + '」（' + fmt.mdhm(d.dup.time) + '）' + (d.dup.why === 'order' ? '单号相同' : '金额和时间都很接近') + '，疑似重复，已默认取消勾选。</span></div>';
    }
    (d.warnings || []).forEach(function (w) {
      var t = warnText(w); if (!t) return;
      out += '<div class="warn ' + t[0] + '">' + ic('alert', 14) + '<span>' + t[1] + '</span></div>';
    });
    return out;
  }

  function draftCard(d) {
    var cats = store.cats(d.type);
    var cat = store.getCat(d.type, d.category);
    var chips = cats.map(function (c) {
      return '<button class="cat-chip' + (d.category === c.id ? ' on' : '') + '" data-act="draft-cat" data-cat="' + c.id + '" style="--c:' + c.color + ';--c-soft:' + tint(c.color, .15) + '"><i>' + ic(c.icon, 13, 2) + '</i>' + esc(c.name) + '</button>';
    }).join('');
    var more = d.more ? '<div class="draft-more">' +
      '<label><span>时间</span><input type="datetime-local" data-field="time" value="' + fmt.datetimeLocal(d.time) + '"></label>' +
      '<label><span>账户</span><input data-field="account" value="' + esc(d.account) + '" placeholder="如 微信零钱 / 花呗" autocomplete="off"></label>' +
      '<label><span>备注</span><input data-field="note" value="' + esc(d.note) + '" placeholder="选填" autocomplete="off"></label>' +
      (d.rawText ? '<details class="raw-details"><summary>查看识别原文</summary><pre>' + esc(d.rawText) + '</pre></details>' : '') +
      '</div>' : '';
    return '<article class="draft' + (d.checked ? '' : ' is-off') + (d.dup ? ' has-dup' : '') + '" data-did="' + d.did + '">' +
      '<div class="draft-head">' +
        '<button class="chk' + (d.checked ? ' on' : '') + '" data-act="draft-toggle" aria-label="勾选这笔" aria-pressed="' + (d.checked ? 'true' : 'false') + '">' + ic('check', 13, 2.8) + '</button>' +
        '<div class="seg seg-xs">' +
          '<button class="' + (d.type === 'expense' ? 'on' : '') + '" data-act="draft-type" data-type="expense">支出</button>' +
          '<button class="' + (d.type === 'income' ? 'on inc' : '') + '" data-act="draft-type" data-type="income">收入</button>' +
        '</div>' +
        '<div class="draft-amt ' + d.type + (d.amount > 0 ? '' : ' invalid') + '"><span>¥</span><input data-field="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + (d.amount != null ? Number(d.amount).toFixed(2) : '') + '" aria-label="金额"></div>' +
      '</div>' +
      '<div class="draft-name">' +
        '<span class="tx-ico sm" style="background:' + tint(cat.color, .15) + ';color:' + cat.color + '">' + ic(cat.icon, 18) + '</span>' +
        '<input data-field="merchant" value="' + esc(d.merchant) + '" placeholder="商户 / 来源（可修改）" autocomplete="off" aria-label="商户">' +
      '</div>' +
      '<div class="draft-warns">' + draftWarnHtml(d) + '</div>' +
      '<div class="chip-scroll">' + chips + '</div>' +
      '<div class="draft-foot">' +
        '<span class="draft-meta">' + ic('clock', 13) + ' ' + fmt.mdhm(d.time) + ' · ' + esc(d.account || '') + '</span>' +
        '<button class="link" data-act="draft-more">' + (d.more ? '收起' : '调整') + '</button>' +
        '<button class="link danger" data-act="draft-remove">移除</button>' +
      '</div>' +
      more +
      '</article>';
  }

  function footInner() {
    var ds = ui.scan.drafts;
    var sel = ds.filter(function (d) { return d.checked; });
    var bad = sel.filter(function (d) { return !(d.amount > 0); }).length;
    var exp = 0, inc = 0;
    sel.forEach(function (d) { if (d.type === 'income') inc += d.amount || 0; else exp += d.amount || 0; });
    var parts = [];
    if (exp > 0) parts.push('支出 ¥' + fmt.money(exp));
    if (inc > 0) parts.push('收入 ¥' + fmt.money(inc));
    var disabled = (sel.length === 0 || bad > 0) ? ' disabled' : '';
    var label = bad > 0 ? '请先补全 ' + bad + ' 笔的金额' : (sel.length ? '确认入账 ' + sel.length + ' 笔' : '请勾选要入账的账目');
    return '<div class="foot-sum"><span>已选 <b>' + sel.length + '</b> 笔' + (bad > 0 ? ' · <i class="bad-tip">' + bad + ' 笔待填金额</i>' : '') + '</span><span>' + (parts.join(' · ') || '—') + '</span></div>' +
      '<button class="btn primary block" data-act="drafts-save"' + disabled + '>' + label + '</button>';
  }

  function scanReviewHtml() {
    var s = ui.scan, ds = s.drafts;
    var errCount = s.jobs.filter(function (j) { return j.state === 'error'; }).length;
    var sub = ds.length ? '金额、分类都可以直接改，确认后入账' : '换一张更清晰的截图，或改用粘贴文字';
    var html = '<div class="scan-review">' +
      '<div class="review-top"><div><div class="review-title">' + (ds.length ? '识别到 ' + ds.length + ' 笔，请核对' : '没能识别出账目') + '</div><div class="review-sub">' + sub + '</div></div>' +
      '<label class="btn ghost sm file-tap">' + ic('plus', 15) + ' 继续添加' +
        '<input type="file" class="file-over" data-pick="image" accept="image/*" multiple aria-label="继续添加截图"></label></div>';
    if (errCount) html += '<div class="warn danger" style="margin-bottom:12px">' + ic('alert', 14) + '<span>有 ' + errCount + ' 张截图没能完成识别，请换成更清晰的图片重试，或改用粘贴文字。</span></div>';
    if (ds.length) {
      html += '<div id="drafts">' + ds.map(draftCard).join('') + '</div>' +
        '<div class="scan-foot" id="scan-foot">' + footInner() + '</div>';
    } else {
      html += '<div class="review-empty"><p>没有从截图里找到可以记账的金额。</p><button class="btn ghost" data-act="scan-paste-again">改用粘贴文字识别</button></div>';
    }
    return html + '</div>';
  }

  /* ---------- 扫描流程 ---------- */
  function filterImages(files) {
    return Array.prototype.slice.call(files || []).filter(function (f) {
      return (f.type && /^image\//.test(f.type)) || /\.(png|jpe?g|webp|bmp|gif|heic|heif)$/i.test(f.name || '');
    });
  }

  function revokeScanUrls() {
    var s = ui.scan; if (!s || !s.jobs) return;
    s.jobs.forEach(function (j) { if (j.own && j.url) { try { URL.revokeObjectURL(j.url); } catch (e) {} } });
  }

  function openScanView() {
    revokeScanUrls();
    ui.route = 'scan';
    ui.scan = freshScan();
    render();
    window.scrollTo(0, 0);
  }

  function alive(s, runId) { return ui.scan === s && s.runId === runId && ui.route === 'scan'; }

  function beginJobs(files, append) {
    var arr = filterImages(files);
    if (!arr.length) { toast('请选择图片文件（PNG / JPG）'); return; }
    var s = ui.scan;
    var start = append ? s.jobs.length : 0;
    var fresh = arr.map(function (f) {
      return { id: store.uid(), name: f.name || '截图', url: URL.createObjectURL(f), file: f, own: true, state: 'waiting' };
    });
    s.jobs = append ? s.jobs.concat(fresh) : fresh;
    s.phase = 'working'; s.activeJob = start; s.pct = 2; s.stage = '准备识别引擎';
    render(); window.scrollTo(0, 0);
    processJobs(start, s.runId);
  }

  function startScan(files) {
    var arr = filterImages(files);
    if (!arr.length) { toast('请选择图片文件（PNG / JPG）'); return; }
    if (ui.route !== 'scan' || ui.scan.phase !== 'idle') openScanView();
    beginJobs(arr, false);
  }

  function trySample() {
    var samples = ['samples/wechat-detail.png', 'samples/alipay-detail.png', 'samples/wechat-list.png', 'samples/bank-sms.png'];
    openScanView();
    var s = ui.scan;
    s.jobs = samples.map(function (u) { return { id: store.uid(), name: u.split('/').pop(), url: u, file: u, own: false, state: 'waiting' }; });
    s.phase = 'working'; s.activeJob = 0; s.pct = 2; s.stage = '准备识别引擎';
    render(); window.scrollTo(0, 0);
    processJobs(0, s.runId);
  }

  function updateWorkingUI() {
    var s = ui.scan;
    var st = document.getElementById('work-stage'); if (!st) return;
    st.textContent = s.stage || '识别中';
    var pc = document.getElementById('work-pct'); if (pc) pc.textContent = Math.round(s.pct) + '%';
    var bar = document.getElementById('work-bar'); if (bar) bar.style.width = Math.round(s.pct) + '%';
  }

  function runJob(job, s, runId) {
    return PZ.ocr.recognizeBest(job.file, {
      learned: store.state.settings.learned,
      onEngine: function (stage, p) {
        if (!alive(s, runId)) return;
        s.stage = stage; s.pct = 2 + (p || 0) * 12; updateWorkingUI();
      },
      onPhase: function (phase) {
        if (!alive(s, runId)) return;
        s.ocrRetry = phase === 'retry';
        if (phase === 'retry') { s.stage = '换一种方式再识别'; s.pct = 70; updateWorkingUI(); }
      },
      onProgress: function (p) {
        if (!alive(s, runId)) return;
        s.stage = s.ocrRetry ? '换一种方式再识别' : '识别文字中';
        s.pct = 14 + (p || 0) * 80; updateWorkingUI();
      }
    });
  }

  function appendDrafts(parsed, job, source) {
    var s = ui.scan;
    parsed.drafts.forEach(function (d) {
      s.drafts.push(Object.assign({}, d, {
        did: store.uid(), checked: true, more: false, dup: null,
        source: source, autoCategory: d.category, catTouched: false,
        rawText: job ? job.rawText : d.rawText
      }));
    });
  }

  async function processJobs(start, runId) {
    var s = ui.scan;
    for (var i = start; i < s.jobs.length; i++) {
      if (!alive(s, runId)) return;
      var job = s.jobs[i];
      s.activeJob = i; job.state = 'working'; s.pct = 2; s.ocrRetry = false; s.stage = i === start ? '准备识别引擎' : '识别文字中';
      render();
      try {
        var res = await runJob(job, s, runId);
        if (!alive(s, runId)) return;
        job.rawText = (res && res.text) || '';
        job.rawAlt = res && res.result && res.result.rawText;
        job.rows = res && res.result && res.result.rows || [];
        job.pass = res && res.pass;
        s.stage = '解析金额与商户'; s.pct = 97; updateWorkingUI();
        var parsed = (res && res.parsed) || parser.parse(job.rawText, { learned: store.state.settings.learned });
        appendDrafts(parsed, job, 'ocr');
      } catch (err) {
        if (!alive(s, runId)) return;
        console.warn('识别失败', err);
        job.state = 'error'; job.error = String((err && err.message) || err);
        s.errors = (s.errors || 0) + 1;
      }
    }
    if (!alive(s, runId)) return;
    s.activeJob = -1; s.phase = 'review';
    markDuplicates();
    render(); window.scrollTo(0, 0);
  }

  function markDuplicates() {
    var pool = store.state.txs.slice();
    var ds = ui.scan.drafts;
    ds.forEach(function (d) {
      d.dup = null;
      if (!(d.amount > 0)) return;
      var hit = store.findDup(d, pool);
      if (hit) {
        d.dup = { label: hit.tx.merchant || '未命名', time: hit.tx.time, why: hit.why };
        d.checked = false;
        return;
      }
      for (var j = 0; j < ds.length; j++) {
        var o = ds[j];
        if (o === d) break;
        if (!(o.amount > 0) || o.type !== d.type) continue;
        if (Math.abs(o.amount - d.amount) < 0.005 && Math.abs(o.time - d.time) <= 10 * 60 * 1000) {
          d.dup = { label: o.merchant || '另一笔', time: o.time, why: 'similar', fromBatch: true };
          d.checked = false;
          break;
        }
      }
      if (!d.dup) pool.push({ id: null, _did: d.did, type: d.type, amount: d.amount, time: d.time, merchant: d.merchant, orderNo: d.orderNo, category: d.category });
    });
  }

  function parsePasteText() {
    var txt = ui.scan.pasteText || '';
    if (!txt.trim()) { toast('先粘贴或输入账单文字'); return; }
    var parsed;
    try { parsed = parser.parse(txt, { learned: store.state.settings.learned }); }
    catch (e) { console.warn(e); toast('这段文字没能解析，换个格式试试'); return; }
    ui.scan.drafts = []; ui.scan.jobs = []; ui.scan.errors = 0;
    appendDrafts(parsed, null, 'text');
    ui.scan.phase = 'review';
    markDuplicates();
    render(); window.scrollTo(0, 0);
  }

  function closeScan() {
    var s = ui.scan;
    if (s.phase === 'review' && s.drafts.length) {
      askConfirm({
        title: '放弃这次识别结果？',
        body: '还有 <b>' + s.drafts.length + '</b> 笔识别结果没有入账，离开后需要重新识别。',
        confirmText: '放弃', cancelText: '继续核对', danger: true
      }).then(function (ok) { if (ok) leaveScan(); });
      return;
    }
    if (s.phase === 'working') { leaveScan(); toast('已取消识别'); return; }
    leaveScan();
  }
  function leaveScan() {
    ui.scan.runId++;
    revokeScanUrls();
    ui.route = 'ledger';
    ui.scan = freshScan();
    render(); window.scrollTo(0, 0);
  }

  function findDraft(did) {
    var ds = ui.scan.drafts;
    for (var i = 0; i < ds.length; i++) if (ds[i].did === did) return ds[i];
    return null;
  }
  function updateScanFoot() {
    var f = document.getElementById('scan-foot');
    if (f) f.innerHTML = footInner();
  }

  function refreshDraft(card, d, aspect) {
    if (aspect === 'category') {
      var cat = store.getCat(d.type, d.category);
      card.querySelectorAll('.cat-chip').forEach(function (ch) { ch.classList.toggle('on', ch.dataset.cat === d.category); });
      var ico = card.querySelector('.draft-name .tx-ico');
      if (ico) { ico.style.background = tint(cat.color, .15); ico.style.color = cat.color; ico.innerHTML = ic(cat.icon, 18); }
    }
    if (aspect === 'amount') {
      var box = card.querySelector('.draft-amt');
      if (box) box.classList.toggle('invalid', !(d.amount > 0));
    }
    if (aspect === 'time') {
      var meta = card.querySelector('.draft-meta');
      if (meta) meta.innerHTML = ic('clock', 13) + ' ' + fmt.mdhm(d.time) + ' · ' + esc(d.account || '');
    }
    var w = card.querySelector('.draft-warns');
    if (w) w.innerHTML = draftWarnHtml(d);
    card.classList.toggle('has-dup', !!d.dup);
  }

  function saveDrafts() {
    var ds = ui.scan.drafts.filter(function (d) { return d.checked && d.amount > 0; });
    if (!ds.length) return;
    var ids = [], exp = 0, inc = 0, firstTime = Infinity;
    ds.forEach(function (d) {
      var auto = d.autoCategory || '';
      var t = store.addTx({
        type: d.type, amount: d.amount, category: d.category, merchant: d.merchant || '', note: d.note || '',
        time: d.time, account: d.account || '', channel: d.channel || 'other', channelName: d.channelName || '',
        orderNo: d.orderNo || '', source: d.source || 'ocr', autoCategory: auto
      });
      store.learnFrom(d.merchant, d.type, d.category, auto);
      ids.push(t.id); ui.highlight[t.id] = 1;
      if (d.type === 'income') inc += d.amount; else exp += d.amount;
      if (d.time < firstTime) firstTime = d.time;
    });
    ui.month = fmt.monthOf(firstTime);
    ui.scan.runId++;
    revokeScanUrls();
    ui.scan = freshScan();
    ui.route = 'ledger';
    window.scrollTo(0, 0);
    render();
    scheduleUnhighlight();
    var parts = [];
    if (exp > 0) parts.push('支出 ¥' + fmt.money(exp));
    if (inc > 0) parts.push('收入 ¥' + fmt.money(inc));
    toast('已入账 ' + ds.length + ' 笔 · ' + parts.join(' / '));
  }

  function scheduleUnhighlight() {
    clearTimeout(hlTimer);
    hlTimer = setTimeout(function () {
      Object.keys(ui.highlight).forEach(function (id) {
        var el = view.querySelector('[data-id="' + id + '"]');
        if (el && el.parentElement) el.parentElement.classList.remove('is-new');
        delete ui.highlight[id];
      });
    }, 3200);
  }

  /* ============================================================
   *  底部弹层 / 确认框
   * ============================================================ */
  function askConfirm(o) {
    return new Promise(function (resolve) {
      ui.confirm = {
        title: o.title, body: o.body, confirmText: o.confirmText, cancelText: o.cancelText,
        danger: !!o.danger, resolve: resolve
      };
      renderLayer();
    });
  }
  function resolveConfirm(val) {
    var c = ui.confirm; if (!c) return;
    ui.confirm = null;
    renderLayer();
    if (c.resolve) c.resolve(val);
  }
  function closeSheet() {
    ui.sheet = null;
    renderLayer();
  }

  var ICON_CHOICES = ['bowl', 'coffee', 'bag', 'cart', 'bottle', 'home', 'ticket', 'music', 'book', 'cross', 'gift', 'phone',
    'paw', 'dumbbell', 'plane', 'car', 'train', 'camera', 'shirt', 'heart', 'star', 'baby', 'briefcase', 'umbrella',
    'bolt', 'water', 'wifi', 'leaf', 'wallet', 'coins', 'banknote', 'medal', 'trend', 'refund', 'envelope', 'scissors', 'dots'];

  function acctDatalistHtml() {
    var set = {};
    ['微信零钱', '微信零钱通', '支付宝余额', '余额宝', '花呗', '招行储蓄卡 8888', '招商银行信用卡', '现金'].forEach(function (a) { set[a] = 1; });
    store.state.txs.forEach(function (t) { if (t.account) set[t.account] = 1; });
    return '<datalist id="acct-list">' + Object.keys(set).map(function (a) { return '<option value="' + esc(a) + '"></option>'; }).join('') + '</datalist>';
  }

  function txSheetHtml(s) {
    var isInc = s.tx.type === 'income';
    var cats = store.cats(s.tx.type);
    return '<div class="backdrop" data-act="sheet-close"></div>' +
      '<section class="sheet" role="dialog" aria-modal="true" aria-label="' + (s.mode === 'edit' ? '编辑账目' : '记一笔') + '">' +
        '<div class="sheet-grip"></div>' +
        '<header class="sheet-head"><h3>' + (s.mode === 'edit' ? '编辑账目' : '记一笔') + '</h3><button class="icon-btn" data-act="sheet-close" aria-label="关闭">' + ic('close', 20) + '</button></header>' +
        '<div class="sheet-body">' +
          '<div class="seg seg-main">' +
            '<button class="' + (!isInc ? 'on' : '') + '" data-act="sheet-type" data-type="expense">支出</button>' +
            '<button class="' + (isInc ? 'on inc' : '') + '" data-act="sheet-type" data-type="income">收入</button>' +
          '</div>' +
          '<label class="amt-field' + (isInc ? ' income' : '') + '"><span>¥</span><input id="sheet-amount" data-field="amount" inputmode="decimal" autocomplete="off" placeholder="0.00" value="' + esc(s.tx.amountRaw || '') + '" aria-label="金额"></label>' +
          '<div class="field-label">分类</div>' +
          '<div class="cat-grid">' + cats.map(function (c) {
            return '<button class="cg' + (s.tx.category === c.id ? ' on' : '') + '" data-act="sheet-cat" data-cat="' + c.id + '" style="--c:' + c.color + ';--c-soft:' + tint(c.color, .15) + '"><span class="cg-ico">' + ic(c.icon, 22) + '</span><span>' + esc(c.name) + '</span></button>';
          }).join('') + '</div>' +
          '<div class="field-card">' +
            '<label class="frow"><span>商户</span><input data-field="merchant" value="' + esc(s.tx.merchant || '') + '" placeholder="' + (isInc ? '来源，如 公司 / 淘宝' : '比如 美团外卖') + '" autocomplete="off"></label>' +
            '<label class="frow"><span>时间</span><input type="datetime-local" data-field="time" value="' + fmt.datetimeLocal(s.tx.time) + '"></label>' +
            '<label class="frow"><span>账户</span><input data-field="account" value="' + esc(s.tx.account || '') + '" placeholder="微信零钱 / 花呗 / 现金" list="acct-list" autocomplete="off"></label>' +
            '<label class="frow"><span>备注</span><input data-field="note" value="' + esc(s.tx.note || '') + '" placeholder="选填" autocomplete="off"></label>' +
          '</div>' +
        '</div>' +
        '<footer class="sheet-foot">' +
          (s.mode === 'edit' ? '<button class="btn ghost danger-ghost" data-act="tx-delete">' + ic('trash', 17) + ' 删除</button>' : '') +
          '<button class="btn primary grow" data-act="tx-save">' + (s.mode === 'edit' ? '保存修改' : '记下这一笔') + '</button>' +
        '</footer>' +
      '</section>' + acctDatalistHtml();
  }

  function catSheetHtml(s) {
    return '<div class="backdrop" data-act="sheet-close"></div>' +
      '<section class="sheet" role="dialog" aria-modal="true" aria-label="' + (s.mode === 'edit' ? '编辑分类' : '新建分类') + '">' +
        '<div class="sheet-grip"></div>' +
        '<header class="sheet-head"><h3>' + (s.mode === 'edit' ? '编辑分类' : '新建分类') + '</h3><button class="icon-btn" data-act="sheet-close" aria-label="关闭">' + ic('close', 20) + '</button></header>' +
        '<div class="sheet-body">' +
          '<label class="name-field"><input data-field="cat-name" maxlength="8" placeholder="分类名称（最多 8 个字）" value="' + esc(s.name) + '" autocomplete="off"></label>' +
          '<div class="field-label">选个图标</div>' +
          '<div class="icon-grid">' + ICON_CHOICES.map(function (n) {
            return '<button class="ig' + (s.icon === n ? ' on' : '') + '" data-act="cat-icon" data-icon="' + n + '" style="--c:' + s.color + ';--c-soft:' + tint(s.color, .15) + '" aria-label="图标">' + ic(n, 21) + '</button>';
          }).join('') + '</div>' +
          '<div class="field-label">颜色</div>' +
          '<div class="color-row">' + store.COLORS.map(function (c) {
            return '<button class="cd' + (s.color === c ? ' on' : '') + '" data-act="cat-color" data-color="' + c + '" style="--c:' + c + '" aria-label="颜色"></button>';
          }).join('') + '</div>' +
          '<div class="cat-preview"><span class="tx-ico" style="background:' + tint(s.color, .15) + ';color:' + s.color + '">' + ic(s.icon, 20) + '</span><b>' + esc(s.name || '分类预览') + '</b></div>' +
        '</div>' +
        '<footer class="sheet-foot">' +
          (s.mode === 'edit' && !s.guard ? '<button class="btn ghost danger-ghost" data-act="cat-delete">' + ic('trash', 17) + ' 删除</button>' : '') +
          '<button class="btn primary grow" data-act="cat-save">' + (s.mode === 'edit' ? '保存' : '创建分类') + '</button>' +
        '</footer>' +
      '</section>';
  }

  function budgetSheetHtml(s) {
    return '<div class="backdrop" data-act="sheet-close"></div>' +
      '<section class="sheet" role="dialog" aria-modal="true" aria-label="月度预算">' +
        '<div class="sheet-grip"></div>' +
        '<header class="sheet-head"><h3>月度预算</h3><button class="icon-btn" data-act="sheet-close" aria-label="关闭">' + ic('close', 20) + '</button></header>' +
        '<div class="sheet-body">' +
          '<p class="sheet-tip">预算按自然月计算，每个月重新开始。用来对照每月支出，帮你把握花钱节奏。</p>' +
          '<label class="amt-field"><span>¥</span><input id="budget-input" data-field="budget" inputmode="decimal" autocomplete="off" placeholder="5000" value="' + esc(s.value) + '" aria-label="预算金额"></label>' +
          '<div class="budget-presets">' + [1500, 3000, 5000, 8000, 10000].map(function (v) {
            return '<button class="preset' + (String(v) === String(s.value) ? ' on' : '') + '" data-act="budget-chip" data-val="' + v + '">¥' + v.toLocaleString('en-US') + '</button>';
          }).join('') + '</div>' +
        '</div>' +
        '<footer class="sheet-foot">' +
          (s.original > 0 ? '<button class="btn ghost danger-ghost" data-act="budget-clear">清除</button>' : '') +
          '<button class="btn primary grow" data-act="budget-save">保存预算</button>' +
        '</footer>' +
      '</section>';
  }

  function modalHtml() {
    var c = ui.confirm;
    return '<div class="backdrop center" data-act="confirm-cancel"><div class="modal" role="alertdialog" aria-modal="true" aria-label="' + esc(c.title) + '">' +
      '<h3>' + esc(c.title) + '</h3><p>' + c.body + '</p>' +
      '<div class="modal-acts"><button class="btn ghost" data-act="confirm-cancel">' + esc(c.cancelText || '取消') + '</button>' +
      '<button class="btn ' + (c.danger ? 'danger' : 'primary') + '" data-act="confirm-ok">' + esc(c.confirmText || '确定') + '</button></div>' +
      '</div></div>';
  }

  function renderLayer(keepScroll) {
    if (!layer) return;
    var scrollTop = 0;
    if (keepScroll) { var sb = layer.querySelector('.sheet-body'); if (sb) scrollTop = sb.scrollTop; }
    if (ui.confirm) { layer.innerHTML = modalHtml(); document.body.classList.add('lock'); return; }
    if (!ui.sheet) { layer.innerHTML = ''; document.body.classList.remove('lock'); return; }
    document.body.classList.add('lock');
    var s = ui.sheet, html = '';
    if (s.type === 'tx') html = txSheetHtml(s);
    else if (s.type === 'cat') html = catSheetHtml(s);
    else if (s.type === 'budget') html = budgetSheetHtml(s);
    layer.innerHTML = html;
    if (keepScroll) { var sb2 = layer.querySelector('.sheet-body'); if (sb2) sb2.scrollTop = scrollTop; }
  }

  /* ---------- 账目弹层逻辑 ---------- */
  function openAddTx() {
    ui.sheet = {
      type: 'tx', mode: 'add', catTouched: false,
      tx: { type: 'expense', amountRaw: '', category: 'other', merchant: '', note: '', time: Date.now(), account: '', autoCategory: '', source: 'manual' }
    };
    renderLayer();
    setTimeout(function () { var i = $('#sheet-amount'); if (i) i.focus(); }, 200);
  }
  function openTxEdit(id) {
    var t = store.getTx(id); if (!t) return;
    ui.sheet = {
      type: 'tx', mode: 'edit', catTouched: true,
      tx: {
        id: t.id, type: t.type, amountRaw: t.amount.toFixed(2), category: t.category, merchant: t.merchant,
        note: t.note, time: t.time, account: t.account, autoCategory: t.autoCategory || '', source: t.source
      }
    };
    renderLayer();
  }
  function saveTxSheet() {
    var s = ui.sheet; if (!s || s.type !== 'tx') return;
    var amount = parseFloat(String(s.tx.amountRaw || '').replace(/[^\d.]/g, ''));
    if (!(amount > 0)) {
      var f = layer.querySelector('.amt-field');
      if (f) { f.classList.add('invalid'); setTimeout(function () { f.classList.remove('invalid'); }, 500); }
      toast('先填一个大于 0 的金额');
      var inp = $('#sheet-amount'); if (inp) inp.focus();
      return;
    }
    var data = {
      type: s.tx.type === 'income' ? 'income' : 'expense',
      amount: Math.round(amount * 100) / 100,
      category: s.tx.category,
      merchant: String(s.tx.merchant || '').trim(),
      note: String(s.tx.note || '').trim(),
      time: Number(s.tx.time) || Date.now(),
      account: String(s.tx.account || '').trim()
    };
    var auto = parser.classify({ type: data.type, merchant: data.merchant, note: data.note, text: '' });
    if (s.mode === 'add') {
      var t = store.addTx(Object.assign({}, data, { source: 'manual', autoCategory: auto, channel: 'other', channelName: '', orderNo: '' }));
      store.learnFrom(data.merchant, data.type, data.category, auto);
      ui.highlight[t.id] = 1;
      ui.month = fmt.monthOf(t.time);
      closeSheet();
      render();
      scheduleUnhighlight();
      toast('已记下这一笔');
    } else {
      store.updateTx(s.tx.id, Object.assign({}, data, { autoCategory: s.tx.autoCategory || auto }));
      store.learnFrom(data.merchant, data.type, data.category, auto);
      closeSheet();
      render();
      toast('已保存修改');
    }
  }
  function deleteTxFromSheet() {
    var s = ui.sheet; if (!s || s.type !== 'tx' || s.mode !== 'edit') return;
    var label = s.tx.merchant || '这笔账目';
    askConfirm({
      title: '删除这笔账目？',
      body: '「' + esc(label) + '」¥' + fmt.money(parseFloat(String(s.tx.amountRaw || '0').replace(/[^\d.]/g, '')) || 0) + '，删除后无法恢复。',
      confirmText: '删除', danger: true
    }).then(function (ok) {
      if (!ok) return;
      store.deleteTx(s.tx.id);
      closeSheet();
      render();
      toast('已删除');
    });
  }
  function autoSuggestSheetCat() {
    var s = ui.sheet; if (!s || s.type !== 'tx') return;
    var cat = parser.classify({ type: s.tx.type, merchant: s.tx.merchant, note: s.tx.note, text: '' });
    if (cat === s.tx.category) return;
    var valid = store.cats(s.tx.type).some(function (c) { return c.id === cat; });
    if (!valid) return;
    s.tx.category = cat;
    layer.querySelectorAll('.cg').forEach(function (b) { b.classList.toggle('on', b.dataset.cat === cat); });
  }

  function openCatSheet(mode, id) {
    var type = ui.catTab, guardId = type === 'income' ? 'other_in' : 'other';
    if (mode === 'edit') {
      var list = store.cats(type), c = null;
      for (var i = 0; i < list.length; i++) if (list[i].id === id) c = list[i];
      if (!c) return;
      ui.sheet = { type: 'cat', catType: type, mode: 'edit', id: c.id, name: c.name, icon: c.icon, color: c.color, guard: c.id === guardId };
    } else {
      var used = {};
      store.cats(type).forEach(function (x) { used[x.color] = 1; });
      var color = store.COLORS.filter(function (x) { return !used[x]; })[0] || store.COLORS[Math.floor(Math.random() * store.COLORS.length)];
      ui.sheet = { type: 'cat', catType: type, mode: 'add', id: null, name: '', icon: 'star', color: color, guard: false };
    }
    renderLayer();
    if (mode === 'add') setTimeout(function () { var i = layer.querySelector('[data-field="cat-name"]'); if (i) i.focus(); }, 200);
  }
  function updateCatPreview() {
    var s = ui.sheet; if (!s || s.type !== 'cat') return;
    var box = layer.querySelector('.cat-preview');
    if (box) {
      var ico = box.querySelector('.tx-ico');
      ico.style.background = tint(s.color, .15); ico.style.color = s.color; ico.innerHTML = ic(s.icon, 20);
      box.querySelector('b').textContent = s.name || '分类预览';
    }
    layer.querySelectorAll('.ig').forEach(function (b) { b.style.setProperty('--c', s.color); b.style.setProperty('--c-soft', tint(s.color, .15)); });
  }
  function saveCatSheet() {
    var s = ui.sheet; if (!s || s.type !== 'cat') return;
    var name = String(s.name || '').trim();
    if (!name) { toast('给分类起个名字'); var i = layer.querySelector('[data-field="cat-name"]'); if (i) i.focus(); return; }
    if (name.length > 8) name = name.slice(0, 8);
    var dup = store.cats(s.catType).some(function (c) { return c.name === name && c.id !== s.id; });
    if (dup) { toast('已经有同名分类了'); return; }
    if (s.mode === 'add') { store.addCategory(s.catType, { name: name, icon: s.icon, color: s.color }); toast('已新建「' + name + '」'); }
    else { store.updateCategory(s.catType, s.id, { name: name, icon: s.icon, color: s.color }); toast('已保存'); }
    closeSheet();
    render();
  }
  function deleteCatFromSheet() {
    var s = ui.sheet; if (!s || s.type !== 'cat' || s.mode !== 'edit') return;
    var moved = store.state.txs.filter(function (t) { return t.type === s.catType && t.category === s.id; }).length;
    var guardName = s.catType === 'income' ? '其他收入' : '其他';
    askConfirm({
      title: '删除分类「' + s.name + '」？',
      body: moved > 0 ? '这个分类下还有 <b>' + moved + '</b> 笔账目，删除后会全部归入「' + guardName + '」。' : '删除后无法恢复。',
      confirmText: '删除', danger: true
    }).then(function (ok) {
      if (!ok) return;
      var r = store.deleteCategory(s.catType, s.id);
      closeSheet(); render();
      toast(r.ok ? (r.moved > 0 ? '已删除，' + r.moved + ' 笔账目归入「' + guardName + '」' : '已删除分类') : '这个分类不能删除');
    });
  }
  function openBudgetSheet() {
    var cur = store.state.settings.monthlyBudget;
    ui.sheet = { type: 'budget', value: cur > 0 ? String(cur) : '', original: cur };
    renderLayer();
  }
  function saveBudgetSheet() {
    var s = ui.sheet; if (!s || s.type !== 'budget') return;
    var v = Math.round(Number(String(s.value || '').replace(/[^\d.]/g, '')) || 0);
    store.state.settings.monthlyBudget = Math.max(0, v);
    store.saveNow();
    closeSheet(); render();
    toast(v > 0 ? '月预算已设为 ¥' + fmt.money(v) : '已关闭预算');
  }

  /* ============================================================
   *  数据操作
   * ============================================================ */
  function todayStamp() { var d = new Date(); return '' + d.getFullYear() + fmt.pad2(d.getMonth() + 1) + fmt.pad2(d.getDate()); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: mime || 'text/plain;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name; a.style.display = 'none';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 1500);
  }
  function doExportCsv() {
    if (!store.state.txs.length) { toast('账本还是空的，没有可导出的账目'); return; }
    download('拍账-账单-' + todayStamp() + '.csv', store.exportCsv(), 'text/csv;charset=utf-8');
    toast('已导出 CSV，可用 Excel / WPS 打开');
  }
  function doExportJson() {
    download('拍账-备份-' + todayStamp() + '.json', store.exportJson(), 'application/json;charset=utf-8');
    toast('备份已导出，请妥善保存');
  }
  function doSeedDemo() {
    var count = store.state.txs.length;
    var run = function () {
      var n = store.seedDemo();
      ui.month = monthOfNow();
      render();
      toast('已载入 ' + n + ' 笔示例账目');
    };
    if (count > 0) {
      askConfirm({ title: '载入示例数据？', body: '会在现有账本里追加约 50 笔示例账目（不会删除已有数据），方便体验统计、预算和排行。', confirmText: '载入示例' }).then(function (ok) { if (ok) run(); });
    } else run();
  }
  function doClearAll() {
    askConfirm({
      title: '清空全部数据？',
      body: '所有账目、自定义分类、预算和识别习惯都会被删除，<b>且无法恢复</b>。建议先「备份全部数据」。',
      confirmText: '确认清空', danger: true
    }).then(function (ok) {
      if (!ok) return;
      store.clearAll();
      ui.highlight = {};
      ui.catTab = 'expense';
      ui.month = monthOfNow();
      render();
      toast('已清空，一切从头开始');
    });
  }
  function doInstall() {
    if (ui.installEvent) {
      ui.installEvent.prompt();
      var p = ui.installEvent;
      ui.installEvent = null;
      if (p.userChoice && p.userChoice.then) p.userChoice.then(function (c) { if (c && c.outcome === 'accepted') toast('已添加到桌面'); });
    } else {
      toast('在浏览器菜单里选「添加到主屏幕」即可安装');
    }
  }

  /* ============================================================
   *  事件绑定
   * ============================================================ */
  function onViewClick(e) {
    var el = e.target.closest('[data-act]');
    if (!el) return;
    var act = el.dataset.act;
    switch (act) {
      case 'nav': if (ui.route !== el.dataset.tab) { ui.route = el.dataset.tab; window.scrollTo(0, 0); render(); } break;
      case 'month-prev': ui.month = fmt.shiftMonth(ui.month, -1); render(); break;
      case 'month-next': if (ui.month < monthOfNow()) { ui.month = fmt.shiftMonth(ui.month, 1); render(); } break;
      case 'month-current': { var ck = monthOfNow(); if (ui.month !== ck) { ui.month = ck; render(); } break; }
      case 'go-scan': openScanView(); break;
      case 'try-sample': case 'use-sample': trySample(); break;
      case 'add-manual': openAddTx(); break;
      case 'open-tx': openTxEdit(el.dataset.id); break;
      case 'open-search': ui.route = 'search'; ui.search.q = ''; render(); setTimeout(function () { var i = $('#search-input'); if (i) i.focus(); }, 50); break;
      case 'search-close': ui.route = 'ledger'; render(); break;
      case 'search-type': ui.search.type = el.dataset.type; render(); break;
      case 'stats-type': ui.statsType = el.dataset.type; render(); break;
      case 'scan-close': closeScan(); break;
      case 'scan-paste': ui.scan.pasteOpen = !ui.scan.pasteOpen; render(); break;
      case 'scan-paste-again': ui.scan.pasteOpen = true; ui.scan.phase = 'idle'; render(); break;
      case 'pick-file': $('#file-input').click(); break;
      case 'pick-camera': $('#camera-input').click(); break;
      case 'parse-paste': parsePasteText(); break;
      case 'scan-more': $('#file-input').click(); break;
      case 'draft-toggle': {
        var card = el.closest('.draft'), d = card && findDraft(card.dataset.did); if (!d) break;
        d.checked = !d.checked;
        card.classList.toggle('is-off', !d.checked);
        el.classList.toggle('on', d.checked);
        el.setAttribute('aria-pressed', d.checked ? 'true' : 'false');
        updateScanFoot();
        break;
      }
      case 'draft-type': {
        var card2 = el.closest('.draft'), d2 = card2 && findDraft(card2.dataset.did); if (!d2) break;
        var nt = el.dataset.type; if (nt === d2.type) break;
        d2.type = nt;
        var valid = store.cats(nt).some(function (c) { return c.id === d2.category; });
        if (!d2.catTouched || !valid) {
          d2.category = parser.classify({ type: nt, merchant: d2.merchant, note: d2.note, text: d2.rawText || '', learned: store.state.settings.learned });
          d2.autoCategory = d2.category; d2.catTouched = false;
        }
        render();
        break;
      }
      case 'draft-cat': {
        var card3 = el.closest('.draft'), d3 = card3 && findDraft(card3.dataset.did); if (!d3) break;
        d3.category = el.dataset.cat; d3.catTouched = true;
        refreshDraft(card3, d3, 'category');
        break;
      }
      case 'draft-more': {
        var card4 = el.closest('.draft'), d4 = card4 && findDraft(card4.dataset.did); if (!d4) break;
        d4.more = !d4.more; render();
        break;
      }
      case 'draft-remove': {
        var card5 = el.closest('.draft'), d5 = card5 && findDraft(card5.dataset.did); if (!d5) break;
        ui.scan.drafts = ui.scan.drafts.filter(function (x) { return x !== d5; });
        render();
        break;
      }
      case 'drafts-save': saveDrafts(); break;
      case 'cat-tab': ui.catTab = el.dataset.type; render(); break;
      case 'cat-add': openCatSheet('add'); break;
      case 'cat-edit': openCatSheet('edit', el.dataset.id); break;
      case 'edit-budget': openBudgetSheet(); break;
      case 'export-csv': doExportCsv(); break;
      case 'export-json': doExportJson(); break;
      case 'import-json': $('#import-input').click(); break;
      case 'seed-demo': doSeedDemo(); break;
      case 'clear-all': doClearAll(); break;
      case 'install': doInstall(); break;
    }
  }

  function onViewInput(e) {
    var el = e.target;
    if (el.id === 'search-input') {
      ui.search.q = el.value;
      var box = document.getElementById('search-results');
      if (box) box.innerHTML = searchResultsHtml();
      return;
    }
    if (el.id === 'paste-area') { ui.scan.pasteText = el.value; return; }
    var field = el.dataset.field;
    if (!field) return;
    var card = el.closest('.draft');
    if (!card) return;
    var d = findDraft(card.dataset.did);
    if (!d) return;
    if (field === 'amount') {
      var v = parseFloat(String(el.value).replace(/[^\d.]/g, ''));
      if (isFinite(v) && v > 0) {
        d.amount = store.round2(v);
        d.warnings = d.warnings.filter(function (w) { return w !== 'no-amount'; });
      } else {
        d.amount = null;
        if (d.warnings.indexOf('no-amount') < 0) d.warnings.push('no-amount');
      }
      refreshDraft(card, d, 'amount');
      updateScanFoot();
    } else if (field === 'merchant') {
      d.merchant = el.value;
      if (!d.catTouched) {
        var auto = parser.classify({ type: d.type, merchant: d.merchant, note: d.note, text: d.rawText || '', learned: store.state.settings.learned });
        if (auto !== d.category) { d.category = auto; d.autoCategory = auto; refreshDraft(card, d, 'category'); }
      }
    } else if (field === 'note') {
      d.note = el.value;
    } else if (field === 'account') {
      d.account = el.value;
      var meta = card.querySelector('.draft-meta');
      if (meta) meta.innerHTML = ic('clock', 13) + ' ' + fmt.mdhm(d.time) + ' · ' + esc(d.account || '');
    } else if (field === 'time') {
      var ts = new Date(el.value).getTime();
      if (!isNaN(ts)) {
        d.time = ts;
        d.warnings = d.warnings.filter(function (w) { return w !== 'time-guessed'; });
        refreshDraft(card, d, 'time');
        updateScanFoot();
      }
    }
  }

  function onLayerClick(e) {
    var actEl = e.target.closest('[data-act]');
    if (!actEl) return;
    var act = actEl.dataset.act;
    if (act === 'confirm-cancel') {
      if (e.target.closest('.modal') && !e.target.closest('button')) return;
      resolveConfirm(false);
      return;
    }
    if (act === 'confirm-ok') { resolveConfirm(true); return; }
    var s = ui.sheet; if (!s) return;
    switch (act) {
      case 'sheet-close': closeSheet(); break;
      case 'sheet-type': {
        if (s.type !== 'tx') break;
        var nt = actEl.dataset.type; if (s.tx.type === nt) break;
        s.tx.type = nt;
        var valid = store.cats(nt).some(function (c) { return c.id === s.tx.category; });
        if (!valid) {
          s.tx.category = parser.classify({ type: nt, merchant: s.tx.merchant, note: s.tx.note, text: '' });
          s.catTouched = false;
        }
        renderLayer();
        break;
      }
      case 'sheet-cat': s.tx.category = actEl.dataset.cat; s.catTouched = true; renderLayer(); break;
      case 'tx-save': saveTxSheet(); break;
      case 'tx-delete': deleteTxFromSheet(); break;
      case 'cat-icon': s.icon = actEl.dataset.icon; renderLayer(true); break;
      case 'cat-color': s.color = actEl.dataset.color; renderLayer(true); break;
      case 'cat-save': saveCatSheet(); break;
      case 'cat-delete': deleteCatFromSheet(); break;
      case 'budget-chip': s.value = actEl.dataset.val; renderLayer(true); break;
      case 'budget-save': saveBudgetSheet(); break;
      case 'budget-clear': s.value = '0'; saveBudgetSheet(); break;
    }
  }

  function onLayerInput(e) {
    var el = e.target, f = el.dataset.field, s = ui.sheet;
    if (!s || !f) return;
    if (s.type === 'tx') {
      if (f === 'amount') {
        s.tx.amountRaw = el.value;
        var field = el.closest('.amt-field');
        if (field && String(el.value).trim()) field.classList.remove('invalid');
      } else if (f === 'merchant') {
        s.tx.merchant = el.value;
        if (!s.catTouched) autoSuggestSheetCat();
      } else if (f === 'note') s.tx.note = el.value;
      else if (f === 'account') s.tx.account = el.value;
      else if (f === 'time') { var ts = new Date(el.value).getTime(); if (!isNaN(ts)) s.tx.time = ts; }
    } else if (s.type === 'cat' && f === 'cat-name') {
      s.name = el.value; updateCatPreview();
    } else if (s.type === 'budget' && f === 'budget') {
      s.value = el.value;
      layer.querySelectorAll('.preset').forEach(function (b) { b.classList.toggle('on', b.dataset.val === String(s.value)); });
    }
  }

  function onKeydown(e) {
    if (e.key === 'Escape') {
      if (ui.confirm) { resolveConfirm(false); return; }
      if (ui.sheet) { closeSheet(); return; }
      if (ui.route === 'search') { ui.route = 'ledger'; render(); return; }
      if (ui.route === 'scan') closeScan();
    }
    if ((e.key === 'Enter' || e.key === ' ') && e.target && e.target.id === 'dropzone') {
      e.preventDefault(); var fi = $('#file-input'); if (fi) fi.click();
    }
  }

  function onPaste(e) {
    if (ui.route !== 'scan' || ui.scan.phase !== 'idle') return;
    var cd = e.clipboardData; if (!cd) return;
    var items = cd.items || [], files = [];
    for (var i = 0; i < items.length; i++) {
      if (items[i].kind === 'file' && /^image\//.test(items[i].type)) {
        var f = items[i].getAsFile(); if (f) files.push(f);
      }
    }
    if (files.length) { e.preventDefault(); startScan(files); return; }
    var txt = '';
    try { txt = cd.getData('text/plain'); } catch (err) {}
    if (txt && txt.trim().length > 6) {
      e.preventDefault();
      ui.scan.pasteOpen = true; ui.scan.pasteText = txt; render();
      toast('已粘贴文字，点「解析这段文字」');
    }
  }

  function onDragOver(e) {
    var dz = e.target.closest && e.target.closest('#dropzone');
    if (!dz) return;
    e.preventDefault();
    dz.classList.add('drag');
  }
  function onDragLeave(e) {
    var dz = e.target.closest && e.target.closest('#dropzone');
    if (dz) dz.classList.remove('drag');
  }
  function onDrop(e) {
    var dz = e.target.closest && e.target.closest('#dropzone');
    if (!dz) return;
    e.preventDefault(); dz.classList.remove('drag');
    var files = e.dataTransfer && e.dataTransfer.files;
    if (files && files.length) startScan(files);
  }

  function handlePicked(files) {
    var arr = filterImages(files);
    if (!arr.length) { toast('请选择图片文件（PNG / JPG）'); return; }
    if (ui.route === 'scan' && ui.scan.phase === 'review') beginJobs(arr, true);
    else startScan(arr);
  }

  function onImportFile(e) {
    var f = e.target.files && e.target.files[0];
    e.target.value = '';
    if (!f) return;
    var reader = new FileReader();
    reader.onload = function () {
      var obj;
      try { obj = JSON.parse(String(reader.result)); } catch (err) { toast('备份文件无法解析'); return; }
      var raw = obj && obj.state ? obj.state : obj;
      if (!raw || !Array.isArray(raw.txs)) { toast('这不是拍账的备份文件'); return; }
      askConfirm({
        title: '从备份恢复？',
        body: '备份里有 <b>' + raw.txs.length + '</b> 笔账目。相同 ID 的账目会被备份覆盖，其余追加到现有账本，不会删除现有数据。',
        confirmText: '开始恢复'
      }).then(function (ok) {
        if (!ok) return;
        try {
          var r = store.importJson(obj);
          ui.month = monthOfNow();
          render();
          toast('已恢复：新增 ' + r.added + ' 笔，更新 ' + r.updated + ' 笔');
        } catch (err) { toast('恢复失败：' + (err.message || '格式错误')); }
      });
    };
    reader.readAsText(f);
  }

  /* ============================================================
   *  启动
   * ============================================================ */
  /** 显示当前运行环境，方便排查「装到桌面后行为和浏览器不同」 */
  function envLabel() {
    var ua = navigator.userAgent || '';
    var br = /MiuiBrowser|XiaoMi/i.test(ua) ? '小米浏览器'
      : /EdgA|EdgiOS|Edg\//i.test(ua) ? 'Edge'
      : /Quark/i.test(ua) ? '夸克'
      : /UCBrowser/i.test(ua) ? 'UC'
      : /Firefox|FxiOS/i.test(ua) ? 'Firefox'
      : /CriOS|Chrome/i.test(ua) ? 'Chrome'
      : /Safari/i.test(ua) ? 'Safari' : '未知浏览器';
    var standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;
    return br + ' · ' + (standalone ? '桌面图标模式' : '浏览器标签页');
  }

  function init() {
    view = document.getElementById('view');
    layer = document.getElementById('layer');
    tabbar = document.getElementById('tabbar');
    toastEl = document.getElementById('toast');

    store.load();
    ui.month = monthOfNow();
    ui.scan = freshScan();

    view.addEventListener('click', onViewClick);
    tabbar.addEventListener('click', onViewClick);
    view.addEventListener('input', onViewInput);
    view.addEventListener('dragover', onDragOver);
    view.addEventListener('dragleave', onDragLeave);
    view.addEventListener('drop', onDrop);
    layer.addEventListener('click', onLayerClick);
    layer.addEventListener('input', onLayerInput);
    document.addEventListener('keydown', onKeydown);
    document.addEventListener('paste', onPaste);

    $('#file-input').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files || []);
      e.target.value = '';
      if (files.length) handlePicked(files);
    });
    $('#camera-input').addEventListener('change', function (e) {
      var files = Array.prototype.slice.call(e.target.files || []);
      e.target.value = '';
      if (files.length) handlePicked(files);
    });
    $('#import-input').addEventListener('change', onImportFile);
    // 透明覆盖的原生 file input（相册/拍照/继续添加/从备份恢复）统一走这里
    view.addEventListener('change', function (e) {
      var t = e.target;
      if (!t || !t.classList || !t.classList.contains('file-over')) return;
      if (t.dataset.pick === 'json') { onImportFile(e); return; }
      var files = Array.prototype.slice.call(t.files || []);
      t.value = '';
      if (files.length) handlePicked(files);
    });

    window.addEventListener('beforeinstallprompt', function (e) { e.preventDefault(); ui.installEvent = e; });
    window.addEventListener('appinstalled', function () { ui.installEvent = null; toast('已安装到桌面'); });

    render();

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      window.addEventListener('load', function () {
        var hadController = !!navigator.serviceWorker.controller;
        var reloaded = false;
        // 新版本 Service Worker 接管后自动刷新一次，已安装到桌面的 PWA 也能立刻用上新版
        navigator.serviceWorker.addEventListener('controllerchange', function () {
          if (!hadController || reloaded) return;
          reloaded = true;
          if (ui.route === 'scan' && ui.scan.phase === 'working') { toast('新版本已就绪，稍后重新打开生效'); return; }
          location.reload();
        });
        navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then(function (reg) {
          var check = function () { try { reg.update(); } catch (e) {} };
          check();
          // 从后台切回前台时检查一次更新（已安装的 PWA 经常是「恢复」而不是重新打开）
          document.addEventListener('visibilitychange', function () {
            if (document.visibilityState === 'visible') check();
          });
        }).catch(function (e) { console.warn('Service Worker 注册失败', e); });
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(window.PZ = window.PZ || {});
