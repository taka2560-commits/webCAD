'use strict';
// PC の右クリックメニュー（cad-ctxmenu.js。v5.64）。マウスのある PC だけ（指で触る画面では、今までどおり）。
//   jsdom には matchMedia が無いので、そのままでは「PC ではない」。PC の場合は matchMedia を差し替えて確かめる。
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

describe('右クリックメニュー（PC）', () => {
    let app;
    before(async () => {
        app = await loadApp();
        app.eval(`window.__fire = (type, init) => canvas.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, clientX: 300, clientY: 200, button: 2 }, init)));
            window.__rclick = (init) => { __fire('mousedown', init); __fire('contextmenu', init); };
            window.__menu = () => { const el = document.getElementById('ctx-menu'); return el && !el.hidden ? [...el.querySelectorAll('.ctx-item, .ctx-head, .ctx-chip')].map(b => b.textContent.trim().replace(/[(][A-Z][)]/, '')) : null; };
            window.__pick = (label) => { const b = [...document.querySelectorAll('#ctx-menu button')].find(q => q.querySelector('.ctx-label') ? q.querySelector('.ctx-label').textContent.replace(/[(][A-Z][)]$/, '') === label : q.textContent.trim() === label); if(!b) throw new Error('メニューに無い: ' + label); b.click(); };
            window.__at = (x, y) => { mouse.wcsX = x; mouse.wcsY = y; const s = wcsToScreen(x, y); mouse.screenX = s.x; mouse.screenY = s.y; snapResult = null; };`);
    });
    after(() => app.close());
    beforeEach(() => {
        app.eval(`ctxMenuClose(); resetCommand(); closePropertyPanel(); entities.length = 0; undoStack.length = 0; redoStack.length = 0; clearSelection();
            window.innerWidth = 1024; view.x = 400; view.y = 300; view.scale = 4; window.matchMedia = () => ({ matches: true }); setDisplayPref('rclick', 'menu'); _ctx.recent = []; _ctx.touchAt = 0; __at(200, 200);`);
    });

    it('PC でないとき（指で触る画面）は、メニューを出さず、今までどおり右クリックでコマンドを終える', () => {
        app.eval(`window.matchMedia = () => ({ matches: false }); processCommand('L')`);
        assert.equal(app.eval('ctxMenuIsPc()'), false);
        app.eval(`__rclick()`);
        assert.equal(app.eval('cmdState.mode'), 'IDLE');
        assert.equal(app.val('__menu()'), null);
        // PC でも、指で触った直後（長押しのメニュー）は出さない。メニューを一度も開いていなくても、触った時刻を覚えている
        app.eval(`window.matchMedia = () => ({ matches: true }); _ctx.touchAt = 0; document.body.dispatchEvent(new Event('touchstart', { bubbles: true }));`);
        assert.ok(app.eval('_ctx.touchAt') > 0, '読み込んだときから touchstart を見ている');
        app.eval(`__rclick()`);
        assert.equal(app.val('__menu()'), null);
    });

    it('何もしていないとき: 繰り返し（直前のコマンド）・最近のコマンド・元に戻す・全体表示など。打ち間違いは覚えない', () => {
        app.eval(`__rclick()`);
        assert.match(app.val('__menu()')[0], /繰り返し（まだコマンドを使っていません）/);
        assert.equal(app.eval(`document.querySelector('#ctx-menu [data-ctx="0"]').disabled`), true);
        app.eval(`ctxMenuClose(); processCommand('L'); processCommand('CANCEL'); processCommand('C'); processCommand('CANCEL'); processCommand('NOSUCH'); processCommand('LINE'); processCommand('CANCEL')`);
        assert.deepEqual(app.val('ctxRecent()'), ['LINE', 'C']); // L と LINE は同じもの。CANCEL・打ち間違いは入れない
        app.eval(`__rclick()`);
        const m = app.val('__menu()');
        assert.equal(m[0], '繰り返し: 線分（LINE）');
        assert.ok(m.includes('最近のコマンド') && m.includes('円（C）') && m.includes('全体表示') && m.includes('オプション…'));
        app.eval(`__pick('繰り返し: 線分（LINE）')`);
        assert.equal(app.eval('cmdState.mode'), 'WAITING_LINE_P1');
        assert.equal(app.val('__menu()'), null, '選ぶと閉じる');
        assert.deepEqual(app.errors(), []);
    });

    it('コマンドの途中: すぐには終えず、メニューから「終える」「1点戻す」「キャンセル」。スナップ（次の1点だけ）も選べる', () => {
        app.eval(`processCommand('PL'); handlePointInput({ x: 0, y: 0 }, true); handlePointInput({ x: 10, y: 0 }, true); handlePointInput({ x: 10, y: 10 }, true); __rclick()`);
        assert.equal(app.eval('cmdState.mode'), 'WAITING_PLINE_NEXT', '右クリックだけでは終わらない');
        const m = app.val('__menu()');
        assert.deepEqual(m.slice(0, 4), ['ポリラインを終えるEnter', '閉じて終えるC', '1点戻すCtrl+Z', 'キャンセルEsc']);
        assert.ok(m.includes('スナップ（次の1点だけ）') && m.includes('端点') && m.includes('2点の中点'));
        app.eval(`__pick('1点戻す')`);
        assert.equal(app.eval('cmdState.points.length'), 2);
        app.eval(`__rclick(); __pick('中点')`);
        assert.equal(app.eval(`typeof snapOverride !== 'undefined' ? snapOverride : (window.snapOverrideKey || 'mid')`), 'mid');
        app.eval(`__rclick(); __pick('ポリラインを終える')`);
        assert.equal(app.eval('cmdState.mode'), 'IDLE');
        assert.deepEqual(app.val(`entities.map(e => [e.type, e.points.length])`), [['PLINE', 2]]);
        assert.deepEqual(app.errors(), []);
    });

    it('Shift＋右クリックは、スナップだけ。求積の点の指定は「ここまでの点で求積する」', () => {
        app.eval(`processCommand('L'); handlePointInput({ x: 0, y: 0 }, true); __rclick({ shiftKey: true })`);
        const m = app.val('__menu()');
        assert.equal(m[0], 'スナップ（次の1点だけ）');
        assert.ok(!m.some((t) => /キャンセル|終える/.test(t)));
        app.eval(`ctxMenuClose(); processCommand('CANCEL'); processCommand('AREAPT')`);
        assert.equal(app.eval('cmdState.mode'), 'WAITING_DIMCOGO_AREA');
        app.eval(`__rclick()`);
        assert.equal(app.val('__menu()')[0], 'ここまでの点で求積するEnter');
        app.eval(`__pick('キャンセル')`);
        assert.equal(app.eval('cmdState.mode'), 'IDLE');
    });

    it('図形の上で右クリックすると、その図形を選んでから編集のメニュー。移動・削除・類似選択・選択解除', () => {
        app.eval(`entities.push({ type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 10, y2: 0 }, { type: 'LINE', layer: 0, color: null, x1: 0, y1: 5, x2: 10, y2: 5 }); ensureEntityIds(); _bumpGeomEpoch(); __at(5, 0); __rclick()`);
        assert.equal(app.eval('cmdState.highlightIdx'), 0);
        const m = app.val('__menu()');
        assert.equal(m[0], '1個を選択中');
        ['移動M', '複写CO', '回転RO', '鏡像MI', '尺度変更SC', '削除Del', '選択解除Esc', 'プロパティコピーMA'].forEach((t) => assert.ok(m.includes(t), t));
        app.eval(`__pick('類似選択（同じ種類・画層）')`);
        assert.deepEqual(app.val('cmdState.selectedIndices'), [0, 1]);
        // 選んでいる図形の上・何も無い所で右クリックしても、選択はそのまま
        app.eval(`__at(200, 200); __rclick()`);
        assert.equal(app.val('__menu()')[0], '2個を選択中');
        app.eval(`__pick('削除')`);
        assert.equal(app.eval('entities.length'), 0);
        app.eval(`undo(); __at(5, 5); __rclick(); __pick('移動')`);
        assert.match(app.eval('cmdState.mode'), /WAITING_MOVE/);
        assert.deepEqual(app.errors(), []);
    });

    it('閉じ方: 外をクリック・Esc・コマンドを打つ。↑↓ で選べる（使えない項目は飛ばす）', () => {
        app.eval(`__rclick()`);
        app.eval(`document.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }))`);
        assert.equal(app.val('__menu()'), null);
        app.eval(`__rclick(); document.getElementById('ctx-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }))`);
        assert.notEqual(app.eval(`document.activeElement.disabled`), true);
        assert.equal(app.eval(`document.activeElement.closest('#ctx-menu') !== null`), true);
        app.eval(`document.getElementById('ctx-menu').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        assert.equal(app.val('__menu()'), null);
        app.eval(`__rclick(); processCommand('L')`);
        assert.equal(app.val('__menu()'), null);
        assert.equal(app.eval(`document.getElementById('ctx-menu').getAttribute('role')`), 'menu');
    });

    it('オプション「右クリック（PC）」: 作図中は終了（何もしていないときだけメニュー）・メニューなし（今までどおり）', () => {
        app.eval(`setDisplayPref('rclick', 'quick'); processCommand('L'); handlePointInput({ x: 0, y: 0 }, true); handlePointInput({ x: 10, y: 0 }, true); __rclick()`);
        assert.equal(app.eval('cmdState.mode'), 'IDLE', '作図中はすぐ終える');
        assert.equal(app.val('__menu()'), null, '終えた直後に、何もしていないときのメニューを出さない');
        app.eval(`__at(200, 200); __rclick()`);
        assert.ok(app.val('__menu()'));
        app.eval(`ctxMenuClose(); setDisplayPref('rclick', 'off'); __rclick()`);
        assert.equal(app.val('__menu()'), null);
        app.eval(`processCommand('L'); __rclick()`);
        assert.equal(app.eval('cmdState.mode'), 'IDLE');
        app.eval(`showOptionsPanel()`);
        assert.match(app.eval(`document.getElementById('property-panel').textContent`), /右クリック（PC）/);
        assert.deepEqual(app.errors(), []);
    });
});
