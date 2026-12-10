'use strict';
// 求積: 点を順番に指定して求める（cad-cogo-ui.js。v5.62）。
//   区画の線が閉じていない・線がばらばらの図面でも、区画の角を順番に指定して座標法で面積を求める。
//   ・1点ずつ図面で指定（タッチはなぞって ☑確定）。3点から求積でき、指定のたびに結果が変わる
//   ・終わり方: 初めの点をもう一度・⭘ 閉じる・❌終了・Esc・Enter（そこまでの点で求積。ポリラインと同じ）
//   ・↶ 1つ戻す（帯・U・Ctrl+Z）・やり直す（Ctrl+Y）。図面の ↩ はしない
//   ・⬡ ポリラインにする: 指定した形を、閉じたポリラインとして図面に描く
// 面積は、アプリとは別の式（重心を引いてからの靴ひも公式）で求めた値と照らし合わせる（m・mm の図面、公共座標の大きさ）。
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, near } = require('./helpers/load-app.cjs');

// 照らし合わせる側: 測量座標（m）の多角形の面積。頂点の平均を引いてから求める（アプリの求積表は、座標をそのまま使う座標法）
function areaOf(pts) {
    const mx = pts.reduce((s, p) => s + p.X, 0) / pts.length, my = pts.reduce((s, p) => s + p.Y, 0) / pts.length;
    let a = 0;
    for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[(i + 1) % pts.length]; a += (p.X - mx) * (q.Y - my) - (q.X - mx) * (p.Y - my); }
    return Math.abs(a) / 2;
}

