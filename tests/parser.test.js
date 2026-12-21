/* 解析引擎回归测试：node test_parser.js */
const path = require('path');
const parser = require(require('path').join(__dirname, '..', 'assets', 'js', 'parser.js'));
const fs = require('fs');
const NOW = new Date(2026, 11, 20, 23, 0, 0).getTime();
let pass = 0, fail = 0;

function fmtTime(ts) {
  const d = new Date(ts);
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}
function check(name, cond, detail) {
  if (cond) { pass++; console.log('  ok  ', name); }
  else { fail++; console.log('  FAIL', name, detail !== undefined ? JSON.stringify(detail) : ''); }
}

const wechatDetailOcr = `12:31 -56 @D
《 账单 详情
美 团 外 卖
-38.50
支付 成 功
支付 时 间 2026 年 12 月 20 日 12:30:12
支付 方式 零钱
商品 美 团 外 卖 订单
商户 全 称 北京 三 快 在 线 科技 有 限 公司
交易 单 号 4200002433202612201234567890
账单 服务
在 此 商户 的 交易 查看 全 部
对 订单 有 疑惑 联系 商户
本 服务 由 财 付 通 提供`;

const alipayDetailOcr = `12:26 -ll 5G  Gm )，
X 账单 详情
滴 滴 出 行
-18.00
交易 成 功
支付 时 间 2026-12-20 12:25:10
付 堵 方 式 。 。 花 鹃
商品 说 明 。。 泣 泣 快车 -实时 用 车
收 吉方 全 称 。。 泣 泣 出 行 科技 有 限 公司
订单 号 2026122022001489123456789012
账单 分 类 。 交通 出 行
支付 宝 ， 保 障 你 的 每 一 笔 交易`;

const wechatListOcr = `22:10 -ai 5G @)
账单 统计
2026 年 12 月
支出 186.80 收入 Y88.00
© 美 团 外 卖 -32.50
12 月 20 日 12:25
滴 滴 滴 出 行 -18.00
12 月 20 日 08:12
O 瑞 幸 咖 啡 -9.90
12 月 19 日 09:30
会 盒 马 鲜 生 -126.40
12 月 18 日 19:02
(41) 微 信 红包 +88.00
12 月 16 日 20:00`;

const bankSmsOcr = `12:31 -156 男 )，
o
招商 银行
短信 ，
【招商 银行 】 您 尾 号 8888 的 储蓄 卡 12 月 19 日
18:42 快 捷 支付 支出 人 民 币 128.00 元 ，
余额 12,350.56 元 。
昨天 18:42
【招商 银行 】 掌 上 生活 App 抽 奖 活 动
进行 中 ， 最 高 赢 888 元 还 款 金 。
前天 09:00`;

const darkListOcr = `22:12 -0 5G @)
账单
2026 年 12 月
支出 Y121.30
® 瑞 幸 咖啡 -9.90
12 月 17 日 08:40
铁 铁路 12306 -111.40
12 月 14 日 07:15`;

console.log('— 微信账单详情（真实 OCR 文本）');
{
  const r = parser.parse(wechatDetailOcr, { now: NOW });
  const d = r.drafts[0];
  check('单笔模式', r.mode === 'single', r.mode);
  check('金额 38.50 / 支出', d.amount === 38.5 && d.type === 'expense', d);
  check('商户 美团外卖', d.merchant === '美团外卖', d.merchant);
  check('分类 food', d.category === 'food', d.category);
  check('时间 2026-12-20 12:30', fmtTime(d.time) === '2026-12-20 12:30', fmtTime(d.time));
  check('账户 微信零钱', d.account === '微信零钱', d.account);
  check('渠道 wechat', d.channel === 'wechat', d.channel);
  check('订单号', d.orderNo === '4200002433202612201234567890', d.orderNo);
  check('无警告', d.warnings.length === 0, d.warnings);
}

