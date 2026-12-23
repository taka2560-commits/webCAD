'use strict';
// 総点検で直したこと（v5.63.1）
//   ・別の図面に入れ替わるとき（開く・置き換える・閉じる）は、前の図面の点・図形の番号を覚えているものを全部片付ける（cad-core.js の resetForNewDrawing）
//   ・「そのあとに別の操作をしたか」は、↩ の数（50 で頭打ち）ではなく、記録の番号（undoMark）で見る
//   ・表・注記を置いて ↩ したら、そのために作った画層も戻る／隠した図形は求積の対象にしない／「今の図面に追加」で図面の名前を変えない
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (f, what) => { for(let i = 0; i < 200; i++) { if(f()) return; await wait(10); } assert.fail('待ちきれない: ' + what); };
// 開く図面（前の図面の1つ目の図形と、同じ番号の円が1つ）
const OPEN = (id, name) => `applyProjectData({ entities: [{ type: 'CIRCLE', layer: 0, id: ${id}, cx: 1, cy: 1, radius: 2 }], layers: [{ name: '0', color: '#ffffff', visible: true }], drawingName: '${name}', surveyUnit: 'm' }); setDrawingName('${name}');`;

describe('総点検（v5.63.1）: 図面の入れ替わり・↩ の見分け', () => {
    let app;
    const panel = () => app.val(`[document.getElementById('property-panel').style.display, document.getElementById('property-panel-title').textContent]`);
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    beforeEach(() => {
        app.eval(`resetForNewDrawing(); closePropertyPanel(); entities.length = 0; undoStack = []; redoStack = [];
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }); currentLayerIndex = 0; initLayers();
            view.x = 400; view.y = 300; view.scale = 10; setDrawingName('もとの図面'); setSurveyUnit('m');`);
    });
    const LOT = `entities.push({ type: 'PLINE', layer: 0, closed: true, lotName: '甲', points: [{ x: 0, y: 0 }, { x: 20, y: 0 }, { x: 20, y: 20 }, { x: 0, y: 20 }] }); ensureEntityIds();`;
    const POINTS = `addSurveyData([{ num: '1', name: 'A', X: 0, Y: 0, z: null }, { num: '2', name: 'B', X: 0, Y: 10, z: null }], []); ensureEntityIds();`;

    describe('保存した図面を開く', () => {
        it('選んだままの図形・途中のコマンドは残らない（同じ番号の、別の図形を選んでいることにならない）', () => {
            app.eval(`${LOT} cmdState.highlightIdx = 0; cmdState.selectedIndices = [0];`);
            app.eval(OPEN(app.val('entities[0].id'), 'P'));
            assert.deepEqual(app.val('[cmdState.highlightIdx, cmdState.selectedIndices, cmdState.mode]'), [-1, [], 'IDLE']);
            app.eval(`processCommand('L'); processCommand('100,100'); snapSetLastInput({ x: 5, y: 5 });`);
            assert.equal(app.val('cmdState.mode'), 'WAITING_LINE_P2');
            app.eval(OPEN(1, 'Q'));
            assert.equal(app.val('cmdState.mode'), 'IDLE', '前の図面の点から線を引き続けない');
            assert.equal(app.val('_lastInputWcs'), null, '@ の基準も前の図面の点のままにしない');
        });
        it('求積の対象・区画名・点の欄は、前の図面のものを使わない', () => {
            app.eval(`${LOT} showCogoPanel('area'); _cogoUseEntity(0); _cogoRender(); _cogo.slots.IA = { x: 0, y: 0, name: 'A' };`);
            assert.equal(app.val('_cogo.vals.areaTitle'), '甲');
            app.eval(OPEN(app.val('entities[0].id'), 'P'));
            assert.deepEqual(app.val('[_cogo.area, _cogo.vals.areaTitle, Object.keys(_cogo.slots)]'), [null, '', []]);
            assert.equal(panel()[0], 'none', '前の図面の求積のパネルは閉じる');
        });
        it('求積の点を順番に指定している途中でも、片付く', async () => {
            app.eval(`cogoPickAreaPoints(); [[0, 0], [10, 0], [10, 10]].forEach(([x, y]) => handleCogoPointInput(cmdState.mode, { x, y }));`);
            assert.equal(app.val('_cogo.areaPick.pts.length'), 3);
            app.eval(OPEN(1, 'P'));
            await wait(5);
            assert.deepEqual(app.val('[_cogo.areaPick, _cogo.area, cmdState.mode]'), [null, null, 'IDLE']);
            assert.equal(panel()[0], 'none');
        });
        it('杭打ちの順番は捨てる（「済」が、開いた図面の同じ番号の図形に付かない）', () => {
            app.eval(`${POINTS} showStakePanel();`);
            assert.equal(panel()[1], '📍 杭打ち');
            app.eval(OPEN(app.val('_stake.list[0].id'), 'P'));
            assert.equal(panel()[0], 'none');
            assert.deepEqual(app.val('_stake.list'), []);
            app.eval('stakeToggleDone()');
            assert.equal(app.val('!!entities[0].stake'), false);
        });
        it('座標一覧・書き出す前の確認は閉じる。画層管理は開いたまま', () => {
            app.eval(`${POINTS} showCoordListPanel();`);
            app.eval(OPEN(1, 'P'));
            assert.equal(panel()[0], 'none', '前の図面の一覧から、別の図形を消せてしまわない');
            app.eval(`entities.length = 0; ${POINTS} exportCoordCsv();`);
            assert.equal(panel()[1], '📄 書き出す前の確認');
            app.eval(OPEN(1, 'Q'));
            assert.equal(panel()[0], 'none');
            app.eval('showLayerManagerPanel();');
            app.eval(OPEN(1, 'R'));
            assert.deepEqual(panel(), ['flex', '画層一括管理']);
        });
        it('練習ツアーの途中で開いたら、ツアーを先に終える（あとで前の図面に戻って、開いた図面が消えない）', () => {
            app.eval(`${LOT} startGuideTour('cogo');`);
            assert.equal(app.val('guideTourActive()'), true);
            app.eval(OPEN(1, 'P'));
            assert.equal(app.val('guideTourActive()'), false);
            app.eval('endGuideTour(false)');
            assert.deepEqual(app.val('[window._drawingName, entities.map((e) => e.type)]'), ['P', ['CIRCLE']]);
        });
        it('練習ツアーをしても、自分の図面の求積の対象は残る（入れ替わりの片付けをツアーには効かせない）', () => {
            app.eval(`${LOT} _cogoUseEntity(0); _cogo.slots.IA = { x: 3, y: 4, name: 'K' }; startGuideTour('cogo'); endGuideTour(false);`);
            assert.deepEqual(app.val('[_cogo.vals.areaTitle, _cogo.area.pts.length, _cogo.slots.IA.name]'), ['甲', 4, 'K']);
        });
    });

    describe('ファイルを開く・閉じる', () => {
        const SIMA = 'G00,01,x,\nZ00,座標ﾃﾞｰﾀ,,\nA00,\nA01,1,S1,100.000,200.000,,\nA01,2,S2,110.000,200.000,,\nA99,\n';
        const DXF = ['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', '0', '10', '0', '20', '0', '11', '5', '21', '5', '0', 'ENDSEC', '0', 'EOF'].join('\r\n');
        const SDR = ['00NMSDR33 V04-04.02     01-Jan-26 12:00 111111', '08TP               1100.000         200.000         5.000           S1              '].join('\r\n');
        const open = (text, name, choice) => {
            app.window.__f = new app.window.File([text], name);
            app.eval(`window.__cc = cadChoose; cadChoose = (o, cb) => cb('${choice}'); try { openIncomingFile(window.__f); } finally { cadChoose = window.__cc; }`);
        };
        it('置き換える: 求積の対象・選択・杭の順番を片付ける。↩ で前の図面に戻せる', async () => {
            app.eval(`${LOT} _cogoUseEntity(0); showStakePanel(); cmdState.selectedIndices = [0];`);
            open(DXF, '新しい.dxf', 'replace');
            await until(() => app.val('entities.length') === 1 && app.val('entities[0].type') === 'LINE', 'DXF');
            assert.deepEqual(app.val('[_cogo.area, cmdState.selectedIndices, window._drawingName]'), [null, [], '新しい.dxf']);
            app.eval('undo()');
            assert.equal(app.val('entities[0].lotName'), '甲');
        });
        it('今の図面に追加: 図面の名前・求積の対象はそのまま（DXF・SDR も、SIMA・CSV と同じ）', async () => {
            app.eval(`${LOT} _cogoUseEntity(0);`);
            open(DXF, '足した.dxf', 'append');
            await until(() => app.val('entities.length') === 2, 'DXF');
            assert.deepEqual(app.val('[window._drawingName, _cogo.vals.areaTitle]'), ['もとの図面', '甲']);
            const n = app.val('entities.length');
            open(SDR, '足した.sdr', 'append');
            await until(() => app.val('entities.length') > n, 'SDR');
            await wait(20);
            assert.equal(app.val('window._drawingName'), 'もとの図面');
        });
        it('座標一覧から SIMA を読み込んで置き換えると、一覧は新しい点で出し直す', async () => {
            app.eval(`${POINTS} showCoordListPanel();`);
            app.window.__f = new app.window.File([SIMA], '境界.sim');
            await app.eval(`(async () => { const cc = cadChoose; cadChoose = (o, cb) => cb('replace'); try { return await coordListLoadSima(window.__f); } finally { cadChoose = cc; } })()`);
            assert.deepEqual(panel(), ['flex', '📍 座標一覧']);
            assert.deepEqual(app.val('_coordListSnapshot.map((p) => p.name)'), ['S1', 'S2']);
        });
        it('図面を閉じる: 求積の対象・点の欄も捨てる', () => {
            app.eval(`${LOT} _cogoUseEntity(0); _cogo.slots.IA = { x: 0, y: 0, name: 'A' }; _closeDrawingNow();`);
            assert.deepEqual(app.val('[_cogo.area, Object.keys(_cogo.slots), entities.length]'), [null, [], 0]);
        });
    });

    describe('↩ が 50 回を超えた図面', () => {
        const MANY = `for(let i = 0; i < 60; i++) { saveUndo(); entities.push({ type: 'LINE', layer: 0, x1: i, y1: 0, x2: i, y2: 5 }); } ensureEntityIds();`;
        const add = `saveUndo(); entities.push({ type: 'CIRCLE', layer: 0, cx: 0, cy: 0, radius: 3 }); ensureEntityIds();`;
        const press = () => app.eval(`document.querySelector('#cad-snack .sn-act').onclick();`);
        it('「↩ 元に戻す」の知らせ: そのあとに別の操作をしていたら、戻さずに知らせる', () => {
            app.eval(`${MANY} ${add} showUndoSnack('円を足しました'); ${add}`);
            assert.equal(app.val('undoStack.length'), 50);
            press();
            assert.equal(app.val('entities.length'), 62, 'あとの操作のほうを、まちがって戻さない');
            app.eval(`showUndoSnack('円を足しました');`);
            press();
            assert.equal(app.val('entities.length'), 61, 'すぐ押したときは戻る');
        });
        it('↩ → やり直し のあとは、同じ記録に戻っている', () => {
            app.eval(`${add} ${add}`);
            const m = app.val('undoMark()');
            app.eval('undo(); undo();');
            assert.equal(app.val('undoMark()'), 0);
            app.eval('redo(); redo();');
            assert.equal(app.val('undoMark()'), m);
            app.eval('undo(); redo();');
            assert.equal(app.val('undoMark()'), m);
            app.eval(add);
            assert.ok(app.val('undoMark()') > m);
        });
        it('張り合わせ: 組のあとにグループにしたら、Ctrl+Z は先にグループを戻す', () => {
            app.eval(`${MANY} alignStart([0, 1]); _align.sel = { x: 0, y: 0, t: '端点' }; _cogo.slots.AT = { x: 30, y: 30, name: '' }; _alignAfterPick(); alignPanel(); alignGroupTargets();`);
            const z = () => app.eval('if(!alignUndoStep()) undo();');
            z();
            assert.deepEqual(app.val('[_align.pairs.length, entities.filter((e) => e.gid).length]'), [1, 0]);
            z();
            assert.equal(app.val('_align.pairs.length'), 0);
        });
    });
    it('張り合わせ: グループにしたあと「点名が同じ点を組にする」→ Ctrl+Z は、先に組を戻す', () => {
        app.eval(`${POINTS} const nn = entities.length; addSurveyData([{ num: '1', name: 'A', X: 50, Y: 50, z: null }, { num: '2', name: 'B', X: 50, Y: 60, z: null }], []); ensureEntityIds();
            alignStart([...Array(nn).keys()]); alignGroupTargets(); alignPairByName();`.replace('const nn', 'window.nn').replace('Array(nn)', 'Array(window.nn)'));
        assert.equal(app.val('_align.pairs.length'), 2);
        app.eval('if(!alignUndoStep()) undo();');
        assert.deepEqual(app.val('[_align.pairs.length, entities.filter((e) => e.ogid).length]'), [0, 4]);
        app.eval('if(!alignUndoStep()) undo();');
        assert.equal(app.val('entities.filter((e) => e.ogid).length'), 0);
    });

    it('求積: 隠した図形（🚫 隠す・種類で絞る）の内側をタップしても、その図形は対象にしない', () => {
        app.eval(`${LOT} entities.push({ type: 'PLINE', layer: 0, closed: true, hidden: true, points: [{ x: 5, y: 5 }, { x: 9, y: 5 }, { x: 9, y: 9 }, { x: 5, y: 9 }] }); ensureEntityIds();
            cogoPickLot(); mouse.wcsX = 7; mouse.wcsY = 7; { const s = wcsToScreen(7, 7); mouse.screenX = s.x; mouse.screenY = s.y; } _cogoLotTapped();`);
        assert.equal(app.val('polygonArea(_cogo.area.pts)'), 400);
        app.eval('entities[1].hidden = false; cogoPickLot(); _cogoLotTapped();');
        assert.equal(app.val('polygonArea(_cogo.area.pts)'), 16, '見えていれば、いちばん小さい形');
    });

    it('求積表・辺長・面積・杭打ち表を置いて ↩: 作った画層も残らない。やり直すと画層も戻る', () => {
        app.eval(`${LOT} ${POINTS} _cogoUseEntity(0); undoStack = []; redoStack = [];`);
        const names = () => app.val('layers.map((l) => l.name)'), base = names();
        const cases = [['cogoPlaceAreaTable()', '求積表'], ['cogoWriteSides()', '辺長'], ['cogoWriteArea()', '面積']];
        cases.forEach(([code, what]) => {
            const n = app.val('entities.length');
            app.eval(code);
            assert.equal(app.val('undoStack.length'), 1, what + ': ↩ 1回分');
            assert.equal(names().length, base.length + 1, what);
            app.eval('undo()');
            assert.deepEqual([names(), app.val('entities.length')], [base, n], what + ': ↩ で画層も図形も戻る');
            app.eval('redo()');
            assert.equal(names().length, base.length + 1, what + ': やり直し');
            app.eval('undo(); redoStack = [];');
        });
        app.eval(`showStakePanel(); stakeSetMode('ts'); _cogo.slots.KS = { x: 0, y: 0, name: 'A' }; _cogo.slots.KB = { x: 10, y: 0, name: 'B' }; _stakeGo(1); stakePlaceTable();`);
        assert.ok(names().includes('杭打ち表'));
        app.eval('undo()');
        assert.deepEqual(names(), base);
    });

    it('スナップの種類のパネル（▼）: ふつうはボタンの上、上が狭く下のほうが広いときは下に開き、高さは空いている所まで', () => {
        const at = (top, h) => app.val(`(() => { const p = document.getElementById('osnap-panel'), ih = window.innerHeight; window.innerHeight = ${h}; p.style.display = 'none';
            toggleOsnapPanel({ target: { getBoundingClientRect: () => ({ top: ${top}, bottom: ${top} + 22, left: 300, right: 328 }) } });
            const r = [p.style.top, p.style.bottom, parseFloat(p.style.maxHeight)]; toggleOsnapPanel(); window.innerHeight = ih; return r; })()`);
        assert.deepEqual(at(800, 844), ['auto', '49px', 790]);
        assert.deepEqual(at(58, 390), ['85px', 'auto', 300], '横向きの全画面: 下に開く（以前は上に開いて、画面の外に出ていた）');
        assert.deepEqual(at(349, 390), ['auto', '46px', 339]);
    });

    it('未捕捉エラーが起きない', () => assert.deepEqual(app.errors(), []));
});
