/* 말씀 묵상 노트 — 오프라인에서도 열리게 (2026-10-25 사용자 요청)
   - 화면(HTML)을 열 때는 받아 둔 것을 바로 보여 주고 뒤에서 새로 받아 둠 → 처음 열면 즉시 뜸 (2026-11-04 사용자 요청)
     새 버전이면 화면 안의 버전 확인이 받아 둔 것을 바꾼 뒤 한 번 새로고침함
   - 아이콘·글꼴 같은 파일은 받아 둔 것을 먼저 쓰고 뒤에서 새로 받아 둠
   - 로그인·동기화(Supabase)와 다른 사이트 요청은 건드리지 않음 */
var CACHE = "bible-notes-v10";   // 이름을 바꾸면 받아 둔 것을 모두 새로 받음 — 데이터를 아끼려고 그대로 둠
var CORE = ["./", "./index.html", "./manifest.json", "./icon-192.png", "./icon-512.png", "./tongdok/", "./tongdok2/"];

self.addEventListener("install", function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return Promise.all(CORE.map(function (u) { return c.add(new Request(u, { cache: "no-cache" })).catch(function () {}); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener("activate", function (e) {
  e.waitUntil(caches.keys().then(function (ks) {
    return Promise.all(ks.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

function isFont(u) { return /fonts\.googleapis\.com|fonts\.gstatic\.com|cdn\.jsdelivr\.net|noonnu|cafe24|quickslide/.test(u.host + u.pathname); }
// 데이터 아끼기 (2026-12-16 사용자 요청): 휴대폰 데이터(셀룰러)거나 데이터 절약 모드면 받아 둔 것만 쓰고 새로 받지 않음 — 와이파이에서 새로 받음
function cell() { var c = self.navigator && self.navigator.connection; return !!(c && (c.saveData || c.type === "cellular")); }

// 화면은 주소 뒤 ?…(from=notes, v=, bible=…)를 뗀 이름 하나로만 받아 둠 — 예전엔 ?from=notes로 받은 예전 화면이 따로 남아 새 버전 대신 계속 나왔음 (2026-12-18)
function pageKey(u) { return u.origin + u.pathname; }

self.addEventListener("fetch", function (e) {
  var r = e.request; if (r.method !== "GET") return;
  var u = new URL(r.url);
  var same = u.origin === self.location.origin;
  if (!same && !isFont(u)) return;   // Supabase·is.gd 등은 그대로 인터넷으로
  // 화면 파일(주소가 / 나 .html로 끝남)도 화면으로 봄 — 새 버전 확인 요청이 예전 화면을 받던 문제 (2026-10-30)
  var html = r.mode === "navigate" || (r.headers.get("accept") || "").indexOf("text/html") >= 0 || (same && /(\/|\.html)$/.test(u.pathname));
  if (same && html) {
    var fetchSave = function () {   // 받아 둔 것을 바꾼 뒤에 답함 — 바로 새로고침해도 새 화면이 나오게
      var fresh = r.mode === "navigate" ? fetch(r.url, { cache: "no-cache", credentials: "same-origin" }).catch(function () { return fetch(r); }) : fetch(r, { cache: "no-cache" });
      return fresh.then(function (res) {
        if (!res || !res.ok) return res;
        var cp = res.clone();
        return caches.open(CACHE).then(function (c) { return c.put(pageKey(u), cp); }).then(function () { return res; }, function () { return res; });
      });
    };
    if (r.mode === "navigate") {   // 화면 열기: 받아 둔 것 먼저, 없으면 인터넷
      e.respondWith(caches.match(pageKey(u)).then(function (m) {
        if (m && cell() && !/[?&]v=/.test(u.search) && !/\/win\//.test(u.pathname)) return m;   // 휴대폰 데이터면 뒤에서 새로 받지도 않음 — 단 새 버전 주소(?v=)로 열면 새로 받음 (2026-12-17)
        if (m && (/[?&]v=/.test(u.search) || /\/win\//.test(u.pathname))) return fetchSave().catch(function () { return m; });
        var saved = fetchSave();
        if (m) { e.waitUntil(saved.catch(function () {})); return m; }
        return saved.catch(function () { return caches.match("./index.html"); });
      }));
      return;
    }
    // 새 버전 확인 요청: 인터넷 먼저, 안 되면 받아 둔 것
    e.respondWith(fetchSave().catch(function () {
      return caches.match(pageKey(u)).then(function (m) { return m || caches.match("./index.html"); });
    }));
    return;
  }
  // 그 밖의 파일: 받아 둔 것 먼저. 글꼴은 바뀌지 않으니 다시 받지 않고, 다른 파일도 휴대폰 데이터일 때는 다시 받지 않음
  e.respondWith(caches.match(r).then(function (m) {
    if (m && (!same || cell())) return m;
    var net = fetch(r).then(function (res) {
      if (res && (res.ok || res.type === "opaque")) { var cp = res.clone(); caches.open(CACHE).then(function (c) { c.put(r, cp); }); }
      return res;
    }).catch(function () { return m; });
    return m || net;
  }));
});