console.log('— 支付宝账单详情（含 OCR 错字）');
{
  const r = parser.parse(alipayDetailOcr, { now: NOW });
  const d = r.drafts[0];
  check('金额 18 / 支出', d.amount === 18 && d.type === 'expense', d);
  check('商户 滴滴出行', d.merchant === '滴滴出行', d.merchant);
  check('分类 transit', d.category === 'transit', d.category);
  check('账户 花呗（容错）', d.account === '花呗', d.account);
  check('时间 12:25', fmtTime(d.time) === '2026-12-20 12:25', fmtTime(d.time));
  check('渠道 alipay', d.channel === 'alipay', d.channel);
}

console.log('— 微信账单列表（一图多笔）');
{
  const r = parser.parse(wechatListOcr, { now: NOW });
  check('列表模式', r.mode === 'list', r.mode);
  check('5 笔', r.drafts.length === 5, r.drafts.length);
  const [a, b, c, d, e] = r.drafts;
  check('美团外卖 32.50 12:25 food', a && a.merchant === '美团外卖' && a.amount === 32.5 && a.category === 'food' && fmtTime(a.time) === '2026-12-20 12:25', a);
  check('滴滴出行 18.00 transit 08:12', b && b.merchant === '滴滴出行' && b.amount === 18 && b.category === 'transit' && fmtTime(b.time) === '2026-12-20 08:12', b);
  check('瑞幸咖啡 9.90 food 12-19', c && c.merchant === '瑞幸咖啡' && c.amount === 9.9 && c.category === 'food' && fmtTime(c.time) === '2026-12-19 09:30', c);
  check('盒马鲜生 126.40 shopping', d && d.merchant === '盒马鲜生' && d.amount === 126.4 && d.category === 'shopping', d);
  check('微信红包 +88 收入 redpacket', e && e.type === 'income' && e.amount === 88 && e.category === 'redpacket' && fmtTime(e.time) === '2026-12-16 20:00', e);
}

console.log('— 银行短信');
{
  const r = parser.parse(bankSmsOcr, { now: NOW });
  const d = r.drafts[0];
  check('单笔模式', r.mode === 'single', r.mode);
  check('金额 128.00 支出', d.amount === 128 && d.type === 'expense', d);
  check('账户 招行储蓄卡 8888', d.account === '招行储蓄卡 8888', d.account);
  check('渠道 bank / 招商银行', d.channel === 'bank' && d.channelName === '招商银行', [d.channel, d.channelName]);
  check('时间 12-19 18:42', fmtTime(d.time) === '2026-12-19 18:42', fmtTime(d.time));
  check('商户 快捷支付', d.merchant === '快捷支付', d.merchant);
}

console.log('— 深色列表');
{
  const r = parser.parse(darkListOcr, { now: NOW });
  check('2 笔', r.mode === 'list' && r.drafts.length === 2, r.drafts.length);
  check('瑞幸 9.90 12-17', r.drafts[0] && r.drafts[0].merchant === '瑞幸咖啡' && r.drafts[0].amount === 9.9 && fmtTime(r.drafts[0].time) === '2026-12-17 08:40', r.drafts[0]);
  check('铁路12306 111.40 transit', r.drafts[1] && r.drafts[1].merchant === '铁路12306' && r.drafts[1].amount === 111.4 && r.drafts[1].category === 'transit', r.drafts[1]);
}

