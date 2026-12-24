'use strict';
// 引出線・ストレッチ・プロパティコピー（cad-modify.js。v5.64）。
//   引出線: 矢印の先 → 文字の位置。折れ線・矢印・文字のまとまり。文字は右なら左ぞろえ・左なら右ぞろえ
//   ストレッチ: 範囲の中の点だけ動かす（期待する形は、手で計算した座標）
//   プロパティコピー: 画層・色・線種・線の太さ・文字の高さを写す。↩ 1回でまとめて戻る
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, near } = require('./helpers/load-app.cjs');

describe('引出線・ストレッチ・プロパティコピー', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    beforeEach(() => {
        app.eval(`resetCommand(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }, { name: 'L2', color: '#ff0000', visible: true }); currentLayerIndex = 0; initLayers();
            ucs = { originX: 0, originY: 0, angle: 0 }; window.innerWidth = 1024; view.x = 400; view.y = 300; view.scale = 4; window.areaSelectEnabled = false;
            window.__click = (x, y) => { mouse.wcsX = x; mouse.wcsY = y; const s = wcsToScreen(x, y); mouse.screenX = s.x; mouse.screenY = s.y; snapResult = null; handlePointInput({ x, y }, true); };`);
    });
    const click = (x, y) => app.eval(`__click(${x}, ${y})`);

    describe('引出線（LEADER）', () => {
        it('矢印の先 → 文字の位置。折れ線・矢印・文字が1つのまとまりになり、続けて描ける', () => {
            app.eval(`processCommand('LE')`);
            assert.equal(app.eval(`document.getElementById('property-panel-title').textContent`), '引出線 設定');
            app.eval(`document.getElementById('leader-text').value = '境界杭'; document.getElementById('leader-h').value = '2'; document.getElementById('leader-arrow').value = ''; leaderStart()`);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_DIMLEADER_TIP');
            click(0, 0);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_DIMLEADER_TEXT');
            app.eval('render()'); // 途中の形（黄色の点線）を描いてもエラーにならない
            click(10, 10);
            const list = app.val(`entities.map(e => ({ type: e.type, gid: e.gid, block: e.blockName, pts: e.points, text: e.text, x: e.x, y: e.y, halign: e.halign, valign: e.valign, h: e.height, arrow: e.arrow, target: e.target && e.target.points }))`);
            assert.deepEqual(list.map((e) => e.type), ['PLINE', 'HATCH', 'TEXT']);
            assert.ok(list.every((e) => e.gid === list[0].gid && e.block === '引出線'));
            assert.deepEqual(list[0].pts, [{ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 12, y: 10 }]); // 横の線は文字の高さ（2）
            assert.deepEqual([list[2].text, list[2].halign, list[2].valign, list[2].h, list[2].y], ['境界杭', 'left', 'middle', 2, 10]);
            assert.ok(near(list[2].x, 12.6, 1e-9)); // 横の線の先から、文字の高さの 0.3 倍あける
            // 矢印: 先が矢印の先・長さは文字の高さ（2）
            assert.equal(list[1].arrow, 1);
            assert.deepEqual(list[1].target[0], { x: 0, y: 0 });
            const back = list[1].target.slice(1), mid = { x: (back[0].x + back[1].x) / 2, y: (back[0].y + back[1].y) / 2 };
            assert.ok(near(Math.hypot(mid.x, mid.y), 2, 1e-9), '矢印の長さ');
            assert.ok(near(Math.atan2(mid.y, mid.x), Math.PI / 4, 1e-9), '矢印の向き（折れ線に沿う）');
            assert.equal(app.eval('cmdState.mode'), 'WAITING_DIMLEADER_TIP', '続けて次の引出線');
            app.eval(`processCommand('CANCEL')`);
            assert.equal(app.eval('cmdState.mode'), 'IDLE');
            app.eval('undo()');
            assert.equal(app.eval('entities.length'), 0);
            assert.deepEqual(app.errors(), []);
        });
        it('左に置くと右ぞろえ。文字が空なら矢印と線だけ。UCS が回っていれば、横の線は UCS の X 軸に沿う', () => {
            app.eval(`document.getElementById('leader-text') || processCommand('LE'); document.getElementById('leader-text').value = 'A'; document.getElementById('leader-h').value = '1'; leaderStart()`);
            click(0, 0); click(-10, 5);
            const t = app.val(`(() => { const e = entities.find(q => q.type === 'TEXT'), p = entities.find(q => q.type === 'PLINE'); return { halign: e.halign, x: e.x, end: p.points[2] }; })()`);
            assert.equal(t.halign, 'right'); assert.deepEqual(t.end, { x: -11, y: 5 }); assert.ok(near(t.x, -11.3, 1e-9));
            app.eval(`processCommand('CANCEL'); entities.length = 0; processCommand('LE'); document.getElementById('leader-text').value = ''; leaderStart()`);
            click(0, 0); click(5, 5);
            assert.deepEqual(app.val(`entities.map(e => e.type + (e.points ? e.points.length : ''))`), ['PLINE2', 'HATCH']);
            app.eval(`processCommand('CANCEL'); entities.length = 0; ucs = { originX: 0, originY: 0, angle: Math.PI / 2 }; processCommand('LE'); document.getElementById('leader-text').value = 'B'; document.getElementById('leader-h').value = '2'; leaderStart()`);
            click(0, 0); click(3, 10); // UCS の X 軸は図面の +Y。文字の側は +Y
            const u = app.val(`(() => { const e = entities.find(q => q.type === 'TEXT'), p = entities.find(q => q.type === 'PLINE'); return { rot: e.rotation, end: p.points[2] }; })()`);
            assert.ok(near(u.rot, Math.PI / 2, 1e-12)); assert.ok(near(u.end.x, 3, 1e-9) && near(u.end.y, 12, 1e-9));
            app.eval(`processCommand('CANCEL')`);
            assert.deepEqual(app.errors(), []);
        });
        it('文字の高さが 0・マイナスなら始めない。矢印の先と同じ所を指定しても描かない', () => {
            app.eval(`processCommand('LE'); document.getElementById('leader-h').value = '0'; leaderStart()`);
            assert.equal(app.eval('cmdState.mode'), 'IDLE');
            app.eval(`document.getElementById('leader-h').value = '2'; leaderStart()`);
            click(1, 1); click(1, 1);
            assert.equal(app.eval('entities.length'), 0);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_DIMLEADER_TEXT');
            app.eval(`processCommand('CANCEL')`);
        });
    });

    describe('ストレッチ（STRETCH）', () => {
        beforeEach(() => {
            app.eval(`entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 });
                entities.push({ type: 'RECTANG', layer: 0, color: null, x1: 8, y1: 2, x2: 20, y2: 6 });
                entities.push({ type: 'CIRCLE', layer: 0, color: null, cx: 12, cy: -3, radius: 1 });
                entities.push({ type: 'PLINE', layer: 0, color: null, points: [{ x: 0, y: 8 }, { x: 11, y: 8 }, { x: 11, y: 9 }], closed: false });
                entities.push({ type: 'TEXT', layer: 0, color: null, x: 2, y: 2, text: '外', height: 1 });
                entities.push({ type: 'LINE', layer: 1, color: null, x1: 15, y1: -8, x2: 18, y2: -8 });
                ensureEntityIds(); _bumpGeomEpoch();`);
        });
        it('範囲の中の点だけが動く（線の端・ポリラインの頂点）。長方形の一部はポリラインになり、円は中心が中なら全体が動く', () => {
            app.eval(`processCommand('S')`);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_STRETCH_C1');
            click(9, -5); click(30, 12);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_STRETCH_BASE');
            assert.equal(app.eval('cmdState.stretch.ids.length'), 4);
            click(10, 0); app.eval('render()'); click(15, 3);
            const e = app.val(`entities.map(q => JSON.parse(JSON.stringify(q, (k, v) => (k === 'id' || k === 'color' || k === 'layer') ? undefined : v)))`);
            assert.deepEqual(e[0], { type: 'LINE', x1: 0, y1: 0, x2: 15, y2: 3 });
            assert.deepEqual(e[1], { type: 'PLINE', points: [{ x: 8, y: 2 }, { x: 25, y: 5 }, { x: 25, y: 9 }, { x: 8, y: 6 }], closed: true });
            assert.deepEqual(e[2], { type: 'CIRCLE', cx: 17, cy: 0, radius: 1 });
            assert.deepEqual(e[3].points, [{ x: 0, y: 8 }, { x: 16, y: 11 }, { x: 16, y: 12 }]);
            assert.deepEqual([e[4].x, e[4].y], [2, 2], '範囲の外の文字は動かない');
            assert.deepEqual([e[5].x1, e[5].x2], [15, 18], '範囲の外の線は動かない');
            assert.equal(app.eval('cmdState.mode'), 'IDLE');
            app.eval('undo()');
            assert.deepEqual(app.val(`[entities[0].x2, entities[1].type, entities[2].cx]`), [10, 'RECTANG', 12]);
            assert.deepEqual(app.errors(), []);
        });
        it('目的点は「@X,Y」でも。全部が範囲に入った図形は、そのまま動く（長方形は長方形のまま）', () => {
            app.eval(`processCommand('STRETCH')`);
            click(7, 1); click(21, 7); click(8, 2);
            app.eval(`processCommand('@3,4')`); // 北へ 3・東へ 4
            assert.deepEqual(app.val(`(() => { const r = entities[1]; return [r.type, r.x1, r.y1, r.x2, r.y2]; })()`), ['RECTANG', 12, 5, 24, 9]);
            assert.deepEqual(app.val(`[entities[0].x2, entities[0].y2]`), [10, 0], '線の端（10,0）は範囲の外');
        });
        it('円弧は、片方の端だけが中ならその端が動く。寸法は測った点が動いて値が変わる。非表示の画層は動かさない', () => {
            app.eval(`entities.length = 0;
                entities.push({ type: 'ARC', layer: 0, color: null, cx: 0, cy: 0, radius: 10, startAngle: 0, endAngle: Math.PI / 2, counterclockwise: true });
                entities.push({ type: 'LINE', layer: 1, color: null, x1: 5, y1: 0, x2: 10, y2: 0 });
                ensureEntityIds(); _bumpGeomEpoch(); layers[1].visible = false;
                processCommand('S');`);
            click(8, -2); click(12, 2); click(10, 0); click(12, 0);
            const a = app.val(`entities[0]`);
            const sx = a.cx + a.radius * Math.cos(a.startAngle), sy = a.cy + a.radius * Math.sin(a.startAngle);
            const ex = a.cx + a.radius * Math.cos(a.endAngle), ey = a.cy + a.radius * Math.sin(a.endAngle);
            assert.ok(near(sx, 12, 1e-6) && near(sy, 0, 1e-6), `円弧の始点 ${sx},${sy}`);
            assert.ok(near(ex, 0, 1e-6) && near(ey, 10, 1e-6), `円弧の終点はそのまま ${ex},${ey}`);
            assert.equal(app.eval('entities[1].x2'), 10, '非表示の画層の線は動かない');
            app.eval(`layers[1].visible = true`);
        });
        it('ブロックの測点（挿入点つきの部品）は、挿入点が中なら丸ごと動き、座標一覧の座標も動く。中でなければ形を変えない', () => {
            app.eval(`entities.length = 0;
                entities.push({ type: 'LINE', layer: 0, color: null, x1: -1, y1: 0, x2: 1, y2: 0, ins: { x: 0, y: 0 }, gid: 'b1' }, { type: 'LINE', layer: 0, color: null, x1: 0, y1: -1, x2: 0, y2: 1, ins: { x: 0, y: 0 }, gid: 'b1' },
                    { type: 'TEXT', layer: 0, color: null, x: 1, y: 1, text: 'T-1', height: 1, ins: { x: 0, y: 0 }, gid: 'b1' });
                ensureEntityIds(); _bumpGeomEpoch(); processCommand('S');`);
            click(-3, -3); click(3, 3); click(0, 0); app.eval(`processCommand('@50,100')`); // 北へ 50・東へ 100
            assert.deepEqual(app.val(`entities.map(e => [e.ins.x, e.ins.y])`), [[100, 50], [100, 50], [100, 50]]);
            assert.deepEqual(app.val(`[entities[0].x1, entities[0].x2, entities[1].y1, entities[2].x]`), [99, 101, 49, 101]);
            // 挿入点が範囲の外: 線の端が中にあっても、部品の形は変えない
            assert.equal(app.eval(`stretchEntity(entities[0], { minX: 100.5, minY: 49, maxX: 102, maxY: 51 }, 5, 5, true)`), 0);
        });
        it('測点だけ囲んでも、点名の文字が一緒に動く。写真・メモの PIN は動かさない。範囲の角を座標で打てる', () => {
            app.eval(`entities.length = 0; cogoAddSurveyPoint(0, 0, 'K1'); entities.push({ type: 'PIN', layer: 0, x: 0.2, y: 0.2, memo: 'm' }); ensureEntityIds(); _bumpGeomEpoch();
                window.__lbl = entities.findIndex(e => e.ptLabel); window.__pt = entities.findIndex(e => e.type === 'POINT');`);
            const before = app.val(`[entities[__lbl].x, entities[__lbl].y]`);
            // 角は座標で打つ（ポインターは遠くに置いておく。以前は、打った座標でなくポインターの位置が使われた）
            app.eval(`mouse.wcsX = 500; mouse.wcsY = 500; processCommand('S'); processCommand('-0.3,-0.3')`);
            assert.deepEqual(app.val(`cmdState.stretch.c1`), { x: -0.3, y: -0.3 });
            app.eval(`processCommand('0.3,0.3')`);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_STRETCH_BASE');
            assert.equal(app.eval(`cmdState.stretch.ids.length`), 2, '点と点名の文字（PIN は入れない）');
            app.eval(`processCommand('0,0'); processCommand('@0,10')`);
            assert.deepEqual(app.val(`[entities[__pt].x, entities[__pt].y]`), [10, 0]);
            assert.deepEqual(app.val(`[entities[__lbl].x, entities[__lbl].y]`), [before[0] + 10, before[1]]);
            assert.deepEqual(app.val(`(() => { const p = entities.find(e => e.type === 'PIN'); return [p.x, p.y]; })()`), [0.2, 0.2]);
            assert.deepEqual(app.val(`collectSurveyPoints().map(p => [p.name, p.x, p.y])`), [['K1', 10, 0]]);
            // 点名の文字だけ囲んでも、点が外なら文字は動かさない（名前だけ離れない）
            assert.equal(app.eval(`(() => { const t = entities[__lbl], p = entities[__pt], gx = (t.x - p.x) / 2, gy = (t.y - p.y) / 2; return stretchTargets({ minX: t.x - gx, minY: t.y - gy, maxX: t.x + 5, maxY: t.y + 5 }).length; })()`), 0);
        });
        it('引出線の先だけ動かしても、矢印の形はつぶれず、線の向きに合う。模様つきの塗りつぶしは、全部動くと模様の基点も動く', () => {
            app.eval(`entities.length = 0; processCommand('LE'); document.getElementById('leader-text').value = 'A'; document.getElementById('leader-h').value = '2'; leaderStart()`);
            click(0, 0); click(10, 10); app.eval(`processCommand('CANCEL'); closePropertyPanel();`);
            const shape = (t) => [Math.hypot(t[1].x - t[0].x, t[1].y - t[0].y), Math.hypot(t[2].x - t[0].x, t[2].y - t[0].y), Math.hypot(t[2].x - t[1].x, t[2].y - t[1].y)];
            const s0 = shape(app.val(`entities[1].target.points`));
            app.eval(`processCommand('S')`);
            click(-1, -1); click(1, 1); click(0, 0); app.eval(`processCommand('@-10,0')`); // 矢印の先を南へ 10 → 先は (0,-10)。線は (0,-10)→(10,10)
            const t = app.val(`entities[1].target.points`), s1 = shape(t);
            assert.deepEqual(app.val(`entities[0].points[0]`), { x: 0, y: -10 });
            assert.ok(near(t[0].x, 0, 1e-9) && near(t[0].y, -10, 1e-9), '矢印の先');
            s0.forEach((v, i) => assert.ok(near(v, s1[i], 1e-9), '矢印の形（辺の長さ）が変わらない'));
            const mid = { x: (t[1].x + t[2].x) / 2 - t[0].x, y: (t[1].y + t[2].y) / 2 - t[0].y };
            assert.ok(near(Math.atan2(mid.y, mid.x), Math.atan2(20, 10), 1e-9), '矢印は線の向き');
            app.eval('undo()');
            assert.deepEqual(app.val(`entities[0].points[0]`), { x: 0, y: 0 });
            // 模様つきの塗りつぶし: 輪郭が全部範囲の中 → 移動と同じ結果（模様の基点も動く）
            app.eval(`entities.length = 0; entities.push({ type: 'HATCH', layer: 0, color: null, target: { type: 'PLINE', closed: true, points: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }] },
                pat: { name: 'ANSI31', lines: [{ ang: 45, bx: 1, by: 2, ox: 0, oy: 3, dash: [] }] } }); ensureEntityIds(); _bumpGeomEpoch();
                window.__want = JSON.parse(JSON.stringify(entities[0])); _editXformShape(window.__want, editMoveXform(7, 3));
                stretchEntity(entities[0], { minX: -1, minY: -1, maxX: 5, maxY: 5 }, 7, 3);`);
            assert.deepEqual(app.val(`entities[0].pat`), app.val(`__want.pat`));
            assert.deepEqual(app.val(`entities[0].target.points`), [{ x: 7, y: 3 }, { x: 11, y: 3 }, { x: 11, y: 7 }]);
            // 一部だけ: 輪郭の中の点だけ（模様はそのまま）
            app.eval(`stretchEntity(entities[0], { minX: 10, minY: 6, maxX: 12, maxY: 8 }, 1, 1)`);
            assert.deepEqual(app.val(`entities[0].target.points`), [{ x: 7, y: 3 }, { x: 11, y: 3 }, { x: 12, y: 8 }]);
        });
        it('途中で図形が消えたら、空の ↩ を積まない', () => {
            app.eval(`processCommand('S')`);
            click(9, -1); click(11, 1); click(10, 0);
            const n = app.eval('undoStack.length');
            app.eval(`entities.splice(0, 1); _bumpGeomEpoch();`);
            click(15, 3);
            assert.equal(app.eval('undoStack.length'), n);
            assert.equal(app.eval('cmdState.mode'), 'IDLE');
            assert.deepEqual(app.errors(), []);
        });
        it('範囲に動かせる点が無いときは、囲み直し。stretchEntity は範囲の外なら何も変えない', () => {
            app.eval(`processCommand('S')`);
            click(100, 100); click(120, 120);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_STRETCH_C1');
            app.eval(`processCommand('CANCEL')`);
            assert.equal(app.eval(`stretchEntity(entities[0], { minX: 50, minY: 50, maxX: 60, maxY: 60 }, 5, 5)`), 0);
            assert.equal(app.eval('entities[0].x2'), 10);
            assert.equal(app.eval(`stretchEntity(entities[0], { minX: 9, minY: -1, maxX: 11, maxY: 1 }, 5, 5, true)`), 1);
            assert.equal(app.eval('entities[0].x2'), 10, '数えるだけ（dry）は動かさない');
        });
    });

    describe('プロパティコピー（MATCHPROP）', () => {
        beforeEach(() => {
            app.eval(`entities.push({ type: 'LINE', layer: 1, color: '#00ff00', lt: 'DASHED', lw: 30, x1: 0, y1: 0, x2: 10, y2: 0 });
                entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 5, x2: 10, y2: 5 });
                entities.push({ type: 'CIRCLE', layer: 0, color: '#ff00ff', cx: 20, cy: 5, radius: 2 });
                entities.push({ type: 'TEXT', layer: 0, color: null, x: 0, y: 12, text: 'あ', height: 3 });
                entities.push({ type: 'TEXT', layer: 0, color: null, x: 20, y: 12, text: 'い', height: 1 });
                ensureEntityIds(); _bumpGeomEpoch(); lastParams.matchProps = null;`);
        });
        it('コピー元 → コピー先を次々にタップ。画層・色・線種・線の太さが写り、↩ 1回でまとめて戻る', () => {
            app.eval(`processCommand('MA')`);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_MATCH_SRC');
            click(5, 0);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_MATCH_DST');
            assert.equal(app.eval(`document.getElementById('property-panel-title').textContent`), 'プロパティコピー');
            app.eval('render()');
            click(5, 5); click(22, 5);
            assert.deepEqual(app.val(`[1, 2].map(i => [entities[i].layer, entities[i].color, entities[i].lt, entities[i].lw])`), [[1, '#00ff00', 'DASHED', 30], [1, '#00ff00', 'DASHED', 30]]);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_MATCH_DST', '続けて写せる');
            app.eval(`processCommand('CANCEL'); undo()`);
            assert.deepEqual(app.val(`[1, 2].map(i => [entities[i].layer, entities[i].color, entities[i].lt === undefined, entities[i].lw === undefined])`), [[0, null, true, true], [0, '#ff00ff', true, true]]);
            assert.deepEqual(app.errors(), []);
        });
        it('先に1つ選んでから始めると、それがコピー元。範囲選択でまとめて写せる。スイッチで写すものを選ぶ', () => {
            app.eval(`cmdState.highlightIdx = 0; issueCommand('MATCHPROP')`);
            assert.equal(app.eval('cmdState.mode'), 'WAITING_MATCH_DST');
            app.eval(`matchSetProp('color', false); matchSetProp('lw', false)`);
            assert.equal(app.eval(`cmdExtCall('areaMode', cmdState.mode)`), true);
            app.eval(`cmdExtCall('areaSelect', [1, 2, 0])`);
            assert.deepEqual(app.val(`[1, 2].map(i => [entities[i].layer, entities[i].color, entities[i].lt, entities[i].lw === undefined])`), [[1, null, 'DASHED', true], [1, '#ff00ff', 'DASHED', true]]);
            app.eval(`processCommand('CANCEL'); undo()`);
            assert.equal(app.eval('entities[1].layer'), 0);
        });
        it('途中で ↩ したあとに写した分も、↩ で戻せる（以前は ↩ に入らず、変わったままになった）', () => {
            app.eval(`cmdState.highlightIdx = 0; issueCommand('MA')`);
            click(5, 5);
            app.eval('undo()');
            assert.equal(app.eval('entities[1].layer'), 0, '1 つ目は ↩ で戻る');
            click(22, 5);
            assert.equal(app.eval('entities[2].layer'), 1);
            app.eval(`processCommand('CANCEL'); undo()`);
            assert.deepEqual(app.val(`[entities[2].layer, entities[2].color]`), [0, '#ff00ff'], '↩ のあとに写した分も戻る');
            assert.deepEqual(app.errors(), []);
        });
        it('文字の高さは、文字から文字へだけ写す。同じ性質なら変えない（↩ の記録も増やさない）', () => {
            app.eval(`cmdState.highlightIdx = 3; issueCommand('MA')`);
            click(20.2, 12.3);
            assert.equal(app.eval('entities[4].height'), 3);
            click(5, 5); // 線には高さを写さない（画層・色は同じなので変わらない）
            assert.equal(app.eval('entities[1].height'), undefined);
            const n = app.eval('undoStack.length');
            click(20.2, 12.3); // もう同じ
            assert.equal(app.eval('undoStack.length'), n);
            assert.equal(app.eval(`matchApply(entities[3], entities[3], { layer: true, color: true, lt: true, lw: true, height: true })`), 0);
            app.eval(`processCommand('CANCEL')`);
            assert.deepEqual(app.errors(), []);
        });
    });
});
