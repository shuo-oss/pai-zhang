/* 拍账 · Service Worker：离线缓存应用壳与识别引擎
 * v4 起策略调整：
 *  - 页面导航 / HTML / 脚本 / 样式：网络优先（在线时永远拿最新版，离线回退缓存）
 *  - OCR 引擎、模型、图标、示例图：缓存优先（体积大且不常变）
 *  - 安装预缓存使用 cache:'reload'，绕过 HTTP 缓存，避免 GitHub Pages 10 分钟缓存拿到旧文件
 */
const VERSION = 'paizhang-v6';
const ASSETS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/app.css',
  './assets/js/icons.js',
  './assets/js/parser.js',
  './assets/js/store.js',
  './assets/js/ocr.js',
  './assets/js/app.js',
  './vendor/tesseract/tesseract.min.js',
  './vendor/tesseract/worker.min.js',
  './vendor/tesseract/tesseract-core-simd-lstm.wasm.js',
  './vendor/tesseract/tesseract-core-lstm.wasm.js',
  './vendor/tesseract/lang/chi_sim.traineddata.gz',
  './vendor/tesseract/lang/eng.traineddata.gz',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/apple-touch-icon.png',
  './icons/icon-maskable-512.png',
  './samples/wechat-detail.png',
  './samples/alipay-detail.png',
  './samples/wechat-list.png',
  './samples/bank-sms.png'
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(VERSION).then(function (cache) {
      return cache.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
    }).then(function () { return self.clients.claim(); })
  );
});

function isStatic(url) {
  return /\/vendor\//.test(url.pathname) || /\/samples\//.test(url.pathname) || /\/icons\//.test(url.pathname);
}

function putCache(req, res) {
  if (res && res.ok && res.type === 'basic') {
    var copy = res.clone();
    caches.open(VERSION).then(function (cache) { cache.put(req, copy); }).catch(function () {});
  }
  return res;
}

self.addEventListener('fetch', function (event) {
  var req = event.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // 1) 页面导航：网络优先，离线回退到缓存里的 index.html
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(VERSION).then(function (cache) { cache.put('./index.html', copy); }).catch(function () {});
        }
        return res;
      }).catch(function () {
        return caches.match('./index.html', { ignoreSearch: true }).then(function (hit) {
          return hit || new Response('', { status: 504, statusText: 'offline' });
        });
      })
    );
    return;
  }

  // 2) OCR 内核 / 模型 / 图标 / 示例图：缓存优先
  if (isStatic(url)) {
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then(function (hit) {
        if (hit) return hit;
        return fetch(req).then(function (res) { return putCache(req, res); }).catch(function () {
          return new Response('', { status: 504, statusText: 'offline' });
        });
      })
    );
    return;
  }

  // 3) 其余应用资源（JS / CSS / manifest 等）：网络优先，离线回退缓存
  event.respondWith(
    fetch(req).then(function (res) { return putCache(req, res); }).catch(function () {
      return caches.match(req, { ignoreSearch: true }).then(function (hit) {
        return hit || new Response('', { status: 504, statusText: 'offline' });
      });
    })
  );
});