console.log('— 其他常见版式');
{
  const txt = '美团外卖\n-32.50\n交易成功\n支付时间 2026-12-19 12:25:10\n付款方式 花呗\n商品说明 午餐\n订单号 2026121922001489123456789012';
  const d = parser.parse(txt, { now: NOW }).drafts[0];
  check('带商品说明的支付宝订单 → 仍为 food，商户 美团外卖', d.merchant === '美团外卖' && d.category === 'food', d);

  const refund = '退款详情\n淘宝\n+128.00\n退款成功\n退款时间 2026-12-18 09:04:22\n退款方式 原路退回\n订单号 2026121812345678';
  const rd = parser.parse(refund, { now: NOW }).drafts[0];
  check('退款 +128 → income/refund', rd.type === 'income' && rd.amount === 128 && rd.category === 'refund', rd);
  check('退款渠道 alipay（含订单号/淘宝）', rd.channel === 'alipay' || rd.channel === 'other', rd.channel);

  const salary = '工商银行\n您尾号6621的储蓄卡12月15日10:00代发工资收入人民币8,200.00元，余额9,300.00元。';
  const sd = parser.parse(salary, { now: NOW }).drafts[0];
  check('工资短信 → income/salary 8200', sd.type === 'income' && sd.amount === 8200 && sd.category === 'salary', sd);
  check('工资账户 工行储蓄卡 6621', sd.account === '工行储蓄卡 6621', sd.account);

  const transfer = '转账详情\n转账-转给张三\n-200.00\n当前状态 已转账\n转账时间 2026年12月19日 20:11:00\n转账方式 零钱\n转账单号 10000500012026121900123456789';
  const td = parser.parse(transfer, { now: NOW }).drafts[0];
  check('个人转账 → 商户 张三, 分类 gift', td.merchant === '张三' && td.category === 'gift' && td.amount === 200, td);

  const coupon = '订单详情\n海底捞火锅\n商品总价 ¥268.00\n优惠 ¥30.00\n实付金额 ¥238.00\n支付时间 2026-12-18 19:30:00';
  const cd = parser.parse(coupon, { now: NOW }).drafts[0];
  check('总价/优惠/实付 → 取实付 238', cd.amount === 238 && cd.merchant === '海底捞火锅' && cd.category === 'food', cd);

  const noAmount = '招商银行信用卡\n掌上生活\n精彩活动进行中\n快来参与';
  const nd = parser.parse(noAmount, { now: NOW }).drafts[0];
  check('无金额 → 给出 no-amount 警告', nd.amount == null && nd.warnings.includes('no-amount'), nd);

  const empty = parser.parse('   ', { now: NOW }).drafts[0];
  check('空文本不崩溃', empty.amount == null, empty);

  const learned = parser.parse(txt, { now: NOW, learned: { '美团外卖': 'daily' } }).drafts[0];
  check('学习规则覆盖分类', learned.category === 'daily', learned.category);

  const arrival = '收款到账通知\n微信支付\n+¥100.00\n已存入零钱\n到账时间 2026-12-20 15:02:11\n付款方 李四';
  const ad = parser.parse(arrival, { now: NOW }).drafts[0];
  check('收款到账 +100 → income/redpacket? 或 gift', ad.type === 'income' && ad.amount === 100, ad);

  const listTwo = '滴滴出行\n-18.00\n12-19 08:12\n瑞幸咖啡\n-9.90\n12-19 09:30';
  const l2 = parser.parse(listTwo, { now: NOW });
  check('名称与金额分行的两笔列表', l2.mode === 'list' && l2.drafts.length === 2 && l2.drafts[1].merchant === '瑞幸咖啡' && l2.drafts[0].category === 'transit', l2.drafts);

  const singleRow = '美团外卖 -32.50\n12月20日 12:25';
  const s1 = parser.parse(singleRow, { now: NOW });
  check('单行列表截图也能出 1 笔', s1.drafts.length === 1 && s1.drafts[0].amount === 32.5 && s1.drafts[0].merchant === '美团外卖', s1.drafts[0]);

  /* ---------- 扩展版式回归（v2 准确率提升） ---------- */
  // 1) 微信「支付成功」页：没有「账单详情」标题栏，商户在金额下方
  const wxSuccess = '12:32 5G\n支付成功\n¥38.50\n美团外卖\n收款方 美团外卖\n支付方式 零钱\n支付时间 2026年12月20日 12:30:12\n交易单号 4200002433202612201234567890';
  const wsd = parser.parse(wxSuccess, { now: NOW }).drafts[0];
  check('支付成功页 → 38.50 美团外卖 / 零钱', wsd.amount === 38.5 && wsd.merchant === '美团外卖' && wsd.account === '微信零钱' && wsd.type === 'expense', wsd);

  // 2) OCR 错字 + 品牌纠错：瑞乎咖啡 → 瑞幸咖啡；收款方全称不抢标题
  const aliSuccess = '09:16 5G\n支付成功\n¥25.80\n瑞乎咖啡\n付款方式 余额宝\n支付时间 2026-12-20 09:15:22\n商品说明 生椰拿铁\n收款方全称 瑞幸咖啡 (北京) 有限公司\n订单号 2026122022001489123456789012';
  const asd = parser.parse(aliSuccess, { now: NOW }).drafts[0];
  check('OCR 错字品牌纠错 瑞乎→瑞幸咖啡', asd.amount === 25.8 && asd.merchant === '瑞幸咖啡' && asd.category === 'food' && asd.account === '余额宝', asd);

  // 3) 银行 App 交易详情页：不能当短信解析，也不能把「快捷支付」当商户
  const bankApp = '14:09 5G\n招商银行\n交易详情\n-128.00\n交易成功\n交易类型 快捷支付\n商户名称 京东商城\n交易时间 2026-12-20 14:08:33\n付款账户 储蓄卡(8888)\n交易单号 2026122000001234567890';
  const bad = parser.parse(bankApp, { now: NOW }).drafts[0];
  check('银行 App 详情 → 京东商城 / 128 / shopping', bad.amount === 128 && bad.merchant === '京东商城' && bad.category === 'shopping', bad);
  check('银行 App 详情账户 储蓄卡 8888 且不误判列表', bad.account === '储蓄卡 8888' && parser.parse(bankApp, { now: NOW }).mode === 'single', bad.account);

  // 4) 工资短信千分位被 OCR 成点：8.500.00 → 8500
  const incSms = '【招商银行】您尾号8888的账户12月15日\n10:00代发工资收入人民币8.500.00元，\n余额21,850.56元。';
  const isd = parser.parse(incSms, { now: NOW }).drafts[0];
  check('工资短信 8.500.00 → 8500 income/salary', isd.type === 'income' && isd.amount === 8500 && isd.category === 'salary', isd);
  check('工资短信账户 招行账户 8888', isd.account === '招行账户 8888', isd.account);

  // 5) 招行快捷支付短信：支出金额而非余额
  const outSms = '【招商银行】您尾号8888的储蓄卡12月19日18:42快捷支付支出人民币128.00元，余额12,350.56元。';
  const osd = parser.parse(outSms, { now: NOW }).drafts[0];
  check('快捷支付短信 → 128 expense 招行储蓄卡 8888', osd.amount === 128 && osd.type === 'expense' && osd.account === '招行储蓄卡 8888', osd);

  // 6) 转账详情：转账说明作为备注参与分类（房租 → 居家）
  const transfer2 = '转账详情\n转账-转给张三\n-200.00\n转账说明 房租\n转账时间 2026年12月15日 09:00:00\n收款方 张三\n支付方式 零钱\n转账单号 1000050001202612150123456789';
  const td2 = parser.parse(transfer2, { now: NOW }).drafts[0];
  check('转账+转账说明房租 → 张三 200 home（账户不串成「三」）', td2.merchant === '张三' && td2.amount === 200 && td2.category === 'home' && td2.account === '微信零钱', td2);

  // 7) 退款详情：+38.50 → income/refund，商户去「-退款」后缀
  const refundTxt = '退款详情\n美团外卖-退款\n+38.50\n退款成功\n退款时间 2026年12月20日 15:20:00\n退款方式 原路退回\n退款说明 订单取消\n商户全称 北京三快在线科技有限公司';
  const rfd = parser.parse(refundTxt, { now: NOW }).drafts[0];
  check('退款详情 → 收入 38.50 美团外卖 refund', rfd.type === 'income' && rfd.amount === 38.5 && rfd.merchant === '美团外卖' && rfd.category === 'refund' && rfd.account === '原路退回', rfd);

  // 8) 老版列表：时间与金额同一行，名称在上一行
  const merged = '美团外卖\n12月20日 12:25 -32.50\n瑞幸咖啡\n12月19日 09:30 -9.90\n滴滴出行\n12月18日 08:12 -18.00';
  const mg = parser.parse(merged, { now: NOW });
  check('时间+金额同行列表 → 3 笔名称/时间/金额正确', mg.mode === 'list' && mg.drafts.length === 3 && mg.drafts[0].merchant === '美团外卖' && mg.drafts[1].merchant === '瑞幸咖啡' && mg.drafts[2].merchant === '滴滴出行' && fmtTime(mg.drafts[1].time) === '2026-12-19 09:30', mg.drafts.map(d => [d.merchant, fmtTime(d.time)]));

  // 9) 列表时间 OCR 容错：冒号被认成点 / 月日被认成 H
  const dotTime = '美团外卖\n12月19日 09.30 -9.90\n滴滴出行\n12月18日 08:12 -18.00';
  const dt = parser.parse(dotTime, { now: NOW });
  check('列表时间点号容错 09.30 → 09:30', dt.drafts[0] && fmtTime(dt.drafts[0].time) === '2026-12-19 09:30', dt.drafts[0] && fmtTime(dt.drafts[0].time));
  const hTime = '铁路12306 -111.40\n12H14H 07:15\n中国移动 -59.00\n12月13日 10:00';
  const ht = parser.parse(hTime, { now: NOW });
  check('列表日期 OCR 容错 12H14H → 12月14日', ht.drafts[0] && fmtTime(ht.drafts[0].time) === '2026-12-14 07:15', ht.drafts[0] && fmtTime(ht.drafts[0].time));

  // 10) 英文商户名 + 品牌归一
  const en = '账单详情\nStarbucks\n-42.00\n支付成功\n支付时间 2026年12月12日 08:10:00\n支付方式 零钱\n商户全称 星巴克企业管理（中国）有限公司';
  const en1 = parser.parse(en, { now: NOW }).drafts[0];
  check('英文商户 Starbucks → 星巴克 food', en1.amount === 42 && en1.merchant === '星巴克' && en1.category === 'food', en1);

  // 11) 更多 OCR 错字纠错 / 图标字母清理
  const badBrand = '账单详情\n海底搞火锅\n-268.00\n支付成功\n支付时间 2026年12月13日 19:30:22';
  check('海底搞火锅 → 海底捞火锅 food', parser.parse(badBrand, { now: NOW }).drafts[0].merchant === '海底捞火锅' && parser.parse(badBrand, { now: NOW }).drafts[0].category === 'food');
  const iconLetter = '账单详情\nO万达影城\n-133.80\n支付成功\n支付时间 2026年12月12日 19:00:00';
  const ild = parser.parse(iconLetter, { now: NOW }).drafts[0];
  check('图标残留字母 O万达影城 → 万达影城 fun', ild.merchant === '万达影城' && ild.category === 'fun', ild);

  // 12) 云闪付详情页
  const up = '账单详情\n永辉超市\n-66.00\n交易成功\n商户名称 永辉超市\n交易时间 2026-12-18 18:20:05\n付款方式 银联卡(6666)\n交易单号 6202612180001234567890';
  const upd = parser.parse(up, { now: NOW }).drafts[0];
  check('云闪付详情 → 永辉超市 66 银联卡 6666', upd.amount === 66 && upd.merchant === '永辉超市' && upd.channel === 'unionpay' && upd.account === '银联卡 6666', upd);

  // 13) 无正负号的列表金额（部分银行/第三方账单）
  const unsigned = '京东商城 128.00\n12-20 14:08\n天猫超市 66.00\n12-19 10:00';
  const un = parser.parse(unsigned, { now: NOW });
  check('无符号金额列表 → 2 笔', un.mode === 'list' && un.drafts.length === 2 && un.drafts[0].amount === 128 && un.drafts[1].merchant === '天猫超市', un.drafts);

  /* ---------- 新版微信「全部账单」详情页（2026 新布局） ---------- */
  const wxNew = [
    '12:41 — 82',
    'X 全部账单',
    '北京物美邻鲜连锁超市有限公司',
    '-18.00',
    '当前状态 支付成功',
    '支付时间 2026年12月21日 12:40:50',
    '商品 扫码支付',
    '商户全称 北京物美邻鲜连锁超市有限公司',
    '收单机构 财付通支付科技有限公司',
    '支付方式 零钱',
    '支付说明 优先支付方式工商银行储蓄卡(4930)余',
    '额不足，已自动更换支付方式完成支付',
    '交易单号 4200003244202612216361050453',
    '商户单号 可在支持的商户扫码退款',
    '261221801959145647',
    '账单服务',
    '对订单有疑惑 发起群收款'
  ].join('\n');
  const wn = parser.parse(wxNew, { now: new Date(2026, 11, 21, 21, 0).getTime() });
  const wnd = wn.drafts[0];
  check('新版全部账单页：-18.00 → 物美 / shopping / 微信零钱', wn.mode === 'single' && wnd.amount === 18 && wnd.type === 'expense' && wnd.merchant === '物美' && wnd.category === 'shopping' && wnd.account === '微信零钱', { mode: wn.mode, amount: wnd.amount, merchant: wnd.merchant, cat: wnd.category, acc: wnd.account });
  check('新版全部账单页：时间与单号', fmtTime(wnd.time) === '2026-12-21 12:40' && new Date(wnd.time).getSeconds() === 50 && wnd.orderNo === '4200003244202612216361050453' && wnd.status === '支付成功', { time: fmtTime(wnd.time), sec: new Date(wnd.time).getSeconds(), orderNo: wnd.orderNo });
  check('收单机构不会抢占付款账户', wnd.account !== '财付通支付科技有限公司' && wnd.note === '', wnd);

  // 金额行 OCR 变体：负号认成「一」/ 符号顺序颠倒 / 逗号当小数点 / 字母 O 当 0 / 前导噪点
  for (const [rawAmt, label] of [['一18.00', '一18.00'], ['¥-18.00', '¥-18.00'], ['-¥18.00', '-¥18.00'], ['-18,00', '-18,00'], ['-18。00', '-18。00'], ['-18.OO', '-18.OO'], ['| -18.00', '|-18.00']]) {
    const d = parser.parse('账单详情\n物美\n' + rawAmt + '\n支付时间 2026年12月21日 12:00:00', { now: NOW }).drafts[0];
    check('金额 OCR 变体 ' + label + ' → 18 支出', d.amount === 18 && d.type === 'expense', { amount: d.amount, type: d.type });
  }
  // 千分位小数不能误当小数逗号
  const bigAmt = parser.parse('账单详情\n测试商户\n-1,234.56\n支付时间 2026年12月21日 12:00:00', { now: NOW }).drafts[0];
  check('千分位金额 -1,234.56 保持 1234.56', bigAmt.amount === 1234.56, bigAmt.amount);
  // 品牌：物美公司全称归一
  const wm = parser.parse('账单详情\n北京物美邻鲜连锁超市有限公司\n-18.00\n支付时间 2026年12月21日 12:00:00', { now: NOW }).drafts[0];
  check('物美公司全称 → 物美 shopping', wm.merchant === '物美' && wm.category === 'shopping', { merchant: wm.merchant, cat: wm.category });
}

console.log(`\n结果：${pass} 通过 / ${fail} 失败`);
process.exit(fail ? 1 : 0);
