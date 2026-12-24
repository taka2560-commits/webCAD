// 画面のチェック（G2）: 本物の Chrome（playwright-core。PC に入っている Chrome を使う）で、ビルドしたアプリを開き、
// 画面の幅 × ボタンの大きさ × 動き の組み合わせごとに、見た目と指の操作を確かめる。
//   ・はみ出し・重なり: 上のバー・左のツールバー・下の欄・パネルが画面に収まり、決めた組が重ならない。横にスクロールしない
//   ・点の横の ☑確定: 指でタップした点から離れて、画面の中・下のバーと重ならずに出る。押すと決まる
//   ・スナップのシート: OSNAP を長押し → 指を滑らせて離すと切り替わって閉じる（本物の指の操作。CDP の touch）
//   ・パネル（オプション・座標一覧・UCS 管理）が画面に収まる
//   ・エラー（pageerror・console.error）が出ない
// 撮った画面は .quality/ui/ に置く（見比べ用）。失敗があれば理由を出して終了コード 1。
// 使い方: npm run build のあと npm run ui-gate（CHROME_PATH で Chrome の場所を変えられる）
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, '.quality/ui');
const PORT = 4317;
fs.mkdirSync(OUT, { recursive: true });

const VIEWS = [
    { name: 'phone', width: 390, height: 844, touch: true },
    { name: 'tablet', width: 1024, height: 768, touch: true },
    { name: 'tablet-tall', width: 768, height: 1024, touch: true },
    { name: 'pc', width: 1366, height: 768, touch: false },
];
const BTN = ['m', 'xl'];
const failures = [];
const fail = (run, msg) => failures.push(`[${run}] ${msg}`);

function chromePath() {
    if (process.env.CHROME_PATH) return process.env.CHROME_PATH;
    const c = ['C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
        '/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser',
        '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];
    return c.find((p) => fs.existsSync(p));
}
async function startServer() {
    if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) throw new Error('dist が無いので、先に npm run build してください');
    const viteBin = path.join(ROOT, 'node_modules/vite/bin/vite.js');
    const p = spawn(process.execPath, [viteBin, 'preview', '--port', String(PORT), '--strictPort', '--host', '127.0.0.1'], { cwd: ROOT, stdio: 'pipe' });
    for (let i = 0; i < 100; i++) {
        try { const r = await fetch(`http://127.0.0.1:${PORT}/`); if (r.ok) return p; } catch { /* まだ */ }
        await new Promise((r) => setTimeout(r, 200));
    }
    p.kill();
    throw new Error('プレビューのサーバーが起動しませんでした');
}
const rectOf = (page, sel) => page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') return null;
    const r = el.getBoundingClientRect();
    return r.width && r.height ? { x: r.left, y: r.top, w: r.width, h: r.height } : null;
}, sel);
const inside = (r, vw, vh, m = 0.5) => r.x >= -m && r.y >= -m && r.x + r.w <= vw + m && r.y + r.h <= vh + m;
const overlap = (a, b) => a && b && a.x < b.x + b.w - 1 && b.x < a.x + a.w - 1 && a.y < b.y + b.h - 1 && b.y < a.y + a.h - 1;

