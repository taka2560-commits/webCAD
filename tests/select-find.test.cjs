'use strict';
// 類似選択・クイック選択・文字の検索と置換（cad-select.js。v5.64）。
//   どれも、見えている図形だけが相手（非表示の画層・隠した図形は選ばない・探さない）。
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

describe('類似選択・クイック選択・文字の検索と置換', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    const text = (id) => app.eval(`document.getElementById('${id}').textContent.replace(/\\s+/g, ' ')`);
    beforeEach(() => {
        app.eval(`resetCommand(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }, { name: 'L2', color: '#ff0000', visible: true }, { name: '隠す', color: '#ffffff', visible: false }); currentLayerIndex = 0; initLayers();
            localStorage.setItem('cad_survey_unit', 'm'); window.innerWidth = 1024; view.x = 400; view.y = 300; view.scale = 1;
            Object.assign(_qsel, { type: '', layer: '', color: '', text: '' }); Object.assign(_find, { q: '', rep: '', items: [], focus: -1 });
            entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 });
            entities.push({ type: 'LINE', layer: 0, color: '#ff0000', x1: 0, y1: 5, x2: 10, y2: 5 });
            entities.push({ type: 'LINE', layer: 1, color: null, x1: 0, y1: 9, x2: 10, y2: 9 });
            entities.push({ type: 'TEXT', layer: 0, color: null, x: 1, y: 1, text: 'No.1 境界', height: 1 });
            entities.push({ type: 'TEXT', layer: 1, color: null, x: 1, y: 2, text: 'no.1 の杭\\nNo.1', height: 1 });
            entities.push({ type: 'LINE', layer: 2, color: null, x1: 0, y1: 20, x2: 10, y2: 20 });
            entities.push({ type: 'TEXT', layer: 0, color: null, x: 5, y: 30, text: 'No.1 隠した文字', height: 1, hidden: true });
            entities.push({ type: 'CIRCLE', layer: 0, color: null, cx: 30, cy: 30, radius: 2 });
            cogoAddSurveyPoint(5, 5, 'No.1');
            ensureEntityIds(); _bumpGeomEpoch();`);
    });

    it('類似選択: 選んだ図形と同じ種類・同じ画層を選ぶ（非表示の画層・別の画層は選ばない）', () => {
        app.eval(`cmdState.highlightIdx = 0; processCommand('SS')`);
        assert.deepEqual(app.val('cmdState.selectedIndices'), [0, 1]);
        // 線分（画層 0）と円を選んでから → 両方の仲間
        app.eval(`cmdState.selectedIndices = [0, 7]; cmdState.highlightIdx = 0; selectSimilar()`);
        assert.deepEqual(app.val('cmdState.selectedIndices'), [0, 1, 7]);
        // 文字と、測点の点名の文字は、別のものとして扱う
        app.eval(`clearSelection(); cmdState.highlightIdx = 3; selectSimilar()`);
        assert.deepEqual(app.val('[cmdState.highlightIdx, cmdState.selectedIndices]'), [3, []], '画層 0 のふつうの文字は 1 つだけ');
        app.eval(`clearSelection(); selectSimilar()`); // 何も選んでいない
        assert.equal(app.eval('cmdState.highlightIdx'), -1);
        assert.deepEqual(app.errors(), []);
    });

    it('クイック選択: 種類・画層・色・文字で絞る。数がその場で出て、「選択する」「いまの選択に足す」', () => {
        app.eval(`processCommand('QS')`);
        assert.equal(text('property-panel-title'), 'クイック選択');
        app.eval(`quickSelectSet('type', 'LINE')`);
        assert.match(text('qsel-count'), /3 個/); // 非表示の画層の線は数えない
        app.eval(`quickSelectSet('color', 'bylayer')`);
        assert.match(text('qsel-count'), /2 個/);
        app.eval(`quickSelectApply(false)`);
        assert.deepEqual(app.val('cmdState.selectedIndices'), [0, 2]);
        app.eval(`quickSelectSet('type', ''); quickSelectSet('color', ''); quickSelectSet('layer', '1'); quickSelectSet('text', 'NO.1')`);
        assert.match(text('qsel-count'), /1 個/); // 画層 L2 の文字「no.1 の杭」
        app.eval(`quickSelectApply(true)`);
        assert.deepEqual(app.val('cmdState.selectedIndices'), [0, 2, 4]);
        assert.deepEqual(app.val(`quickSelectIndexes({ type: 'TEXT' })`).includes(6), false, '隠した文字は選ばない');
        assert.deepEqual(app.val(`quickSelectIndexes({ type: 'ARC' })`), []);
        app.eval(`quickSelectSet('type', 'ARC'); showQuickSelectPanel()`); // 今は無い種類を選んだままにしない
        assert.equal(app.eval('_qsel.type'), '');
        assert.deepEqual(app.errors(), []);
    });

    it('検索: 大文字・小文字を区別しない。見えている文字と点名から探す。行をタップするとその文字へ', () => {
        app.eval(`processCommand('FIND')`);
        assert.equal(text('property-panel-title'), '🔎 文字の検索・置換');
        app.eval(`findSetQuery('no.1')`);
        const items = app.val(`_find.items.map(i => [entities[i.idx].text || entities[i.idx].name, i.kind, i.hits])`);
        assert.deepEqual(items, [['No.1 境界', 'text', 1], ['no.1 の杭\nNo.1', 'text', 2], ['No.1', 'text', 1]]); // 測点は、点名の文字で1回だけ数える
        assert.match(text('find-result'), /見つかった文字: 3 件/);
        app.eval(`findGo(1); render()`);
        const s = app.val(`wcsToScreen(entities[4].x, entities[4].y)`);
        assert.ok(Math.abs(s.x - app.eval('canvas.width') / 2) < 1 && Math.abs(s.y - app.eval('canvas.height') / 2) < 1, '画面の中央に出る');
        app.eval(`findSetQuery('.*')`); // 記号はそのままの文字として探す
        assert.match(text('find-result'), /見つかりません/);
        app.eval(`findSetQuery('')`);
        assert.equal(app.eval('_find.items.length'), 0);
        assert.deepEqual(app.errors(), []);
    });

    it('置換: 選んだ1つ・すべて。測点の点名は座標一覧の名前も一緒に変わる。↩ 1回で戻る', () => {
        app.eval(`showFindPanel(); findSetQuery('no.1'); findSetReplace('K-1'); findGo(1); findReplaceFocused()`);
        assert.equal(app.eval('entities[4].text'), 'K-1 の杭\nK-1');
        assert.equal(app.eval('entities[3].text'), 'No.1 境界', 'ほかの文字は変わらない');
        app.eval(`findSetQuery('No.1'); findReplaceAll()`);
        assert.equal(app.eval('entities[3].text'), 'K-1 境界');
        assert.deepEqual(app.val(`collectSurveyPoints().map(p => p.name)`), ['K-1']);
        assert.equal(app.eval(`entities.find(e => e.ptLabel).text`), 'K-1');
        assert.equal(app.eval('entities[6].text'), 'No.1 隠した文字', '隠した文字は置き換えない');
        app.eval('undo()');
        assert.equal(app.eval('entities[3].text'), 'No.1 境界');
        assert.deepEqual(app.val(`collectSurveyPoints().map(p => p.name)`), ['No.1']);
        assert.equal(app.eval('entities[4].text'), 'K-1 の杭\nK-1', '1つ目の置換は、別の ↩');
        // 置換の文字に「$1」などがあっても、そのままの文字として入る。空欄なら消す
        assert.equal(app.eval(`findReplaceText('a.b A.B', 'a.b', 'x$1')`), 'x$1 x$1');
        assert.equal(app.eval(`findReplaceText('abc', '', 'x')`), 'abc');
        assert.equal(app.eval(`findReplaceText('測点 No.1', ' no.1', '')`), '測点');
        assert.deepEqual(app.errors(), []);
    });

    it('一覧を作ったあとで図面が変わっても、別の文字を置き換えない（図形は番号でなく id で覚える）', async () => {
        app.eval(`showFindPanel(); findSetQuery('境界'); findSetReplace('筆界'); findGo(0);`);
        // 前に図形が 1 つ入って、番号がずれる
        app.eval(`entities.unshift({ type: 'TEXT', layer: 0, color: null, x: 90, y: 90, text: '関係ない 境界 の文字', height: 1 }); ensureEntityIds(); _bumpGeomEpoch(); findReplaceFocused();`);
        assert.equal(app.eval(`entities.find(e => e.x === 90).text`), '関係ない 境界 の文字', '番号がずれても、別の文字は変えない');
        assert.equal(app.eval(`entities.find(e => e.x === 1 && e.y === 1).text`), 'No.1 筆界');
        // 選んだ文字が消えていたら、置き換えずに探し直す
        app.eval(`findSetQuery('関係'); findGo(0); entities.shift(); _bumpGeomEpoch();`);
        const n = app.eval('undoStack.length');
        app.eval(`findReplaceFocused()`);
        assert.equal(app.eval('undoStack.length'), n);
        assert.equal(app.eval('_find.items.length'), 0);
        // パネルを開いたまま ↩ すると、一覧も戻る（描き直しのときに作り直す）
        app.eval(`findSetQuery('筆界'); undo(); render();`);
        await wait(80); // 描き直しは次のコマで
        assert.equal(app.eval('_find.items.length'), 0);
        app.eval(`findSetQuery('境界')`);
        assert.equal(app.eval('_find.items.length'), 2); // ↩ で、置き換える前の図面（足した文字もあった）に戻っている
        assert.deepEqual(app.errors(), []);
    });

    it('置き換えて空になる文字は、そのままにする（見えない図形を作らない）。変わらないときは ↩ を積まない', () => {
        app.eval(`entities.push({ type: 'TEXT', layer: 0, color: null, x: 60, y: 60, text: 'ABC', height: 1 }, { type: 'TEXT', layer: 0, color: null, x: 61, y: 60, text: 'ABC-2', height: 1 }); ensureEntityIds(); _bumpGeomEpoch();
            showFindPanel(); findSetQuery('abc'); findSetReplace(''); findGo(0);`);
        const n = app.eval('undoStack.length');
        app.eval(`findReplaceFocused()`);
        assert.equal(app.eval(`entities.find(e => e.x === 60).text`), 'ABC');
        assert.equal(app.eval('undoStack.length'), n, '変わらないので ↩ は増えない');
        app.eval(`findReplaceAll()`);
        assert.deepEqual(app.val(`[entities.find(e => e.x === 60).text, entities.find(e => e.x === 61).text]`), ['ABC', '-2']);
        assert.equal(app.eval('undoStack.length'), n + 1);
        // 測点の点名も空にしない
        app.eval(`findSetQuery('No.1'); findSetReplace(''); findReplaceAll();`);
        assert.deepEqual(app.val(`collectSurveyPoints().map(p => p.name)`), ['No.1']);
        assert.deepEqual(app.errors(), []);
    });

    it('20件以上をまとめて置き換えるときは確かめる。検索と置換が同じ文字なら何もしない', async () => {
        app.eval(`for(let i = 0; i < 25; i++) entities.push({ type: 'TEXT', layer: 0, color: null, x: i * 3, y: 50, text: '杭' + i, height: 1 }); ensureEntityIds(); _bumpGeomEpoch();
            showFindPanel(); findSetQuery('杭'); findSetReplace('杭');`);
        const n0 = app.eval('undoStack.length');
        app.eval(`findReplaceAll()`);
        assert.equal(app.eval('undoStack.length'), n0);
        // 確かめの画面（テストでは window.confirm に差し替わる）: 「やめる」なら何も変えない
        app.eval(`window.__asked = []; window.__keepConfirm = window.confirm; window.confirm = (t) => { window.__asked.push(t); return false; }; findSetReplace('K'); findReplaceAll()`);
        await wait(20);
        assert.equal(app.eval('__asked.length'), 1);
        assert.match(app.eval('__asked[0]'), /26件の文字の「杭」を「K」に置き換えます/);
        assert.equal(app.eval(`entities.filter(e => e.type === 'TEXT' && /^K\\d/.test(e.text)).length`), 0);
        assert.equal(app.eval('undoStack.length'), n0);
        app.eval(`window.confirm = () => true; findReplaceAll()`);
        await wait(20);
        app.eval(`window.confirm = window.__keepConfirm`);
        assert.equal(app.eval(`entities.filter(e => e.type === 'TEXT' && /^K\\d/.test(e.text)).length`), 25);
        assert.deepEqual(app.errors(), []);
    });
});
