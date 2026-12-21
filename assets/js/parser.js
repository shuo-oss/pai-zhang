/*!
 * 拍账 · 账单文本解析引擎（纯函数，可在浏览器与 Node 中运行）
 * 输入：OCR 文本或粘贴的账单文字；输出：结构化的账目草稿
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.PZ = root.PZ || {}; root.PZ.parser = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var BANK_SHORT = {
    '招商银行': '招行', '中国工商银行': '工行', '工商银行': '工行', '中国建设银行': '建行', '建设银行': '建行',
    '中国农业银行': '农行', '农业银行': '农行', '中国银行': '中行', '交通银行': '交行',
    '中国邮政储蓄银行': '邮储', '邮政储蓄银行': '邮储', '邮储银行': '邮储', '浦发银行': '浦发', '上海浦东发展银行': '浦发',
    '中信银行': '中信', '中国光大银行': '光大', '光大银行': '光大', '中国民生银行': '民生', '民生银行': '民生',
    '兴业银行': '兴业', '平安银行': '平安', '广发银行': '广发', '华夏银行': '华夏', '北京银行': '北京银行', '上海银行': '上海银行'
  };

  var BRANDS = [
    [/美团外卖/, '美团外卖'], [/美团打车/, '美团打车'], [/美团优选/, '美团优选'], [/美团/, '美团'],
    [/滴滴/, '滴滴出行'], [/高德/, '高德打车'], [/曹操出行/, '曹操出行'], [/T3出行/i, 'T3出行'], [/花小猪/, '花小猪打车'],
    [/饿了么/, '饿了么'], [/瑞幸/, '瑞幸咖啡'], [/星巴克|Starbucks/i, '星巴克'], [/库迪|Cotti/i, '库迪咖啡'], [/赛百味|Subway/i, '赛百味'], [/蜜雪冰城/, '蜜雪冰城'],
    [/喜茶/, '喜茶'], [/奈雪的茶|奈雪/, '奈雪的茶'], [/霸王茶姬/, '霸王茶姬'], [/茶百道/, '茶百道'], [/古茗/, '古茗'],
    [/肯德基|KFC/i, '肯德基'], [/麦当劳/, '麦当劳'], [/汉堡王/, '汉堡王'], [/必胜客/, '必胜客'], [/海底捞/, '海底捞'], [/沙县/, '沙县小吃'],
    [/盒马/, '盒马鲜生'], [/永辉/, '永辉超市'], [/物美|WUMART/i, '物美'], [/沃尔玛/, '沃尔玛'], [/山姆/, '山姆会员商店'], [/大润发/, '大润发'],
    [/屈臣氏/, '屈臣氏'], [/名创优品/, '名创优品'], [/优衣库/, '优衣库'],
    [/淘宝/, '淘宝'], [/天猫/, '天猫'], [/京东/, '京东'], [/拼多多/, '拼多多'], [/唯品会/, '唯品会'], [/得物/, '得物'], [/小红书/, '小红书'],
    [/铁路12306|12306/, '铁路12306'], [/哈啰/, '哈啰'], [/青桔/, '青桔单车'], [/中国石化/, '中国石化'], [/中国石油/, '中国石油'],
    [/顺丰/, '顺丰速运'], [/菜鸟/, '菜鸟驿站'],
    [/中国移动/, '中国移动'], [/中国联通/, '中国联通'], [/中国电信/, '中国电信'],
    [/腾讯视频/, '腾讯视频'], [/爱奇艺/, '爱奇艺'], [/优酷/, '优酷'], [/哔哩哔哩/, '哔哩哔哩'], [/网易云音乐/, '网易云音乐'], [/QQ音乐/i, 'QQ音乐'],
    [/携程/, '携程'], [/飞猪/, '飞猪'], [/去哪儿/, '去哪儿'], [/同程/, '同程旅行'],
    [/微信红包/, '微信红包']
  ];

  /* ---------------- 分类关键词（按优先级排列） ---------------- */
  var RULES = {
    expense: [
      ['food', ['美团外卖', '饿了么', '外卖', '餐', '饭', '面馆', '拉面', '牛肉面', '米粉', '米线', '麻辣烫', '冒菜', '火锅', '烧烤', '串串', '烤肉', '寿司', '日料', '快餐', '小吃', '早餐', '午餐', '晚餐', '夜宵', '食堂', '咖啡', '瑞幸', '星巴克', '库迪', '奶茶', '喜茶', '奈雪', '蜜雪', '茶百道', '古茗', '霸王茶姬', '甜品', '蛋糕', '面包', '烘焙', '好利来', '肯德基', '麦当劳', '汉堡', '必胜客', '披萨', '海底捞', '西贝', '真功夫', '老乡鸡', '沙县', '饮品', '酒吧', '酒馆', '茶楼', '饭店', '餐厅', '酒楼', '食府', '餐饮', '零食', '良品铺子', '三只松鼠', '周黑鸭', '绝味', '卤味', '生煎', '包子', '饺子', '馄饨', '粥', '轻食', '沙拉', '西餐', '意面', '烤鸭', '炸鸡', '茶饮', '果茶', '拿铁']],
      ['transit', ['滴滴', '打车', '出租', '网约车', '高德', '曹操', 'T3出行', '享道', '花小猪', '地铁', '公交', '巴士', '交通卡', '羊城通', '深圳通', '铁路12306', '12306', '火车', '高铁', '动车', '机票', '航空', '机场', '加油', '中国石化', '中国石油', '中海油', '停车', '泊车', 'ETC', '高速', '充电桩', '特来电', '星星充电', '共享单车', '哈啰', '青桔', '美团单车', '摩拜', '出行', '车费', '顺风车', '代驾', '违章', '车管', '公交卡', '一卡通', '轮渡', '船票']],
      ['shopping', ['淘宝', '天猫', '京东', '拼多多', '唯品会', '得物', '抖音商城', '小红书', '苏宁', '国美', '商城', '旗舰店', '超市', '便利店', '7-11', '全家', '罗森', '盒马', '永辉', '沃尔玛', '家乐福', '大润发', '山姆', '开市客', '华润万家', '物美', '屈臣氏', '名创优品', '优衣库', '服饰', '服装', '鞋', '商场', '百货', '购物中心', '广场', '小米之家', '苹果', 'Apple', '华为', '数码', '眼镜', '花店', '鲜花', '潮玩', '玩具', '手办', '美妆', '丝芙兰', '化妆品']],
      ['daily', ['日用', '纸巾', '洗衣', '牙膏', '洗发', '沐浴', '清洁', '理发', '美发', '剪发', '造型', '快递', '顺丰', '中通', '圆通', '申通', '韵达', '极兔', '菜鸟', '驿站', '打印', '复印', '照相', '证件照', '五金', '杂货', '十元店', '干洗', '修鞋', '配钥匙']],
      ['home', ['房租', '租金', '租房', '物业', '水费', '电费', '燃气', '煤气', '天然气', '宽带', '家居', '家具', '宜家', '装修', '家电', '维修', '家政', '保洁', '搬家', '开锁', '房产', '住房公积金']],
      ['fun', ['电影', '影城', '影院', '猫眼', '淘票票', '游戏', 'Steam', 'Switch', '腾讯视频', '爱奇艺', '优酷', '芒果TV', '哔哩哔哩', 'B站', '网易云音乐', 'QQ音乐', '酷狗', '会员', '订阅', 'KTV', '量贩', '剧本杀', '密室', '桌游', '网吧', '网咖', '演唱会', '大麦', '演出', '门票', '景区', '乐园', '迪士尼', '环球影城', '游乐', '台球', '保龄球', '抓娃娃', '电玩', '游戏厅']],
      ['health', ['医院', '药店', '药房', '诊所', '门诊', '挂号', '体检', '医疗', '医保', '牙科', '口腔', '眼科', '配镜', '药']],
      ['study', ['书店', '图书', '买书', '课程', '培训', '学费', '考试', '报名费', '教育', '得到', '知乎', '微信读书', '文具', '晨光', '辅导', '网课', '驾校', '学车', '书本', '教材']],
      ['gift', ['红包', '礼物', '礼品', '礼金', '份子', '随礼', '请客', '孝敬', '压岁钱', '转账']],
      ['telecom', ['话费', '流量', '中国移动', '移动通信', '中国联通', '联通', '中国电信', '电信', '话费充值', '手机充值', '充话费']],
      ['pet', ['宠物', '猫粮', '狗粮', '猫砂', '兽医', '铲屎', '猫咪', '狗狗', '萌宠']],
      ['sport', ['健身', '游泳', '瑜伽', '普拉提', '羽毛球', '篮球', '足球', '网球', '乒乓球', '球馆', '运动', 'Keep', '悦跑', '马拉松', '攀岩', '滑雪', '拳击', '私教', '健身房', '球类']],
      ['travel', ['酒店', '宾馆', '民宿', '旅馆', '携程', '飞猪', '去哪儿', '同程', '马蜂窝', '旅游', '旅行', '度假', '客栈', '青旅', '希尔顿', '万豪', '亚朵', '全季', '汉庭', '如家']]
    ],
    income: [
      ['refund', ['退款', '退回', '返还', '返现', '报销', '赔付', '理赔', '补偿', '退票', '退差价']],
      ['salary', ['工资', '薪资', '薪酬', '代发', '月薪', '薪水', '发薪', '劳务']],
      ['bonus', ['奖金', '绩效', '年终奖', '提成', '激励', '分红奖']],
      ['invest', ['收益', '利息', '分红', '理财', '基金', '股票', '债券', '定期', '黄金', '余额宝', '零钱通']],
      ['redpacket', ['红包', '压岁钱', '礼金']]
    ]
  };

  /* ---------------- 基础工具 ---------------- */
  function toHalf(s) {
    return String(s == null ? '' : s)
      .replace(/[\uFF01-\uFF5E]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xFEE0); })
      .replace(/[\u3000\u00A0]/g, ' ')
      .replace(/[\u2212\u2013\u2014\uFE63]/g, '-');
  }

  function fixNumPunct(s) {
    // 千分位逗号被识别成点：8.500.00 → 8,500.00；1,234.56 保持；欧洲小数 8.500,00 → 8,500.00
    return String(s)
      .replace(/(\d{1,3})\.(\d{3})\.(\d{2})(?!\d)/g, '$1,$2.$3')
      .replace(/(\d{1,3})\.(\d{3}),(\d{2})(?!\d)/g, '$1,$2.$3');
  }

  /** 纯金额行的 OCR 变体纠正：负号认成「一/ー」、字母 O 认成 0、句号当小数点、逗号当小数点、行首噪点 */
  function fixMoneySign(s) {
    // 1) 负号被认成汉字「一」/「ー」：「一18.00」「¥一18.00」
    if (/^[一ー]\s*[¥￥]?\s*\d[\d,]*\.\d{2}\s*元?$/.test(s)) return s.replace(/^[一ー]/, '-');
    if (/^[¥￥]\s*[一ー]\s*\d[\d,]*\.\d{2}\s*元?$/.test(s)) return s.replace(/([¥￥])\s*[一ー]/, '$1-');
    // 2) 行首混入的标点噪点：「|-18.00」「。-18.00」
    if (/^[|丨。.·~*_=]{1,2}[¥￥]?[+-]?[¥￥]?\d[\d,.]*\d元?$/.test(s)) s = s.replace(/^[|丨。.·~*_=]+/, '');
    // 3) 整行都是金额样式时：O/o → 0、l/I → 1、中文句号 → 小数点
    if (/^[¥￥]?[+-]?[¥￥]?[\dOolI,.\u3002]+元?$/.test(s) && /[\dOolI]/.test(s)) {
      s = s.replace(/[Oo]/g, '0').replace(/[lI]/g, '1').replace(/\u3002/g, '.');
    }
    // 4) 小数点被认成逗号：「-18,00」→「-18.00」（仅两位小数收尾、不含千分位结构的整行金额）
    if (/^[¥￥]?[+-]?[¥￥]?\d+(?:,\d{3})*,\d{2}元?$/.test(s)) {
      s = s.replace(/,([0-9]{2})(?=元?$)/, '.$1');
    }
    return s;
  }

  function prep(raw) {
    var half = toHalf(raw);
    // OCR 把时间冒号识别成点：「12月19日 09.30」→「12月19日 09:30」（只在日期后且时分数值合法时纠正）
    half = half.replace(/([日天])\s*(\d{1,2})[.．](\d{2})(?!\d)/g, function (m, a, hh, mm) {
      return (+hh <= 23 && +mm <= 59) ? a + ' ' + hh + ':' + mm : m;
    });
    // OCR 把「月 / 日」都认成 H：「12H14H 07:15」→「12月14日 07:15」（月日与时间数值合法时）
    half = half.replace(/(\d{1,2})\s*[HhＨ]\s*(\d{1,2})\s*[HhＨ]\s*(\d{1,2})[:：.]?(\d{2})(?!\d)/g, function (m, mo, dd, hh, mm) {
      return (+mo >= 1 && +mo <= 12 && +dd >= 1 && +dd <= 31 && +hh <= 23 && +mm <= 59) ? mo + '月' + dd + '日 ' + hh + ':' + mm : m;
    });
    var lines = half.split(/\r?\n/).map(function (s) { return fixMoneySign(fixNumPunct(s.replace(/\s+/g, ' ').trim())); }).filter(Boolean);
    var compact = lines.map(function (l) { return l.replace(/\s+/g, ''); });
    return { lines: lines, compact: compact, joined: compact.join('') };
  }

  function num(s) {
    var t = String(s).replace(/,/g, '').replace(/[^\d.]/g, '');
    if ((t.match(/\./g) || []).length > 1) {
      var parts = t.split('.');
      var dec = parts.pop();
      t = parts.join('') + (dec.length <= 2 ? '.' + dec : '');
    }
    var n = parseFloat(t);
    return isFinite(n) ? n : NaN;
  }
  function round2(n) { return Math.round(n * 100) / 100; }

  function lev(a, b) {
    if (a === b) return 0;
    var m = a.length, n = b.length;
    if (!m || !n) return Math.max(m, n);
    if (Math.abs(m - n) > 2) return 9;
    var prev = [], cur = [], i, j;
    for (j = 0; j <= n; j++) prev[j] = j;
    for (i = 1; i <= m; i++) {
      cur = [i];
      for (j = 1; j <= n; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
      }
      prev = cur;
    }
    return prev[n];
  }

  /* ---------------- 标签识别（容忍 1 个字的 OCR 误差） ---------------- */
  var META_LABELS = [
    ['time', ['支付时间', '付款时间', '交易时间', '创建时间', '扣款时间', '入账时间', '到账时间', '交易日期', '支付日期', '下单时间', '消费时间', '转账时间', '退款时间', '收款时间', '付款日期', '发生时间', '记账时间', '交易发生时间']],
    ['account', ['支付方式', '付款方式', '扣款方式', '转账方式', '支付账户', '付款账户', '收款方式', '到账账户', '收款账户', '入账账户', '支付渠道', '付款渠道', '扣款渠道', '扣款账户', '还款账户', '退款方式']],
    ['note', ['商品说明', '商品名称', '商品详情', '商品描述', '转账说明', '交易说明', '付款备注', '转账备注', '附言', '用途', '备注', '商品']],
    ['merchant', ['商户全称', '商户名称', '收款方全称', '收款方名称', '商家名称', '店铺名称', '卖家名称', '收款方户名', '交易对方', '转账对方', '对方户名', '对方名称', '收款商户', '收款单位', '收款人', '对方账户', '收款方', '商户']],
    ['orderNo', ['交易单号', '交易订单号', '订单编号', '订单号', '商户单号', '交易流水号', '业务流水号', '业务单号', '流水号', '凭证号', '交易号', '账单号']],
    ['status', ['当前状态', '交易状态', '支付状态', '订单状态', '交易结果', '支付结果', '状态']],
    ['kind', ['交易类型', '业务类型', '交易方式', '收支类型', '交易渠道', '消费类型', '支付类型', '借贷标志', '资金方向']]
  ];
  var ALL_LABELS = [];
  META_LABELS.forEach(function (pair) {
    pair[1].forEach(function (w) { ALL_LABELS.push({ key: pair[0], w: w }); });
  });
  ALL_LABELS.sort(function (a, b) { return b.w.length - a.w.length; });

  function cleanVal(s) {
    return String(s || '').replace(/^[:：。.,，、·\-—\s]+/, '').replace(/[。.,，、;；]+$/, '');
  }

  function matchMeta(line) {
    if (!line) return null;
    var i, L, head;
    // 1) 精确标签优先（如「收款方 张三」不能被更长的「收款方式」模糊匹配截走）
    for (i = 0; i < ALL_LABELS.length; i++) {
      L = ALL_LABELS[i].w.length;
      if (line.length < L) continue;
      if (line.slice(0, L) === ALL_LABELS[i].w) {
        return { key: ALL_LABELS[i].key, label: ALL_LABELS[i].w, value: cleanVal(line.slice(L)) };
      }
    }
    // 2) 1 字 OCR 误差容错：剩余内容必须存在，且标签不能是「名称/全称/账户」结尾时误吃名称首字
    for (i = 0; i < ALL_LABELS.length; i++) {
      L = ALL_LABELS[i].w.length;
      if (line.length <= L || L < 3) continue;
      head = line.slice(0, L);
      if (lev(head, ALL_LABELS[i].w) <= 1) {
        return { key: ALL_LABELS[i].key, label: ALL_LABELS[i].w, value: cleanVal(line.slice(L)), fuzzy: true };
      }
    }
    return null;
  }

  /* ---------------- 账户 / 渠道归一化 ---------------- */
  var KNOWN_ACCOUNTS = ['微信零钱', '零钱通', '零钱', '花呗分期', '花呗', '余额宝', '支付宝余额', '余额', '云闪付', '储蓄卡', '信用卡'];
  function normalizeAccount(v, channel) {
    if (!v) return '';
    var s = cleanVal(v);
    s = s.replace(/[（(](\d{4})[)）]/, ' $1').replace(/\s+/g, ' ').trim();
    if (s.length > 16) s = s.slice(0, 16);
    var best = '', bestD = 9;
    for (var i = 0; i < KNOWN_ACCOUNTS.length; i++) {
      var a = KNOWN_ACCOUNTS[i];
      if (s === a) { best = a; bestD = 0; break; }
      var d = lev(s, a);
      if (d < bestD) { bestD = d; best = a; }
    }
    if (bestD === 0) {
      if (best === '零钱') return channel === 'wechat' ? '微信零钱' : '零钱';
      if (best === '余额') return channel === 'alipay' ? '支付宝余额' : '余额';
      return best;
    }
    if (bestD === 1 && s.length >= 2 && s.length <= 4 && /^[\u4e00-\u9fa5]+$/.test(s)) {
      if (best === '零钱') return channel === 'wechat' ? '微信零钱' : '零钱';
      if (best === '余额') return channel === 'alipay' ? '支付宝余额' : '余额';
      return best;
    }
    return s;
  }

  /* ---------------- 时间解析 ---------------- */
  function buildTs(y, m, d, hh, mm, ss, hasYear, now) {
    if (m < 1 || m > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return null;
    var yr = hasYear ? y : new Date(now).getFullYear();
    var dt = new Date(yr, m - 1, d, hh, mm, ss || 0, 0);
    if (dt.getMonth() !== m - 1 || dt.getDate() !== d) return null;
    if (!hasYear && dt.getTime() > now + 36 * 3600 * 1000) dt.setFullYear(yr - 1);
    return dt.getTime();
  }

  /** 在一段文字中寻找时间；返回 { ts, guessed } 或 null */
  function findTime(text, now) {
    if (!text) return null;
    var s = String(text).replace(/\s+/g, '');
    var m, i, rx, ts;
    // 1) 完整年月日
    rx = /(20\d{2})[年\-\/.](\d{1,2})[月\-\/.](\d{1,2})日?(?:(\d{1,2})[:时](\d{2})(?:[:分](\d{2}))?)?/g;
    while ((m = rx.exec(s))) {
      ts = buildTs(+m[1], +m[2], +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0), true, now);
      if (ts != null) return { ts: ts, guessed: m[4] == null };
    }
    // 2) 月日（无年份）
    rx = /(?:^|[^\d年])(\d{1,2})[月\-\/.](\d{1,2})日?(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/g;
    while ((m = rx.exec(s))) {
      // 排除 “12.50元” 这类小数：月日之间若是点号，要求日期合法
      ts = buildTs(0, +m[1], +m[2], +(m[3] || 0), +(m[4] || 0), +(m[5] || 0), false, now);
      if (ts != null) return { ts: ts, guessed: m[3] == null };
    }
    // 3) 今天 / 昨天 / 前天
    m = s.match(/(今天|昨天|前天)(?:(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
      var off = m[1] === '今天' ? 0 : (m[1] === '昨天' ? 1 : 2);
      var base = new Date(now);
      var dt = new Date(base.getFullYear(), base.getMonth(), base.getDate() - off, +(m[2] || 0), +(m[3] || 0), +(m[4] || 0), 0);
      return { ts: dt.getTime(), guessed: m[2] == null };
    }
    // 4) 只有时分 → 今天（若晚于当前时间则算昨天）
    m = s.match(/(?:^|[^\d])(\d{1,2}):(\d{2})(?::(\d{2}))?/);
    if (m) {
      var hh = +m[1], mi = +m[2], se = +(m[3] || 0);
      if (hh <= 23 && mi <= 59) {
        var b = new Date(now);
        var t = new Date(b.getFullYear(), b.getMonth(), b.getDate(), hh, mi, se, 0);
        if (t.getTime() > now + 60 * 60 * 1000) t = new Date(t.getTime() - 24 * 3600 * 1000);
        return { ts: t.getTime(), guessed: true };
      }
    }
    return null;
  }

  /* ---------------- 渠道 ---------------- */
  function detectChannel(joined) {
    if (/云闪付/.test(joined)) return 'unionpay';
    if (/银联商务|中国银联|银联二维码|银联卡/.test(joined) && !/【[^】]{2,12}银行】|尾号\d{4}/.test(joined)) return 'unionpay';
    if (/支付宝|花呗|余额宝|蚂蚁/.test(joined)) return 'alipay';
    if (/微信|财付通|零钱|转账单号/.test(joined)) return 'wechat';
    if (/银行/.test(joined) && /尾号\d{4}|储蓄卡|信用卡|借记卡|账户\d{4}|卡号\d{4}/.test(joined)) return 'bank';
    return 'other';
  }
  function channelLabel(channel, bankName) {
    if (channel === 'wechat') return '微信支付';
    if (channel === 'alipay') return '支付宝';
    if (channel === 'bank') return bankName || '银行卡';
    if (channel === 'unionpay') return '云闪付';
    return '其他';
  }
  function detectBank(joined) {
    var m = joined.match(/(?:【|\[)([\u4e00-\u9fa5]{2,8}银行)(?:】|\])/);
    if (m) return m[1];
    for (var k in BANK_SHORT) if (k.length >= 4 && joined.indexOf(k) >= 0) return k;
    m = joined.match(/([\u4e00-\u9fa5]{2,4}银行)/);
    return m ? m[1] : '';
  }
  /** 银行短信（一句话流水） vs 银行 App 交易详情页（分字段的账单页面） */
  function isBankSms(joined) {
    if (/【[^】]{2,12}银行】|\[[^\]]{2,12}银行\]/.test(joined)) return true;
    if (/尾号\d{4}/.test(joined)) return true;
    if (/(?:余额|可用余额|可用额度)[\d,]+(?:\.\d{2})?元?/.test(joined)) return true;
    if (/(?:储蓄卡|借记卡|信用卡|账户|卡号)\D{0,8}(?:支出|收入|消费|存入|转入|转出|扣款|取现|代发)[\d,]+/.test(joined)) return true;
    return false;
  }

  /* ---------------- 分类 ---------------- */
  function merchantKey(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }

  function classify(input) {
    var type = input.type === 'income' ? 'income' : 'expense';
    var merchant = input.merchant || '', note = input.note || '', text = input.text || '';
    var learned = input.learned || {};
    var key = merchantKey(merchant);
    if (key && learned[key]) {
      var lc = learned[key];
      // 校验学到的分类是否属于当前收支类型（由调用方保证）
      if (input.validIds ? input.validIds.indexOf(lc) >= 0 : true) return lc;
    }
    if (input.isTransfer && type === 'expense') {
      // 转账给个人：优先看备注里的用途
      var hayT = merchant + ' ' + note;
      if (/(房租|租金)/.test(hayT)) return 'home';
      if (/(电费|水费|燃气)/.test(hayT)) return 'home';
    }
    var rules = RULES[type];
    var hay = (merchant + ' ' + note).trim();
    var i, j;
    for (i = 0; i < rules.length; i++) {
      for (j = 0; j < rules[i][1].length; j++) {
        if (hay.indexOf(rules[i][1][j]) >= 0) return rules[i][0];
      }
    }
    var hay2 = hay + ' ' + text;
    for (i = 0; i < rules.length; i++) {
      for (j = 0; j < rules[i][1].length; j++) {
        if (hay2.indexOf(rules[i][1][j]) >= 0) return rules[i][0];
      }
    }
    return type === 'income' ? 'other_in' : 'other';
  }

  /* ---------------- 文本清洗 ---------------- */
  var CANONICAL_NAMES = [];
  BRANDS.forEach(function (b) { if (CANONICAL_NAMES.indexOf(b[1]) < 0) CANONICAL_NAMES.push(b[1]); });
  function canonicalBrand(name) {
    var i, c;
    for (i = 0; i < BRANDS.length; i++) {
      if (BRANDS[i][0].test(name)) {
        c = BRANDS[i][1];
        if (name.indexOf(c) === 0) {
          // 品牌名开头：只保留短后缀（海底捞火锅 / 美团外卖），长公司名收回到品牌（星巴克企业管理有限公司 → 星巴克）
          return name.length - c.length <= 2 ? name : c;
        }
        return c;
      }
    }
    // 1 字 OCR 误差纠错：如「瑞乎咖啡」→「瑞幸咖啡」、「清滴出行」→「滴滴出行」、「海底搞火锅」→「海底捞火锅」
    if (/^[\u4e00-\u9fa5]{3,9}$/.test(name)) {
      var best = '', bestLen = 0;
      for (i = 0; i < CANONICAL_NAMES.length; i++) {
        c = CANONICAL_NAMES[i];
        if (c.length < 3 || !/^[\u4e00-\u9fa5]+$/.test(c)) continue;
        var hit = false, cand = '';
        if (name.length >= c.length && lev(name.slice(0, c.length), c) <= 1) {
          cand = c + name.slice(c.length); hit = true;           // 品牌在开头，后面可跟业务后缀
        } else if (Math.abs(name.length - c.length) <= 1 && lev(name, c) <= 1) {
          cand = c; hit = true;
        }
        if (hit && c.length > bestLen) { bestLen = c.length; best = cand; }
      }
      if (best) return best;
    }
    return name;
  }
  function cleanMerchant(s) {
    s = String(s || '').replace(/^[^\u4e00-\u9fa5A-Za-z]+/, '');
    s = s.replace(/^[A-Za-z](?=[\u4e00-\u9fa5]{2})/, '');   // 列表图标残留的单个字母：「O万达影城」→「万达影城」
    s = s.replace(/^(转账[\-—]?转给|转账给|转账[\-—]?|转给|付款给|付款[\-—]?|扫二维码付款[\-—]?|二维码付款[\-—]?|商户消费[\-—]?|消费[\-—]?|支付[\-—]?|收款来自|收款人[:：]?|收款方[:：]?)/, '');
    s = s.replace(/(?:[-—·_\s]*[（(]?(?:退款|退回|退货)[)）]?)$/, '');   // 「美团外卖-退款」→「美团外卖」
    s = s.replace(/[。.,，、:：;；!！]+$/g, '').replace(/\s+/g, '');
    if (s.length > 24) s = s.slice(0, 24);
    return s;
  }
  function tidyMerchant(s) {
    s = cleanMerchant(s);
    if (!s) return '';
    var b = canonicalBrand(s);
    return b;
  }
  function isTransferName(raw) { return /转账|转给|收款来自/.test(raw || ''); }

  /* ---------------- 金额候选 ---------------- */
  var EXCLUDE_CTX = /(余额|优惠|立减|已省|已优惠|抵扣|红包|积分|额度|原价|满减|折扣|手续费|可退|预计|最高|最低|节省|返现券|代金券|券)/;
  var AMOUNT_LABELS = ['实付金额', '支付金额', '付款金额', '交易金额', '订单金额', '应付金额', '合计金额', '实付款', '实付', '合计', '总计', '金额', '退款金额', '到账金额', '收款金额', '入账金额'];

  function collectAmounts(compact, channel) {
    var out = [];
    for (var i = 0; i < compact.length; i++) {
      var line = compact[i];
      var m;
      // 1) 独立成行的金额（大字），可带正负号 / ¥ / 元
      m = line.match(/^[¥￥]?([+-])?[¥￥]?(\d[\d,]*\.\d{2})元?$/);
      if (m) {
        var v1 = num(m[2]);
        if (v1 > 0) out.push({ amount: v1, sign: m[1] || '', score: 66 + (m[1] ? 8 : 0), idx: i, src: 'big' });
      }
      // 1b) 独立成行的「人民币 38.50 元」/「38.5 元」
      if (!m) {
        m = line.match(/^([+-])?(?:人民币|RMB|CNY)?[¥￥]?(\d[\d,]*\.\d{1,2})元$/);
        if (m) {
          var vb = num(m[2]);
          if (vb > 0) out.push({ amount: vb, sign: m[1] || '', score: 62, idx: i, src: 'yuan' });
        }
      }
      // 2) 行尾带符号金额： “美团外卖-32.50”
      m = line.match(/^(.+?)([+-])[¥￥]?(\d[\d,]*\.\d{2})$/);
      if (m && !/^\d/.test(m[1]) && m[1].length <= 26 && !/(余额|优惠|立减|已省|折扣|积分|额度)/.test(m[1])) {
        var v2 = num(m[3]);
        if (v2 > 0) out.push({ amount: v2, sign: m[2], score: 48 + (line.length < 16 ? 4 : 0), idx: i, src: 'tail' });
      }
      // 3) ¥ / ￥ / Y 开头的金额
      if (!/余额/.test(line)) {
        var rx = /[¥￥Y](\d[\d,]*(?:\.\d{1,2})?)(?![\d.])/g;
        while ((m = rx.exec(line))) {
          var st = Math.max(0, m.index - 4);
          var ctx = line.slice(st, m.index + m[0].length + 2);
          if (EXCLUDE_CTX.test(ctx)) continue;
          var v3 = num(m[1]);
          if (v3 > 0) out.push({ amount: v3, sign: '', score: 32 + (m.index === 0 ? 6 : 0), idx: i, src: 'yen' });
        }
      }
      // 4) 带标签的金额
      if (!/余额/.test(line) && !/优惠/.test(line.slice(0, 6))) {
        var hitLabel = false;
        for (var k = 0; k < AMOUNT_LABELS.length && !hitLabel; k++) {
          var w = AMOUNT_LABELS[k], L = w.length;
          if (line.length > L) {
            var head = line.slice(0, L);
            if (head === w || (L >= 3 && lev(head, w) <= 1)) {
              var rest = line.slice(L).replace(/^[:：。.,，、]+/, '');
              var mm = rest.match(/^([+-])?(?:人民币|RMB|CNY|[¥￥])?(\d[\d,]*(?:\.\d{1,2})?)(?:元)?/);
              if (mm) {
                var v4 = num(mm[2]);
                if (v4 > 0) out.push({ amount: v4, sign: mm[1] || '', score: 76 + (mm[1] ? 4 : 0), idx: i, src: 'label' });
              }
              hitLabel = true;
            }
          }
        }
        // 句中清晰标签：“合计¥32.50”“实付¥32.50”
        var rx2 = /(?:实付金额|支付金额|付款金额|交易金额|订单金额|应付金额|扣款金额|消费金额|实付款|实付|合计|总计)[:：]?([+-])?(?:人民币|[¥￥])?(\d[\d,]*\.\d{1,2})(?![\d.])/g;
        while ((m = rx2.exec(line))) {
          var v5 = num(m[2]);
          if (v5 > 0) out.push({ amount: v5, sign: m[1] || '', score: 74, idx: i, src: 'inline' });
        }
      }
      // 5) 银行短信句式
      if (channel === 'bank' || /人民币/.test(line)) {
        var rxOut = /(?:支出|消费|支付|扣款|扣除|划扣|代扣|转出|取款|取现|还款|扣费|付款|交易)(?:人民币|RMB|CNY|¥|￥)?(\d[\d,]*(?:\.\d{1,2})?)(?:元)?/g;
        while ((m = rxOut.exec(line))) {
          var before = line.slice(Math.max(0, m.index - 2), m.index);
          if (/余额/.test(before)) continue;
          var v6 = num(m[1]);
          if (v6 > 0) out.push({ amount: v6, sign: '-', score: 58, idx: i, src: 'sms-out', hint: 'expense' });
        }
        var rxIn = /(?:存入|转入|收入|入账|代发|工资|到账|退款|退回|汇入|收益|利息)(?:人民币|RMB|CNY|¥|￥)?(\d[\d,]*(?:\.\d{1,2})?)(?:元)?/g;
        while ((m = rxIn.exec(line))) {
          var v7 = num(m[1]);
          if (v7 > 0) out.push({ amount: v7, sign: '+', score: 58, idx: i, src: 'sms-in', hint: 'income' });
        }
      }
    }
    // 兜底：上面的规则全落空时，宽松地找第一个“像金额”的两位小数
    if (!out.length) {
      for (var fi = 0; fi < compact.length; fi++) {
        var fl = compact[fi];
        if (/(余额|优惠|立减|已省|折扣|积分|额度|原价|满减|单号|流水|订单编号|时间|日期|年|月|\.\d{6})/.test(fl)) continue;
        var fm = fl.match(/([+-])?[¥￥]?(\d[\d,]*\.\d{2})元?$/);
        if (fm) {
          var fv = num(fm[2]);
          if (fv > 0) out.push({ amount: fv, sign: fm[1] || '', score: 20, idx: fi, src: 'loose' });
        }
      }
    }
    // 去重（同金额同位置）
    var seen = {}, res = [];
    for (var q = 0; q < out.length; q++) {
      var key = out[q].idx + '|' + out[q].amount + '|' + out[q].src;
      if (!seen[key]) { seen[key] = 1; res.push(out[q]); }
    }
    return res;
  }

  function inferType(cands, compact, joined) {
    var c = null, i;
    for (i = 0; i < cands.length; i++) if (cands[i].hint) { c = cands[i]; break; }
    var scope = c ? (compact[c.idx] || '') : joined;
    var incomeRe = /(退款|已退|收款到账|收款成功|已收款|到账|入账|转入|存入|收入|工资|代发|收益|利息|分红|报销|返现|收到)/;
    var expenseRe = /(支付成功|付款成功|交易成功|已支付|支出|消费|扣款|付款给|扫二维码付款|商户消费|付款)/;
    if (incomeRe.test(scope) && !expenseRe.test(scope)) return 'income';
    if (incomeRe.test(joined) && !/(支付成功|付款成功|交易成功|已支付|支出|消费|扣款|扫码付款|付款给)/.test(joined)) return 'income';
    return 'expense';
  }

  function guessTitle(compact) {
    var skip = /^(账单详情|转账详情|退款详情|收款详情|付款详情|订单详情|交易详情|支付详情|充值详情|提现详情|账单|明细|全部账单|交易记录|账单服务|当前状态|支付成功|交易成功|付款成功|转账成功|退款成功|支付失败|交易失败|已支付|已完成|交易完成|支付完成|待支付|微信支付|支付宝|云闪付|财付通|银联|招商银行|工商银行|建设银行|农业银行|中国银行|交通银行|邮储银行|邮政储蓄银行|银行)/;
    var asciiSkip = /^(wechat|weixin|wechat ?pay|alipay|unionpay|tenpay|payment|payment successful|pay|paid|success|successful|completed|complete|done|details?|bill|bill details|transaction|transaction details|record|records|app|sms|ok|vip|rmb|cny|5g|4g)$/i;
    var ascii = '';
    for (var i = 0; i < compact.length; i++) {
      var l = compact[i].replace(/^[^\u4e00-\u9fa5A-Za-z]+/, '');
      if (/^[A-Za-z](?=[\u4e00-\u9fa5])/.test(l) && skip.test(l.slice(1))) continue;
      if (l.length < 2 || l.length > 26) continue;
      if (/^[\x00-\x7F]*$/.test(l)) {
        // 纯 ASCII 行：仅把像英文商户名的行留作备选（Starbucks / Apple / KFC）
        if (!ascii && /^[A-Za-z][A-Za-z&.'’\- ]{1,23}$/.test(l) && !asciiSkip.test(l) && /[A-Za-z]{2}/.test(l)) ascii = l;
        continue;
      }
      if (!/[\u4e00-\u9fa5]/.test(l)) continue;
      if (skip.test(l)) continue;
      if (matchMeta(l)) continue;
      if (/^[-+]?[¥￥]?[\d,]+\.\d{2}元?$/.test(l)) continue;
      if (/^\d{1,2}:\d{2}/.test(l)) continue;
      if (/(元|余额|优惠|立减|折扣|积分|额度|还款金)/.test(l) && /\d/.test(l)) continue;
      if (/^[（(【\[]/.test(l)) continue;
      if (/(支付时间|付款方式|交易单号|订单号|收款方|商户全称|当前状态|交易类型)/.test(l)) continue;
      return l;
    }
    return ascii;
  }

  /* ---------------- 单笔解析 ---------------- */
  function parseSingle(p, opts) {
    var now = opts.now || Date.now();
    var joined = p.joined, compact = p.compact;
    var channel = detectChannel(joined);
    var bankName = channel === 'bank' ? detectBank(joined) : '';

    var meta = { time: '', account: '', note: '', merchant: '', orderNo: '', status: '' };
    for (var i = 0; i < compact.length; i++) {
      var mm = matchMeta(compact[i]);
      if (!mm) continue;
      if (mm.key === 'status') { if (!meta.status) meta.status = mm.value; continue; }
      if (!meta[mm.key] && mm.value) meta[mm.key] = mm.value;
    }

    // —— 金额
    var cands = collectAmounts(compact, channel);
    cands.sort(function (a, b) { return b.score - a.score || a.idx - b.idx; });
    var best = cands[0] || null;
    var amount = best ? round2(best.amount) : null;
    var type = 'expense';
    if (best) {
      if (best.sign === '-') type = 'expense';
      else if (best.sign === '+') type = 'income';
      else type = inferType(cands, compact, joined);
    }

    // —— 时间
    var timeInfo = null;
    if (meta.time) timeInfo = findTime(meta.time, now);
    if (!timeInfo) timeInfo = findTime(joined, now);
    var time = timeInfo ? timeInfo.ts : now;
    var timeGuessed = timeInfo ? !!timeInfo.guessed : true;

    // —— 商户 / 账户 / 备注
    var merchantRaw = '';
    var note = meta.note || '';
    var account = '';
    var status = meta.status || '';

    var bankSms = channel === 'bank' && isBankSms(joined);
    if (bankSms) {
      var mAcc = joined.match(/尾号(\d{4})的?(储蓄卡|借记卡|信用卡|账户|卡)/) || joined.match(/(储蓄卡|借记卡|信用卡|账户)[^。]{0,8}?尾号(\d{4})/) || joined.match(/(?:账户|卡号)[^\d]{0,2}(\d{4})/);
      if (mAcc) {
        var tail = /\d{4}/.test(mAcc[1]) ? mAcc[1] : mAcc[2];
        var ctype = /信用卡/.test(mAcc[0]) ? '信用卡' : (/储蓄卡|借记卡/.test(mAcc[0]) ? '储蓄卡' : '账户');
        var short = BANK_SHORT[bankName] || bankName || '银行';
        account = (short + ctype + ' ' + tail).trim();
      }
      var mVerb = joined.match(/(网上支付|快捷支付|银联支付|第三方支付|POS消费|POS支出|自动扣款|代扣|微信支付|财付通|支付宝|云闪付|扫码支付|线上支付|无卡支付|转账|取现|取款)/);
      merchantRaw = mVerb ? mVerb[1] : (type === 'income' ? '银行入账' : '银行扣款');
      if (!/^[\u4e00-\u9fa5]{2,4}银行/.test(merchantRaw)) merchantRaw = canonicalBrand(merchantRaw);
      if (!account) account = short || channelLabel(channel, bankName);
      var mBody = joined.match(/^(?:【[^】]*】)?([^【]{6,80})/);
      note = ''; // 短信原文已在 rawText 中保留
    } else {
      // 标题（大字商户名）优先于“商户全称 / 收款方全称”这类主体名称
      var title = guessTitle(compact);
      var titleGeneric = /^(扫二维码付款|二维码付款|付款|支付|商户消费|消费|转账|收款|收款码|订单|商品订单|付款给|账单|交易)/.test(title);
      if (title && !titleGeneric) merchantRaw = title;
      else if (meta.merchant) merchantRaw = meta.merchant;
      else merchantRaw = title;
      if (meta.account) account = normalizeAccount(meta.account, channel);
      if (!account) account = channelLabel(channel, bankName);
      // 微信“转账-转给张三”的标题信息
    }

    var transfer = isTransferName(merchantRaw) || /^(转账)/.test(meta.merchant || '');
    var merchant = tidyMerchant(merchantRaw);
    if (!merchant && channel === 'bank') merchant = type === 'income' ? '银行入账' : '银行扣款';
    if (note && merchant && note === merchant) note = '';
    if (/^(微信支付|支付宝|扫码支付|二维码支付|微信扫码支付|支付宝扫码支付)$/.test(note)) note = '';
    if (meta.status && /^(支付成功|交易成功|付款成功)$/.test(status)) status = status;

    var orderNo = meta.orderNo ? meta.orderNo.replace(/[^0-9A-Za-z]/g, '') : '';
    if (orderNo.length < 8) orderNo = '';

    var warnings = [];
    if (amount == null) warnings.push('no-amount');
    if (!merchant) warnings.push('no-merchant');
    if (timeGuessed) warnings.push('time-guessed');

    var validIds = type === 'income'
      ? ['refund', 'salary', 'bonus', 'invest', 'redpacket', 'other_in']
      : ['food', 'transit', 'shopping', 'daily', 'home', 'fun', 'health', 'study', 'gift', 'telecom', 'pet', 'sport', 'travel', 'other'];
    var category = classify({ type: type, merchant: merchant, note: note, text: joined, learned: opts.learned, isTransfer: transfer, validIds: validIds });

    var conf = 1;
    if (amount == null) conf -= 0.3;
    if (!merchant) conf -= 0.15;
    if (timeGuessed) conf -= 0.08;
    if (!meta.time && !timeInfo) conf -= 0.1;
    conf = Math.max(0.2, Math.min(1, conf));
    if (conf < 0.75 && warnings.indexOf('low-confidence') < 0) warnings.push('low-confidence');

    return {
      type: type, amount: amount, merchant: merchant, note: note, time: time, account: account,
      category: category, channel: channel, channelName: channelLabel(channel, bankName), orderNo: orderNo,
      status: status, warnings: warnings, confidence: Math.round(conf * 100) / 100, rawText: opts.rawText || ''
    };
  }

  /* ---------------- 账单列表（一图多笔） ---------------- */
  function looksLikeListTime(l) {
    return /^(?:(?:今天|昨天|前天)|(?:\d{1,2}月\d{1,2}日)|(?:20\d{2}[年\-\/]\d{1,2}[月\-\/]\d{1,2}日?))?\d{1,2}:\d{2}(?::\d{2})?$/.test(l) ||
      /^\d{1,2}[\-\/]\d{1,2}\d{1,2}:\d{2}$/.test(l) || /^\d{1,2}月\d{1,2}日$/.test(l) || /^(今天|昨天|前天)$/.test(l);
  }
  /** 拆出文本末尾的时间（compact 文本，如「美团外卖12月20日12:25」→ name=美团外卖, time=12月20日12:25） */
  function splitTrailingTime(s) {
    var m = String(s || '').match(/^(.*?)((?:今天|昨天|前天)|(?:20\d{2}[年\-\/.]\d{1,2}[月\-\/.]\d{1,2}日?)|(?:\d{1,2}月\d{1,2}日)|(?:\d{1,2}[\-\/.]\d{1,2}))(\d{1,2}:\d{2}(?::\d{2})?)$/);
    if (!m) return null;
    if (m[1] && /[\d.]$/.test(m[1])) return null;
    return { rest: m[1], time: m[2] + m[3] };
  }
  var SUMMARY_ROW = /^(?:支出|收入|合计|小计|总计|结余|预算|余额|优惠|立减|已省|已优惠|抵扣|积分|额度|原价|满减|折扣|手续费|可退|预计|最高|最低|节省|返现|实付|应付|付款|支付金额|交易金额|订单金额|收款金额|入账金额|到账金额|金额|账单|明细|统计)/;
  function isNameLine(l) {
    if (!l || l.length < 2 || l.length > 30) return false;
    if (!/[\u4e00-\u9fa5A-Za-z]/.test(l)) return false;
    if (/^\d/.test(l)) return false;
    if (looksLikeListTime(l)) return false;
    if (/^[-+]?[¥￥]?[\d,]+\.\d{2}$/.test(l)) return false;
    if (matchMeta(l)) return false;
    if (SUMMARY_ROW.test(l)) return false;
    if (/^[\x00-\x7F]*$/.test(l) && !/[A-Za-z]{2}/.test(l)) return false;
    return true;
  }

  function detectRows(compact) {
    var rows = [], used = {}, i;
    for (i = 0; i < compact.length; i++) {
      var l = compact[i], m;
      if (looksLikeListTime(l)) continue;
      // 名称与金额同一行（金额可带 +/-，也可无符号；名称后/前可跟时间）
      m = l.match(/^(.+?)(?:([+-])[¥￥]?|[¥￥])?(\d[\d,]*\.\d{2})$/);
      if (m) {
        var prefix = m[1], sign = m[2] || '', amtStr = m[3];
        var mt = matchMeta(l);
        if (!(mt && mt.key !== 'merchant')) {
          var tm = splitTrailingTime(prefix);
          var namePart = prefix, timeStr = '';
          if (tm) { namePart = tm.rest; timeStr = tm.time; }
          if (!namePart) {
            // 时间独占名称位置：「12月20日 12:25 -32.50」，名称在上一行
            if (i > 0 && !used[i - 1] && isNameLine(compact[i - 1])) {
              var pt = splitTrailingTime(compact[i - 1]);
              namePart = pt ? pt.rest : compact[i - 1];
              if (pt && !timeStr) timeStr = pt.time;
              used[i - 1] = 1;
            } else continue;
          }
          if (namePart.length <= 30 && /[\u4e00-\u9fa5A-Za-z]/.test(namePart) && !SUMMARY_ROW.test(namePart)
            && !/^满\d/.test(namePart) && !matchMeta(namePart) && !looksLikeListTime(namePart)) {
            var amt = num(amtStr);
            if (amt > 0) {
              rows.push({ idx: i, sign: sign, amount: amt, nameRaw: namePart, timeStr: timeStr });
              used[i] = 1;
              continue;
            }
          }
        }
      }
      // 金额独占一行，名称在上一行
      m = l.match(/^([+-])?[¥￥]?(\d[\d,]*\.\d{2})$/);
      if (m && i > 0 && !used[i - 1] && isNameLine(compact[i - 1])) {
        var pn = compact[i - 1], pt2 = splitTrailingTime(pn);
        rows.push({ idx: i, sign: m[1] || '', amount: num(m[2]), nameRaw: pt2 ? pt2.rest : pn, timeStr: pt2 ? pt2.time : '' });
        used[i] = 1; used[i - 1] = 1;
      }
    }
    rows.forEach(function (r) {
      if (r.timeStr) return;
      for (var d = 1; d <= 2; d++) {
        var j = r.idx + d;
        if (j < compact.length && !used[j] && looksLikeListTime(compact[j])) { r.timeStr = compact[j]; used[j] = 1; break; }
      }
    });
    return rows;
  }

  function parseList(p, rows, opts) {
    var now = opts.now || Date.now();
    var channel = detectChannel(p.joined);
    var channelName = channelLabel(channel, '');
    var defaultAccount = channel === 'other' ? '其他' : channelName;

    return rows.map(function (r) {
      var type = r.sign === '+' ? 'income' : 'expense';
      var rawName = r.nameRaw, timeStr = r.timeStr || '';
      if (!timeStr) {
        var st = splitTrailingTime(rawName);
        if (st) { timeStr = st.time; rawName = st.rest; }
      }
      var transfer = isTransferName(rawName);
      var merchant = tidyMerchant(rawName) || '未知商户';
      var timeInfo = timeStr ? findTime(timeStr, now) : null;
      var time = timeInfo ? timeInfo.ts : now;
      var guessed = !timeInfo;
      var warnings = [];
      if (!(r.amount > 0)) warnings.push('no-amount');
      if (merchant === '未知商户') warnings.push('no-merchant');
      if (guessed) warnings.push('time-guessed');

      var validIds = type === 'income'
        ? ['refund', 'salary', 'bonus', 'invest', 'redpacket', 'other_in']
        : ['food', 'transit', 'shopping', 'daily', 'home', 'fun', 'health', 'study', 'gift', 'telecom', 'pet', 'sport', 'travel', 'other'];
      var category = classify({ type: type, merchant: merchant, note: '', text: rawName, learned: opts.learned, isTransfer: transfer, validIds: validIds });

      var conf = 1;
      if (guessed) conf -= 0.08;
      if (merchant === '未知商户') conf -= 0.2;
      if (conf < 0.75) warnings.push('low-confidence');

      return {
        type: type, amount: round2(r.amount), merchant: merchant, note: '', time: time, account: defaultAccount,
        category: category, channel: channel, channelName: channelName, orderNo: '', status: '交易成功',
        warnings: warnings, confidence: Math.round(conf * 100) / 100, rawText: opts.rawText || ''
      };
    });
  }

  /* ---------------- 入口 ---------------- */
  function parse(rawText, opts) {
    opts = opts || {};
    var p = prep(rawText);
    var localOpts = { now: opts.now, learned: opts.learned || {}, rawText: rawText || '' };
    if (!p.joined) {
      return {
        mode: 'single',
        drafts: [{
          type: 'expense', amount: null, merchant: '', note: '', time: localOpts.now || Date.now(), account: '其他',
          category: 'other', channel: 'other', channelName: '其他', orderNo: '', status: '',
          warnings: ['no-amount', 'no-merchant', 'time-guessed', 'low-confidence'], confidence: 0.2, rawText: rawText || ''
        }]
      };
    }
    var joined = p.joined;
    var channel = detectChannel(joined);
    // 账单列表模式：≥2 行“名称+金额”
    var rows = detectRows(p.compact);
    if ((rows.length >= 2 || (rows.length === 1 && rows[0].timeStr)) && channel !== 'bank') {
      return { mode: 'list', drafts: parseList(p, rows, localOpts), meta: { rows: rows.length } };
    }
    return { mode: 'single', drafts: [parseSingle(p, localOpts)], meta: {} };
  }

  return {
    parse: parse,
    classify: classify,
    findTime: findTime,
    normalizeAccount: normalizeAccount,
    detectChannel: detectChannel,
    merchantKey: merchantKey,
    cleanMerchant: cleanMerchant,
    _internal: { prep: prep, matchMeta: matchMeta, collectAmounts: collectAmounts, detectRows: detectRows, guessTitle: guessTitle }
  };
});
