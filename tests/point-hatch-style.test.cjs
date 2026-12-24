'use strict';
// 点の「サイズ」と塗りつぶしの「透過度」（v5.66）: 画面・PDF・DXF・保存・一括変更で効くこと。触っていない図形の見え方は変わらないこと
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('点のサイズ・塗りつぶしの透過度', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    const PAT = `{ name: 'ANSI31', lines: [{ a: Math.PI / 4, bx: 0, by: 0, ox: -2, oy: 2, d: [] }] }`;
    beforeEach(() => app.eval(`resetCommand(); clearSelection(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
        layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }, { name: 'L2', color: '#ff0000', visible: true }); currentLayer = 0;
        localStorage.setItem('cad_survey_unit', 'm'); view.x = 400; view.y = 300; view.scale = 5; view.rotation = 0;
        entities.push({ type: 'POINT', layer: 0, color: null, x: 5, y: 5 });
        entities.push({ type: 'HATCH', layer: 0, color: null, target: { type: 'RECTANG', x1: 0, y1: 0, x2: 10, y2: 10 } });
        entities.push({ type: 'HATCH', layer: 0, color: null, pat: ${PAT}, target: { type: 'PLINE', closed: true, points: [{ x: 20, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 20 }, { x: 20, y: 20 }] } });
        ensureEntityIds(); _bumpGeomEpoch();`));
    // 描いて、点の円の半径・塗りの濃さ・線の濃さを取る
    const draw = () => app.val(`(() => {
        const out = { r: [], fill: [], stroke: [] }, k = { arc: ctx.arc, fill: ctx.fill, stroke: ctx.stroke };
        ctx.arc = (x, y, r) => { out.r.push(r); }; ctx.fill = () => { out.fill.push(+ctx.globalAlpha.toFixed(4)); }; ctx.stroke = () => { out.stroke.push(+ctx.globalAlpha.toFixed(4)); };
        try { ctx.globalAlpha = 1; drawEntities(); } finally { Object.assign(ctx, k); }
        return out; })()`);
    const pdf = () => app.val(`printCompose({ paper: 'A4', orient: 'land', scale: 200, color: 'color' }, { x: 20, y: 10 }, 0, { title: 't', author: '', date: '' })`).content;

    it('触っていない図形は、これまでと同じ（点は半径 1.6px の丸・塗りは画面 50%／紙 30%・模様の線は濃いまま）', () => {
        const d = draw();
        assert.ok(d.r.includes(1.6));
        assert.deepEqual(d.fill, [0.5]);
        assert.ok(d.stroke.every((a) => a === 1));
        const c = pdf();
        assert.match(c, /\/GS1 gs/);
        assert.doesNotMatch(c, /\/A\d+ gs/);
        assert.deepEqual(app.val('[pointSizeOf(entities[0]), hatchTransp(entities[1]), hatchTransp(entities[2])]'), [10, 50, 0]);
    });

    it('プロパティ欄: サイズ・透過度が画面に効く。標準に戻すと項目を消す。↩ で戻る。範囲の外は受け付けない', () => {
        app.eval(`changeEntityProp(0, 'size', '30'); changeEntityProp(1, 'transp', '20'); changeEntityProp(2, 'transp', '60')`);
        const d = draw();
        assert.ok(d.r.some((r) => Math.abs(r - 4.8) < 1e-9), String(d.r));
        assert.deepEqual(d.fill, [0.8]);
        assert.ok(d.stroke.includes(0.4));
        app.eval('undo()');
        assert.equal(app.eval('hatchTransp(entities[2])'), 0);
        app.eval(`changeEntityProp(0, 'size', '10'); changeEntityProp(1, 'transp', '50')`);
        assert.deepEqual(app.val(`['size' in entities[0], 'alpha' in entities[1]]`), [false, false]);
        const u = app.eval('undoStack.length');
        for (const [i, p, v] of [[0, 'size', '0'], [0, 'size', '101'], [0, 'size', ''], [1, 'transp', '-1'], [1, 'transp', '91'], [1, 'transp', 'x']]) app.eval(`changeEntityProp(${i}, '${p}', '${v}')`);
        assert.equal(app.eval('undoStack.length'), u);
        assert.deepEqual(draw().fill, [0.5]);
        assert.deepEqual(app.errors(), []);
    });

    it('プロパティ欄に出る値と名前', () => {
        app.eval(`entities[1].alpha = 0.3; cmdState.highlightIdx = 1; updatePropertiesPanel()`);
        const row = (label) => app.eval(`(() => { const r = [...document.querySelectorAll('#props-content .prop-row')].find((x) => x.textContent.includes('${label}')); return r ? r.querySelector('input').value : null; })()`);
        assert.equal(row('透過度（%）'), '70');
        app.eval(`cmdState.highlightIdx = 0; updatePropertiesPanel()`);
        assert.equal(row('サイズ'), '10');
    });

    it('うっすら表示（非表示の画層）では、その薄さに透過度を重ねる', () => {
        app.eval(`entities[1].layer = 1; layers[1].visible = false; window.ghostLayerMode = true;`);
        try { assert.deepEqual(draw().fill, [+(app.eval('ghostLayerAlpha()') * 0.5).toFixed(4)]); }
        finally { app.eval('window.ghostLayerMode = false;'); }
    });

    it('PDF: 点の印の大きさ・塗りの濃さ。べた塗りは 100%、使った濃さだけを PDF に書く', async () => {
        const arm = (c) => { const m = c.match(/^([\d.]+) ([\d.]+) m ([\d.]+) \2 l [\d.]+ [\d.]+ m [\d.]+ [\d.]+ l S$/m); return m ? +m[3] - +m[1] : NaN; };
        const a0 = arm(pdf());
        assert.ok(Math.abs(a0 - 1.6 * 72 / 25.4) < 0.02, String(a0));
        app.eval(`changeEntityProp(0, 'size', '25'); changeEntityProp(1, 'transp', '0'); changeEntityProp(2, 'transp', '60')`);
        const c = pdf();
        assert.ok(Math.abs(arm(c) - a0 * 2.5) < 0.02);
        assert.match(c, /^\/A100 gs$/m);
        assert.match(c, /^\/A40 gs$/m);
        // 濃さは、透過度を下げるほど濃くなる（途中で逆にならない）
        const pct = app.val(`[90, 80, 60, 51, 50, 49, 30, 10, 0].map((t) => { const h = { type: 'HATCH' }; setHatchTransp(h, t); return hatchPrintPct(h); })`);
        assert.deepEqual([pct[0], pct[4], pct[8]], [6, 30, 100]);
        assert.ok(pct.every((v, i) => !i || v > pct[i - 1]), String(pct));
        app.eval(`window.__pdf = null; pdfBuild({ pages: [{ W: 100, H: 100, content: ${JSON.stringify(c)} }] }, { title: 't' }, false).then((b) => { window.__pdf = Array.from(b.slice(0, 200000)).map((x) => String.fromCharCode(x)).join(''); }, (e) => { window.__pdf = String(e); })`);
        for (let i = 0; i < 40 && !app.eval('window.__pdf'); i++) await wait(25);
        const s = app.eval('window.__pdf');
        assert.match(s, /\/A100 << \/Type \/ExtGState \/ca 1 \/CA 1 >>/);
        assert.match(s, /\/A40 << \/Type \/ExtGState \/ca 0\.4 \/CA 0\.4 >>/);
    });

    it('DXF: 変えた透過度は 440 で書き、読み直すと同じ値。触っていない塗りには書かない', () => {
        app.eval(`changeEntityProp(2, 'transp', '35');
            window.downloadBlob = () => {}; window.__OB = window.Blob; window.Blob = function (parts, opt) { window.__parts = parts; return new window.__OB(parts, opt); }; exportDxf(); window.Blob = window.__OB;`);
        const dxf = app.eval(`window.__parts.map(String).join('')`);
        assert.equal((dxf.match(/^\s*440\r?$/gm) || []).length, 1);
        app.eval(`entities.length = 0; { const p = new window.DxfParser(); const t = window.__parts.map(String).join(''); registerExtraDxfHandlers(p, t); importDxfData(p.parseSync(t), { skipUndo: true, text: t }); }`);
        assert.deepEqual(app.val(`entities.filter((e) => e.type === 'HATCH').map((e) => [!!e.pat, hatchTransp(e), 'alpha' in e])`), [[false, 50, false], [true, 35, true]]);
        assert.deepEqual(app.errors(), []);
    });

    it('一括変更: 点のサイズ・塗りの透過度をまとめて変える（引出線の矢印は変えない）', async () => {
        app.eval(`entities.push({ type: 'POINT', layer: 0, color: null, x: 8, y: 8, size: 20 });
            entities.push({ type: 'HATCH', arrow: 1, layer: 0, color: null, target: { type: 'PLINE', closed: true, points: [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 0, y: 1 }] } });
            ensureEntityIds(); _bumpGeomEpoch(); selectSetIndexes([0, 1, 2, 3, 4]); showBulkPanel();`);
        const v = (id) => app.val(`[document.getElementById('bulk-${id}').value, document.getElementById('bulk-${id}').placeholder]`);
        assert.deepEqual(v('size'), ['', 'いろいろ']);
        assert.deepEqual(v('transp'), ['', 'いろいろ']);
        const set = (id, val) => app.eval(`{ const el = document.getElementById('bulk-${id}'); el.value = '${val}'; bulkSetNum('${id}', el); }`);
        set('transp', '0'); await wait(60);
        assert.deepEqual(app.val('[1, 2, 4].map((i) => hatchTransp(entities[i]))'), [0, 0, 50]);
        assert.deepEqual(v('transp'), ['0', '']);
        set('size', '15'); await wait(60);
        assert.deepEqual(app.val('[0, 3].map((i) => pointSizeOf(entities[i]))'), [15, 15]);
        assert.equal(app.eval('undoStack.length'), 2);
        set('transp', '95'); set('size', '0');
        assert.equal(app.eval('undoStack.length'), 2, '範囲の外は変えない');
        app.eval('undo(); undo()');
        assert.deepEqual(app.val('[pointSizeOf(entities[0]), pointSizeOf(entities[3]), hatchTransp(entities[1])]'), [10, 20, 50]);
        assert.deepEqual(app.errors(), []);
    });

    it('こわれた値（ファイルから）でも描ける', () => {
        app.eval(`entities[0].size = -5; entities[1].alpha = 'x'; entities[2].alpha = 9;`);
        assert.deepEqual(app.val('[pointSizeOf(entities[0]), hatchAlpha(entities[1]), hatchAlpha(entities[2])]'), [10, 0.5, 1]);
        app.eval('entities[0].size = 1e9; entities[1].alpha = -3;');
        assert.deepEqual(app.val('[pointSizeOf(entities[0]), hatchTransp(entities[1])]'), [100, 90]);
    });
});
