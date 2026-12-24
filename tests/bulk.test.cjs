'use strict';
// 一括変更（cad-bulk.js。v5.65）: 選んだ図形・似た図形の 色・画層・線種・太さ・高さ・半径・表示 をまとめて変える
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('一括変更（似た図形の性質をまとめて変える）', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    const text = (id) => app.eval(`document.getElementById('${id}').textContent.replace(/\\s+/g, ' ')`);
    const sel = () => app.val('_bulkSelection()');
    beforeEach(() => {
        app.eval(`resetCommand(); clearSelection(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }, { name: 'L2', color: '#ff0000', visible: true }, { name: '隠す', color: '#ffffff', visible: false }); currentLayerIndex = 0; initLayers();
            localStorage.setItem('cad_survey_unit', 'm'); window.innerWidth = 1024; view.x = 400; view.y = 300; view.scale = 1;
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 });                    // 0
            entities.push({ type: 'LINE', layer: 0, color: '#ff0000', x1: 0, y1: 5, x2: 10, y2: 5, lt: 'DASHED' }); // 1
            entities.push({ type: 'LINE', layer: 1, color: null, x1: 0, y1: 9, x2: 10, y2: 9 });                    // 2
            entities.push({ type: 'TEXT', layer: 0, color: null, x: 1, y: 1, text: 'A', height: 1 });               // 3
            entities.push({ type: 'TEXT', layer: 0, color: null, x: 1, y: 2, text: 'B', height: 2 });               // 4
            entities.push({ type: 'LINE', layer: 2, color: null, x1: 0, y1: 20, x2: 10, y2: 20 });                  // 5 非表示の画層
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 30, x2: 10, y2: 30, hidden: true });    // 6 隠した線
            entities.push({ type: 'CIRCLE', layer: 0, color: null, cx: 30, cy: 30, radius: 2 });                    // 7
            entities.push({ type: 'CIRCLE', layer: 0, color: null, cx: 50, cy: 30, radius: 3 });                    // 8
            entities.push({ type: 'PIN', layer: 0, x: 60, y: 60, memo: 'm' });                                      // 9
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 70, y1: 0, x2: 71, y2: 0, gid: 'b1', blockName: '木' }); // 10
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 80, y1: 0, x2: 81, y2: 0, gid: 'b2', blockName: '木' }); // 11
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 90, y1: 0, x2: 91, y2: 0, gid: 'b3', blockName: '柱' }); // 12
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 95, y1: 0, x2: 96, y2: 0, gid: 'u1', blockName: 'グループ' }); // 13
            ensureEntityIds(); _bumpGeomEpoch();`);
    });

    it('1つ選んで開き、「似た図形ぜんぶ」で種類・画層が同じ図形が対象（図面の選択）になる', () => {
        app.eval(`cmdState.highlightIdx = 0; issueCommand('CH')`);
        assert.equal(text('property-panel-title'), '🎛 一括変更');
        assert.deepEqual(sel(), [0]);
        assert.match(text('property-panel-content'), /選んだ図形（1）似た図形ぜんぶ（3）/); // 0・1・自分でまとめたグループの 13。ブロックの線・非表示・隠した線は入らない
        app.eval(`bulkMode('sim')`);
        assert.deepEqual(sel(), [0, 1, 13]);
        app.eval(`bulkMode('sel')`);
        assert.deepEqual(sel(), [0]);
        assert.deepEqual(app.errors(), []);
    });

    it('条件を外す・足すと、対象が広がる・絞られる。最後の 1 つは外せない', () => {
        app.eval(`cmdState.highlightIdx = 0; showBulkPanel(true)`);
        app.eval(`bulkCrit('layer')`);
        assert.deepEqual(sel(), [0, 1, 2, 13], '画層を問わない線分');
        app.eval(`bulkCrit('color')`);
        assert.deepEqual(sel(), [0, 2, 13], '色も同じ（画層の色）');
        app.eval(`bulkCrit('color'); bulkCrit('layer'); bulkCrit('type'); bulkCrit('lt')`);
        assert.deepEqual(sel(), [0, 3, 4, 7, 8, 10, 11, 12, 13], '画層 0 で線種が同じ図形ぜんぶ（ブロックの部品も。写真のピンは入らない）');
        app.eval(`bulkCrit('lt'); bulkCrit('layer')`); // 線分のもとには「ブロック」の条件は出ないので、残る条件が無くなる
        assert.deepEqual(app.val('[_bulk.crit.layer, _bulk.crit.type]'), [true, false], '最後の条件は外れない');
        assert.deepEqual(app.errors(), []);
    });

    it('ブロックは同じ名前のもの、文字の高さ・円の半径でも絞れる（ほかの種類を巻きこまない）', () => {
        app.eval(`cmdState.highlightIdx = 10; showBulkPanel(true)`);
        assert.deepEqual(sel(), [10, 11]);
        app.eval(`clearSelection(); cmdState.highlightIdx = 3; showBulkPanel(true)`);
        assert.deepEqual(sel(), [3, 4]);
        app.eval(`bulkCrit('height')`);
        assert.deepEqual(sel(), [3]);
        app.eval(`bulkCrit('type')`);
        assert.deepEqual(sel(), [3], '種類を外しても、高さの無い図形は「同じ高さ」にならない');
        app.eval(`clearSelection(); cmdState.highlightIdx = 7; showBulkPanel(true); bulkCrit('radius')`);
        assert.deepEqual(sel(), [7]);
        // 類似選択（SS）も同じ決まり
        app.eval(`clearSelection(); cmdState.highlightIdx = 10; processCommand('SS')`);
        assert.deepEqual(sel(), [10, 11]);
        assert.deepEqual(app.errors(), []);
    });

    it('色・画層・線種・太さ・尺度をまとめて変える。変えたものだけが変わり、1回の変更が ↩ 1回', () => {
        app.eval(`cmdState.highlightIdx = 0; showBulkPanel(true)`);
        assert.match(text('property-panel-content'), /いま: いろいろ/);
        app.eval(`bulkSet('color', '#00ff00')`);
        assert.deepEqual(app.val('entities.map(e => e.color)').filter((c) => c === '#00ff00').length, 3);
        assert.equal(app.eval('entities[1].lt'), 'DASHED', '触っていない線種は変わらない');
        assert.equal(app.eval('undoStack.length'), 1);
        app.eval(`bulkSet('color', '#00FF00')`);
        assert.equal(app.eval('undoStack.length'), 1, 'もう同じなら ↩ を積まない');
        app.eval(`bulkSet('lt', 'CENTER'); bulkSet('lw', '50'); bulkSetNum('ltScale', Object.assign(document.getElementById('bulk-ltScale'), { value: '２' })); bulkSet('layer', '1')`);
        assert.deepEqual(app.val('[0, 1, 13].map(i => { const e = entities[i]; return [e.lt, e.lw, e.ltScale, e.layer]; })'), Array(3).fill(['CENTER', 50, 2, 1]));
        assert.deepEqual(sel(), [0, 1, 13], '画層を変えても、対象は変わらない');
        app.eval(`bulkSet('lt', ''); bulkSet('lw', ''); bulkSet('color', '')`);
        assert.deepEqual(app.val(`['lt', 'lw'].map(k => k in entities[0])`), [false, false]);
        assert.equal(app.eval('entities[0].color'), null);
        app.eval(`while(undoStack.length) undo()`);
        assert.deepEqual(app.val('[0, 1, 13].map(i => { const e = entities[i]; return [e.color, e.lt || null, e.layer]; })'), [[null, null, 0], ['#ff0000', 'DASHED', 0], [null, null, 0]]);
        assert.deepEqual(app.errors(), []);
    });

    it('文字の高さ・円の半径は、その種類にだけ効く。0・文字は断る。単位は表示の単位', () => {
        app.eval(`cmdState.selectedIndices = [0, 3, 4, 7, 8]; showBulkPanel()`);
        app.eval(`bulkSetNum('height', Object.assign(document.getElementById('bulk-height'), { value: '1.5' }))`);
        app.eval(`bulkSetNum('radius', Object.assign(document.getElementById('bulk-radius'), { value: '4.25' }))`);
        assert.deepEqual(app.val('[entities[3].height, entities[4].height, entities[7].radius, entities[8].radius, "height" in entities[0], "radius" in entities[0]]'), [1.5, 1.5, 4.25, 4.25, false, false]);
        const n = app.eval('undoStack.length');
        app.eval(`bulkSetNum('radius', Object.assign(document.getElementById('bulk-radius'), { value: '0' })); bulkSetNum('radius', Object.assign(document.getElementById('bulk-radius'), { value: 'abc' }))`);
        assert.equal(app.eval('entities[7].radius'), 4.25);
        assert.equal(app.eval('undoStack.length'), n);
        app.eval(`localStorage.setItem('cad_survey_unit', 'mm'); showBulkPanel();`);
        assert.deepEqual(app.val(`[bulkApply([0], 'height', 3), bulkApply([7], 'radius', NaN), bulkApply([7], 'layer', 99), bulkApply([7], 'nazo', 1)]`), [0, 0, 0, 0]);
        assert.deepEqual(app.errors(), []);
    });

    it('点名の文字の高さを変えると、位置も点に合う', () => {
        app.eval(`entities.length = 0; cogoAddSurveyPoint(5, 5, 'K1'); ensureEntityIds(); _bumpGeomEpoch(); window.__t = entities.findIndex(e => e.ptLabel); window.__h = entities[__t].height * 2; cmdState.highlightIdx = __t; showBulkPanel(); bulkSet('height', __h);`);
        assert.deepEqual(app.val('[entities[__t].x - 5 - __h * 0.5, entities[__t].y - 5 - __h * 0.3].map(v => Math.abs(v) < 1e-9)'), [true, true]);
    });

    it('非表示の画層へ移すと、見えなくなるので選択から外れる', () => {
        app.eval(`cmdState.selectedIndices = [0, 1]; showBulkPanel(); bulkSet('layer', '2')`);
        assert.deepEqual(app.val('[entities[0].layer, entities[1].layer]'), [2, 2]);
        assert.deepEqual(sel(), []);
        assert.match(text('property-panel-content'), /図面で、変えたい図形を選んでください/);
        assert.deepEqual(app.errors(), []);
    });

    it('これだけ表示 → 戻す: 自分が隠した分だけを出す（前から隠れていた図形・写真のピンはそのまま）', () => {
        app.eval(`cmdState.highlightIdx = 7; processCommand('ISOLATE')`);
        assert.deepEqual(app.val('entities.map((e, i) => (e.hidden ? null : i)).filter(i => i !== null)'), [5, 7, 9]); // 5 は非表示の画層（もともと見えない）
        assert.equal(app.eval(`entities[6].hiddenBy === undefined`), true);
        app.eval(`showLayerManagerPanel()`);
        assert.match(text('property-panel-content'), /「これだけ表示」を戻す/);
        app.eval(`showHiddenEntities('other')`); // 「隠れ図形を再表示」では、これだけ表示の分は出ない
        assert.deepEqual(app.val('[entities[6].hidden, entities[0].hidden]'), [false, true]);
        app.eval(`undo(); processCommand('UNISOLATE')`);
        assert.deepEqual(app.val('entities.map((e, i) => (e.hidden ? i : null)).filter(i => i !== null)'), [6]);
        assert.equal(app.eval(`entities.some(e => e.hiddenBy)`), false);
        app.eval(`undo(); undo()`);
        assert.deepEqual(app.val('entities.map((e, i) => (e.hidden ? i : null)).filter(i => i !== null)'), [6]);
        assert.deepEqual(app.errors(), []);
    });

    it('隠す: 対象を隠して、窓は「選んでください」になる', () => {
        app.eval(`cmdState.highlightIdx = 0; showBulkPanel(true); bulkHide()`);
        assert.deepEqual(app.val('[0, 1, 13].map(i => !!entities[i].hidden)'), [true, true, true]);
        assert.match(text('property-panel-content'), /変えたい図形を選んでください/);
        app.eval('undo()');
        assert.equal(app.eval('entities[0].hidden === true'), false);
    });

    it('変えたあとは、選んだ図形も本当の色で描く（選択の色のままだと、変わったように見えない）。選び直す・閉じると、選択の色に戻る', () => {
        app.eval(`cmdState.highlightIdx = 0; showBulkPanel(true)`);
        assert.equal(app.eval('bulkTrueColor()'), false);
        assert.match(text('bulk-count'), /オレンジに光っています/);
        app.eval(`bulkSet('color', '#00ff00')`);
        assert.equal(app.eval('bulkTrueColor()'), true);
        app.eval(`bulkMode('sel')`);
        assert.equal(app.eval('bulkTrueColor()'), false);
        app.eval(`bulkSet('color', '#0000ff'); closePropertyPanel()`);
        assert.equal(app.eval('bulkTrueColor()'), false);
        app.eval(`showBulkPanel()`);
        assert.equal(app.eval('bulkTrueColor()'), false, '開き直したら、選択の色から');
    });

    it('窓を開いたまま図面で選び直す・↩ すると、窓も合う。コマンドの途中は変えない', async () => {
        app.eval(`cmdState.highlightIdx = 0; showBulkPanel(true); selectSetIndexes([7, 8])`);
        await wait(80);
        assert.match(text('property-panel-content'), /選んだ図形（2）/);
        assert.match(text('bulk-count'), /2個（円 2）/);
        app.eval(`bulkSet('radius', 9); undo()`);
        await wait(80);
        assert.equal(app.eval(`document.getElementById('bulk-radius').placeholder`), 'いろいろ');
        const before = app.val('entities[7].color');
        app.eval(`issueCommand('MOVE'); bulkSet('color', '#123456')`);
        assert.equal(app.val('entities[7].color'), before);
        assert.deepEqual(app.errors(), []);
    });

    it('数を打ったまま別の図形を選んでも、打ったときの対象に入る（あとから選んだ図形には入れない）', async () => {
        app.eval(`cmdState.highlightIdx = 7; showBulkPanel(); window.__el = document.getElementById('bulk-radius'); __el.value = '77'; selectSetIndexes([8]); bulkSetNum('radius', __el);`);
        assert.deepEqual(app.val('[entities[7].radius, entities[8].radius]'), [77, 3]);
        await wait(120);
        assert.deepEqual(sel(), [8], '新しい選択は残る');
        assert.equal(app.eval(`document.getElementById('bulk-radius').value`), app.eval(`displayUnitNum(3, 'len')`));
        assert.deepEqual(app.errors(), []);
    });

    it('打っている途中で長さの単位が変わっても、打ったときの単位で入る。Esc は打った数をやめる', () => {
        app.eval(`cmdState.highlightIdx = 7; showBulkPanel(); window.__el = document.getElementById('bulk-radius'); __el.value = '5'; toggleDisplayUnit('len'); bulkSetNum('radius', __el);`);
        assert.equal(app.eval('entities[7].radius'), 5);
        app.eval(`localStorage.removeItem('cad_display_prefs'); toggleDisplayUnit('len'); showBulkPanel(); window.__el = document.getElementById('bulk-radius'); __el.value = '9'; bulkNumKey(new KeyboardEvent('keydown', { key: 'Escape' }), __el); bulkSetNum('radius', __el);`);
        assert.equal(app.eval('entities[7].radius'), 5);
        assert.deepEqual(app.errors(), []);
    });

    it('「種類」を外すと、その画層の図形ぜんぶ（ブロックも）。前の図形で変えた条件は、選び直すと戻る', async () => {
        app.eval(`cmdState.highlightIdx = 0; showBulkPanel(true); bulkCrit('type')`);
        assert.deepEqual(sel(), [0, 1, 3, 4, 7, 8, 10, 11, 12, 13]);
        app.eval(`selectSetIndexes([7])`); await wait(80);
        app.eval(`bulkMode('sim'); bulkCrit('radius'); bulkCrit('type'); selectSetIndexes([0])`); await wait(80);
        app.eval(`bulkMode('sim')`);
        assert.deepEqual(sel(), [0, 1, 13]);
    });

    it('コマンドの途中は「これだけ表示」もしない（打った点を捨てない）', () => {
        app.eval(`selectSetIndexes([0]); showBulkPanel(); issueCommand('PLINE'); window.__m = cmdState.mode; bulkIsolate(); bulkUnisolate();`);
        assert.equal(app.eval('cmdState.mode === __m && __m !== "IDLE"'), true);
        assert.equal(app.eval('entities.some(e => e.hiddenBy)'), false);
    });

    it('一覧に無い線種・太さは、その値を出す（「画層に従う」に見せない）。寸法も本当の色で描く', () => {
        app.eval(`entities[0].lt = 'DASHED2X'; entities[0].lw = 7; cmdState.highlightIdx = 0; showBulkPanel()`);
        assert.deepEqual(app.val(`['bulk-lt', 'bulk-lw'].map(i => document.getElementById(i).value)`), ['DASHED2X', '7']);
        app.eval(`bulkSet('lt', ''); bulkSet('lw', '')`);
        assert.deepEqual(app.val(`['lt', 'lw'].map(k => k in entities[0])`), [false, false]);
        app.eval(`entities.push({ type: 'DIMENSION', subType: 'LINEAR', layer: 0, color: null, p1: { x: 0, y: 0 }, p2: { x: 100, y: 0 }, offset: 30, dimDir: 'H' }); ensureEntityIds(); _bumpGeomEpoch();
            selectSetIndexes([entities.length - 1]); showBulkPanel(); bulkSet('color', '#00ff00'); window.__c = []; const keep = drawDimLinear; drawDimLinear = function(...a) { __c.push(...a.filter((x) => typeof x === 'string')); }; try { _drawFrame(false); } finally { drawDimLinear = keep; }`);
        assert.equal(app.val('__c').includes('#ff6b6b'), false);
        assert.deepEqual(app.errors(), []);
    });

    it('入口: 選んだときのバー・右クリック・左のプロパティ欄（いくつも選んだとき）', () => {
        app.eval(`cmdState.selectedIndices = [0, 1]; cmdState.highlightIdx = 0; updatePropertiesPanel()`);
        assert.match(text('props-content'), /2個を選択中。下の欄は最初の1個だけを直します。/);
        assert.ok(app.eval(`!!document.getElementById('sel-bulk-btn')`));
        const labels = app.val(`ctxMenuItems().map(i => i.label || '')`);
        ['一括変更（色・画層・線種…）', '似た図形をぜんぶ一括変更…', 'これだけ表示'].forEach((l) => assert.ok(labels.includes(l), l));
        app.eval(`cmdState.selectedIndices = [0]; updatePropertiesPanel()`);
        assert.doesNotMatch(text('props-content'), /選択中/);
        app.eval(`clearSelection(); showBulkPanel()`);
        assert.match(text('property-panel-content'), /変えたい図形を選んでください/);
        assert.deepEqual(app.errors(), []);
    });

    it('プロパティコピーで、線種の尺度も写る', () => {
        app.eval(`entities[1].ltScale = 3; matchApply(entities[1], entities[0], { lt: true })`);
        assert.deepEqual(app.val('[entities[0].lt, entities[0].ltScale]'), ['DASHED', 3]);
    });
});
