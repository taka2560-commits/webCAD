'use strict';
// 測点と離れ（cad-station.js。v5.64）: 中心線（線分・ポリライン）に沿った測点（No.＋追加距離）と、左右の離れ。
//   点 → 測点・測点 → 点・No.杭を並べる の3つ。計算の値そのものは calc-gate.test.cjs で、別の式と照らしている。
//   ここは、パネルの流れ（中心線を選ぶ → 欄に入れる → 結果 → 測点として追加 → ↩）を確かめる。
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

describe('測点と離れ', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    const text = (id) => app.eval(`document.getElementById('${id}').textContent.replace(/\\s+/g, ' ')`);
    beforeEach(() => {
        app.eval(`resetCommand(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            localStorage.setItem('cad_survey_unit', 'm'); window.innerWidth = 1024; view.x = 400; view.y = 300; view.scale = 1;
            _cogo.pick = null; _cogo.slots = {}; _sta.id = null; _sta.rev = false; _sta.tab = 'p2s'; _sta.side = 'right'; _sta.ends = true;
            _sta.vals = { sta0: '0', pitch: '20', sta: '', off: '', offL: '', offR: '', name: '' };
            entities.push({ type: 'PLINE', layer: 0, color: null, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }] });
            ensureEntityIds(); _bumpGeomEpoch();`);
    });

    it('コマンド STA でパネルが開く。線を選んでから始めると、その線が中心線になる', () => {
        app.eval(`processCommand('STA')`);
        assert.equal(text('property-panel-title'), '🛣 測点と離れ');
        assert.match(text('sta-line-info'), /まだ|選んで/);
        app.eval(`closePropertyPanel(); cmdState.highlightIdx = 0; processCommand('STATION')`);
        assert.match(text('sta-line-info'), /150\.000/); // 延長 150m
        assert.deepEqual(app.errors(), []);
    });

    it('中心線をタップで選ぶ（線分・ポリラインだけ）。向きを逆にすると、測点は終点から', () => {
        app.eval(`entities.push({ type: 'CIRCLE', layer: 0, color: null, cx: 300, cy: 300, radius: 5 }); ensureEntityIds(); _bumpGeomEpoch();
            showStationPanel(); stationPickLine();`);
        assert.equal(app.eval('cmdState.mode'), 'WAITING_STATION_LINE');
        app.eval(`(() => { const s = wcsToScreen(305, 300); mouse.screenX = s.x; mouse.screenY = s.y; handlePointInput({ x: 305, y: 300 }, true); })()`);
        assert.equal(app.eval('cmdState.mode'), 'WAITING_STATION_LINE', '円は中心線にできないので、選び直し');
        app.eval(`(() => { const s = wcsToScreen(40, 0); mouse.screenX = s.x; mouse.screenY = s.y; handlePointInput({ x: 40, y: 0 }, true); })()`);
        assert.equal(app.eval('cmdState.mode'), 'IDLE');
        assert.match(text('sta-line-info'), /150\.000/);
        app.eval(`cogoSlotTyped('SP', '0,10', 'station')`); // X=0（北）・Y=10（東）→ 始点から 10m
        assert.match(text('sta-result'), /No\.0\+10\.000/);
        app.eval(`stationReverse()`);
        assert.match(text('sta-result'), /No\.7/); // 逆向きでは 140m ＝ No.7
        assert.deepEqual(app.errors(), []);
    });

    it('点 → 測点: 測点・追加距離・離れ（右／左）と垂線の足。足を測点として追加できる', () => {
        app.eval(`cmdState.highlightIdx = 0; processCommand('STA'); cogoSlotTyped('SP', '-2.5,30', 'station')`);
        const t = text('sta-result');
        assert.match(t, /測点No\.1\+10\.000/); assert.match(t, /追加距離30\.000 m/); assert.match(t, /離れ右 2\.500 m/);
        app.eval(`cogoSlotTyped('SP', '4,30', 'station')`);
        assert.match(text('sta-result'), /離れ左 4\.000 m/);
        app.eval(`stationAddFoot()`);
        const pts = app.val(`collectSurveyPoints().map(p => [p.name, +p.x.toFixed(6), +p.y.toFixed(6)])`);
        assert.deepEqual(pts, [['No.1+10.000', 30, 0]]);
        app.eval(`undo()`);
        assert.equal(app.eval(`collectSurveyPoints().length`), 0);
    });

    it('測点 → 点: 「No.3+12.345」と離れ → 座標。測点として追加（点名は、入れなければ測点の名前）', () => {
        app.eval(`cmdState.highlightIdx = 0; processCommand('STA'); stationSetTab('s2p'); stationValInput('sta', 'No.3+12.345'); stationValInput('off', '2')`);
        const t = text('sta-result');
        assert.match(t, /追加距離72\.345 m/); assert.match(t, /X-2\.000/); assert.match(t, /Y72\.345/);
        app.eval(`stationSetSide('left'); stationValInput('sta', '120')`); // 2本目の辺（北向き）の 20m・左 2m → x 98
        assert.match(text('sta-result'), /X20\.000/); assert.match(text('sta-result'), /Y98\.000/);
        app.eval(`stationAddPoint()`);
        assert.deepEqual(app.val(`collectSurveyPoints().map(p => [+p.x.toFixed(6), +p.y.toFixed(6)])`), [[98, 20]]);
        app.eval(`stationValInput('sta', 'abc')`);
        assert.doesNotMatch(text('sta-result'), /NaN/);
        assert.deepEqual(app.errors(), []);
    });

    it('No.杭を並べる: 間隔ごとの杭と幅杭をまとめて測点に。↩ 1回で全部戻る', () => {
        app.eval(`cmdState.highlightIdx = 0; processCommand('STA'); stationSetTab('pegs')`);
        assert.match(text('sta-result'), /9 点/); assert.match(text('sta-result'), /No\.0 〜 No\.7\+10\.000/);
        app.eval(`stationValInput('offL', '3'); stationValInput('offR', '3')`);
        assert.match(text('sta-result'), /27 点/);
        app.eval(`stationSetEnds(false)`);
        assert.match(text('sta-result'), /24 点/);
        app.eval(`stationAddPegs()`);
        assert.equal(app.eval(`collectSurveyPoints().length`), 24);
        assert.ok(app.val(`collectSurveyPoints().map(p => p.name)`).includes('No.3L'));
        app.eval(`undo()`);
        assert.equal(app.eval(`collectSurveyPoints().length`), 0);
        app.eval(`stationValInput('pitch', '0.01')`); // 多すぎる杭は作らない
        assert.match(text('sta-result'), /多すぎ|上限|2000/);
        assert.deepEqual(app.errors(), []);
    });

    it('一周する線（閉じたポリライン）は、始点・終点の辺を外へ延ばさない。角の外の点は、その角で測る', () => {
        // 左回りの正方形（辺 10）。外の点 (-1,-2) にいちばん近いのは角 (0,0)（√5 = 2.236…）。左回りなので、外は右
        const sq = `stationPath({ type: 'PLINE', closed: true, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] }`;
        const a = app.val(`stationProject(${sq}), { x: -1, y: -2 })`);
        assert.ok(Math.abs(a.d - Math.sqrt(5)) < 1e-12 && Math.abs(a.off - Math.sqrt(5)) < 1e-12, JSON.stringify(a));
        assert.deepEqual([a.s, a.ext], [0, 0]);
        // 中の点 (1,2): 4 本目の辺（x=0。(0,10)→(0,0)）まで 1。左回りの中は左（−）。始点から 30 + 8
        const b = app.val(`stationProject(${sq}), { x: 1, y: 2 })`);
        assert.deepEqual([b.s, b.off, b.ext], [38, -1, 0]);
        // 逆向き（右回り）では、外は左
        const c = app.val(`stationProject(${sq}, true), { x: -1, y: -2 })`);
        assert.ok(c.off < 0 && Math.abs(c.d - Math.sqrt(5)) < 1e-12 && c.ext === 0, JSON.stringify(c));
        // 開いた線は、今までどおり端の辺を延ばす
        const o = app.val(`stationProject(stationPath({ type: 'PLINE', points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] }), { x: -1, y: -2 })`);
        assert.deepEqual([o.s, o.off, o.ext], [-1, 2, -1]);
    });

    it('端そのものの点は「手前・先」にしない（公共座標の丸めの差で「⚠ 終点より先」と出ていた）', () => {
        const bad = app.val(`(() => { let bad = 0, seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
            for(let i = 0; i < 4000; i++) { const a = { x: -123456.789 + rnd() * 100, y: 98765.4 + rnd() * 100 }, b = { x: a.x + rnd() * 200 - 100, y: a.y + rnd() * 200 - 100 };
                if(stationProject([a, b], b).ext !== 0 || stationProject([a, b], a).ext !== 0) bad++; }
            return bad; })()`);
        assert.equal(bad, 0);
        // はっきり外れた点は、今までどおり
        assert.deepEqual(app.val(`[stationProject([{ x: 0, y: 0 }, { x: 10, y: 0 }], { x: 10.001, y: 1 }).ext, stationProject([{ x: 0, y: 0 }, { x: 10, y: 0 }], { x: -0.001, y: 1 }).ext]`), [1, -1]);
    });

    it('No.杭: 同じ名前の杭を 2 つ作らない（端が間隔の倍数から 0.5mm より近いとき）。多すぎる間隔は、並べる前に止める', () => {
        const names = (P, o) => app.val(`stationPegList(${P}, ${o}).list.map(p => p.name)`);
        assert.deepEqual(names(`[{ x: 0, y: 0 }, { x: 40.0003, y: 0 }]`, `{ f: 1, pitch: 20, sta0: 0, ends: true }`), ['No.0', 'No.1', 'No.2']);
        assert.deepEqual(names(`[{ x: 0, y: 0 }, { x: 40, y: 0 }]`, `{ f: 1, pitch: 20, sta0: 19.9997, ends: true }`), ['No.1', 'No.2', 'No.3']);
        assert.deepEqual(names(`[{ x: 0, y: 0 }, { x: 40.0008, y: 0 }]`, `{ f: 1, pitch: 20, sta0: 0, ends: true }`), ['No.0', 'No.1', 'No.2', 'No.2+0.001']); // 0.5mm より離れていれば別の杭
        // 終点が No.2 の 0.3mm 手前: No.2 の杭は、線の終点そのものに置く（線の外へ出さない）
        assert.deepEqual(app.val(`stationPegList([{ x: 0, y: 0 }, { x: 39.9997, y: 0 }], { f: 1, pitch: 20, sta0: 0, ends: false }).list.map(p => [p.name, p.x])`), [['No.0', 0], ['No.1', 20], ['No.2', 39.9997]]);
        const t = Date.now(), r = app.val(`(() => { const r = stationPegList([{ x: 0, y: 0 }, { x: 2000, y: 0 }], { f: 1, pitch: 0.000001, sta0: 0, ends: true, max: 2000 }); return [r.over, r.list.length]; })()`);
        assert.deepEqual(r, [true, 0]);
        assert.ok(Date.now() - t < 500, '細かすぎる間隔で固まらない');
    });

    it('測点の名前: 間隔が 1mm より細かくても合う。「No.3 12」は読まない（No.312 と読んでいた）', () => {
        assert.deepEqual(app.val(`[stationFormat(123.456, 12.3456), stationFormat(24.6912, 12.3456), stationFormat(30, 12.3456), stationFormat(12.345, 12.3456)]`), ['No.10', 'No.2', 'No.2+5.309', 'No.0+12.345']);
        assert.deepEqual(app.val(`['No.3 12', '3 12', 'No.3+ 1 2'].map(t => isNaN(stationParse(t, 20)))`), [true, true, true]);
        assert.deepEqual(app.val(`['no3 + 12.5', 'No. 3+12.345', ' No.3 ', '3 - 5'].map(t => stationParse(t, 20))`), [72.5, 72.345, 60, 55]);
    });

    it('mm の図面でも、長さ・離れは m で出る。図面を入れ替えると、中心線を忘れる', () => {
        app.eval(`localStorage.setItem('cad_survey_unit', 'mm'); entities[0].points = [{ x: 0, y: 0 }, { x: 100000, y: 0 }]; _bumpGeomEpoch();
            cmdState.highlightIdx = 0; processCommand('STA'); cogoSlotTyped('SP', '-2.5,30', 'station')`);
        assert.match(text('sta-result'), /追加距離30\.000 m/); assert.match(text('sta-result'), /離れ右 2\.500 m/);
        app.eval(`render(); resetForNewDrawing()`);
        assert.equal(app.eval('_sta.id'), null);
        assert.deepEqual(app.errors(), []);
    });
});
