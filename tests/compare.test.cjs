'use strict';
// 設計と実測の比べ（cad-compare.js。v5.64）: 点名で突き合わせて、ΔX・ΔY・ずれ・高さの差。
//   差・まとめの値は calc-gate.test.cjs で別の式と照らしている。ここは、ファイルの読み方・パネル・CSV・PDF を確かめる。
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

const SIMA = 'Z00,区画データ,\nA00,\nA01,1,A1,100.012,199.995,10.003,\nA01,2,A2,110.0205,200.000,,\nA01,3,Z9,1,2,,\nA01,4,p9,130.001,200.001,,\nA99,\n';

describe('設計と実測の比べ', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    const text = (id) => app.eval(`document.getElementById('${id}').textContent.replace(/\\s+/g, ' ')`);
    beforeEach(() => {
        app.eval(`resetCommand(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            localStorage.setItem('cad_survey_unit', 'm'); window.innerWidth = 1024;
            _cmp.src = { d: 'drawing', m: 'file' }; _cmp.file = { d: null, m: null }; _cmp.tol = 20; _cmp.sort = 'order'; _cmp.res = null; _cmp.focus = -1;
            cogoAddSurveyPoint(100, 200, 'A1', 10); cogoAddSurveyPoint(110, 200, 'A2'); cogoAddSurveyPoint(120, 200, 'B3', 5); cogoAddSurveyPoint(130, 200, 'ｐ９');`);
    });

    it('ファイルの読み方: SIMA と、「点名,X,Y,Z」「番号,点名,X,Y,Z」の CSV（読めない行は数える）', () => {
        const s = app.val(`compareParsePoints(${JSON.stringify(SIMA)})`);
        assert.equal(s.kind, 'sima'); assert.equal(s.points.length, 4);
        const c = app.val(`compareParsePoints('\\uFEFF点名,X,Y,Z\\nP1,1.5,2.5,3\\n7,P2,10,20\\n"P 3"\\t-1\\t+2\\n\\nx,y\\n')`);
        assert.equal(c.kind, 'csv');
        assert.deepEqual(c.points.map((p) => [p.name, p.X, p.Y, p.z]), [['P1', 1.5, 2.5, 3], ['P2', 10, 20, null], ['P 3', -1, 2, null]]);
        assert.equal(c.skipped, 1); // 「x,y」だけ（見出しの行は、読めない行に数えない）
    });

    it('数だけの 5 列は「番号,点名,X,Y,Z」（アプリの座標 CSV で、点名が数字のとき）。見出しがあれば、その並びで読む', () => {
        // 以前は「点名,X,Y,Z」と読んで、点名=番号・X=点名・Y=本当の X・高さ=本当の Y になり、東へ 30mm のずれが「ずれ 0・ΔH +30」と出た
        const r = app.val(`(() => { const d = compareParsePoints('1,1,100.000,200.000,10.000').points, m = compareParsePoints('1,1,100.000,200.030,10.000').points, x = compareMatch(d, m, 20).rows[0]; return { d: d[0], dS: compareMm(x.dS), over: x.over, dH: x.dH }; })()`);
        assert.deepEqual(r.d, { num: '1', name: '1', X: 100, Y: 200, z: 10 });
        assert.deepEqual([r.dS, r.over, r.dH], [30, true, 0]);
        // 見出しの並び（点番号,点名,X,Y,標高）: 4 列しかない行も、X・Y を取りちがえない
        const h = app.val(`compareParsePoints('点番号,点名,X,Y,標高\\n1,1,100,200\\n2,7,110,210,3\\n3,K3,120,220,').points`);
        assert.deepEqual(h.map((p) => [p.num, p.name, p.X, p.Y, p.z]), [['1', '1', 100, 200, null], ['2', '7', 110, 210, 3], ['3', 'K3', 120, 220, null]]);
        // 数だけの 4 列は「点名,X,Y,Z」・3 列は「点名,X,Y」（座標 CSV の取り込みと同じ決まり）
        assert.deepEqual(app.val(`compareParsePoints('5,100,200,3\\n6,110,210').points.map(p => [p.name, p.X, p.Y, p.z])`), [['5', 100, 200, 3], ['6', 110, 210, null]]);
    });

    it('点名が「A01」の CSV を SIMA と取りちがえない。SIMA は、SIMA の行があるか「A01,番号,点名,X,Y」の形のとき', () => {
        const a = app.val(`compareParsePoints('点名,X,Y,Z\\nA01,100,200,5\\nA02,110,210,6')`);
        assert.equal(a.kind, 'csv');
        assert.deepEqual(a.points.map((p) => [p.name, p.X, p.Y, p.z]), [['A01', 100, 200, 5], ['A02', 110, 210, 6]]);
        const b = app.val(`compareParsePoints('A01,T1,100,200,5')`);
        assert.deepEqual([b.kind, b.points[0].name, b.points[0].X, b.points[0].Y], ['csv', 'T1', 100, 200]);
        assert.equal(app.eval(`compareParsePoints('A01,1,K1,100,200,5,\\nA01,2,K2,1,2,,').kind`), 'sima'); // 見出しの無い SIMA の点の行
        assert.equal(app.eval(`compareParsePoints(${JSON.stringify(SIMA)}).kind`), 'sima');
    });

    it('対応: 名前がぴったり同じ組を先に決める（「a1」が、実測の「A1」を横取りしない）', () => {
        const r = app.val(`compareMatch([{ name: 'a1', X: 0, Y: 0 }, { name: 'A1', X: 50, Y: 50 }], [{ name: 'A1', X: 50, Y: 50 }], 20)`);
        assert.deepEqual(r.rows.map((x) => [x.name, x.dS]), [['A1', 0]]);
        assert.deepEqual(r.onlyDesign, ['a1']);
        // ぴったりが無ければ、今までどおり全角・半角／大文字・小文字ちがいで対応する。並びは設計の順
        const q = app.val(`compareMatch([{ name: 'ｐ９', X: 1, Y: 1 }, { name: 'B', X: 0, Y: 0 }], [{ name: 'b', X: 0, Y: 0.003 }, { name: 'p9', X: 1, Y: 1 }], 20)`);
        assert.deepEqual(q.rows.map((x) => x.name), ['ｐ９', 'B']);
        assert.deepEqual([q.onlyDesign, q.onlyMeas], [[], []]);
    });

    it('パネル: 実測のファイルを読むと、点名で対応して差が出る（実測 − 設計・mm）。許容差の判定・片方だけの点', () => {
        app.eval(`processCommand('COMPARE')`);
        assert.equal(text('property-panel-title'), '⚖ 設計と実測');
        assert.match(text('cmp-result'), /実測のファイル/);
        assert.equal(app.val(`compareLoadText('m', 'jissoku.sim', ${JSON.stringify(SIMA)})`), 4);
        const t = text('cmp-result');
        assert.match(t, /対応した点3 点/); assert.match(t, /許容差を超えた点✕ 1 点/); assert.match(t, /最大20\.5 mm（A2）/); assert.match(t, /高さの最大\+3\.0 mm（A1）/);
        assert.match(t, /○A1\+12\.0-5\.013\.0\+3\.0/); assert.match(t, /✕A2\+20\.50\.020\.5/);
        assert.match(t, /設計だけ（実測に無い） 1点: B3/); assert.match(t, /実測だけ（設計に無い） 1点: Z9/);
        // 全角の「ｐ９」と半角の「p9」は、同じ点として対応する
        assert.deepEqual(app.val(`_cmp.res.rows.map(r => r.name)`), ['A1', 'A2', 'ｐ９']);
        app.eval(`compareSetTol('25')`);
        assert.match(text('cmp-result'), /許容差を超えた点○ なし/);
        app.eval(`compareSetSort('big')`);
        assert.equal(app.eval(`document.querySelector('#cmp-result .cmp-table tbody tr .cmp-name').textContent.trim()`).replace(/^[○✕]\s*/, ''), 'A2');
        app.eval(`compareZoom(0); render()`);
        assert.deepEqual(app.errors(), []);
    });

    it('CSV と PDF: 差は mm、座標は m（細かい差が見えるように、必要なら小数4桁）', async () => {
        app.eval(`showComparePanel(); compareLoadText('m', 'jissoku.sim', ${JSON.stringify(SIMA)})`);
        const csv = app.eval(`compareCsv(_cmp.res, { title: '現場A', design: '図面の測点', meas: 'jissoku.sim', tol: 20 })`);
        const L = csv.split('\r\n');
        assert.ok(L.some((l) => /^A2,110\.000,200\.000,110\.0205,200\.000,\+?20\.5,\+?0\.0,20\.5,,NG|A2,.*110\.0205.*20\.5.*NG/.test(l)), csv);
        assert.ok(L.some((l) => /A1,.*100\.012.*199\.995.*13\.0/.test(l)), csv);
        const doc = app.val(`(() => { const d = comparePdfDoc(_cmp.res, { title: '現場A', design: 'd', meas: 'm', tol: 20 }, '2026/12/24'); return { n: d.pages.length, len: d.pages[0].content.length }; })()`);
        assert.equal(doc.n, 1); assert.ok(doc.len > 500);
        const bytes = await app.eval(`pdfBuild(comparePdfDoc(_cmp.res, { title: 'x', design: 'd', meas: 'm', tol: 20 }, '2026/12/24'), { title: 't' }, false).then(u => u.length)`);
        assert.ok(bytes > 2000);
        // 60点 → 2ページ
        const pages = app.val(`(() => { const d = [], m = []; for(let i = 0; i < 60; i++) { d.push({ name: 'K' + i, X: i, Y: 0, z: null }); m.push({ name: 'K' + i, X: i + 0.001, Y: 0, z: null }); }
            return comparePdfDoc(compareMatch(d, m, 5), { title: '', design: 'd', meas: 'm', tol: 5 }, '2026/12/24').pages.length; })()`);
        assert.equal(pages, 2);
        assert.deepEqual(app.errors(), []);
    });

    const put = `entities.filter(e => e.blockName === '実測の差')`;
    it('図面に差を書く: ΔX・ΔY・距離・ΔH と矢印。超えた点は赤の画層と ×。↩ 1回で戻り、書き直すと入れ替わる（v5.74）', () => {
        app.eval(`showComparePanel(); compareLoadText('m', 'jissoku.sim', ${JSON.stringify(SIMA)})`);
        const n0 = app.eval('entities.length'), u0 = app.eval('undoStack.length');
        app.eval('comparePutToggle()');
        assert.match(text('cmp-put-note'), /3 点に書きます/); assert.equal(app.eval('_cmpPut.ents.length > 0'), true);
        assert.equal(app.eval('entities.length'), n0, '下書きでは図面を変えない');
        app.eval('comparePutWrite()');
        const T = app.val(`${put}.filter(e => e.type === 'TEXT').map(e => [e.text, layers[e.layer].name])`);
        ['ΔX +12.0', 'ΔY -5.0', '距離 13.0', 'ΔH +3.0'].forEach((t) => assert.ok(T.some((q) => q[0] === t && q[1] === '実測の差'), t));
        assert.ok(T.some((q) => q[0] === '距離 20.5 ×' && q[1] === '実測の差_超過'));
        assert.ok(T.some((q) => /許容差 20 mm/.test(q[0])) && T.some((q) => /矢印は、ずれを \d+ 倍/.test(q[0])));
        assert.ok(!T.some((q) => q[0] === 'A1'), '設計が図面の測点なら、点名は初めは書かない');
        assert.equal(app.eval('collectSurveyPoints().length'), 4, '測点は増えない');
        const n1 = app.eval('entities.length');
        app.eval(`compareSetTol('25'); comparePutToggle(); comparePutSet('name', true); comparePutSet('h', '0.5'); comparePutSet('mag', '0'); document.getElementById('cmp-put-h').value = '0.5'; document.getElementById('cmp-put-mag').value = '0'; comparePutWrite()`);
        assert.deepEqual(app.val(`[${put}.some(e => e.type === 'LINE'), ${put}.some(e => layers[e.layer].name === '実測の差_超過'), ${put}.some(e => e.text === 'A1'), ${put}.every(e => e.height === 0.5)]`), [false, false, true, true]);
        app.eval('undo()'); assert.equal(app.eval('entities.length'), n1);
        app.eval('undo()'); assert.deepEqual(app.val('[entities.length, undoStack.length]'), [n0, u0]);
        app.eval(`_cmpPut.name = null; _cmpPut.h = ''; _cmpPut.mag = ''`);
        assert.deepEqual(app.errors(), []);
    });

    it('図面に差を書く: 超えた点だけ・消す・まちがった欄では何も書かない・隠した画層は出す', () => {
        app.eval(`showComparePanel(); compareLoadText('m', 'jissoku.sim', ${JSON.stringify(SIMA)}); comparePutToggle(); comparePutOnly('over'); comparePutWrite()`);
        assert.deepEqual(app.val(`${put}.filter(e => /^距離/.test(e.text || '')).map(e => e.text)`), ['距離 20.5 ×']);
        app.eval(`layers.find(l => l.name === '実測の差_超過').visible = false; comparePutToggle(); comparePutWrite()`);
        assert.equal(app.eval(`layers.find(l => l.name === '実測の差_超過').visible`), true);
        app.eval('comparePutErase()'); assert.equal(app.eval(`${put}.length`), 0); app.eval('undo()'); assert.ok(app.eval(`${put}.length`) > 0);
        const u = app.eval('undoStack.length');
        app.eval(`_cmpUpdate(); comparePutToggle(); document.getElementById('cmp-put-h').value = '-1'; comparePutSet('h', '-1'); comparePutWrite()`);
        app.eval(`comparePutSet('h', ''); document.getElementById('cmp-put-h').value = ''; document.getElementById('cmp-put-mag').value = 'abc'; comparePutSet('mag', 'abc'); comparePutWrite()`);
        assert.equal(app.eval('undoStack.length'), u);
        app.eval(`comparePutSet('mag', ''); compareSetTol('999'); comparePutWrite()`); // 超えた点なし
        assert.equal(app.eval('undoStack.length'), u);
        app.eval(`compareSetTol('20'); _cmpPut.only = 'all'; _cmpPut.open = false`);
        assert.deepEqual(app.errors(), []);
    });

    it('図面に差を書く: DXF に出して読み直しても、数・画層・矢印が残る。印の消えた前の差があれば、消さずに知らせる', () => {
        app.eval(`showComparePanel(); compareLoadText('m', 'jissoku.sim', ${JSON.stringify(SIMA)}); comparePutToggle(); comparePutWrite()`);
        const list = `entities.filter(e => /^実測の差/.test((layers[e.layer] || {}).name || '') && e.type === 'TEXT').map(e => layers[e.layer].name + ':' + e.text).sort()`, was = app.val(list);
        app.eval(`(() => { const keep = window.downloadBlob, B = window.Blob; window.downloadBlob = () => {}; window.Blob = function (p, o) { window.__parts = p; return new B(p, o); }; try { exportDxf(); } finally { window.Blob = B; window.downloadBlob = keep; }
            window.__t = window.__parts.join(''); entities.length = 0; const p = new window.DxfParser(); registerExtraDxfHandlers(p, window.__t); importDxfData(p.parseSync(window.__t), { skipUndo: true, text: window.__t }); })()`);
        assert.deepEqual(app.val(list), was); assert.ok(was.length > 10);
        assert.deepEqual(app.val(`['LINE', 'HATCH'].map(t => entities.filter(e => e.type === t && /^実測の差/.test(layers[e.layer].name)).length)`), [3, 3], '3点（A1・A2・ｐ９）の矢印');
        const n = app.eval('entities.length');
        app.eval(`showComparePanel(); if(!_cmpPut.open) comparePutToggle()`);
        assert.match(text('cmp-put-note'), /DXF などから読んだ図形/);
        app.eval('comparePutWrite(); undo()'); assert.equal(app.eval('entities.length'), n, '読み込んだ図形は消さない');
        assert.deepEqual(app.errors(), []);
    });

    it('図面に差を書く: どの向きの矢印とも、文字は重ならない（UCS を回していても）', () => {
        const bad = app.val(`(() => { const out = []; for(const a of [0, 0.7]) for(let d = 0; d < 360; d += 3) {
            const t = d * Math.PI / 180, r = { name: 'P', d: { X: 0, Y: 0 }, dX: 0.02 * Math.cos(t), dY: 0.02 * Math.sin(t), dS: 0.02, dH: 0.001, over: false }, ux = { x: Math.cos(a), y: Math.sin(a) };
            const E = comparePutEntities([r], { h: 1, mag: 250, w: { name: true, xy: true, s: true, dh: true }, layer: 0, layerOver: 0, ux, notes: [] }).filter((e) => e.gid && e.text !== '矢印は、ずれを 250 倍にして描いています'), l = E.find((e) => e.type === 'LINE');
            E.filter((e) => e.type === 'TEXT').forEach((e) => { const w = _cogoTextW(e.text, 1), s = e.halign === 'left' ? 1 : -1; for(let k = 0; k <= 50; k++) { const x = l.x2 * k / 50 - e.x, y = l.y2 * k / 50 - e.y, u = (x * ux.x + y * ux.y) * s, v = -x * ux.y + y * ux.x; if(u > 0 && u < w && Math.abs(v) < 0.5) { out.push([a, d, e.text]); break; } } }); } return out; })()`);
        assert.deepEqual(bad, []);
    });

    it('設計もファイルにできる。図面を入れ替えると、前の図面の測点との結果は残さない（開いたファイルは残す）', () => {
        app.eval(`showComparePanel(); compareSetDesignSrc('file'); compareLoadText('d', 'sekkei.csv', 'A1,100,200,10\\nA2,110,200\\n'); compareLoadText('m', 'jissoku.sim', ${JSON.stringify(SIMA)})`);
        assert.match(text('cmp-result'), /対応した点2 点/);
        app.eval(`compareSetDesignSrc('drawing'); compareZoom(0)`);
        assert.equal(app.eval('_cmp.res.rows.length'), 3);
        app.eval(`entities.length = 0; _bumpGeomEpoch(); resetForNewDrawing()`);
        assert.equal(app.eval('_cmp.res ? _cmp.res.rows.length : 0'), 0);
        assert.equal(app.eval('_cmp.focus'), -1);
        assert.equal(app.eval('!!_cmp.file.m'), true);
        assert.deepEqual(app.errors(), []);
    });
});
