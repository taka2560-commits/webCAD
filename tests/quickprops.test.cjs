'use strict';
// 選んだ図形の内容のカード（v5.68）: 選ぶと出る・中身の数・まとまり・いくつも選んだとき・しまう・プロパティ欄との入れ替わり・取り込んだ曲線の「約」
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

describe('選んだ図形の内容のカード', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    beforeEach(() => app.eval(`resetCommand(); clearSelection(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0; resetDisplayPrefs();
        layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }, { name: '境界', color: '#ff0000', visible: true, lt: 'DASHED', lw: 50 });
        localStorage.setItem('cad_survey_unit', 'm'); view.x = 400; view.y = 300; view.scale = 5; view.rotation = 0; window.groupSelectEnabled = true;
        if(!document.getElementById('properties-panel').classList.contains('collapsed')) togglePropertiesPanel();`));
    const put = (js) => app.eval(`entities.push(${js}); ensureEntityIds(); _bumpGeomEpoch();`);
    const pick = (...i) => app.eval(`selectSetIndexes([${i}]); drawEntities(); cmdExtEach('overlay');`);
    // カードの中身 { 見出し: 値 }。出ていなければ null
    const card = () => app.val(`(() => { const b = document.getElementById('quick-props'); if(b.style.display !== 'block') return null;
        const o = { title: b.querySelector('b').textContent }, d = [...b.querySelectorAll('dt')]; d.forEach((t) => { o[t.textContent] = t.nextElementSibling.textContent; }); return o; })()`);

    it('線分: 長さ・方向角・画層・色・線種。選択を外すと消える', () => {
        put(`{ type: 'LINE', layer: 1, color: null, x1: 10, y1: 10, x2: 13, y2: 14 }`);
        assert.equal(card(), null);
        app.eval(`const s = wcsToScreen(11.5, 12); selectEntityAt(s.x, s.y);`);
        assert.deepEqual(card(), { title: '線分', 長さ: '5 m', 方向角: '36°52′12″', 画層: '境界', 色: '画層の色', 線種: '破線（画層）', 線の太さ: '0.50 mm（画層）' });
        app.eval('clearSelection()');
        assert.equal(card(), null);
        assert.deepEqual(app.errors(), []);
    });

    it('種類ごとの値（ポリライン・長方形・円・円弧・楕円・文字・点・寸法・塗り・ピン）', () => {
        put(`{ type: 'PLINE', layer: 0, color: '#ffff00', lt: 'CONTINUOUS', lw: 25, closed: true, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }] },
            { type: 'PLINE', layer: 0, color: null, closed: false, points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }] },
            { type: 'RECTANG', layer: 0, color: null, x1: 5, y1: 5, x2: 1, y2: 2 },
            { type: 'CIRCLE', layer: 0, color: null, cx: 0, cy: 0, radius: 2 },
            { type: 'ARC', layer: 0, color: null, cx: 0, cy: 0, radius: 2, startAngle: 0, endAngle: Math.PI / 2, counterclockwise: false },
            { type: 'ELLIPSE', layer: 0, color: null, cx: 0, cy: 0, rx: 3, ry: 2, rotation: 0 },
            { type: 'TEXT', layer: 0, color: null, x: 0, y: 0, text: '<b>境界</b>', height: 2.5, rotation: Math.PI / 6 },
            { type: 'POINT', layer: 0, color: null, x: 20.5, y: 30.25, z: 1.2, name: 'T-1', num: '7' },
            { type: 'DIMENSION', subType: 'LINEAR', layer: 0, color: null, p1: { x: 0, y: 0 }, p2: { x: 12.345, y: 3 }, offset: 5, dimDir: 'H' },
            { type: 'HATCH', layer: 0, color: null, alpha: 0.3, target: { type: 'RECTANG', x1: 0, y1: 0, x2: 1, y2: 1 } },
            { type: 'PIN', layer: 0, color: null, x: 1, y: 2, text: '杭が浮いている', photos: [] }`);
        const get = (i) => { pick(i); return card(); };
        let c = get(0); assert.deepEqual([c.title, c.面積, c.周長, c.点の数, c.色, c.線種, c.線の太さ], ['ポリライン（閉じた形）', '50.000 ㎡', '30 m', '4', 'この図形だけの色', '実線', '0.25 mm']);
        c = get(1); assert.deepEqual([c.title, c.長さ, c.面積, c.点の数], ['ポリライン', '15 m', undefined, '3']);
        c = get(2); assert.deepEqual([c['横 × 縦'], c.面積, c.周長], ['4 m × 3 m', '12.000 ㎡', '14 m']);
        c = get(3); assert.deepEqual([c.半径, c.直径, c.円周, c.面積], ['2 m', '4 m', '12.566 m', '12.566 ㎡']);
        c = get(4); assert.deepEqual([c.半径, c.弧の長さ, c.中心角], ['2 m', '9.425 m', '270°'], '時計回りの円弧は、残りの側');
        c = get(5); assert.deepEqual([c.半径, c.面積], ['3 m × 2 m', '18.850 ㎡']);
        c = get(6); assert.deepEqual([c.title, c.文字, c.高さ, c.角度], ['文字', '<b>境界</b>', '2.5 m', '30°'], '文字の中の記号は、そのまま文字として出す');
        c = get(7); assert.deepEqual([c.点名, c.点番号, c.座標, c.標高], ['T-1', '7', 'X 30.250\u3000Y 20.500', '1.200 m']);
        c = get(8); assert.deepEqual([c.title, c.値], ['平行寸法', '12.345']);
        c = get(9); assert.deepEqual([c.塗り方, c.透過度], ['べた塗り', '70%']);
        c = get(10); assert.deepEqual([c.title, c.メモ, c.写真], ['写真・メモ', '杭が浮いている', '0枚']);
        assert.deepEqual(app.errors(), []);
    });

    it('mm の図面・表示の単位・寸法の桁に従う', () => {
        put(`{ type: 'RECTANG', layer: 0, color: null, x1: 0, y1: 0, x2: 1500, y2: 2000.4 }`);
        app.eval(`localStorage.setItem('cad_survey_unit', 'mm')`);
        pick(0); assert.deepEqual([card()['横 × 縦'], card().面積], ['1500 mm × 2000 mm', '3.001 ㎡']);
        app.eval(`setDisplayPref('lenUnit', 'm')`); assert.equal(card()['横 × 縦'], '1.5 m × 2 m');
        app.eval(`setDisplayPref('dimDecimals', '3')`); assert.equal(card()['横 × 縦'], '1.500 m × 2.000 m');
    });

    it('取り込んだ曲線（円弧入りのポリライン・スプライン）は「約」を付ける。まっすぐな線だけなら付けない', () => {
        const db = (v) => ({ tables: { LAYER: { entries: [{ name: '0', colorIndex: 7 }] }, BLOCK_RECORD: { entries: [] } }, entities: [{ type: 'LWPOLYLINE', handle: 'A', layer: '0', flag: 0, vertices: v }] });
        app.set('window.__a', db([{ x: 0, y: 0, bulge: 1 }, { x: 10, y: 0 }]));
        app.set('window.__b', db([{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 4 }]));
        app.eval(`entities.push(...convertDwgDatabaseToApp(__a).entities, ...convertDwgDatabaseToApp(__b).entities); ensureEntityIds();`);
        pick(0); assert.match(card().長さ, /^約 15\.70[78] m$/, '半円 15.708 を細かい折れ線にした長さ');
        pick(1); assert.equal(card().長さ, '14 m');
        pick(0, 1); assert.match(card().長さの合計, /^約 29\.70/);
    });

    it('いくつも選んだとき: 数・中身・長さの合計・そろっていない値は「いろいろ」', () => {
        put(`{ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 3, y2: 4 }, { type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 }, { type: 'TEXT', layer: 1, color: null, x: 0, y: 0, text: 'A', height: 1 }`);
        pick(0, 1); assert.deepEqual(card(), { title: '2個を選択', 中身: '線分 2', 長さの合計: '15 m', 画層: '0', 色: '画層の色', 線種: '実線（画層）' });
        pick(0, 1, 2); assert.deepEqual(card(), { title: '3個を選択', 中身: '線分 2・文字 1', 長さの合計: '15 m（2個）', 画層: 'いろいろ', 色: 'いろいろ' });
    });

    it('ブロックは、まとまりの中身と、押した図形の内容。測点は、点の内容', () => {
        put(`{ type: 'LINE', layer: 0, color: null, gid: 'g1', blockName: '記号', x1: 0, y1: 0, x2: 10, y2: 0 }, { type: 'CIRCLE', layer: 0, color: null, gid: 'g1', blockName: '記号', cx: 30, cy: 0, radius: 4 },
            { type: 'POINT', layer: 0, color: null, gid: 'p1', blockName: '測点', x: 50, y: 0, name: 'K1' }, { type: 'TEXT', layer: 0, color: null, gid: 'p1', blockName: '測点', ptLabel: true, x: 51, y: 0, text: 'K1', height: 1 }`);
        const tap = (x, y) => app.eval(`{ const s = wcsToScreen(${x}, ${y}); selectEntityAt(s.x, s.y); }`);
        tap(34, 0); let c = card();
        assert.deepEqual([c.title, c.中身, c.押した図形], ['🧩 記号（2個）', '線分 1・円 1', '円\u3000半径 4 m\u3000直径 8 m']);
        app.eval('clearSelection()'); tap(5, 0); c = card();
        assert.equal(c.押した図形, '線分\u3000長さ 10 m\u3000方向角 90°00′00″', '同じまとまりの、別の図形を押したとき');
        app.eval('clearSelection()'); tap(50, 0); c = card();
        assert.deepEqual([c.title, c.点名, c.座標], ['点・測点', 'K1', 'X 0.000\u3000Y 50.000']);
    });

    it('✕ は今の選択だけしまう。別の図形・選び直しでまた出る。「出さない」にできる', () => {
        put(`{ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 3, y2: 4 }, { type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 }`);
        pick(0); app.eval(`quickPropsClose(); cmdExtEach('overlay')`); assert.equal(card(), null);
        pick(1); assert.equal(card().長さ, '10 m');
        app.eval('quickPropsClose(); clearSelection()'); pick(1); assert.equal(card().長さ, '10 m');
        app.eval(`setDisplayPref('quickProps', 'off'); cmdExtEach('overlay')`); assert.equal(card(), null);
        pick(0); assert.equal(card(), null);
        app.eval(`setDisplayPref('quickProps', 'on'); cmdExtEach('overlay')`); assert.ok(card());
    });

    it('「📋 直す」でプロパティ欄に替わり、閉じるとカードに戻る。いくつも選んでいれば一括変更の窓。コマンド LIST', () => {
        put(`{ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 3, y2: 4 }, { type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 }`);
        const open = () => app.eval(`!document.getElementById('properties-panel').classList.contains('collapsed')`);
        const props = () => app.eval(`document.getElementById('props-content').textContent`);
        pick(0); app.eval('quickPropsEdit()');
        assert.equal(card(), null); assert.ok(open());
        assert.match(props(), /線分/); assert.match(props(), /長さ5 m/); assert.match(props(), /方向角36°52′12″/);
        app.eval('togglePropertiesPanel()'); assert.equal(card().長さ, '5 m');
        pick(0, 1); app.eval('quickPropsEdit()'); assert.match(app.eval(`document.getElementById('property-panel-title').textContent`), /一括変更/); assert.ok(!open());
        app.eval(`closePropertyPanel()`); pick(1); app.eval(`processCommand('LI')`); assert.ok(open()); assert.match(props(), /長さ10 m/);
    });

    it('プロパティ欄で数を直すと、計算して出す値も変わり、入れていた欄は作り直さない', () => {
        put(`{ type: 'CIRCLE', layer: 0, color: null, cx: 0, cy: 0, radius: 5 }, { type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 3, y2: 4 }`);
        const calc = () => app.eval(`document.getElementById('prop-calc').textContent`);
        pick(0); app.eval(`window.__in = document.querySelector('#props-content input[type=number]'); changeEntityPropById(entities[0].id, 'radius', '10')`);
        assert.equal(calc(), '直径20 m円周62.832 m面積314.159 ㎡');
        assert.ok(app.eval(`__in.isConnected`));
        pick(1); app.eval(`changeEntityPropById(entities[1].id, 'x2', '0')`); assert.equal(calc(), '長さ4 m方向角0°00′00″');
    });

    it('小さな角度の円弧でも「約」。使わない最後のふくらみでは付けない。つなぐ順によらず残る', () => {
        const b = Math.tan(11 / 4 * Math.PI / 180);
        const f = (v, c) => app.eval(`bulgeIsUsed(${JSON.stringify(v)}, ${c})`);
        assert.equal(f([{ x: 0, y: 0, bulge: b }, { x: 191, y: 0 }], false), true);
        assert.equal(f([{ x: 0, y: 0 }, { x: 191, y: 0, bulge: b }], false), false);
        assert.equal(f([{ x: 0, y: 0 }, { x: 191, y: 0, bulge: b }], true), true);
        app.set('window.__c', { tables: { LAYER: { entries: [{ name: '0', colorIndex: 7 }] }, BLOCK_RECORD: { entries: [] } }, entities: [{ type: 'LWPOLYLINE', handle: 'A', layer: '0', flag: 0, vertices: [{ x: 0, y: 0, bulge: b }, { x: 191, y: 0 }] }] });
        app.eval(`entities.push(...convertDwgDatabaseToApp(__c).entities); ensureEntityIds();`);
        pick(0); assert.equal(card().長さ, '約 191.294 m', '弦 191m・11° の弧の長さ（直線の 191 ではない）');
        app.eval(`entities.length = 0`);
        put(`{ type: 'PLINE', layer: 0, color: null, closed: false, points: [{ x: 0, y: 0 }, { x: 5, y: 0 }] }, { type: 'PLINE', layer: 0, color: null, closed: false, apx: 1, points: [{ x: 5, y: 0 }, { x: 9, y: 3 }] }`);
        assert.deepEqual(app.val(`[editJoinPlan([0, 1], 1e-6), editJoinPlan([1, 0], 1e-6)].map((p) => p.made[0].entity.apx)`), [1, 1]);
    });

    it('画層の違う線: 実際に描かれる線種・太さで比べる', () => {
        put(`{ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 1, y2: 0 }, { type: 'LINE', layer: 1, color: null, x1: 0, y1: 0, x2: 1, y2: 0 }, { type: 'LINE', layer: 0, color: null, lt: 'Dashed', lw: 50, x1: 0, y1: 0, x2: 1, y2: 0 }`);
        pick(0, 1); assert.deepEqual([card().線種, card().線の太さ], ['いろいろ', 'いろいろ']);
        pick(1, 2); assert.deepEqual([card().画層, card().線種, card().線の太さ], ['いろいろ', '破線', '0.50 mm']);
    });

    it('✕ のあと、最初と最後が同じでも別の組なら出る。まとまりの一部だけ選んだとき・囲んで選んだとき', () => {
        put([0, 1, 2, 3].map((i) => `{ type: 'LINE', layer: 0, color: null, x1: 0, y1: ${i}, x2: 5, y2: ${i}${i ? ", gid: 'g', blockName: '記号'" : ''} }`).join());
        pick(0, 1, 3); app.eval('quickPropsClose()'); assert.equal(card(), null);
        pick(0, 1, 3); assert.equal(card(), null, '同じ組のまま');
        pick(0, 2, 3); assert.ok(card());
        pick(1, 2); assert.deepEqual([card().title, card().押した図形], ['🧩 記号（3個のうち2個）', undefined]);
        pick(1, 2, 3); assert.equal(card().title, '🧩 記号（3個）');
    });

    it('測定の寸法の文字は上書きではない。こわれた図形を選んでも、描画も欄も止まらない', () => {
        put(`{ type: 'DIMENSION', subType: 'ALIGNED', layer: 0, color: null, blockName: '測定', p1: { x: 0, y: 0 }, p2: { x: 3, y: 4 }, offset: 5, textOverride: '5.000' }, { type: 'DIMENSION', subType: 'ALIGNED', layer: 0, color: null, p1: { x: 0, y: 0 }, p2: { x: 3, y: 4 }, offset: 5, textOverride: 'L=5' }`);
        pick(0); assert.ok('値' in card()); pick(1); assert.equal(card()['文字（上書き）'], 'L=5');
        app.eval('entities.length = 0');
        put(`{ type: 'DIMENSION', subType: 'ORDINATE', layer: 0 }, { type: 'LINE', layer: 0, x1: 0 }, { type: 'PLINE', layer: 0 }, { type: 'CIRCLE', layer: 99, cx: 0, cy: 0, radius: NaN }, { type: 'POINT', x: 1, y: 1, z: NaN }, { type: 'TEXT', layer: 0, x: 0, y: 0, text: 12 }, { type: 'HATCH', layer: 0 }`);
        for(let i = 0; i < 7; i++) { app.eval(`cmdState.selectedIndices = []; cmdState.highlightIdx = ${i}; quickPropsUpdate(true);`); assert.doesNotMatch(JSON.stringify(card()), /NaN|undefined|いろいろ|\\u0000/, `${i} 番`); assert.ok(card(), `${i} 番`); }
        app.eval(`cmdState.selectedIndices = [0, 1, 2, 3, 4, 5]; quickPropsUpdate(true)`); assert.ok(card());
        app.eval('clearSelection(); entities.length = 0;');
    });

    it('いくつも選んだまま描き直しても数え直さない。変えたときは、いつも作り直した内容と同じ', () => {
        const spy = `{ window.__n = 0; const f = quickPropsData; window.__f = f; quickPropsData = function (i) { __n++; return f(i); }; }`;
        const g = (seed) => () => (seed = (seed * 16807) % 2147483647) / 2147483647, r = g(568);
        put(Array.from({ length: 12 }, (_, i) => `{ type: '${i % 3 ? 'LINE' : 'CIRCLE'}', layer: ${i % 2}, color: null, x1: ${i}, y1: 0, x2: ${i + 3}, y2: 4, cx: ${i}, cy: 0, radius: ${i + 1} }`).join());
        pick(0, 1, 2, 3); app.eval(spy);
        app.eval(`for(let i = 0; i < 20; i++) cmdExtEach('overlay');`); assert.equal(app.eval('__n'), 0);
        const ops = ['bulkOp', `saveUndo(); entities[1].x2 += 1; delete entities[1].bbox; _bumpGeomEpoch()`, `layers[1].lt = 'CENTER'`, `layers[1].name += 'a'`, `layers[0].lw = 35`, `layers[0].color = '#123456'; updatePropertiesPanel()`, `undo()`, `redo()`, `setDisplayPref('dimDecimals', '2')`, `setDisplayPref('lenUnit', 'mm')`, `resetDisplayPrefs()`, `ucs.angle += 0.1`, `selectSetIndexes([1, 2, 5])`, `selectSetIndexes([1, 4, 5])`, `saveUndo(); entities.splice(2, 1); _bumpGeomEpoch()`];
        for(let k = 0; k < 120; k++) {
            const op = ops[Math.floor(r() * ops.length)];
            app.eval(op === 'bulkOp' ? `changeEntityProp(1, 'color', '#${(100000 + k * 7)}'); updatePropertiesPanel()` : op);
            app.eval(`if(!_qpSelection().length && entities.length > 6) selectSetIndexes([0, 1, 5]); cmdExtEach('overlay')`);
            const same = app.val(`(() => { const i = _qpSelection(), b = document.getElementById('quick-props'); if(!i.length) return b.style.display === 'none'; const t = document.createElement('div'); t.innerHTML = _qpHtml(__f(i)); return b.style.display === 'block' && b.innerHTML === t.innerHTML; })()`);
            assert.ok(same, `${k} 回目 ${op}`);
        }
        app.eval(`quickPropsData = __f; ucs.angle = 0; resetDisplayPrefs();`);
        assert.deepEqual(app.errors(), []);
    });

    it('コマンドの途中・別の図面・↩ では残らない。色や長さを変えると、すぐ変わる', () => {
        put(`{ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 3, y2: 4 }`);
        pick(0); app.eval(`changeEntityProp(0, 'color', '#ff00ff'); changeEntityProp(0, 'x2', '0'); cmdExtEach('overlay')`);
        assert.deepEqual([card().色, card().長さ], ['この図形だけの色', '4 m']);
        app.eval(`undo(); cmdExtEach('overlay')`); if(card()) assert.equal(card().長さ, '5 m');
        pick(0); app.eval(`processCommand('L'); cmdExtEach('overlay')`); assert.equal(card(), null);
        app.eval('resetCommand()'); pick(0); app.eval(`entities.length = 0; clearSelection(); cmdExtEach('overlay')`); assert.equal(card(), null);
        assert.deepEqual(app.errors(), []);
    });
});