let dwgChecked = false; // DWG の読込エンジンは最初の1回だけ確かめる
async function runOne(browser, v, btn, motion) {
    const run = `${v.name}・ボタン${btn}・動き${motion ? '入' : '切'}`;
    const ctx = await browser.newContext({ viewport: { width: v.width, height: v.height }, hasTouch: v.touch, isMobile: v.touch && v.width < 700,
        reducedMotion: motion ? 'no-preference' : 'reduce', serviceWorkers: 'block' });
    // 安全のヘッダー（CSP）に止められた所を集める（v5.56）
    await ctx.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', (e) => window.__csp.push(`${e.violatedDirective} ${e.blockedURI}`)); });
    await ctx.addInitScript(({ btn, motion }) => {
        try {
            localStorage.setItem('cad_display_prefs', JSON.stringify({ btnSize: btn, motion: motion ? 'on' : 'off' }));
            localStorage.setItem('cad_guide', JSON.stringify({ welcome: 'never', tours: {}, hintsMode: 'off', hintCounts: {}, tips: {} }));
        } catch { /* 使えなくても続ける */ }
    }, { btn, motion });
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push('pageerror: ' + e.message));
    page.on('console', (m) => { if (m.type() === 'error' && !/favicon|ERR_|net::|Failed to load resource/.test(m.text())) errs.push('console.error: ' + m.text().slice(0, 200)); });
    page.on('response', (r) => { if (r.status() >= 400 && r.url().startsWith(`http://127.0.0.1:${PORT}`)) errs.push(`読み込めないファイル ${r.status()}: ${r.url().replace(`http://127.0.0.1:${PORT}`, '')}`); });
    const resp = await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'load' });
    const csp = resp && resp.headers()['content-security-policy'];
    const scriptSrc = ((csp || '').match(/script-src ([^;]*)/) || [])[1] || '';
    if (!csp || !/connect-src 'self'[^;]*https:\/\/api\.anthropic\.com/.test(csp) || !/frame-ancestors 'none'/.test(csp) || /https?:|\*/.test(scriptSrc)) fail(run, `安全のヘッダー（CSP）が付いていない・よそのスクリプトを許しています: ${csp || 'なし'}`);
    await page.waitForTimeout(900);
    const shot = (n) => page.screenshot({ path: path.join(OUT, `${v.name}-${btn}-${motion ? 'm' : 'r'}-${n}.png`) });
    const vw = v.width, vh = v.height;

    // ---- 1. 基本の配置 ----
    const parts = {};
    for (const s of ['#top-bar', '#toolbar', '#status-bar']) parts[s] = await rectOf(page, s);
    for (const [s, r] of Object.entries(parts)) {
        if (!r) { fail(run, `${s} が見えません`); continue; }
        if (!inside(r, vw, vh)) fail(run, `${s} が画面からはみ出しています ${JSON.stringify(r)}`);
    }
    if (overlap(parts['#top-bar'], parts['#status-bar'])) fail(run, '上のバーと下の欄が重なっています');
    if (overlap(parts['#toolbar'], parts['#status-bar'])) fail(run, '左のツールバーと下の欄が重なっています');
    const hScroll = await page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
    if (hScroll > 1) fail(run, `横にスクロールできてしまいます（${hScroll}px）`);
    // 円を座標で描く（v5.58）: 円のコマンドの下のバーが出ていても、作図設定の「📍 この座標に円を描く」が隠れずに押せる
    const cgo = await page.evaluate(async () => {
        // 別窓（変換の図）を一度作ったあとでも効く（v5.58.2: 別窓の側がパネルの高さを消していた）
        if (typeof _helmView === 'function') { try { _helmView(); } catch { /* 無ければそのまま */ } }
        closePropertyPanel(); resetCommand(); processCommand('C');
        await new Promise((r) => setTimeout(r, 600)); // パネルが出る動きのあとの測り直し（420ms）を待つ
        const go = document.getElementById('circle-coord-go'); if (!go) return 'ボタンが無い';
        go.scrollIntoView({ block: 'nearest' }); await new Promise((r) => setTimeout(r, 100));
        const g = go.getBoundingClientRect(), hit = document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2);
        const ok = hit === go || go.contains(hit); resetCommand(); closePropertyPanel(); return ok ? 'ok' : `隠れている（${hit && (hit.id || hit.className)}）`;
    });
    if (cgo !== 'ok') fail(run, `円の「📍 この座標に円を描く」が押せません: ${cgo}`);
    // ポリラインの下のバー（v5.58.4）: ↶ 1つ戻す を足した4つのボタンが画面に収まり、コマンド欄を開いても欄に重ならない
    const plb = await page.evaluate(async () => {
        resetCommand(); processCommand('PLINE'); handlePointInput({ x: 0, y: 0 }, true); handlePointInput({ x: 5, y: 0 }, true);
        const area = document.getElementById('command-line-area'), bar = document.getElementById('fs-dim-actionbar');
        const btns = [...bar.querySelectorAll(':scope > button')].filter((b) => getComputedStyle(b).display !== 'none');
        const names = btns.map((b) => b.textContent.trim());
        await new Promise((r) => setTimeout(r, 500)); // バーの位置の測り直し（420ms）のあと
        const inView = btns.every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 0.5 && r.top >= 0 && r.bottom <= innerHeight + 0.5; });
        // スマホの幅では4つのボタンで幅が広がる: 右下の「⌨ コマンド」「?」を覆わない（覆うと、押したときに ❌ 終了 に当たる）
        const b0 = bar.getBoundingClientRect();
        const covered = ['command-line-area', 'guide-help-btn'].filter((id) => { const el = document.getElementById(id); if (!el || getComputedStyle(el).display === 'none') return false;
            const r = el.getBoundingClientRect(); return r.width > 0 && b0.left < r.right && r.left < b0.right && b0.top < r.bottom && r.top < b0.bottom; });
        const was = area.classList.contains('collapsed');
        if (was) toggleCommandLine();
        await new Promise((r) => setTimeout(r, 500));
        const b = bar.getBoundingClientRect(), c = area.getBoundingClientRect();
        const shown = getComputedStyle(area).display !== 'none' && c.height > 60;
        const clear = !shown || b.bottom <= c.top + 0.5;
        if (was) toggleCommandLine();
        resetCommand();
        await new Promise((r) => setTimeout(r, 300));
        // 別のコマンドに移ったら、ポリラインのボタンは残さない
        processCommand('PLINE'); handlePointInput({ x: 0, y: 0 }, true); processCommand('TRIM');
        await new Promise((r) => setTimeout(r, 50));
        const left = ['pline-close-btn', 'line-undo-btn'].filter((id) => getComputedStyle(document.getElementById(id)).display !== 'none');
        resetCommand();
        return { names, inView, clear, covered, left, bar: [b.top, b.bottom], cmd: [c.top, c.bottom], bar0: [b0.left, b0.top, b0.right, b0.bottom] };
    });
    if (!plb.names.some((n) => n.includes('1つ戻す'))) fail(run, `ポリラインの下のバーに「↶ 1つ戻す」がありません ${JSON.stringify(plb.names)}`);
    if (!plb.inView) fail(run, 'ポリラインの下のバーのボタンが画面からはみ出しています');
    if (!plb.clear) fail(run, `下のバーが、開いたコマンド欄に重なっています ${JSON.stringify(plb)}`);
    if (plb.covered.length) fail(run, `ポリラインの下のバーが、右下のボタンを覆っています ${JSON.stringify(plb.covered)} ${JSON.stringify(plb.bar0)}`);
    if (plb.left.length) fail(run, `別のコマンドに移っても、ポリラインのボタンが残っています ${JSON.stringify(plb.left)}`);
    // 図形を選んでコマンド欄を開いても、選択バーが入力欄に重ならない（v5.58.4）
    const selb = await page.evaluate(async () => {
        resetCommand(); const n0 = entities.length;
        entities.push({ type: 'LINE', layer: currentLayerIndex, color: null, x1: 0, y1: 0, x2: 5, y2: 5 });
        cmdState.selectedIndices = [entities.length - 1]; if (typeof updateSelectionBar === 'function') updateSelectionBar();
        const area = document.getElementById('command-line-area'), sb = document.getElementById('sel-actionbar');
        const was = area.classList.contains('collapsed');
        if (was) toggleCommandLine();
        await new Promise((r) => setTimeout(r, 500));
        const s = sb.getBoundingClientRect(), c = area.getBoundingClientRect();
        const shown = getComputedStyle(sb).display !== 'none' && s.height > 0, open = getComputedStyle(area).display !== 'none' && c.height > 60;
        const ok = !shown || !open || s.bottom <= c.top + 0.5 || s.right <= c.left || s.left >= c.right;
        if (was) toggleCommandLine();
        cmdState.selectedIndices = []; entities.length = n0; if (typeof updateSelectionBar === 'function') updateSelectionBar(); render();
        await new Promise((r) => setTimeout(r, 300));
        return { ok, shown, s: [s.top, s.bottom], c: [c.top, c.bottom] };
    });
    if (!selb.ok) fail(run, `選択バーが、開いたコマンド欄に重なっています ${JSON.stringify(selb)}`);
    // ルーペの 🔍（v5.57）: 下のバーの中にあって、ほかのボタンと重ならず、押すと切り替わる
    const lb = await rectOf(page, '#btn-loupe');
    if (!lb || !inside(lb, vw, vh) || overlap(lb, await rectOf(page, '#btn-area-select')) || overlap(lb, await rectOf(page, '#ucs-label'))) fail(run, `ルーペの 🔍 が下のバーに収まっていません ${JSON.stringify(lb)}`);
    else {
        await page.click('#btn-loupe');
        const off = await page.evaluate(() => !loupeEnabled() && document.getElementById('btn-loupe').getAttribute('aria-pressed') === 'false');
        await page.click('#btn-loupe');
        if (!off || !(await page.evaluate(() => loupeEnabled()))) fail(run, 'ルーペの 🔍 を押しても切り替わりません');
    }
    // 下のバーの座標が、公共座標の長い値でも切れずに収まる（v5.57。🔍 を足した分、狭い画面で切れていた）
    const crd = await page.evaluate(() => { setCoordsDisplay(-12345.678, 23456.789); const c = document.getElementById('coords-display'), sb = document.getElementById('status-bar').getBoundingClientRect(), r = c.getBoundingClientRect();
        return { ok: r.right <= sb.right - 2 && [...c.children].every((e) => e.scrollWidth <= e.clientWidth + 1), r: { l: r.left, rr: r.right, sb: sb.right } }; });
    if (!crd.ok) fail(run, `下のバーの座標が切れています ${JSON.stringify(crd.r)}`);
    // 大きめのスマホの幅（431〜600px）でも切れない（v5.58.2。スマホの組だけで確かめる）
    if (v.width < 430) {
        for (const wv of [440, 480, 520, 600]) {
            await page.setViewportSize({ width: wv, height: vh });
            await page.waitForTimeout(80);
            const c2 = await page.evaluate(() => { setCoordsDisplay(-123456.789, 23456.789); const c = document.getElementById('coords-display'), sb = document.getElementById('status-bar').getBoundingClientRect(), r = c.getBoundingClientRect();
                return { ok: r.right <= sb.right - 2 && r.left >= sb.left && [...c.children].every((e) => e.scrollWidth <= e.clientWidth + 1) && document.scrollingElement.scrollWidth <= innerWidth + 1, r: { l: r.left, rr: r.right, sb: sb.right } }; });
            if (!c2.ok) fail(run, `幅 ${wv} で下のバーの座標が切れています ${JSON.stringify(c2.r)}`);
        }
        await page.setViewportSize({ width: vw, height: vh });
        await page.waitForTimeout(80);
    }
    // スナップの種類のパネル（OSNAP の ▼）が、ふつうの画面・全画面・スマホの横向きで、画面の中に開く（v5.63.1。上に 16px、横向きの全画面では 133px はみ出していた）
    for (const [w, h] of v.width < 430 ? [[vw, vh], [vh, vw]] : [[vw, vh]]) {
        if (w !== vw) { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(80); }
        for (const [mode, id] of [['ふつう', 'btn-osnap-panel'], ['全画面', 'fs-btn-osnap-panel']]) {
            const q = await page.evaluate(({ id, fs }) => {
                document.body.classList.toggle('fullscreen-mode', fs);
                const b = document.getElementById(id), p = document.getElementById('osnap-panel'), br = b.getBoundingClientRect();
                if (!br.width) { document.body.classList.remove('fullscreen-mode'); return { btn: false }; }
                p.style.display = 'none'; b.click(); p.getAnimations().forEach((a) => a.finish()); // 開く動きの途中で測らない
                const r = p.getBoundingClientRect(), shown = getComputedStyle(p).display !== 'none', cover = r.top < br.bottom - 1 && br.top < r.bottom - 1 && r.left < br.right - 1 && br.left < r.right - 1;
                b.click();
                // 全画面の右のボタンの列: どのボタンも画面の中にあり、重ならない（v5.63.1。大きいボタン・横向きで、OSNAP が画面の上に出ていた）
                const cs = fs ? [...document.querySelectorAll('#fs-controls button')].map((e) => { const z = e.getBoundingClientRect(); return { id: e.id, l: z.left, t: z.top, r: z.right, b: z.bottom }; }) : [];
                const out = cs.filter((c) => c.l < 0 || c.t < 0 || c.r > innerWidth || c.b > innerHeight).map((c) => c.id);
                const hit = cs.flatMap((c, i) => cs.slice(i + 1).filter((d) => !/osnap/.test(c.id + d.id) && c.l < d.r - 1 && d.l < c.r - 1 && c.t < d.b - 1 && d.t < c.b - 1).map((d) => c.id + '×' + d.id));
                document.body.classList.remove('fullscreen-mode');
                return { btn: true, shown, cover, out, hit, r: { x: r.x, y: r.y, w: r.width, h: r.height } };
            }, { id, fs: mode === '全画面' });
            if (!q.btn) fail(run, `スナップの ▼ のボタンが見えません（${mode}・${w}×${h}）`);
            else if (q.out.length || q.hit.length) fail(run, `全画面の右のボタンが画面の外にあるか、重なっています（${w}×${h}）${[...q.out, ...q.hit].join(', ')}`);
            else if (!q.shown || q.cover || q.r.h < 100 || !inside(q.r, w, h)) fail(run, `スナップの種類のパネルが画面に収まりません（${mode}・${w}×${h}）${JSON.stringify(q)}`);
        }
        if (w !== vw) { await page.setViewportSize({ width: vw, height: vh }); await page.waitForTimeout(80); }
    }
    // たたんだコマンドのボタンの文字が丸に収まる・OSNAP と ▼ が重ならない（v5.51.1）
    const pill = await page.evaluate(() => { const b = document.getElementById('command-pill'); return { sw: b.scrollWidth, cw: b.clientWidth }; });
    if (pill.sw > pill.cw + 1) fail(run, `たたんだコマンドのボタンの文字が切れています（${pill.sw}px / ${pill.cw}px）`);
    if (overlap(await rectOf(page, '#btn-osnap'), await rectOf(page, '#btn-osnap-panel'))) fail(run, 'OSNAP と ▼ が重なっています');
    // 全体表示で、図面の端が左のツールバー・上のバー・下の欄の下に隠れない（v5.51.1）
    const ext = await page.evaluate(() => {
        entities.length = 0;
        entities.push({ type: 'LINE', layer: 0, color: null, x1: 35000, y1: -12000, x2: 35100, y2: -11900 }, { type: 'LINE', layer: 0, color: null, x1: 35000, y1: -11900, x2: 35100, y2: -12000 });
        if (typeof ensureEntityIds === 'function') ensureEntityIds();
        zoomExtents(true);
        const p = [wcsToScreen(35000, -12000), wcsToScreen(35100, -11900)], c = canvas.getBoundingClientRect();
        const box = { x: c.left + Math.min(p[0].x, p[1].x), y: c.top + Math.min(p[0].y, p[1].y), w: Math.abs(p[1].x - p[0].x), h: Math.abs(p[1].y - p[0].y) };
        entities.length = 0; render();
        return box;
    });
    for (const s of ['#top-bar', '#toolbar', '#status-bar']) if (overlap(ext, parts[s])) fail(run, `全体表示で図面の端が ${s} の下に隠れます`);
    await shot('base');

    // ---- 2. 点の横の ☑確定（指の端末だけ） ----
    if (v.touch) {
        const cv = await rectOf(page, '#cad-canvas, canvas');
        await page.evaluate(() => { entities.length = 0; issueCommand('LINE'); });
        const taps = [[0.5, 0.5], [0.92, 0.2], [0.12, 0.85], [0.5, 0.9]];
        for (const [fx, fy] of taps) {
            const x = Math.round(cv.x + cv.w * fx), y = Math.round(cv.y + cv.h * fy);
            // その場所に図面（canvas）が見えているときだけ（ボタンなどの上なら、そのボタンが押される）
            if (!(await page.evaluate(([px, py]) => { const el = document.elementFromPoint(px, py); return !!el && el.id === 'cad-canvas'; }, [x, y]))) continue;
            await page.touchscreen.tap(x, y);
            await page.waitForTimeout(80);
            const b = await rectOf(page, '#line-float-confirm');
            if (!b) { fail(run, `(${x},${y}) をタップしても点の横の ☑確定 が出ません`); continue; }
            if (!inside(b, vw, vh)) fail(run, `点の横の ☑確定 が画面からはみ出しています（タップ ${x},${y} → ${JSON.stringify(b)}）`);
            const bar = await rectOf(page, '#fs-dim-actionbar');
            if (overlap(b, bar)) fail(run, `点の横の ☑確定 が下のバーと重なっています（タップ ${x},${y}）`);
            const cx = b.x + b.w / 2, cy = b.y + b.h / 2;
            if (Math.hypot(cx - x, cy - y) < 40) fail(run, `点の横の ☑確定 がタップした点に近すぎます（${Math.round(Math.hypot(cx - x, cy - y))}px）`);
        }
        await shot('float');
        await page.waitForTimeout(320);
        const b = await rectOf(page, '#line-float-confirm');
        if (b) {
            await page.touchscreen.tap(Math.round(b.x + b.w / 2), Math.round(b.y + b.h / 2));
            await page.waitForTimeout(80);
            const mode = await page.evaluate(() => cmdState.mode);
            if (mode !== 'WAITING_LINE_P2') fail(run, `点の横の ☑確定 を押しても始点が決まりません（${mode}）`);
        }
        await page.evaluate(() => resetCommand());

        // ---- 3. スナップのシート: 長押し → 滑らせて離す（本物の指の操作） ----
        const ob = await rectOf(page, '#btn-osnap');
        if (ob) {
            const cdp = await ctx.newCDPSession(page);
            const sx = ob.x + ob.w / 2, sy = ob.y + ob.h / 2;
            const before = await page.evaluate(() => !!osnapState.cen);
            await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: sx, y: sy }] });
            await page.waitForTimeout(420);
            const sheet = await rectOf(page, '#snap-sheet');
            await page.waitForTimeout(motion ? 650 : 50);
            const chip = await rectOf(page, '#snap-sheet [data-ss="cen"]');
            if (!sheet || !chip) { fail(run, 'OSNAP の長押しでスナップのシートが開きません'); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); }
            else {
                const sh = await rectOf(page, '#snap-sheet');
                if (!inside(sh, vw, vh, 2)) fail(run, `スナップのシートが画面からはみ出しています ${JSON.stringify(sh)}`);
                // 「点」（v5.63 で足した種類）が、シートの中に収まっている（種類が 13 に増えて段が変わっても）
                for (const key of ['node', 'once:node']) {
                    const nc = await rectOf(page, `#snap-sheet [data-ss="${key}"]`);
                    if (!nc || nc.w < 20 || nc.x < sh.x - 1 || nc.x + nc.w > sh.x + sh.w + 1 || nc.y < sh.y - 1 || nc.y + nc.h > sh.y + sh.h + 1) fail(run, `スナップのシートに「点」が収まっていません（${key}） ${JSON.stringify(nc)}`);
                }
                const cx = chip.x + chip.w / 2, cy = chip.y + chip.h / 2;
                for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: sx + (cx - sx) * i / 6, y: sy + (cy - sy) * i / 6 }] });
                await shot('sheet');
                await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
                await page.waitForTimeout(500);
                const after = await page.evaluate(() => ({ cen: !!osnapState.cen, open: snapSheetIsOpen(), main: !!osnapState.main }));
                if (after.cen === before) fail(run, 'シートで指を滑らせて「中心」の上で離しても切り替わりません');
                if (after.open) fail(run, '切り替えたあと、シートが閉じません');
                if (!after.main) fail(run, '長押しのあと、OSNAP が切れてしまいました');
                await page.evaluate((b0) => { osnapState.cen = b0; }, before);
            }
        }
    }

    // ---- 4. パネルが画面に収まる ----
    for (const [name, fn] of [['オプション', 'showOptionsPanel()'], ['座標一覧', 'showCoordListPanel()'], ['UCS 管理', 'showUcsManager()'], ['円の作図設定（座標で描く）', "resetCommand(); processCommand('C')"], ['画層の色をまとめて変える', "showLayerManagerPanel(); lmBulkColorMode(true); lmBulkPickAll('all')"],
        ['座標表の読み取り結果', "_airead = { files: [], rows: [{ num: '103', name: 'BM-12', x: '-112360.000', y: '123470.500', z: '102.345', unsure: true, why: 'X の 3 が 8 かも', use: true }, { num: '2', name: '', x: '-12350.1O0', y: '23460.000', z: '', unsure: false, why: '', use: true }], unit: 'm', notes: '見出しは X・Y', cost: 0.04, model: 'claude-opus-5-5', mm: false }; aireadRenderReview()"]]) {
        await page.evaluate((f) => { closePropertyPanel(); (0, eval)(f); }, fn);
        await page.waitForTimeout(motion ? 300 : 60);
        const r = await rectOf(page, '#property-panel');
        if (!r) { fail(run, `${name} のパネルが開きません`); continue; }
        if (!inside(r, vw, vh, 2)) fail(run, `${name} のパネルが画面からはみ出しています ${JSON.stringify(r)}`);
    }
    // 一覧の仕上げ（v5.63.2）: 点が多い座標一覧を開いたまま知らせが出ても、パネルに重ならず画面の中にある。X・Y の右端が行でそろう。
    // スマホでは一覧が広い。上のバーの作図画層は、長い名前の頭と後ろが見える（名前そのものは変えない）
    const lp = await page.evaluate(async () => {
        closePropertyPanel();
        const n = entities.length, nl = layers.length, us = undoStack, cur = currentLayerIndex;
        const pts = [{ num: '1', name: 'KBM.No.12+15.500（仮設・再測）', X: -123456.789, Y: 98765.432, z: 1234.567 }, { num: '2', name: 'T', X: 0.001, Y: -0.002, z: null }];
        for (let i = 0; i < 60; i++) pts.push({ num: String(i + 3), name: 'K' + i, X: -100000 + i * 1.234, Y: 50000 + i * 2.345, z: null });
        addSurveyData(pts, []);
        layers.push({ name: '現況平面図_R6補正$0$A-ANNO-DIMS-寸法文字（提出用・第3回変更）', color: '#ffffff', visible: true }); currentLayerIndex = layers.length - 1; initLayers();
        const ls = document.getElementById('layer-select'), lo = ls.options[ls.selectedIndex];
        const layer = { label: lo.getAttribute('label'), text: lo.textContent, shown: ls.getBoundingClientRect().width > 0 };
        showCoordListPanel(); showUndoSnack('点「K1」を消しました');
        await new Promise((r) => setTimeout(r, 200));
        const q = (e) => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; };
        const s = q(document.getElementById('cad-snack')), pp = q(document.getElementById('property-panel')), list = q(document.getElementById('coord-list-rows'));
        const ys = [...document.querySelectorAll('.coord-row .cr-y')].slice(0, 6).map((e) => Math.round(e.getBoundingClientRect().right * 2) / 2);
        const nameH = q(document.querySelector('.coord-row .cr-name')).h;
        hideSnack(); closePropertyPanel();
        entities.length = n; layers.length = nl; currentLayerIndex = cur; undoStack = us; initLayers(); _bumpGeomEpoch(); render();
        return { s, pp, list, ys, nameH, layer };
    });
    if (!inside(lp.s, vw, vh, 1)) fail(run, `知らせが画面からはみ出しています ${JSON.stringify(lp.s)}`);
    if (overlap(lp.s, lp.pp)) fail(run, `知らせが、開いている座標一覧のパネルに重なっています ${JSON.stringify(lp.s)} / ${JSON.stringify(lp.pp)}`);
    if (lp.ys.length < 3 || new Set(lp.ys).size !== 1) fail(run, `座標一覧の Y の右端が、行でそろっていません ${lp.ys.join(', ')}`);
    if (!inside(lp.list, vw, vh, 1) || (vw < 700 && lp.list.h < vh * 0.45)) fail(run, `座標一覧の一覧が狭いか、画面からはみ出しています ${JSON.stringify(lp.list)}`);
    if (lp.nameH > 48) fail(run, `座標一覧の長い点名が 3 行以上に折れています（高さ ${lp.nameH}）`);
    if (lp.layer.shown && (!lp.layer.label || !/^.+….+$/.test(lp.layer.label) || !lp.layer.text.endsWith('第3回変更）'))) fail(run, `上のバーの作図画層の、長い名前の見せ方が違います ${JSON.stringify(lp.layer)}`);
    // 図形の張り合わせ（v5.59）: 動かす図形を別窓に出し、3組を指定した結果のパネルと別窓が画面に収まり、表がはみ出さず、「▶ 動かす」が隠れずに押せる
    const al = await page.evaluate(async () => {
        closePropertyPanel(); resetCommand();
        const n0 = entities.length, u0 = undoStack.length, out = { bad: [] };
        const A = [[200, 200], [260, 200], [260, 240]], B = [[320, 300], [369.52, 333.88], [346.93, 366.89]];
        [[0, 1], [1, 2], [2, 0]].forEach(([i, j]) => entities.push({ type: 'LINE', layer: currentLayerIndex, color: null, x1: A[i][0], y1: A[i][1], x2: A[j][0], y2: A[j][1] }));
        cmdState.selectedIndices = [n0, n0 + 1, n0 + 2];
        processCommand('HALIGN');
        await new Promise((r) => setTimeout(r, 500));
        const sv = document.getElementById('align-view');
        const inView = (r) => r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
        if (!sv || getComputedStyle(sv).display === 'none') out.bad.push('別窓が出ない');
        else {
            if (!inView(sv.getBoundingClientRect())) out.bad.push('別窓が画面の外');
            // 別窓のタップ: 動かす側の点（三角形の頂点）の上を、本物の位置で拾えるか
            const cv = sv.querySelector('canvas').getBoundingClientRect(), s = wcsToSurvey(A[0][0], A[0][1]), q = _alignView().toScreen(s.X, s.Y);
            if (!(q.x > 4 && q.y > 4 && q.x < cv.width - 4 && q.y < cv.height - 4)) out.bad.push('別窓に図形が収まっていない');
            // 別窓のスナップ（v5.59.1）: 線の真ん中の近くは中点に、端点と中点のあいだの線の上は近接点に吸い付く（本物の別窓の大きさ・倍率で）
            const sm = wcsToSurvey((A[0][0] + A[1][0]) / 2, (A[0][1] + A[1][1]) / 2), qm = _alignView().toScreen(sm.X, sm.Y), hm = alignSnapAt(qm.x + 3, qm.y + 3);
            if (!hm || hm.t !== '中点' || hm.x !== 230 || hm.y !== 200) out.bad.push(`別窓で線の中点に吸い付かない（${JSON.stringify(hm)}）`);
            const sn = wcsToSurvey(A[0][0] + 0.22 * (A[1][0] - A[0][0]), A[0][1]), qn = _alignView().toScreen(sn.X, sn.Y), hn = alignSnapAt(qn.x, qn.y - 4);
            if (Math.hypot(qn.x - q.x, qn.y - q.y) > 30 && Math.hypot(qn.x - qm.x, qn.y - qm.y) > 30 && (!hn || hn.t !== '近接点' || Math.abs(hn.y - 200) > 1e-9)) out.bad.push(`別窓で線の上に吸い付かない（${JSON.stringify(hn)}）`);
            _alignTapSource(q.x, q.y);
            if (!_align.sel || !cogoIsPicking()) out.bad.push('別窓のタップで点を拾えない');
            else {
                // 別窓のタップのあと: 別窓が ☑確定 を隠していない（タブレットの幅では、重なるなら別窓をたたむ。v5.59.2）
                await new Promise((r) => setTimeout(r, 400));
                const bar0 = document.getElementById('fs-dim-actionbar'), ok0 = bar0 && bar0.querySelector('button[onclick="dimConfirmPoint()"]');
                if (ok0 && getComputedStyle(sv).display !== 'none') { const sr = sv.getBoundingClientRect(), kr = ok0.getBoundingClientRect();
                    if (!(sr.bottom <= kr.top + 1 || sr.top >= kr.bottom - 1 || sr.right <= kr.left + 1 || sr.left >= kr.right - 1)) out.bad.push('別窓が ☑確定 に重なっている（別窓のタップのあと）'); }
                handlePointInput({ x: B[0][0], y: B[0][1] }, true);
                alignSelectSource({ x: A[1][0], y: A[1][1] }); handlePointInput({ x: B[1][0], y: B[1][1] }, true);
                // 📍 図面で組を指定（v5.59.2）: パネルのボタンを押せて、動かす側の点 → 合わせる先の点 の順に指定でき、☑確定 の帯が画面の中に出る。❌終了 でパネルに戻る
                await new Promise((r) => setTimeout(r, 400));
                const pb = document.getElementById('align-pick-draw');
                if (!pb) out.bad.push('「図面で組を指定」のボタンが無い');
                else {
                    pb.scrollIntoView({ block: 'nearest' }); await new Promise((r) => setTimeout(r, 100));
                    const br = pb.getBoundingClientRect(), bh = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
                    if (!(bh === pb || pb.contains(bh))) out.bad.push(`「図面で組を指定」のボタンが隠れている（${bh && (bh.id || bh.className)}）`);
                    pb.click();
                    await new Promise((r) => setTimeout(r, 400));
                    const bar = document.getElementById('fs-dim-actionbar'), okb = bar && bar.querySelector('button[onclick="dimConfirmPoint()"]');
                    if (!cogoIsPicking() || !/動かす側の点/.test(document.getElementById('command-prompt').textContent)) out.bad.push('図面で動かす側の点を指定する段階にならない');
                    else if (!okb || getComputedStyle(bar).display === 'none' || !inView(okb.getBoundingClientRect())) out.bad.push('☑確定 の帯が出ない・画面の外');
                    else {
                        const sr = sv.getBoundingClientRect(), kr = okb.getBoundingClientRect();
                        if (getComputedStyle(sv).display !== 'none' && !(sr.bottom <= kr.top + 1 || sr.top >= kr.bottom - 1 || sr.right <= kr.left + 1 || sr.left >= kr.right - 1)) out.bad.push('別窓が ☑確定 に重なっている');
                        handlePointInput({ x: A[2][0], y: A[2][1] }, true); handlePointInput({ x: B[2][0], y: B[2][1] }, true);
                        if (!cogoIsPicking()) out.bad.push('組のあと、続けて次の組にならない');
                        // ↶ 1つ戻す（v5.59.3）: 組ができたら帯に出て、画面の中にある。押すと組が1つ減る
                        await new Promise((r) => setTimeout(r, 300));
                        const ubn = document.getElementById('line-undo-btn'), np = _align.pairs.length;
                        if (!ubn || getComputedStyle(ubn).display === 'none' || !inView(ubn.getBoundingClientRect()) || !inView(bar.getBoundingClientRect())) out.bad.push('↶ 1つ戻す が帯に出ない・画面の外');
                        else { ubn.click(); if (_align.pairs.length !== np - 1 || !cogoIsPicking()) out.bad.push('↶ 1つ戻す で組が戻らない'); alignRedoStep(); if (_align.pairs.length !== np) out.bad.push('やり直しで組が戻らない'); }
                    }
                    processCommand('CANCEL');
                    await new Promise((r) => setTimeout(r, 200));
                    const ub2 = document.getElementById('line-undo-btn');
                    if (ub2 && ub2.style.display !== 'none') out.bad.push('指定を終えても ↶ 1つ戻す が残る');
                    const gb = document.getElementById('align-group');
                    if (!gb) out.bad.push('「グループにする」のボタンが無い');
                }
            }
        }
        await new Promise((r) => setTimeout(r, 700));
        const p = document.getElementById('property-panel'), pr = p.getBoundingClientRect();
        out.shown = p.style.display === 'flex';
        if (out.shown) {
            if (!inView(pr)) out.bad.push('パネルが画面の外');
            const tb = document.querySelector('#property-panel .cogo-table');
            if (!tb || document.querySelectorAll('#property-panel .cogo-table tbody tr').length !== 3) out.bad.push('表の行');
            else { const wr = tb.parentElement.getBoundingClientRect(); if (tb.getBoundingClientRect().right > wr.right + 1 && tb.parentElement.scrollWidth <= tb.parentElement.clientWidth + 1) out.bad.push('表がはみ出す'); }
            const go = document.getElementById('align-go');
            if (!go || go.disabled) out.bad.push('動かすボタン');
            else { go.scrollIntoView({ block: 'nearest' }); await new Promise((r) => setTimeout(r, 100)); const g = go.getBoundingClientRect(), hit = document.elementFromPoint(g.left + g.width / 2, g.top + g.height / 2);
                if (!(hit === go || go.contains(hit))) out.bad.push(`動かすボタンが隠れている（${hit && (hit.id || hit.className)}）`); }
            if (sv && getComputedStyle(sv).display !== 'none' && !inView(sv.getBoundingClientRect())) out.bad.push('別窓が画面の外（結果のあと）');
        }
        alignReset(); resetCommand(); closePropertyPanel(); entities.length = n0; undoStack.length = u0; render();
        await new Promise((r) => setTimeout(r, 100));
        if (sv && getComputedStyle(sv).display !== 'none') out.bad.push('やめても別窓が残る');
        return out;
    });
    if (!al.shown) fail(run, '張り合わせ: 組を指定しても結果のパネルが出ません');
    if (al.bad.length) fail(run, `張り合わせ: ${al.bad.join('・')}`);
    // 画層の色をまとめて変える欄（v5.52）: ボタンがパネルの中に収まり、文字が切れない
    const bulkOut = await page.evaluate(() => { const p = document.getElementById('property-panel').getBoundingClientRect();
        return [...document.querySelectorAll('.lm-bulk button, .lm-bulk input')].filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > p.right + 1 || r.left < p.left - 1 || e.scrollWidth > e.clientWidth + 2); }).map((e) => e.textContent.trim() || e.id); });
    if (bulkOut.length) fail(run, `画層の色をまとめて変える欄がはみ出しています: ${bulkOut.join(', ')}`);
    // 求積: 点を順番に指定（v5.62）: パネルのボタンを押せて、指定のあいだ ☑確定・↶ 1つ戻す・⭘ 閉じる・❌終了 が画面の中に並び、⭘ 閉じる で結果のパネルに「ポリラインにする」が出る
    const ar = await page.evaluate(async () => {
        const bad = [], n0 = entities.length, u0 = undoStack.length;
        const inView = (r) => r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1;
        closePropertyPanel(); resetCommand(); showCogoPanel('area');
        await new Promise((r) => setTimeout(r, 400));
        const b = document.getElementById('cogo-area-pts');
        if (!b) bad.push('「点を順番に指定して求積」のボタンが無い');
        else {
            b.scrollIntoView({ block: 'nearest' }); await new Promise((r) => setTimeout(r, 100));
            const br = b.getBoundingClientRect(), hit = document.elementFromPoint(br.left + br.width / 2, br.top + br.height / 2);
            if (!(hit === b || b.contains(hit))) bad.push(`ボタンが隠れている（${hit && (hit.id || hit.className)}）`);
            b.click();
            await new Promise((r) => setTimeout(r, 300));
            if (cmdState.mode !== 'WAITING_DIMCOGO_AREA') bad.push('点を指定する段階にならない');
            else {
                [[200, 200], [260, 200], [260, 240], [200, 240]].forEach(([x, y]) => handlePointInput({ x, y }, true));
                await new Promise((r) => setTimeout(r, 400));
                const bar = document.getElementById('fs-dim-actionbar');
                const btns = ['button[onclick="dimConfirmPoint()"]', '#pline-close-btn', '#line-undo-btn', '#dim-cancel-btn'].map((s) => bar.querySelector(s));
                btns.forEach((x, i) => { if (!x || getComputedStyle(x).display === 'none' || !inView(x.getBoundingClientRect())) bad.push(`帯のボタン ${i + 1} が出ない・画面の外`); });
                if (!inView(bar.getBoundingClientRect())) bad.push('帯が画面の外');
                const ub = document.getElementById('line-undo-btn'); ub.click();
                if (_cogo.areaPick.pts.length !== 3) bad.push('↶ 1つ戻す で点が戻らない');
                cogoAreaRedoStep();
                document.getElementById('pline-close-btn').click();
                await new Promise((r) => setTimeout(r, 500));
                const p = document.getElementById('property-panel'), pr = p.getBoundingClientRect();
                if (p.style.display !== 'flex') bad.push('結果のパネルが出ない');
                else {
                    if (!inView(pr)) bad.push('結果のパネルが画面の外');
                    const pl = document.getElementById('cogo-area-pline');
                    if (!pl) bad.push('「ポリラインにする」が出ない');
                    else { const r = pl.getBoundingClientRect(); if (r.right > pr.right + 1 || r.left < pr.left - 1 || pl.scrollWidth > pl.clientWidth + 2) bad.push('「ポリラインにする」がはみ出す'); pl.click(); if (entities.length !== n0 + 1 || !entities[n0].closed) bad.push('ポリラインが描かれない'); }
                }
                if (document.getElementById('pline-close-btn').style.display !== 'none' || document.getElementById('line-undo-btn').style.display !== 'none') bad.push('終わっても帯のボタンが残る');
            }
        }
        resetCommand(); closePropertyPanel(); _cogo.area = null; _cogo.areaPick = null; entities.length = n0; undoStack.length = u0; _bumpGeomEpoch(); render();
        return bad;
    });
    if (ar.length) fail(run, `求積（点を順番に）: ${ar.join('・')}`);
    // v5.64 の画面: 測点と離れ・設計と実測・文字の検索・クイック選択・引出線のパネルが、中身（長い点名・大きい座標）を入れても画面に収まり、横にはみ出さない
    const nf = await page.evaluate(async () => {
        const bad = [], n0 = entities.length, u0 = undoStack.length, vw = window.innerWidth, vh = window.innerHeight;
        const fits = (name) => {
            const p = document.getElementById('property-panel'), r = p.getBoundingClientRect();
            if (document.getElementById('property-panel-title').textContent !== name) { bad.push(`${name} が開かない`); return; }
            if (r.left < -2 || r.top < -2 || r.right > vw + 2 || r.bottom > vh + 2) bad.push(`${name} が画面からはみ出す ${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}`);
            const c = document.getElementById('property-panel-content');
            if (c && c.scrollWidth > c.clientWidth + 1) bad.push(`${name} の中身が横にはみ出す ${c.scrollWidth} > ${c.clientWidth}`);
        };
        const wait = (ms) => new Promise((r) => setTimeout(r, ms));
        closePropertyPanel(); resetCommand();
        entities.push({ type: 'PLINE', layer: currentLayerIndex, color: null, points: [{ x: 98765.432, y: -123456.789 }, { x: 98865.432, y: -123456.789 }, { x: 98865.432, y: -123406.789 }] });
        for (let i = 0; i < 30; i++) entities.push({ type: 'TEXT', layer: currentLayerIndex, color: null, x: 98765 + i, y: -123450, text: 'KBM.No.12+15.500（仮設・再測）の杭 ' + i, height: 1 });
        ensureEntityIds(); _bumpGeomEpoch();
        cmdState.highlightIdx = n0; showStationPanel(); cogoSlotTyped('SP', '-123459.289,98795.432', 'station'); await wait(80); fits('🛣 測点と離れ');
        if (!/No\.1\+10\.000/.test(document.getElementById('sta-result').textContent)) bad.push('測点と離れ: 公共座標の点の測点が No.1+10.000 にならない');
        stationSetTab('pegs'); stationValInput('offL', '3.5'); stationValInput('offR', '3.5'); await wait(60); fits('🛣 測点と離れ');
        stationSetTab('p2s'); clearSelection(); closePropertyPanel();
        showComparePanel(); compareSetDesignSrc('file');
        compareLoadText('d', '設計_現況平面図_R6補正（提出用・第3回変更）.csv', 'KBM.No.12+15.500（仮設・再測）,-123456.789,98765.432,1234.567\nA2,-123410,98800,10\nT,1,2\n');
        compareLoadText('m', '実測_2026-12-24.sim', 'KBM.No.12+15.500（仮設・再測）,-123456.777,98765.4275,1234.570\nA2,-123410.0205,98800,10.001\nZ9,5,5\n');
        await wait(80); fits('⚖ 設計と実測');
        const tb = document.querySelector('#cmp-result .cmp-table');
        if (!tb) bad.push('設計と実測: 表が出ない');
        compareSetDesignSrc('drawing'); _cmp.file.d = null; _cmp.file.m = null; _cmp.res = null; closePropertyPanel();
        showFindPanel(); findSetQuery('kbm'); await wait(60); fits('🔎 文字の検索・置換');
        if (_find.items.length !== 30) bad.push(`文字の検索: 30 件のはずが ${_find.items.length} 件`);
        findSetQuery(''); closePropertyPanel();
        showQuickSelectPanel(); await wait(40); fits('クイック選択'); closePropertyPanel();
        processCommand('LE'); await wait(40); fits('引出線 設定'); resetCommand(); closePropertyPanel();
        // 一括変更（v5.65）: 長い画層名・値がそろわない図形・条件のボタンを全部出しても、はみ出さない
        layers.push({ name: '現況平面図_道路境界線・構造物（提出用・第3回変更_R6補正）', color: '#ff0000', visible: true });
        entities.push({ type: 'CIRCLE', layer: layers.length - 1, color: '#12ab34', cx: 98770, cy: -123455, radius: 1.25, lt: 'DASHED', lw: 50, gid: 'gg', blockName: 'とても長いブロックの名前_集水桝_蓋付き' });
        ensureEntityIds(); _bumpGeomEpoch();
        selectSetIndexes([n0, n0 + 1, n0 + 2, entities.length - 1]); showBulkPanel(); await wait(60); fits('🎛 一括変更');
        bulkMode('sim'); await wait(60); fits('🎛 一括変更');
        const nb = _bulkSelection().length;
        bulkSet('color', '#00ff00'); await wait(60); fits('🎛 一括変更');
        if (nb < 32 || _bulkSelection().some((i) => entities[i].color !== '#00ff00')) bad.push(`一括変更: 似た図形 ${nb}個 の色がそろわない`);
        document.querySelectorAll('#property-panel-content button').forEach((b) => { if (b.scrollWidth > b.clientWidth + 1) bad.push(`一括変更: ボタンの字が切れる「${b.textContent.trim()}」`); });
        clearSelection(); closePropertyPanel(); layers.pop();
        entities.length = n0; undoStack.length = u0; _bumpGeomEpoch(); render();
        return bad;
    });
    if (nf.length) fail(run, `v5.64 のパネル: ${nf.join('・')}`);
    // 右クリックメニュー（v5.64）: マウスのある PC だけ。画面の端で開いても画面に収まる。Esc で閉じる。指で触る画面では出さない
    {
        const cv = await rectOf(page, '#cad-canvas');
        const isPc = await page.evaluate(() => { closePropertyPanel(); resetCommand(); clearSelection(); return ctxMenuIsPc(); });
        if (!v.touch && !isPc) fail(run, '右クリックメニュー: PC の画面なのに、PC と見なしていません');
        const pts = [[cv.x + cv.w / 2, cv.y + cv.h / 2], [cv.x + cv.w - 6, cv.y + cv.h - 6]];
        for (const [x, y] of pts) {
            await page.mouse.click(x, y, { button: 'right' });
            await page.waitForTimeout(80);
            const m = await page.evaluate(() => { const el = document.getElementById('ctx-menu'); if (!el || el.hidden) return null; const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, n: el.querySelectorAll('button').length }; });
            if (isPc) {
                if (!m) { fail(run, '右クリックしても、メニューが出ません'); break; }
                if (!inside(m, vw, vh, 1)) fail(run, `右クリックメニューが画面からはみ出しています ${JSON.stringify(m)}`);
                if (m.n < 4) fail(run, `右クリックメニューの項目が少なすぎます（${m.n}）`);
                await page.keyboard.press('Escape');
                await page.waitForTimeout(40);
                if (await page.evaluate(() => ctxMenuIsOpen())) fail(run, 'Esc で右クリックメニューが閉じません');
            } else if (m) { fail(run, '指で触る画面なのに、右クリックメニューが出ました'); await page.evaluate(() => ctxMenuClose()); }
        }
        if (isPc) { // コマンドの途中: 右クリックでは終わらず、メニューの「キャンセル」で終わる
            await page.evaluate(() => processCommand('L'));
            await page.mouse.click(pts[0][0], pts[0][1], { button: 'right' });
            await page.waitForTimeout(80);
            const st = await page.evaluate(() => ({ mode: cmdState.mode, open: ctxMenuIsOpen(), first: (document.querySelector('#ctx-menu .ctx-label') || {}).textContent }));
            if (st.mode !== 'WAITING_LINE_P1' || !st.open) fail(run, `作図中の右クリック: メニューが出ない・コマンドが終わった ${JSON.stringify(st)}`);
            await page.evaluate(() => { const b = [...document.querySelectorAll('#ctx-menu .ctx-item')].find((q) => /キャンセル/.test(q.textContent)); if (b) b.click(); });
            if (await page.evaluate(() => cmdState.mode !== 'IDLE' || ctxMenuIsOpen())) fail(run, '右クリックメニューの「キャンセル」で、コマンドが終わりません');
        }
        await page.evaluate(() => { ctxMenuClose(); resetCommand(); clearSelection(); });
    }
    // 種類で絞る（v5.60）: 画層管理のパネルに種類のボタンが収まり、押すとその種類だけになって、上のバーの 👁 に印が付く。「すべて表示」で戻る
    const tv = await page.evaluate(async () => {
        const bad = [], n0 = entities.length, u0 = undoStack.length;
        if (typeof lmBulkColorMode === 'function') lmBulkColorMode(false);
        closePropertyPanel(); resetCommand();
        entities.push({ type: 'LINE', layer: currentLayerIndex, color: null, x1: 0, y1: 0, x2: 10, y2: 0 }, { type: 'CIRCLE', layer: currentLayerIndex, color: null, cx: 5, cy: 5, radius: 2 }, { type: 'ARC', layer: currentLayerIndex, color: null, cx: 5, cy: 5, radius: 3, startAngle: 0, endAngle: 1 },
            { type: 'TEXT', layer: currentLayerIndex, color: null, x: 0, y: 8, text: 'A', height: 1 }, { type: 'POINT', layer: currentLayerIndex, color: null, x: 9, y: 9, name: 'K' }, { type: 'DIMENSION', layer: currentLayerIndex, color: null, subType: 'LINEAR', p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 }, offset: 3 },
            { type: 'HATCH', layer: currentLayerIndex, color: null, target: { type: 'CIRCLE', cx: 5, cy: 5, radius: 1 } });
        _bumpGeomEpoch(); showLayerManagerPanel();
        await new Promise((r) => setTimeout(r, 500));
        const p = document.getElementById('property-panel'), pr = p.getBoundingClientRect(), box = document.getElementById('tv-box');
        if (!box) bad.push('種類のボタンが出ない');
        else {
            const chips = [...box.querySelectorAll('.tv-chip')];
            if (chips.length < 7) bad.push(`種類のボタンが足りない（${chips.length}）`);
            const out = chips.filter((c) => { const r = c.getBoundingClientRect(); return r.right > pr.right + 1 || r.left < pr.left - 1 || c.scrollWidth > c.clientWidth + 2 || r.height < 28; }).map((c) => c.textContent.trim());
            if (out.length) bad.push(`種類のボタンがはみ出す・小さい: ${out.join(', ')}`);
            const line = box.querySelector('.tv-chip[data-tv="line"]');
            line.scrollIntoView({ block: 'nearest' }); await new Promise((r) => setTimeout(r, 100));
            const lr = line.getBoundingClientRect(), hit = document.elementFromPoint(lr.left + lr.width / 2, lr.top + lr.height / 2);
            if (!(hit === line || line.contains(hit))) bad.push(`「線」のボタンが隠れている（${hit && (hit.id || hit.className)}）`);
            line.click();
            await new Promise((r) => setTimeout(r, 300));
            const mine = entities.slice(n0).map((e) => (e.hidden ? 1 : 0)).join('');
            if (mine !== '0111111') bad.push(`線だけにならない（${mine}）`);
            const eye = document.querySelector('button[onclick="toggleLayerPanel()"]');
            if (!eye || !eye.classList.contains('tv-on')) bad.push('👁 に印が付かない');
            const all = document.getElementById('tv-all');
            if (!all) bad.push('「すべて表示」が出ない');
            else { const ar = all.getBoundingClientRect(); if (ar.right > pr.right + 1 || ar.width < 40) bad.push('「すべて表示」がはみ出す'); all.click(); await new Promise((r) => setTimeout(r, 200)); if (entities.slice(n0).some((e) => e.hidden)) bad.push('「すべて表示」で戻らない'); }
            const note = box.querySelector('.tv-note'); if (note && note.scrollWidth > note.clientWidth + 2) bad.push('説明の文が切れる');
        }
        closePropertyPanel(); entities.length = n0; undoStack.length = u0; _bumpGeomEpoch(); typeViewSync(true); render();
        return bad;
    });
    if (tv.length) fail(run, `種類で絞る: ${tv.join('・')}`);
    // 座標表の読み取り結果（v5.55）: 値の欄がパネルに収まり、重ならず、数が切れない（スマホの幅でも X・Y・標高が全部見える）
    const ai = await page.evaluate(() => {
        closePropertyPanel();
        _airead = { files: [], rows: [{ num: '103', name: 'BM-12', x: '-112360.000', y: '123470.500', z: '102.345', unsure: true, why: '確認', use: true }], unit: 'm', notes: '', cost: 0, model: 'claude-opus-5-5', mm: false };
        aireadRenderReview();
        const p = document.getElementById('property-panel').getBoundingClientRect();
        const cells = [...document.querySelectorAll('#airead-review .airead-cell')];
        const bad = cells.filter((e) => { const r = e.getBoundingClientRect(); return r.width < 1 || r.right > p.right + 1 || r.left < p.left - 1 || e.scrollWidth > e.clientWidth + 1; }).map((e) => e.dataset.key);
        for (let i = 0; i < cells.length; i++) for (let j = i + 1; j < cells.length; j++) { const a = cells[i].getBoundingClientRect(), b = cells[j].getBoundingClientRect(); if (a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1) bad.push(cells[i].dataset.key + '×' + cells[j].dataset.key); }
        _airead = null; closePropertyPanel();
        return { n: cells.length, bad };
    });
    if (ai.n !== 5 || ai.bad.length) fail(run, `座標表の読み取り結果の欄が収まりません: ${ai.bad.join(', ') || ai.n + '個'}`);
    // 書き出したあとの知らせ（📤 送る と ☁ Dropbox へ の2つのボタン）が画面に収まる（v5.54）
    const snk = await page.evaluate(async () => {
        localStorage.setItem('cad_dropbox_key', 'uigate1234ab'); closePropertyPanel();
        const oc = HTMLAnchorElement.prototype.click; HTMLAnchorElement.prototype.click = function () {};
        try { await downloadBlob(new Blob(['x']), 'ゲートの確認_とても長い名前の図面ファイル.dxf', undefined, { named: true }); } finally { HTMLAnchorElement.prototype.click = oc; localStorage.removeItem('cad_dropbox_key'); }
        const s = document.getElementById('cad-snack'); if (!s || !s.classList.contains('show')) return { shown: false };
        const r = s.getBoundingClientRect(); const btns = [...s.querySelectorAll('.sn-act')].filter((b) => b.style.display !== 'none').map((b) => { const q = b.getBoundingClientRect(); return { t: b.textContent, x: q.x, y: q.y, w: q.width, h: q.height }; });
        hideSnack(); return { shown: true, r: { x: r.x, y: r.y, w: r.width, h: r.height }, btns };
    });
    if (!snk.shown) fail(run, '書き出したあとの知らせが出ません');
    else {
        if (!inside(snk.r, vw, vh, 2)) fail(run, `書き出したあとの知らせが画面からはみ出しています ${JSON.stringify(snk.r)}`);
        if (!snk.btns.some((b) => b.t === '☁ Dropbox へ')) fail(run, '書き出したあとの知らせに「☁ Dropbox へ」がありません');
        for (const b of snk.btns) if (!inside(b, vw, vh, 2)) fail(run, `知らせのボタン「${b.t}」が画面からはみ出しています`);
    }
    // 座標読取の ＋ は、読んだ点を画面の同じ場所に置いたまま拡大する（v5.52）
    const fsz = await page.evaluate(() => { document.body.classList.add('fullscreen-mode'); const w = screenToWcs(canvas.width * 0.3, canvas.height * 0.6);
        const u = wcsToUcs(w.x, w.y); updateFsCoordTooltip(0, 0, u.x, u.y, null, true); const p0 = wcsToScreen(w.x, w.y); fsZoomIn(); const p1 = wcsToScreen(w.x, w.y);
        document.body.classList.remove('fullscreen-mode'); window._fsZoomAnchor = null; return Math.hypot(p1.x - p0.x, p1.y - p0.y); });
    if (!(fsz < 0.5)) fail(run, `座標読取の ＋ で、読んだ点が動きます（${fsz}px）`);
    await shot('panel');
    await page.evaluate(() => closePropertyPanel());

    // あとから読む部品（Claude の SDK・PDF の表示）が CSP の下でも読める。止められた所が無い
    const lazy = await page.evaluate(async () => { const out = []; try { const k = await window.loadClaudeSdk(); k.z.object({ a: k.z.string() }).safeParse({ a: 'x' }); k.betaZodOutputFormat(k.z.object({ a: k.z.string() })); out.push('claude'); } catch (e) { out.push('claude NG ' + e.message); } try { await window.loadPdfJs(); out.push('pdf'); } catch (e) { out.push('pdf NG ' + e.message); } return out; });
    if (lazy.join() !== 'claude,pdf') fail(run, `あとから読む部品が読めません: ${lazy.join(' / ')}`);
    if (!dwgChecked) {
        dwgChecked = true;
        const dwg = await page.evaluate(async () => { try { const m = await window.loadLibreDwg(); const L = m.LibreDwg || (m.default && m.default.LibreDwg); if (!L || typeof L.create !== 'function') return 'LibreDwg.create が無い'; await L.create(); return 'ok'; } catch (e) { return 'NG ' + (e && e.message || e); } });
        if (dwg !== 'ok') fail(run, `DWG の読込エンジンが動きません（CSP?）: ${dwg}`);
    }
    const viol = await page.evaluate(() => window.__csp || []);
    if (viol.length) fail(run, `CSP に止められました: ${[...new Set(viol)].slice(0, 5).join(' / ')}`);
    if (errs.length) fail(run, 'エラー: ' + [...new Set(errs)].slice(0, 5).join(' / '));
    await ctx.close();
}

const exe = chromePath();
if (!exe) { console.error('✖ Chrome が見つかりません（CHROME_PATH で場所を指定してください）'); process.exit(1); }
const server = await startServer();
const browser = await chromium.launch({ executablePath: exe, headless: true });
const t0 = Date.now();
let runs = 0;
try {
    for (const v of VIEWS) for (const btn of BTN) { await runOne(browser, v, btn, false); runs++; }
    await runOne(browser, VIEWS[1], 'm', true); runs++; // 動き 入（バネ・ポップ）も1回
} finally {
    await browser.close();
    server.kill();
}
const sec = ((Date.now() - t0) / 1000).toFixed(1);
if (failures.length) {
    console.error(`✖ 画面のチェック（G2）: ${failures.length} 件（${runs} 通り・${sec} 秒。画面は .quality/ui/）\n` + failures.map((f) => '  - ' + f).join('\n'));
    process.exit(1);
}
console.log(`✔ 画面のチェック（G2）: ${runs} 通り（幅 ${VIEWS.length} × ボタンの大きさ ${BTN.length} ＋ 動き入）すべて通りました（${sec} 秒。画面は .quality/ui/）`);
