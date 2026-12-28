import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const rootDir = process.cwd();

function readText(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

function testBuildAndConfigInvariants() {
  const wranglerRaw = readText('wrangler.jsonc');
  const wrangler = JSON.parse(wranglerRaw);
  assert.equal(wrangler.assets.html_handling, 'none');
  assert.ok(Array.isArray(wrangler.assets.run_worker_first));
  for (const requiredPrefix of ['/api/*', '/assets/*']) {
    assert.ok(
      wrangler.assets.run_worker_first.includes(requiredPrefix),
      `wrangler.jsonc run_worker_first harus memuat ${requiredPrefix}`,
    );
  }

  const workerCode = readText('worker/index.ts');
  assert.ok(
    workerCode.includes("'/api/clear-http-cache'"),
    'worker/index.ts harus memiliki endpoint /api/clear-http-cache',
  );
  assert.ok(
    workerCode.includes(`'Clear-Site-Data': '"cache"'`),
    'worker/index.ts harus mengirim Clear-Site-Data: "cache"',
  );
  // Invariant keamanan data lokal: DILARANG mengirim "storage", "cookies", atau "*" pada Clear-Site-Data
  const clearSiteMatches = workerCode.match(/Clear-Site-Data['"]?\s*:\s*[^,\n}]+/gi) || [];
  for (const m of clearSiteMatches) {
    assert.ok(!/storage|cookies|\*/i.test(m), `Clear-Site-Data tidak boleh menghapus storage/cookies: ${m}`);
  }

  const headersText = readText('dist/_headers');
  assert.match(headersText, /\/index\.html[\s\S]*Cache-Control:\s*no-cache,\s*no-store,\s*must-revalidate/);
  assert.match(headersText, /\/sw\.js[\s\S]*Cache-Control:\s*no-cache,\s*no-store,\s*must-revalidate/);
  assert.match(headersText, /\/assets\/\*[\s\S]*Cache-Control:\s*public,\s*max-age=31536000,\s*immutable/);

  const swText = readText('dist/sw.js');
  assert.ok(swText.includes('clientsClaim'), 'dist/sw.js harus mengaktifkan clientsClaim');
  assert.ok(swText.includes('^\\/assets\\/'), 'dist/sw.js denylist harus mengecualikan /assets/');
  assert.ok(swText.includes('^\\/api\\/'), 'dist/sw.js denylist harus mengecualikan /api/');

  const distHtml = readText('dist/index.html');
  const recoveryIdx = distHtml.indexOf('mejanota_last_asset_recovery_at');
  const moduleScriptIdx = distHtml.indexOf('<script type="module"');
  const headCloseIdx = distHtml.indexOf('</head>');
  assert.ok(recoveryIdx !== -1, 'dist/index.html harus berisi skrip pemulihan');
  assert.ok(moduleScriptIdx !== -1, 'dist/index.html harus berisi module script Vite');
  assert.ok(headCloseIdx !== -1, 'dist/index.html harus memiliki </head>');
  assert.ok(
    recoveryIdx < headCloseIdx && recoveryIdx < moduleScriptIdx,
    'Skrip pemulihan di dist/index.html harus berada di dalam <head> SEBELUM <script type="module">',
  );

  // Semua link/script /assets/* yang direferensikan dist/index.html wajib ada di dist/
  const assetRefs = [...distHtml.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(assetRefs.length > 0, 'dist/index.html harus mereferensikan aset /assets/*');
  for (const ref of assetRefs) {
    const absAsset = path.join(rootDir, 'dist', ref.replace(/^\//, ''));
    assert.ok(fs.existsSync(absAsset), `Aset yang direferensikan index.html tidak ditemukan: ${ref}`);
  }
}

async function testWorkerEndpoints() {
  const {stripTypeScriptTypes} = await import('node:module');
  const workerSource = readText('worker/index.ts');
  const transpiled = stripTypeScriptTypes(workerSource, {mode: 'strip'});

  // Stub import relative agar evaluasi berjalan terisolasi
  const safeCode = transpiled
    .replace(/import\s+[\s\S]*?from\s+['"]\.\/firebaseAuth['"];?/, 'class AuthVerificationError extends Error {}; async function verifyFirebaseIdToken(){ throw new Error("stub"); }')
    .replace(/import\s+[\s\S]*?from\s+['"]\.\/firestoreRest['"];?/, 'function buildFirestoreDocPath(){}; async function fsCommitWrites(){ return {ok:true,status:200}; }; async function fsGetDoc(){ return null; }; function readFsBoolean(){return false;}; function readFsNumber(){return 0;}; function readFsString(){return null;}; function readFsTimestamp(){return null;};')
    .replace('export default', 'const workerExport =');

  const factory = new Function('URL', 'Response', 'Request', 'Headers', 'TextEncoder', `${safeCode}\nreturn workerExport;`);
  const worker = factory(URL, Response, Request, Headers, TextEncoder);

  const mockEnv = {
    ASSETS: {
      async fetch(req) {
        const p = new URL(req.url).pathname;
        if (p === '/assets/index-Bh7gLcpN.js') {
          // Simulasi SPA fallback HTML yang dulu mengembalikan 200 text/html untuk chunk hilang
          return new Response('<!doctype html><html></html>', {
            status: 200,
            headers: {'Content-Type': 'text/html; charset=utf-8'},
          });
        }
        return new Response('console.log("ok");', {
          status: 200,
          headers: {'Content-Type': 'application/javascript'},
        });
      },
    },
    FIREBASE_PROJECT_ID: 'kasir-esefha',
    FIREBASE_DATABASE_ID: '(default)',
    FIREBASE_SERVICE_ACCOUNT_JSON: '',
    MAYAR_BASE_URL: 'https://api.mayar.io/hl/v2',
    MAYAR_API_KEY: '',
    MAYAR_WEBHOOK_TOKEN: '',
  };

  // 1) Aset hilang yang sebelumnya dikembalikan sebagai HTML oleh asset binding HARUS menjadi 404 no-store
  const missingAssetRes = await worker.fetch(new Request('https://mejanota.web.id/assets/index-Bh7gLcpN.js'), mockEnv);
  assert.equal(missingAssetRes.status, 404);
  assert.equal(missingAssetRes.headers.get('cache-control'), 'no-store');
  assert.ok((missingAssetRes.headers.get('content-type') || '').includes('text/plain'));

  // 2) Endpoint /api/clear-http-cache HARUS mengembalikan Clear-Site-Data: "cache" saja + no-store
  const clearCacheRes = await worker.fetch(
    new Request('https://mejanota.web.id/api/clear-http-cache', {
      method: 'GET',
      headers: {Origin: 'https://mejanota.web.id'},
    }),
    mockEnv,
  );
  assert.equal(clearCacheRes.status, 200);
  assert.equal(clearCacheRes.headers.get('clear-site-data'), '"cache"');
  assert.equal(clearCacheRes.headers.get('cache-control'), 'no-store');
  const clearBody = await clearCacheRes.json();
  assert.deepEqual(clearBody, {ok: true, cleared: 'cache'});
}

function createRecoveryHarness({online = true, href = 'https://mejanota.web.id/?_r=1798456818862', fetchHandler, hangSw = false, rootPresentAtParse = true}) {
  const distHtml = readText('dist/index.html');
  const scriptMatches = [...distHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.ok(scriptMatches.length >= 1, 'Harus ada inline script pemulihan di dist/index.html');
  const inlineCode = scriptMatches[0][1];

  const listeners = {window: new Map(), document: new Map()};
  const fetchLog = [];
  const deletedCaches = [];
  let swUnregistered = 0;
  let replaceCount = 0;
  let replaceTarget = null;
  let reloadCount = 0;
  let rootExists = rootPresentAtParse;
  const sessionMap = new Map();

  function makeNode(tagName, attrs = {}) {
    const nodeListeners = new Map();
    return {
      tagName,
      children: [],
      childNodes: [],
      style: {},
      attributes: {...attrs},
      textContent: '',
      disabled: false,
      type: '',
      get firstChild() {
        return this.children[0] || null;
      },
      setAttribute(k, v) {
        this.attributes[k] = String(v);
      },
      getAttribute(k) {
        return this.attributes[k] ?? null;
      },
      appendChild(child) {
        this.children.push(child);
        this.childNodes.push(child);
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx >= 0) {
          this.children.splice(idx, 1);
          this.childNodes.splice(idx, 1);
        }
      },
      addEventListener(type, fn) {
        if (!nodeListeners.has(type)) nodeListeners.set(type, []);
        nodeListeners.get(type).push(fn);
      },
      dispatch(type) {
        for (const fn of nodeListeners.get(type) || []) fn({});
      },
      querySelector(selector) {
        const attrMatch = selector.match(/^\[([^\]]+)\]$/);
        if (!attrMatch) return null;
        const attr = attrMatch[1];
        const stack = [...this.children];
        while (stack.length) {
          const cur = stack.shift();
          if (cur.attributes && attr in cur.attributes) return cur;
          if (cur.children) stack.push(...cur.children);
        }
        return null;
      },
    };
  }

  const rootEl = makeNode('DIV', {id: 'root'});
  const domAssets = [
    makeNode('SCRIPT', {src: '/assets/index-Test123.js'}),
    makeNode('LINK', {rel: 'stylesheet', href: '/assets/index-Test123.css'}),
    makeNode('LINK', {rel: 'modulepreload', href: '/assets/vendor-react-Test.js'}),
  ];

  const windowObj = {
    __MEJANOTA_BOOTED__: false,
    location: {
      href,
      replace(url) {
        replaceCount += 1;
        replaceTarget = url;
      },
      reload() {
        reloadCount += 1;
      },
    },
    sessionStorage: {
      getItem: (k) => sessionMap.get(k) ?? null,
      setItem: (k, v) => sessionMap.set(k, String(v)),
    },
    caches: {
      async keys() {
        if (hangSw) return new Promise(() => {});
        return ['workbox-precache-v2-old'];
      },
      async delete(k) {
        deletedCaches.push(k);
        return true;
      },
    },
    setTimeout: (fn, ms) => {
      const scaled = ms >= 5000 ? 1200 : Math.min(ms, 25);
      const t = globalThis.setTimeout(fn, scaled);
      if (ms >= 5000 && typeof t.unref === 'function') t.unref();
      return t;
    },
    clearTimeout: (id) => globalThis.clearTimeout(id),
    addEventListener(type, fn) {
      if (!listeners.window.has(type)) listeners.window.set(type, []);
      listeners.window.get(type).push(fn);
    },
  };

  const documentObj = {
    getElementById(id) {
      if (id === 'root' && rootExists) return rootEl;
      return null;
    },
    querySelector(sel) {
      return rootExists ? rootEl.querySelector(sel) : null;
    },
    querySelectorAll() {
      return domAssets;
    },
    createElement(tag) {
      return makeNode(tag.toUpperCase());
    },
    addEventListener(type, fn) {
      if (!listeners.document.has(type)) listeners.document.set(type, []);
      listeners.document.get(type).push(fn);
    },
  };

  const navigatorObj = {
    onLine: online,
    serviceWorker: {
      async getRegistrations() {
        if (hangSw) return new Promise(() => {});
        return [
          {
            async unregister() {
              swUnregistered += 1;
              return true;
            },
          },
        ];
      },
    },
  };

  async function mockFetch(url, opts = {}) {
    fetchLog.push({url: String(url), method: opts.method || 'GET', cache: opts.cache || 'default'});
    return fetchHandler(String(url), opts);
  }

  const context = {
    window: windowObj,
    document: documentObj,
    navigator: navigatorObj,
    fetch: mockFetch,
    URL,
    AbortController,
    Promise,
    Date,
    String,
    Number,
    Boolean,
    isFinite,
  };
  windowObj.window = windowObj;
  windowObj.document = documentObj;
  windowObj.navigator = navigatorObj;
  windowObj.fetch = mockFetch;
  windowObj.caches = windowObj.caches;

  vm.runInNewContext(inlineCode, context);

  return {
    windowObj,
    rootEl,
    fetchLog,
    deletedCaches,
    getState: () => ({
      swUnregistered,
      deletedCaches: [...deletedCaches],
      replaceCount,
      replaceTarget,
      reloadCount,
      rootRendered: rootEl.children.length > 0,
      titleText: rootEl.querySelector('[data-recovery-title]')?.textContent || '',
      codeText: rootEl.querySelector('[data-recovery-code]')?.textContent || '',
    }),
    setRootMounted: () => {
      rootExists = true;
      for (const fn of listeners.document.get('DOMContentLoaded') || []) {
        fn({});
      }
    },
    dispatchWindowError: (event) => {
      for (const fn of listeners.window.get('error') || []) {
        fn(event);
      }
    },
    clickCleanReload: () => {
      const btn = (() => {
        const stack = [...rootEl.children];
        while (stack.length) {
          const cur = stack.shift();
          if (cur.tagName === 'BUTTON') return cur;
          if (cur.children) stack.push(...cur.children);
        }
        return null;
      })();
      assert.ok(btn, 'Tombol Muat Ulang Bersih harus ada');
      btn.dispatch('click');
      return btn;
    },
  };
}

async function testRecoverySimulations() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  // Simulasi 1: Early <head> asset error sebelum #root ter-parse -> antre DOMContentLoaded + bersihkan HTTP cache + SW + CacheStorage
  {
    const harness = createRecoveryHarness({
      online: true,
      rootPresentAtParse: false,
      fetchHandler: async (url) => {
        if (url === '/sw.js') return {ok: true, status: 200, headers: new Headers({'content-type': 'application/javascript'})};
        if (url === '/api/clear-http-cache') return {ok: true, status: 200, headers: new Headers({'clear-site-data': '"cache"'})};
        return {ok: true, status: 200, headers: new Headers({'content-type': 'text/html'})};
      },
    });
    // Trigger error dengan sessionStorage cooldown aktif terlebih dulu agar card UI muncul dan teruji
    harness.windowObj.sessionStorage.setItem('mejanota_last_asset_recovery_at', String(Date.now()));
    harness.dispatchWindowError({
      target: {
        tagName: 'LINK',
        getAttribute: (k) => (k === 'rel' ? 'modulepreload' : k === 'href' ? '/assets/vendor-firebase-CqxgwxGA.js' : null),
      },
    });
    assert.equal(harness.getState().rootRendered, false);
    harness.setRootMounted();
    assert.equal(harness.getState().rootRendered, true);
    assert.equal(harness.getState().codeText, 'Kode: PRELOAD_ERR · vendor-firebase-CqxgwxGA.js');

    // Klik tombol Muat Ulang Bersih -> wajib panggil /api/clear-http-cache & reload /assets/*
    harness.clickCleanReload();
    await wait(120);
    const st = harness.getState();
    assert.equal(st.swUnregistered, 1);
    assert.deepEqual(st.deletedCaches, ['workbox-precache-v2-old']);
    assert.equal(st.replaceCount, 1);
    assert.equal(st.replaceTarget, '/');
    assert.ok(
      harness.fetchLog.some((f) => f.url === '/api/clear-http-cache' && f.cache === 'no-store'),
      'Harus memanggil /api/clear-http-cache',
    );
    assert.ok(
      harness.fetchLog.some((f) => f.url === '/assets/index-Test123.js' && f.cache === 'reload'),
      'Harus mem-bypass HTTP cache aset entry dengan cache: reload',
    );
  }

  // Simulasi 2: Captive portal mengembalikan 200 OK text/html untuk /sw.js -> DILARANG menghapus cache offline
  {
    const harness = createRecoveryHarness({
      online: true,
      href: 'https://mejanota.web.id/',
      fetchHandler: async (url) => {
        if (url === '/sw.js') {
          return {ok: true, status: 200, headers: new Headers({'content-type': 'text/html; charset=utf-8'})};
        }
        return {ok: true, status: 200, headers: new Headers()};
      },
    });
    harness.dispatchWindowError({
      target: {
        tagName: 'SCRIPT',
        getAttribute: (k) => (k === 'src' ? '/assets/index-Bh7gLcpN.js' : null),
      },
    });
    await wait(80);
    const st = harness.getState();
    assert.equal(st.swUnregistered, 0, 'SW tidak boleh dihapus saat terkena captive portal');
    assert.equal(st.deletedCaches.length, 0, 'Cache Storage tidak boleh dihapus saat terkena captive portal');
    assert.equal(st.reloadCount, 0);
    assert.equal(st.titleText, 'Koneksi Belum Stabil');
    assert.equal(st.codeText, 'Kode: NET_OFFLINE');
  }

  // Simulasi 3: HEAD /sw.js mengembalikan 200 tanpa Content-Type -> fallback ke GET /sw.js -> tetap lolos
  {
    const harness = createRecoveryHarness({
      online: true,
      href: 'https://mejanota.web.id/',
      fetchHandler: async (url, opts) => {
        if (url === '/sw.js' && opts.method === 'HEAD') {
          return {ok: true, status: 200, headers: new Headers()};
        }
        if (url === '/sw.js' && opts.method === 'GET') {
          return {ok: true, status: 200, headers: new Headers({'content-type': 'application/javascript'})};
        }
        return {ok: true, status: 200, headers: new Headers()};
      },
    });
    harness.dispatchWindowError({
      target: {
        tagName: 'SCRIPT',
        getAttribute: (k) => (k === 'src' ? '/assets/index-Bh7gLcpN.js' : null),
      },
    });
    await wait(120);
    const st = harness.getState();
    assert.equal(st.reloadCount, 1);
    assert.ok(
      harness.fetchLog.some((f) => f.url === '/sw.js' && f.method === 'HEAD') &&
        harness.fetchLog.some((f) => f.url === '/sw.js' && f.method === 'GET'),
      'Harus fallback ke GET /sw.js bila HEAD tidak membawa Content-Type',
    );
  }

  // Simulasi 4: SW dan CacheStorage hang -> timeout berjalan dan tombol tetap berhasil reload
  {
    const harness = createRecoveryHarness({
      online: true,
      hangSw: true,
      href: 'https://mejanota.web.id/',
      fetchHandler: async (url) => {
        if (url === '/sw.js') return {ok: true, status: 200, headers: new Headers({'content-type': 'text/javascript'})};
        return {ok: true, status: 200, headers: new Headers()};
      },
    });
    harness.dispatchWindowError({
      target: {
        tagName: 'SCRIPT',
        getAttribute: (k) => (k === 'src' ? '/assets/index-Bh7gLcpN.js' : null),
      },
    });
    await wait(180);
    const st = harness.getState();
    assert.equal(st.reloadCount, 1, 'Pemulihan harus tetap selesai walau SW/CacheStorage hang');
  }

  // Simulasi 5: Error favicon/gambar non-aset aplikasi -> diabaikan (tidak muncul overlay)
  {
    const harness = createRecoveryHarness({
      online: true,
      fetchHandler: async () => ({ok: true, status: 200, headers: new Headers()}),
    });
    harness.dispatchWindowError({
      target: {
        tagName: 'LINK',
        getAttribute: (k) => (k === 'rel' ? 'icon' : k === 'href' ? '/favicon.ico' : null),
      },
    });
    await wait(40);
    assert.equal(harness.getState().rootRendered, false);
    assert.equal(harness.fetchLog.length, 0);
  }

  // Simulasi 6: Aplikasi berhasil boot (__MEJANOTA_BOOTED__ = true) -> error setelah boot tidak memunculkan overlay pemulihan
  {
    const harness = createRecoveryHarness({
      online: true,
      fetchHandler: async () => ({ok: true, status: 200, headers: new Headers()}),
    });
    harness.windowObj.__MEJANOTA_BOOTED__ = true;
    harness.dispatchWindowError({
      target: {
        tagName: 'SCRIPT',
        getAttribute: (k) => (k === 'src' ? '/assets/index-Bh7gLcpN.js' : null),
      },
    });
    await wait(40);
    assert.equal(harness.getState().rootRendered, false);
    assert.equal(harness.fetchLog.length, 0);
  }
}

await testBuildAndConfigInvariants();
await testWorkerEndpoints();
await testRecoverySimulations();
console.log('ALL PWA RECOVERY INVARIANTS AND SIMULATIONS PASSED');