describe('求積: 点を順番に指定', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    beforeEach(() => {
        app.eval(`resetCommand(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }); currentLayerIndex = 0; initLayers();
            localStorage.setItem('cad_survey_unit', 'm'); window.innerWidth = 1024; view.x = 400; view.y = 300; view.scale = 1;
            _cogo.area = null; _cogo.areaPick = null; _cogo.pick = null; _cogo.slots = {}; _cogo.vals = {}; _cogo.tab = 'area'; _cogo.landMode = 'cm';
            ['pline-close-btn', 'line-undo-btn'].forEach((id) => { document.getElementById(id).style.display = 'none'; });`);
    });
    const pt = (x, y) => app.eval(`handlePointInput({ x: ${x}, y: ${y} }, true)`);
    const mode = () => app.val('cmdState.mode');
    const panel = () => app.val(`document.getElementById('property-panel').style.display === 'flex' ? document.getElementById('property-panel').textContent : ''`);
    const toast = () => app.val(`document.getElementById('cad-toast') ? document.getElementById('cad-toast').textContent : ''`);
    const prompt = () => app.val(`document.getElementById('command-prompt').textContent`);
    const disp = (id) => app.val(`document.getElementById('${id}').style.display`);
    const picked = () => JSON.parse(app.val('JSON.stringify(_cogo.areaPick ? _cogo.areaPick.pts : null)'));
    const area = () => app.val('(() => { const d = _cogoAreaData(); return d ? d.t.area : null; })()');
    const keydown = (k, opt) => app.eval(`document.body.dispatchEvent(new window.KeyboardEvent('keydown', Object.assign({ key: '${k}', bubbles: true, cancelable: true }, ${JSON.stringify(opt || {})})))`);

    it('角を順番に指定すると、3点から求積できる。指定のたびに結果が変わる。⭘ 閉じる で決まる', () => {
        app.eval(`showCogoPanel('area')`);
        assert.match(panel(), /📍 点を順番に指定して求積/);
        assert.match(panel(), /線が閉じていない・線がばらばらのときは、「📍 点を順番に指定して求積」/);
        app.eval('cogoPickAreaPoints()');
        assert.equal(mode(), 'WAITING_DIMCOGO_AREA');
        assert.equal(app.val('cogoIsPicking()'), true);
        assert.match(prompt(), /求積: 1点目をなぞって ☑確定（3点から求積できます）/);
        assert.equal(app.val(`document.getElementById('fs-dim-actionbar').style.display`), 'flex', '☑確定・❌終了 の帯');
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['none', 'none']);
        pt(0, 0);
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['none', ''], '1点から ↶ 1つ戻す');
        pt(40, 0);
        assert.equal(area(), null, '2点では、まだ求積しない');
        assert.match(prompt(), /求積: 3点目/);
        pt(40, 25);
        assert.ok(near(area(), 500, 1e-9), '3点: 三角形 40×25÷2');
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['', ''], '3点から ⭘ 閉じる');
        assert.match(prompt(), /求積: 4点目をなぞって ☑確定（⭘ 閉じる・❌終了 で求積）/);
        assert.match(panel(), /⭘ ここまでで求積（3点）/, 'PC では、パネルに途中の結果が出る');
        pt(0, 25);
        assert.ok(near(area(), 1000, 1e-9), '4点: 長方形');
        assert.equal(app.val('undoStack.length'), 0, '図面は変えていない');
        app.eval('plineCloseFromBar()'); // 帯の ⭘ 閉じる
        assert.equal(mode(), 'IDLE');
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.deepEqual(JSON.parse(app.val('JSON.stringify(_cogo.area)')), { id: null, picked: true, pts: [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 25 }, { x: 0, y: 25 }] });
        assert.match(panel(), /1000\.00/);
        assert.match(panel(), /周長（m）/);
        assert.match(panel(), /⬡ ポリラインにする/);
        assert.match(app.val(`document.getElementById('command-log').textContent`), /4点で求積しました: 面積 1000\.000000㎡/);
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['none', 'none'], '終わったら、帯のボタンを残さない');
        assert.doesNotThrow(() => app.eval('drawCogoOverlay()'));
    });

    for (const unit of ['m', 'mm']) {
        it(`面積が、別の式と同じ（公共座標の大きさ・${unit} の図面）。右回り・左回りのどちらで指定しても同じ`, () => {
            app.eval(`localStorage.setItem('cad_survey_unit', '${unit}')`);
            const f = unit === 'mm' ? 1000 : 1;
            // 測量座標（X＝北・Y＝東、m）の五角形。図面の座標は x＝Y×f・y＝X×f
            const sv = [{ X: -112360.25, Y: 23470.5 }, { X: -112360.25, Y: 23510.625 }, { X: -112338.5, Y: 23518.75 }, { X: -112321.125, Y: 23490.375 }, { X: -112335.75, Y: 23466.25 }];
            const want = areaOf(sv);
            for (const order of [sv, sv.slice().reverse()]) {
                app.eval('cogoPickAreaPoints()');
                order.forEach((p) => pt(p.Y * f, p.X * f));
                app.eval('cogoAreaPtsFinish()');
                assert.ok(near(area(), want, 1e-6), `アプリ ${area()} ／ 別の式 ${want}`);
                assert.equal(app.val('_cogoAreaData().t.rows.length'), 5);
                assert.equal(app.val('_cogoAreaData().twisted'), false);
            }
            // 順番をまちがえた（辺が交わる）ときは知らせる
            app.eval('cogoPickAreaPoints()');
            [sv[0], sv[2], sv[1], sv[3]].forEach((p) => pt(p.Y * f, p.X * f));
            app.eval('cogoAreaPtsFinish()');
            assert.equal(app.val('_cogoAreaData().twisted'), true);
            assert.match(panel(), /辺が交わっています。頂点の順番を確かめてください/);
        });
    }

    it('同じ点を続けて指定しても増えない（☑確定 の二度押し）。もう指定した点も増えない。初めの点をもう一度指定すると、閉じて求積する', () => {
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(0, 0);
        assert.equal(picked().length, 1);
        assert.match(toast(), /同じ点です/);
        pt(40, 0); pt(40, 25);
        pt(40, 0);
        assert.equal(picked().length, 3);
        assert.match(toast(), /その点は、もう指定しています/);
        pt(0, 25);
        pt(0, 0); // 初めの点 → 閉じる
        assert.equal(mode(), 'IDLE');
        assert.equal(app.val('_cogo.area.pts.length'), 4);
        assert.ok(near(area(), 1000, 1e-9));
        // 2点のときは、初めの点をもう一度指定しても閉じない（増えもしない）
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(10, 0); pt(0, 0);
        assert.equal(mode(), 'WAITING_DIMCOGO_AREA');
        assert.equal(picked().length, 2);
        assert.equal(app.val('cogoAreaPtsFinish()'), false);
        assert.match(toast(), /3点以上/);
        app.eval(`processCommand('CANCEL')`);
    });

    it('↶ 1つ戻す（帯・U・Ctrl+Z）と やり直す（Ctrl+Y）。図面の ↩ はしない。新しく指定したら、やり直しは捨てる', () => {
        app.eval(`entities.push({ type: 'LINE', layer: 0, color: null, x1: 500, y1: 500, x2: 600, y2: 500 }); saveUndo(); entities.push({ type: 'LINE', layer: 0, color: null, x1: 500, y1: 600, x2: 600, y2: 600 });`);
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(40, 0); pt(40, 25); pt(0, 25);
        assert.equal(app.val('lineUndoStep()'), true); // 帯の ↶
        assert.equal(picked().length, 3);
        assert.ok(near(area(), 500, 1e-9), '戻すと、途中の結果も戻る');
        app.eval(`processCommand('U')`);
        assert.equal(picked().length, 2);
        assert.equal(area(), null);
        assert.equal(disp('pline-close-btn'), 'none');
        keydown('z', { ctrlKey: true });
        assert.equal(picked().length, 1);
        assert.equal(app.val('entities.length'), 2, '図面の ↩ はしていない');
        assert.equal(app.val('undoStack.length'), 1);
        keydown('y', { ctrlKey: true }); keydown('z', { ctrlKey: true, shiftKey: true });
        assert.equal(picked().length, 3);
        assert.ok(near(area(), 500, 1e-9));
        // 全部戻したあとの ↶ は、知らせるだけ
        for (let i = 0; i < 3; i++) app.eval('cogoAreaUndoStep()');
        assert.equal(picked().length, 0);
        assert.equal(app.val('cogoAreaUndoStep()'), true);
        assert.equal(app.val('undoStack.length'), 1);
        assert.equal(disp('line-undo-btn'), 'none');
        // 新しく指定したら、やり直しは捨てる
        app.eval('cogoAreaRedoStep()'); // (0,0) を戻す
        pt(7, 7);
        assert.equal(app.val('cogoAreaRedoStep()'), true, 'やり直せるものが無くても、図面のやり直しにしない');
        assert.deepEqual(picked(), [{ x: 0, y: 0 }, { x: 7, y: 7 }]);
        app.eval(`processCommand('CANCEL')`);
        // 指定の途中でなければ、図面の ↩ に任せる
        assert.equal(app.val('cogoAreaUndoStep() || cogoAreaRedoStep()'), false);
    });

    it('❌終了・Esc・Enter でも、そこまでの点で求積する（ポリラインの終わり方と同じ）。3点より少なければ、始める前の対象に戻す', () => {
        // 始める前の対象: 閉じたポリライン
        app.eval(`entities.push({ type: 'PLINE', layer: 0, color: null, closed: true, lotName: '12-3', points: [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 110, y: 110 }] }); ensureEntityIds(); _cogoUseEntity(0); showCogoPanel('area');`);
        assert.ok(near(area(), 50, 1e-9));
        app.eval('cogoPickAreaPoints()');
        assert.equal(app.val('_cogo.vals.areaTitle'), '');
        pt(0, 0); pt(40, 0);
        app.eval(`processCommand('CANCEL')`);
        assert.equal(mode(), 'IDLE');
        assert.match(toast(), /3点より少ないので、求積しませんでした/);
        assert.ok(near(area(), 50, 1e-9), '前の対象に戻る');
        assert.equal(app.val('_cogo.vals.areaTitle'), '12-3', '区画名も戻る');
        // ❌終了（CANCEL）
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(40, 0); pt(40, 25);
        app.eval(`processCommand('CANCEL')`);
        assert.ok(near(area(), 500, 1e-9));
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.match(panel(), /⬡ ポリラインにする/);
        // Enter
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(40, 0); pt(40, 25); pt(0, 25);
        keydown('Enter');
        assert.equal(mode(), 'IDLE');
        assert.ok(near(area(), 1000, 1e-9));
        // Esc
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(20, 0); pt(20, 20);
        app.eval(`document.getElementById('command-input').dispatchEvent(new window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        assert.equal(mode(), 'IDLE');
        assert.ok(near(area(), 200, 1e-9));
    });

    it('指定の途中で、ほかのコマンド・区画のタップ・タブの切り替えに移っても、帯のボタン・途中の点を残さない', async () => {
        app.eval(`showCogoPanel('area'); cogoPickAreaPoints();`);
        pt(0, 0); pt(40, 0); pt(40, 25);
        app.eval(`processCommand('LINE')`);
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(disp('pline-close-btn'), 'none', '線分に移ったら、⭘ 閉じる を消す');
        app.eval(`processCommand('CANCEL'); showCogoPanel('area');`);
        assert.equal(app.val('_cogo.areaPick'), null, 'パネルを開いたときに、そこまでの点で締める');
        assert.ok(near(area(), 500, 1e-9));
        // 区画をタップする段階へ
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(10, 0);
        app.eval('cogoPickLot()');
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.equal(mode(), 'WAITING_COGO_LOT');
        app.eval(`processCommand('CANCEL')`);
        // タブの切り替え
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(10, 0); pt(10, 10);
        app.eval(`cogoSetTab('inv')`);
        assert.equal(mode(), 'IDLE');
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['none', 'none']);
        // 全体表示（段階が変わらないコマンド）では、ボタンを残す
        app.eval(`cogoSetTab('area'); cogoPickAreaPoints();`);
        pt(0, 0); pt(10, 0); pt(10, 10);
        app.eval(`processCommand('ZE')`);
        await new Promise((r) => setTimeout(r, 30));
        assert.equal(mode(), 'WAITING_DIMCOGO_AREA');
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['', '']);
        app.eval(`processCommand('CANCEL')`);
    });

    it('⬡ ポリラインにする: 指定した形を、閉じたポリラインとして今の画層に描く（↩ 1回分）。区画名を入れてあれば区画になる。↩ で消したら、また押せる', () => {
        app.eval(`layers.push({ name: '求積', color: '#ffffff', visible: true }); currentLayerIndex = 1; cogoPickAreaPoints();`);
        pt(23470.5, -112360.25); pt(23510.5, -112360.25); pt(23510.5, -112335.25); pt(23470.5, -112335.25);
        app.eval(`cogoAreaPtsFinish(); cogoValInput('areaTitle', '12-3');`);
        const before = area();
        assert.equal(app.val('entities.length'), 0);
        assert.equal(app.val('cogoAreaToPline()'), true);
        assert.equal(app.val('undoStack.length'), 1);
        assert.deepEqual(JSON.parse(app.val(`JSON.stringify((({ type, layer, closed, lotName, points }) => ({ type, layer, closed, lotName, points }))(entities[0]))`)),
            { type: 'PLINE', layer: 1, closed: true, lotName: '12-3', points: [{ x: 23470.5, y: -112360.25 }, { x: 23510.5, y: -112360.25 }, { x: 23510.5, y: -112335.25 }, { x: 23470.5, y: -112335.25 }] });
        assert.equal(app.val('_cogo.area.id === entities[0].id'), true, 'そのあとの求積は、描いた図形を見る');
        assert.equal(area(), before);
        assert.doesNotMatch(panel(), /⬡ ポリラインにする/, '描いたあとは出さない');
        assert.equal(app.val('cogoAreaToPline()'), false, '2本目は描かない');
        assert.match(toast(), /閉じたポリラインを描きました（4点・画層「求積」）/);
        assert.equal(app.val('_cogoLotList().length'), 1, '「区画から選ぶ」に出る');
        // 図形を動かすと、求積も今の形で計算し直す（今までの区画と同じ）
        app.eval(`entities[0].points[1].x += 10; entities[0].points[2].x += 10; _bumpGeomEpoch(); _cogoRender();`);
        assert.ok(near(area(), before + 10 * 25, 1e-6));
        // ↩ でポリラインが消えたら、指定した形に戻って、また押せる
        app.eval('undo(); _cogoRender();');
        assert.equal(app.val('entities.length'), 0);
        assert.match(panel(), /⬡ ポリラインにする/);
        assert.equal(app.val('cogoAreaToPline()'), true);
        // 区画名が無ければ、区画の名前は付けない
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(10, 0); pt(10, 10);
        app.eval('cogoAreaPtsFinish(); cogoAreaToPline();');
        assert.equal(app.val('entities[entities.length - 1].lotName'), undefined);
        // 指定の途中・区画をタップで選んだ対象では、何もしない
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(10, 0); pt(10, 10);
        assert.equal(app.val('cogoAreaToPline()'), false);
        app.eval(`processCommand('CANCEL'); _cogoUseEntity(0); _cogoRender();`);
        assert.equal(app.val('cogoAreaToPline()'), false);
    });

    it('指定した形でも、求積表・辺長・面積の記入・点名が今までどおり使える。コマンド AREAPT で始められる。スマホの幅では、指定のあいだパネルを隠す', () => {
        app.eval(`entities.push({ type: 'POINT', layer: 0, color: null, x: 0, y: 0, name: 'K1' }, { type: 'POINT', layer: 0, color: null, x: 40, y: 0, name: 'K2' }); ensureEntityIds();
            processCommand('AREAPT');`);
        assert.equal(mode(), 'WAITING_DIMCOGO_AREA');
        pt(0, 0); pt(40, 0); pt(40, 25); pt(0, 25);
        app.eval('cogoAreaPtsFinish()');
        assert.deepEqual([...app.val('_cogoAreaData().pts.map((p) => p.name)')], ['K1', 'K2', '3', '4'], '測点の上は点名、ほかは番号');
        const n0 = app.val('entities.length');
        app.eval('cogoWriteSides(); cogoWriteArea(); cogoPlaceAreaTable();');
        assert.ok(app.val('entities.length') > n0 + 5);
        assert.equal(app.val(`entities.some((e) => e.type === 'TEXT' && /1000\\.00㎡/.test(e.text || ''))`), true);
        // スマホの幅
        app.eval(`window.innerWidth = 390; showCogoPanel('area'); cogoPickAreaPoints();`);
        assert.equal(panel(), '', '図面を覆うので、指定のあいだは隠す');
        pt(0, 0); pt(40, 0); pt(40, 25);
        assert.equal(panel(), '');
        assert.match(prompt(), /求積: 4点目/);
        app.eval('plineCloseFromBar()');
        assert.match(panel(), /500\.00/, '終わるとパネルが戻る');
        assert.deepEqual(app.errors(), []);
    });

    // ===== G3（別の担当の点検）で見つかった点の直し =====
    const LOT = `entities.push({ type: 'PLINE', layer: 0, color: null, closed: true, lotName: '12-3', points: [{ x: 100, y: 100 }, { x: 110, y: 100 }, { x: 110, y: 110 }] }); ensureEntityIds();`;
    const tick = () => new Promise((r) => setTimeout(r, 30));

    it('段階を離れたその場で締める: そのあとに選んだ区画・一覧から選んだ区画と、指定した形を取り違えない（区画名も混ざらない）', async () => {
        // 4点を指定 → 段階を離れる（ほかのコマンド・右クリックなど）→ 区画を選んで測量計算を開く: 対象は選んだ区画
        app.eval(LOT + `showCogoPanel('area'); cogoPickAreaPoints();`);
        pt(0, 0); pt(40, 0); pt(40, 25); pt(0, 25);
        app.eval('resetCommand()');
        assert.equal(app.val('_cogo.areaPick'), null, 'その場で締める');
        assert.ok(near(area(), 1000, 1e-9));
        assert.equal(app.val('_cogo.vals.areaTitle'), '');
        app.eval(`cmdState.highlightIdx = 0; showCogoPanel('area');`);
        assert.ok(near(area(), 50, 1e-9), '選んだ区画が対象（以前は、指定した形の 1000㎡ が区画 12-3 の名前で出た）');
        assert.equal(app.val('_cogo.vals.areaTitle'), '12-3');
        assert.equal(app.val('_cogo.area.id === entities[0].id'), true);
        // 2点で離れても、選んだ区画を捨てない
        app.eval(`cmdState.highlightIdx = -1; cogoPickAreaPoints();`);
        pt(0, 0); pt(40, 0);
        app.eval(`resetCommand(); cmdState.highlightIdx = 0; showCogoPanel('area');`);
        assert.ok(near(area(), 50, 1e-9));
        // 指定の途中に、一覧から区画を選ぶ: 点の指定はやめて、その区画を対象にする
        app.eval(`cmdState.highlightIdx = -1; cogoPickAreaPoints();`);
        pt(0, 0); pt(40, 0); pt(40, 25);
        app.eval(`cogoChooseLot(String(entities[0].id))`);
        assert.equal(mode(), 'IDLE');
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.ok(near(area(), 50, 1e-9));
        assert.equal(app.val('_cogo.vals.areaTitle'), '12-3');
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['none', 'none']);
        assert.doesNotMatch(panel(), /ここまでで求積/);
        assert.doesNotMatch(toast(), /3点より少ない/, '自分で区画を選んだときは、知らせを出さない');
        // 一覧の「区画から選ぶ」（空の値）では、指定をやめない
        app.eval('cogoPickAreaPoints()');
        pt(0, 0);
        app.eval(`cogoChooseLot('')`);
        assert.equal(mode(), 'WAITING_DIMCOGO_AREA');
        app.eval(`processCommand('CANCEL')`);
        await tick();
    });

    it('右クリック・C でも、そこまでの点で求積して結果を出す。ほかのコマンドに移ったら、パネルの途中の表示を結果に描き直す', async () => {
        app.eval(`showCogoPanel('area'); cogoPickAreaPoints();`);
        pt(0, 0); pt(40, 0); pt(40, 25); pt(0, 25);
        app.eval(`canvas.dispatchEvent(new window.MouseEvent('mousedown', { button: 2, bubbles: true, cancelable: true, clientX: 300, clientY: 300 }))`);
        assert.equal(mode(), 'IDLE');
        assert.ok(near(area(), 1000, 1e-9));
        assert.match(panel(), /1000\.00/, '結果のパネルが出る（以前は、パネルが消えて結果が出なかった）');
        assert.match(panel(), /⬡ ポリラインにする/);
        // C（閉じる）: 円のコマンドにしない
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(40, 0);
        assert.equal(app.val(`processCommand('C')`), false, '2点では閉じられない');
        assert.equal(mode(), 'WAITING_DIMCOGO_AREA', '円のコマンドに移らない');
        pt(40, 25);
        app.eval(`processCommand('C')`);
        assert.equal(mode(), 'IDLE');
        assert.ok(near(area(), 500, 1e-9));
        // ほかのコマンド（削除）に移った: パネルに「ここまでで求積」を残さない
        app.eval('cogoPickAreaPoints()');
        pt(0, 0); pt(20, 0); pt(20, 20);
        assert.match(panel(), /ここまでで求積（3点）/);
        app.eval(`processCommand('ERASE')`);
        await tick();
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.doesNotMatch(panel(), /ここまでで求積/);
        assert.match(panel(), /200\.00/);
        assert.match(panel(), /⬡ ポリラインにする/);
        assert.deepEqual([disp('pline-close-btn'), disp('line-undo-btn')], ['none', 'none']);
        app.eval(`processCommand('CANCEL')`);
    });

    it('ほかの機能の点の指定を ❌終了 しても、その機能に戻る（測量計算に戻らない）。張り合わせの片付けで帯の ↶ が消えない。辺が交わったら途中でも知らせる', () => {
        // 3点を指定した途中で、張り合わせの点の指定へ → ❌終了: 張り合わせの片付けが走る
        app.eval(`entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 40, y2: 0 }, { type: 'LINE', layer: 0, color: null, x1: 40, y1: 0, x2: 40, y2: 25 }); ensureEntityIds();
            showCogoPanel('area'); cogoPickAreaPoints();`);
        pt(0, 0); pt(40, 0); pt(40, 25);
        app.eval(`alignStart([0, 1]); alignPickInDrawing();`);
        assert.equal(app.val('_cogo.areaPick'), null, '張り合わせの指定を始めた時点で、求積の点は締める');
        pt(0, 0);
        assert.equal(app.val('!!_align.sel && _align.loop'), true);
        app.eval(`processCommand('CANCEL')`);
        assert.equal(app.val('!!_align.sel || _align.loop'), false, '張り合わせの側の片付けが走る');
        assert.match(panel(), /張り合わせ点/, '張り合わせのパネルに戻る');
        app.eval('alignCancel()');
        // 指定の途中に、張り合わせの片付け（図面を開く道で呼ばれる）が走っても、帯の ↶ は残る
        app.eval(`showCogoPanel('area'); cogoPickAreaPoints();`);
        pt(0, 0);
        assert.equal(disp('line-undo-btn'), '');
        app.eval('alignReset()');
        assert.equal(disp('line-undo-btn'), '');
        // 順番をまちがえて辺が交わった: 途中でも知らせる（スマホでは、パネルを隠しているので）
        pt(40, 25); pt(40, 0);
        app.eval(`showToast('x', 10)`);
        pt(0, 25);
        assert.match(toast(), /辺が交わっています。点の順番を確かめてください/);
        assert.equal(app.val('_cogo.areaPick.twisted'), true);
        app.eval('cogoAreaUndoStep()');
        assert.equal(app.val('_cogo.areaPick.twisted'), false);
        assert.match(app.val('_cogo.areaPick.areaText'), /^500\.000㎡$/);
        assert.doesNotThrow(() => app.eval('drawCogoOverlay()'));
        // スナップしていない点は、記録に出す
        assert.match(app.val(`document.getElementById('command-log').textContent`), /（スナップなし）/);
        // 捨てる（練習ツアーの終わりなど）: 始める前の対象に戻す
        assert.equal(app.val('cogoAreaPtsDiscard()'), true);
        assert.equal(mode(), 'IDLE');
        assert.equal(app.val('_cogo.areaPick'), null);
        assert.equal(app.val('cogoAreaPtsDiscard()'), false);
        assert.deepEqual(app.errors(), []);
    });

    it('ポリラインのコマンドの名前は「ポリライン」（以前は「複線」）: 左のツールバー・お気に入り', () => {
        assert.equal(app.val(`document.querySelector('.tool-btn[onclick*="PLINE"] .tool-lbl').textContent`), 'ポリライン');
        assert.equal(app.val(`[...document.querySelectorAll('.tool-lbl')].some((s) => s.textContent === '複線')`), false);
        assert.equal(app.val(`FAV_CATALOG.find((d) => d.id === 'PLINE').label`), 'ポリライン');
    });
});
