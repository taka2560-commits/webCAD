'use strict';
// レイアウトの PDF（cad-layout-print.js。v5.64）: 見ているレイアウトを、用紙のとおりに PDF にする。
//   ビューポートの中は図面の縮尺（1mm あたりの図面の長さ）のとおり。PDF の座標（pt）は、手で計算した値と照らす（1mm = 72/25.4 pt）。
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, near } = require('./helpers/load-app.cjs');

const PT = 72 / 25.4;

describe('レイアウトの PDF', () => {
    let app;
    before(async () => {
        app = await loadApp();
        app.eval(`entities.push({ type: 'LINE', layer: 0, color: null, x1: 1000, y1: 2000, x2: 1010, y2: 2000 });
            entities.push({ type: 'TEXT', layer: 0, color: null, x: 1005, y: 2005, text: 'モデル', height: 1, halign: 'left', valign: 'bottom' });
            ensureEntityIds(); _bumpGeomEpoch();
            window.__L = makeImportedLayout({ name: 'A3 平面図', order: 1, lim: { x0: 0, y0: 0, x1: 420, y1: 297 },
                ents: [{ type: 'RECTANG', layer: 0, color: null, x1: 10, y1: 10, x2: 410, y2: 287 }, { type: 'TEXT', layer: 0, color: null, x: 300, y: 20, text: '表題', height: 5, halign: 'left', valign: 'bottom' }],
                vps: [layoutViewport({ cx: 200, cy: 150, w: 300, h: 200, vh: 100, t: 0, target: { x: 1005, y: 2000 }, dc: { x: 0, y: 0 } })] });
            cadLayouts = [window.__L]; layoutShow(0);`);
    });
    after(() => app.close());

    it('レイアウトを見ているときの 🖨 印刷は、レイアウトの PDF のパネルを開く（モデルに戻らない）', () => {
        app.eval(`processCommand('PRINT')`);
        assert.equal(app.eval(`document.getElementById('property-panel-title').textContent`), '🖨 レイアウトの PDF');
        assert.equal(app.eval('layoutActive()'), true);
        assert.deepEqual(app.errors(), []);
    });

    it('用紙はレイアウトの大きさ（A3 横）。ビューポートは 1mm ＝ 図面の 0.5（高さ 100 を 200mm に）', () => {
        const job = app.val(`(() => { const j = layoutPrintJob(window.__L, 'raw'); return { W: j.W, H: j.H, n: j.passes.length, mmU: j.passes[0].mmU, sc: j.sc }; })()`);
        assert.deepEqual([job.W, job.H, job.n, job.sc], [420, 297, 2, 1]);
        assert.ok(near(job.mmU, 2, 1e-12)); // 図面の 1 が 2mm
    });

    it('PDF の座標: モデルの線（1000〜1010）は、用紙の 190〜210mm・高さ 150mm に出る', () => {
        const page = app.val(`(() => { const p = layoutPrintPage(); return { W: p.W, H: p.H, content: p.content }; })()`);
        assert.ok(near(page.W, 420 * PT, 1e-9)); assert.ok(near(page.H, 297 * PT, 1e-9));
        const nums = [...page.content.matchAll(/(-?\d+\.?\d*) (-?\d+\.?\d*) m (-?\d+\.?\d*) (-?\d+\.?\d*) l/g)].map((m) => m.slice(1, 5).map(Number));
        const want = [190 * PT, 150 * PT, 210 * PT, 150 * PT];
        assert.ok(nums.some((q) => q.every((v, i) => Math.abs(v - want[i]) < 0.002)), 'モデルの線の位置 ' + JSON.stringify(nums.slice(0, 6)));
        assert.match(page.content, / re\b|h W n|W n/); // ビューポートの形で切り抜く
        // 用紙の枠（10〜410mm）もそのままの大きさで入る
        assert.ok(page.content.includes((10 * PT).toFixed(3)) && page.content.includes((410 * PT).toFixed(3)), '用紙の図形');
    });

    it('A4 に合わせると、全体が用紙に入る倍率（縦・横の小さいほう）で縮む。白黒も選べる', () => {
        const j4 = app.val(`(() => { const j = layoutPrintJob(window.__L, 'A4'); return { W: j.W, H: j.H, sc: j.sc, mmU: j.passes[0].mmU }; })()`);
        assert.deepEqual([j4.W, j4.H], [297, 210]);
        const k = Math.min(297 / 420, 210 / 297);
        assert.ok(near(j4.sc, k, 1e-12)); assert.ok(near(j4.mmU, 2 * k, 1e-12));
        app.eval(`layoutPrintSetFit('A4'); layoutPrintSetColor('mono')`);
        const p = app.val(`(() => { const q = layoutPrintPage(); return { W: q.W, H: q.H }; })()`);
        assert.ok(near(p.W, 297 * PT, 1e-9)); assert.ok(near(p.H, 210 * PT, 1e-9));
        app.eval(`layoutPrintSetFit('raw'); layoutPrintSetColor('color')`);
    });

    it('用紙の大きさが分からないレイアウトは、パネルを開かずに知らせる（例外にしない）', () => {
        assert.equal(app.eval(`layoutPrintJob({ vps: [], ents: [] }, 'raw')`), null);
        assert.equal(app.eval(`layoutPrintJob({ sheet: { x0: 0, y0: 0, x1: 0, y1: 297 }, vps: [], ents: [] }, 'raw')`), null);
        app.eval(`closePropertyPanel(); window.__keepSheet = window.__L.sheet; window.__L.sheet = { x0: 0, y0: 0, x1: 0, y1: 0 }; showLayoutPrintPanel();`);
        assert.notEqual(app.eval(`document.getElementById('property-panel').style.display === 'flex' && document.getElementById('property-panel-title').textContent`), '🖨 レイアウトの PDF');
        app.eval(`window.__L.sheet = window.__keepSheet`);
        assert.deepEqual(app.errors(), []);
    });

    it('PDF を書き出せる。モデルの画面の 🖨 印刷には、レイアウトの PDF への入口が出る', async () => {
        const got = await app.eval(`(async () => { let n = 0; const keep = downloadBlob; downloadBlob = (b) => { n = b.size; }; try { await layoutPrintPdf(false); } finally { downloadBlob = keep; } return n; })()`);
        assert.ok(got > 800, 'PDF の大きさ ' + got);
        app.eval(`layoutShowModel(); showPrintPanel()`);
        assert.equal(app.eval(`document.getElementById('property-panel-title').textContent`), '🖨 印刷・PDF');
        assert.match(app.eval(`document.getElementById('property-panel').textContent`), /A3 平面図 を PDF に/);
        app.eval(`layoutPrintOpen(0)`);
        assert.equal(app.eval('layoutActive()'), true);
        assert.equal(app.eval(`document.getElementById('property-panel-title').textContent`), '🖨 レイアウトの PDF');
        assert.deepEqual(app.errors(), []);
    });
});
