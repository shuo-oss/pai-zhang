/* 拍账 · 本地 OCR：tesseract.js 封装 + 截图增强预处理 + 版面行还原 + 长图分块 + 双策略兜底 */
(function (PZ) {
  'use strict';

  // 本文件位于 assets/js/ 下，vendor 位于项目根的 vendor/
  var VENDOR = new URL('../../vendor/tesseract/', new URL(document.currentScript.src)).href;

  var worker = null, creating = null;
  var hooks = { engine: null, recognize: null };

  function mapStage(status) {
    if (/loading tesseract core/i.test(status)) return '装载识别内核';
    if (/initializing tesseract/i.test(status)) return '初始化引擎';
    if (/loading language traineddata/i.test(status)) return '加载中文识别模型';
    if (/initializing api/i.test(status)) return '准备就绪';
    if (/recognizing text/i.test(status)) return '识别文字中';
    return '';
  }

  function getWorker() {
    if (worker) return Promise.resolve(worker);
    if (creating) return creating;
    if (typeof Tesseract === 'undefined') return Promise.reject(new Error('OCR 引擎脚本未加载'));
    creating = Tesseract.createWorker(['chi_sim', 'eng'], 1, {
      workerPath: VENDOR + 'worker.min.js',
      corePath: VENDOR,
      langPath: VENDOR + 'lang',
      workerBlobURL: false,
      logger: function (m) {
        if (!m) return;
        if (m.status === 'recognizing text') {
          if (hooks.recognize) hooks.recognize(Math.max(0, Math.min(1, m.progress || 0)));
        } else if (hooks.engine) {
          var stage = mapStage(m.status);
          if (stage) hooks.engine(stage, Math.max(0, Math.min(1, m.progress || 0)));
        }
      },
      errorHandler: function (e) { console.warn('OCR worker error', e); }
    }).then(function (w) {
      worker = w;
      return w.setParameters({ preserve_interword_spaces: '1' })
        .then(function () { return w; }).catch(function () { return w; });
    }).catch(function (err) {
      creating = null;
      throw err;
    });
    return creating;
  }

  function loadImage(src) {
    return new Promise(function (resolve, reject) {
      if (src && typeof src === 'object' && (src instanceof Blob || src instanceof File)) {
        var url = URL.createObjectURL(src);
        var img = new Image();
        img.onload = function () { resolve({ img: img, revoke: url }); };
        img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('图片无法读取')); };
        img.src = url;
        return;
      }
      var im = new Image();
      im.onload = function () { resolve({ img: im, revoke: null }); };
      im.onerror = function () { reject(new Error('图片无法读取')); };
      im.src = src;
    });
  }

  /* ---------------- 图像增强工具 ---------------- */

  function grayOf(r, g, b) { return (r * 0.299 + g * 0.587 + b * 0.114) | 0; }

  /** 全局平均亮度（用小缩略图采样）：判断深色模式截图 */
  function globalMean(img, w, h) {
    var c = document.createElement('canvas');
    c.width = 48; c.height = 48;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.fillStyle = '#fff'; x.fillRect(0, 0, 48, 48);
    x.drawImage(img, 0, 0, w, h, 0, 0, 48, 48);
    var d = x.getImageData(0, 0, 48, 48).data, sum = 0;
    for (var i = 0; i < d.length; i += 4) sum += grayOf(d[i], d[i + 1], d[i + 2]);
    return sum / (48 * 48);
  }

  /** 分辨率规划：与原版一致（长边 ≤2200，小图放大到 760 宽），超长截图按宽度 1000 封顶再分块 */
  function scaleFor(w, h) {
    var maxSide = 2200, minWidth = 760, scale = 1;
    if (h / w > 2.55) {                 // 长截图：保持宽度可读，交给分块识别
      if (w < 1000) scale = Math.min(2.2, 1000 / w);
      else if (w > 1080) scale = 1080 / w;
      if (h * scale > 18000) scale = 18000 / h;
      return scale;
    }
    if (Math.max(w, h) > maxSide) scale = maxSide / Math.max(w, h);
    else if (w < minWidth) scale = Math.min(2.2, minWidth / w);
    return scale;
  }

  /** 可分离滑动窗口最大值（用于估计局部背景，文字笔画比窗口窄时背景仍取到纸面亮度） */
  function slidingMax(src, w, h, r, horizontal) {
    var out = new Uint8Array(w * h);
    var len = horizontal ? w : h, lines = horizontal ? h : w;
    var dq = new Int32Array(len);
    for (var li = 0; li < lines; li++) {
      var head = 0, tail = 0;
      var base = horizontal ? li * w : li;
      var stride = horizontal ? 1 : w;
      for (var x = 0; x < len + 2 * r; x++) {
        if (x < len) {
          var v = src[base + x * stride];
          while (tail > head && src[base + dq[tail - 1] * stride] <= v) tail--;
          dq[tail++] = x;
        }
        var outX = x - 2 * r;
        if (outX >= 0 && outX < len) {
          while (dq[head] < outX) head++;
          out[base + outX * stride] = src[base + dq[head] * stride];
        }
      }
    }
    return out;
  }

  /** 3x3 均值（可分离滑窗和） */
  function boxBlur3(src, w, h) {
    var tmp = new Uint16Array(w * h), out = new Uint8Array(w * h), x, y, i;
    for (y = 0; y < h; y++) {
      var row = y * w;
      for (x = 0; x < w; x++) {
        var s = src[row + x] * 2 + (x > 0 ? src[row + x - 1] : 0) + (x < w - 1 ? src[row + x + 1] : 0);
        tmp[row + x] = s;
      }
    }
    for (y = 0; y < h; y++) {
      var r2 = y * w, up = (y > 0 ? r2 - w : r2), dn = (y < h - 1 ? r2 + w : r2);
      for (x = 0; x < w; x++) {
        out[r2 + x] = (tmp[r2 + x] * 2 + tmp[up + x] + tmp[dn + x] + 8) / 16;
      }
    }
    return out;
  }

  /** 2%~98% 分位对比度拉伸 */
  function stretch(g, w, h) {
    var n = w * h, hist = new Uint32Array(256), i, acc = 0;
    for (i = 0; i < n; i++) hist[g[i]]++;
    var lo = 0, hi = 255;
    for (i = 0; i < 256; i++) { acc += hist[i]; if (acc >= n * 0.02) { lo = i; break; } }
    acc = 0;
    for (i = 255; i >= 0; i--) { acc += hist[i]; if (acc >= n * 0.02) { hi = i; break; } }
    if (hi - lo < 24) return g;
    var range = hi - lo, lut = new Uint8Array(256), out = new Uint8Array(n);
    for (i = 0; i < 256; i++) {
      var v = (i - lo) * 255 / range;
      lut[i] = v < 0 ? 0 : (v > 255 ? 255 : v | 0);
    }
    for (i = 0; i < n; i++) out[i] = lut[g[i]];
    return out;
  }

  /** 标准增强：2%~98% 对比度拉伸（与已验证版本一致；锐化会带来振铃反而伤中文识别） */
  function prepareStandard(g, w, h) {
    return stretch(g, w, h);
  }

  /** 局部自适应二值化（Sauvola）：应对低对比、彩色背景、JPEG 压缩噪点，兜底第二轮用 */
  function prepareBinary(g, w, h) {
    var n = w * h, i, x, y;
    // 先做网格极性归一：彩色/深色头图里的白字（局部均值偏暗）翻成深字浅底，白色卡片保持原样
    var cell = 96;
    for (var cy = 0; cy < h; cy += cell) {
      for (var cx = 0; cx < w; cx += cell) {
        var ex = Math.min(w, cx + cell), ey = Math.min(h, cy + cell);
        var sum = 0, cnt = 0;
        for (y = cy; y < ey; y++) for (x = cx; x < ex; x++) { sum += g[y * w + x]; cnt++; }
        if (sum / cnt < 176) {
          for (y = cy; y < ey; y++) for (x = cx; x < ex; x++) g[y * w + x] = 255 - g[y * w + x];
        }
      }
    }
    g = stretch(g, w, h);   // 先做全局对比拉伸，低对比/虚焦样本的二值化更稳
    var r = Math.max(18, Math.round(w / 26));       // 局部窗口半径（1080 宽约 42px，需大于大号字的笔画宽度）
    var win = (2 * r + 1) * (2 * r + 1);
    var I = new Float64Array((w + 1) * (h + 1));
    var I2 = new Float64Array((w + 1) * (h + 1));
    for (y = 1; y <= h; y++) {
      var rowSum = 0, rowSum2 = 0;
      var base = y * (w + 1), prev = (y - 1) * (w + 1);
      for (x = 1; x <= w; x++) {
        var v = g[(y - 1) * w + (x - 1)];
        rowSum += v; rowSum2 += v * v;
        I[base + x] = I[prev + x] + rowSum;
        I2[base + x] = I2[prev + x] + rowSum2;
      }
    }
    var out = new Uint8Array(n);
    for (y = 0; y < h; y++) {
      var y0 = y - r < 0 ? 0 : y - r, y1 = y + r >= h ? h - 1 : y + r;
      var ly = y0 * (w + 1), uy = (y1 + 1) * (w + 1);
      for (x = 0; x < w; x++) {
        var x0 = x - r < 0 ? 0 : x - r, x1 = x + r >= w ? w - 1 : x + r;
        var a = x0, b = x1 + 1;
        var cnt = (x1 - x0 + 1) * (y1 - y0 + 1);
        var sum = I[uy + b] - I[ly + b] - I[uy + a] + I[ly + a];
        var sq = I2[uy + b] - I2[ly + b] - I2[uy + a] + I2[ly + a];
        var mean = sum / cnt;
        var vari = sq / cnt - mean * mean;
        var sd = vari > 1 ? Math.sqrt(vari) : 1;
        var t = mean * (1 + 0.2 * (sd / 128 - 1));    // Sauvola, k=0.2
        out[y * w + x] = g[y * w + x] > t ? 255 : 0;
      }
    }
    return out;
  }

  /** 为某个纵向分块生成预处理后的 canvas */
  function buildTile(img, s, sw, y0, y1, invert, pass) {
    var th = y1 - y0, i;
    var canvas = document.createElement('canvas');
    canvas.width = sw; canvas.height = th;
    var ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, sw, th);
    ctx.drawImage(img, 0, y0 / s, img.naturalWidth || img.width, (y1 - y0) / s, 0, 0, sw, th);
    var image = ctx.getImageData(0, 0, sw, th);
    var d = image.data, n = sw * th;
    var g = new Uint8Array(n);
    for (i = 0; i < n; i++) {
      var p = i * 4;
      var v = grayOf(d[p], d[p + 1], d[p + 2]);
      if (invert) v = 255 - v;              // 深色模式截图 → 白底黑字
      g[i] = v;
    }
    var out = pass === 'binary' ? prepareBinary(g, sw, th) : prepareStandard(g, sw, th);
    for (i = 0; i < n; i++) {
      var p2 = i * 4;
      d[p2] = d[p2 + 1] = d[p2 + 2] = out[i];
      d[p2 + 3] = 255;
    }
    ctx.putImageData(image, 0, 0);
    return canvas;
  }

  /* ---------------- 版面还原 ---------------- */

  /** 把 tesseract 的文本行按视觉行合并（左右分栏的“名称 … 金额”拼回同一行），返回带坐标的行 */
  function rowsDetailed(blocks) {
    var lines = [];
    (blocks || []).forEach(function (b) {
      (b.paragraphs || []).forEach(function (p) {
        (p.lines || []).forEach(function (l) {
          var t = String(l.text || '').replace(/\s+/g, ' ').trim();
          if (t) lines.push({ text: t, x0: l.bbox.x0, y0: l.bbox.y0, x1: l.bbox.x1, y1: l.bbox.y1 });
        });
      });
    });
    lines.sort(function (a, b) { return (a.y0 + a.y1) / 2 - (b.y0 + b.y1) / 2 || a.x0 - b.x0; });
    var rows = [];
    lines.forEach(function (l) {
      var yc = (l.y0 + l.y1) / 2, h = Math.max(8, l.y1 - l.y0);
      var last = rows[rows.length - 1];
      if (last) {
        // 同一视觉行的碎片：字高相近 + 基线对齐；图标撑高的行与下方小字时间不会误合并
        var ratio = Math.min(h, last.h) / Math.max(h, last.h);
        var ycDiff = Math.abs(yc - last.yc);
        if (ratio >= 0.55 && ycDiff <= 0.45 * Math.max(h, last.h) && l.x0 >= last.x0) {
          if (l.x0 >= last.x1 - 12) last.text = last.text + ' ' + l.text;
          else last.text = l.text + ' ' + last.text;
          last.x0 = Math.min(last.x0, l.x0); last.x1 = Math.max(last.x1, l.x1);
          last.y0 = Math.min(last.y0, l.y0); last.y1 = Math.max(last.y1, l.y1);
          last.yc = (last.y0 + last.y1) / 2; last.h = last.y1 - last.y0;
          return;
        }
      }
      rows.push({ text: l.text, x0: l.x0, x1: l.x1, y0: l.y0, y1: l.y1, yc: yc, h: h });
    });
    return rows;
  }
  function rowsFromBlocks(blocks) {
    return rowsDetailed(blocks).map(function (r) { return r.text; });
  }

  /**
   * 识别一张图片（单策略）
   * @param {File|Blob|string} src
   * @param {{pass?:'standard'|'binary', onEngine?:Function, onProgress?:Function}} cb
   * @returns {Promise<{rows:string[], text:string, rawText:string, width:number, height:number, inverted:boolean, pass:string, tiles:number}>}
   */
  function recognize(src, cb) {
    cb = cb || {};
    hooks.engine = cb.onEngine || null;
    hooks.recognize = cb.onProgress || null;
    var pass = cb.pass === 'binary' ? 'binary' : 'standard';
    return loadImage(src).then(function (loaded) {
      var img = loaded.img;
      var w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      if (!w || !h) { if (loaded.revoke) URL.revokeObjectURL(loaded.revoke); throw new Error('图片尺寸异常'); }
      var s = scaleFor(w, h);
      var sw = Math.max(1, Math.round(w * s)), sh = Math.max(1, Math.round(h * s));
      var inverted = globalMean(img, w, h) < 105;
      if (loaded.revoke) URL.revokeObjectURL(loaded.revoke);

      // 分块重叠 320px（大于单行高度 ~208px）：任何一行至少在一块里完整出现，贴边残行丢弃防重复
      var tileH = 2300, overlap = 320, tiles = [];
      if (sh <= 3000) tiles.push([0, sh]);
      else {
        var step = tileH - overlap;
        for (var y = 0; y < sh; y += step) {
          var y1 = Math.min(sh, y + tileH);
          tiles.push([y, y1]);
          if (y1 >= sh) break;
        }
      }
      var tileCount = tiles.length;

      // 注意：不要用 setParameters 改版面模式（实测显式设置 tessedit_pageseg_mode 会改变 LSTM 分行、反而掉字）
      return getWorker().then(function (wk) {
        var seq = Promise.resolve(), allRows = [], rawParts = [];
        tiles.forEach(function (t, ti) {
          seq = seq.then(function () {
            var canvas = buildTile(img, s, sw, t[0], t[1], inverted, pass);
            return wk.recognize(canvas, {}, { blocks: true, text: true }).then(function (res) {
              var det = rowsDetailed(res.data.blocks || []);
              var th = t[1] - t[0];
              var yTop = ti === 0 ? 0 : 8;
              var yBot = ti === tileCount - 1 ? th : th - 8;
              var prev = ti > 0 ? tiles[ti - 1] : null;
              det.forEach(function (r) {
                if (r.y0 < yTop || r.y1 > yBot) return;   // 被分块边界切到的残行不要
                var gy0 = t[0] + r.y0, gy1 = t[0] + r.y1;
                // 上一块已完整覆盖的行不再重复收录（重叠区确定性去重）
                if (prev && gy0 >= prev[0] + 8 && gy1 <= prev[1] - 8) return;
                allRows.push(r.text);
              });
              var raw = String(res.data.text || '').trim();
              if (raw) rawParts.push(raw);
            });
          });
        });
        return seq.then(function () {
          var rawText = rawParts.join('\n');
          var text = allRows.length ? allRows.join('\n') : rawText;
          return { rows: allRows, text: text, rawText: rawText, width: sw, height: sh, inverted: inverted, pass: pass, tiles: tileCount };
        });
      });
    }).finally(function () {
      hooks.engine = null; hooks.recognize = null;
    });
  }

  /* ---------------- 双策略智能识别（标准 → 二值兜底 → 解析择优） ---------------- */
  function parseText(text, opts) {
    if (!text || !PZ.parser) return null;
    try { return PZ.parser.parse(text, { learned: opts.learned || {} }); } catch (e) { return null; }
  }
  function scoreParsed(p) {
    if (!p || !p.drafts || !p.drafts.length) return -1;
    var sc = 0;
    p.drafts.forEach(function (d) {
      if (d.amount > 0) sc += 10 + (d.merchant ? 2 : 0) + (d.confidence || 0);
      else sc += 0.05;
    });
    return sc;
  }
  function bestOf(res, opts) {
    var cands = [];
    [{ t: res.text, k: 'rows' }, { t: res.rawText, k: 'raw' }].forEach(function (pair) {
      if (!pair.t) return;
      if (res.tiles > 1 && pair.k === 'raw') return;   // 分块时原始文本含每块未去重的行，不能直接解析
      var p = parseText(pair.t, opts);
      if (p) cands.push({ parsed: p, text: pair.t, kind: pair.k, score: scoreParsed(p) });
    });
    cands.sort(function (a, b) { return b.score - a.score; });
    return cands[0] || { parsed: null, text: res.text || '', kind: 'none', score: -1 };
  }

  /**
   * 智能识别：先标准增强识别；若没读出任何金额，自动换「局部二值化 + 单栏版面」再识别一遍，
   * 两种结果各自按「行文本 / 原始文本」解析，取识别质量更好的一份。
   * @param {File|Blob|string} src
   * @param {{learned?:Object, onEngine?:Function, onProgress?:Function, onPhase?:Function}} cb
   * @returns {Promise<{parsed:Object, text:string, rawText:string, pass:number, score:number, result:Object}>}
   */
  function recognizeBest(src, cb) {
    cb = cb || {};
    var opts = { learned: cb.learned || {} };
    var onProgress = cb.onProgress || null;
    var onEngine = cb.onEngine || null;
    var onPhase = cb.onPhase || null;
    var progress = function (p) { if (onProgress) onProgress(Math.max(0, Math.min(1, p))); };

    var run = function (pass) {
      var phaseScale = pass === 'binary' ? [0.7, 0.3] : [0, 0.7];
      return recognize(src, {
        pass: pass,
        onEngine: onEngine,
        onProgress: function (p) { progress(phaseScale[0] + (p || 0) * phaseScale[1]); }
      });
    };

    return run('standard').then(function (r1) {
      var b1 = bestOf(r1, opts);
      b1.result = r1; b1.pass = 1;
      if (b1.score >= 10) { progress(1); return b1; }
      // 第一轮没拿到金额：换二值化 + 单栏版面兜底
      progress(0.7);
      if (onPhase) onPhase('retry');
      return run('binary').then(function (r2) {
        var b2 = bestOf(r2, opts);
        b2.result = r2; b2.pass = 2;
        if (onPhase) onPhase('done');
        progress(1);
        if (b2.score > b1.score) return b2;
        b1.result = b1.result || r1;
        b1.alt = r2;
        return b1;
      }).catch(function (err) {
        console.warn('二轮识别失败，沿用第一轮', err);
        if (onPhase) onPhase('done');
        progress(1);
        return b1;
      });
    });
  }

  function warmup() {
    return getWorker().then(function () { return true; });
  }

  PZ.ocr = {
    recognize: recognize,
    recognizeBest: recognizeBest,
    warmup: warmup,
    rowsFromBlocks: rowsFromBlocks,
    _internal: { prepareStandard: prepareStandard, prepareBinary: prepareBinary, scaleFor: scaleFor, rowsDetailed: rowsDetailed }
  };
})(window.PZ = window.PZ || {});
