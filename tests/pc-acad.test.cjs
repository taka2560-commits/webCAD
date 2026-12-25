'use strict';
// PC の操作を AutoCAD に寄せる（cad-pc.js・cad-ctxmenu.js のキー。v5.71）。マウスのある PC だけで、スマホ・タブレットは今までどおり
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

describe('PC の操作（AutoCAD 風）', () => {
    let app;
    const sel = () => app.val(`_pcSelection().slice().sort((a, b) => a - b)`);
    const mode = () => app.eval('cmdState.mode');
    const line = (i) => app.val(`(() => { const e = entities[${i}]; return [e.x1, e.y1, e.x2, e.y2].map(v => +v.toFixed(6)); })()`);
    before(async () => {
        app = await loadApp();
        app.eval(`
            window.__at = (x, y) => { const s = wcsToScreen(x, y), r = canvas.getBoundingClientRect(); return { clientX: s.x + r.left, clientY: s.y + r.top }; };
            window.__ev = (el, type, init) => el.dispatchEvent(new MouseEvent(type, Object.assign({ bubbles: true, cancelable: true, button: 0 }, init)));
            window.__move = (x, y) => __ev(canvas, 'mousemove', __at(x, y));
            window.__click = (x, y, o) => { const p = Object.assign(__at(x, y), o || {}); __ev(canvas, 'mousemove', p); __ev(canvas, 'mousedown', p); __ev(canvas, 'mouseup', p); if(p.button === 2) __ev(canvas, 'contextmenu', p); };
            window.__drag = (x1, y1, x2, y2, o) => { __ev(canvas, 'mousedown', Object.assign(__at(x1, y1), o)); __ev(canvas, 'mousemove', Object.assign(__at(x2, y2), o)); __ev(canvas, 'mouseup', Object.assign(__at(x2, y2), o)); };
            window.__key = (key, o, el) => { const e = new KeyboardEvent('keydown', Object.assign({ key, bubbles: true, cancelable: true }, o || {})); (el || document.body).dispatchEvent(e); return e.defaultPrevented; };
            window.__type = (s) => { commandInput.value = s; __key('Enter', {}, commandInput); };
            window.__menuKeys = () => Object.fromEntries([...document.querySelectorAll('#ctx-menu [aria-keyshortcuts]')].map(b => [b.getAttribute('aria-keyshortcuts'), (b.querySelector('.ctx-label') || b).textContent.replace(/[(][A-Z][)]$/, '')]));
            window.__L = (x1, y1, x2, y2, o) => Object.assign({ type: 'LINE', layer: 0, color: null, x1, y1, x2, y2 }, o);`);
    });
    after(() => app.close());
    beforeEach(() => {
        app.eval(`ctxMenuClose(); pcTextEditClose(false); pcWinCancel(); resetCommand(); closePropertyPanel(); clearSelection(); undoStack.length = 0; redoStack.length = 0;
            entities.length = 0; entities.push(__L(-20, 10, 20, 10), __L(-20, 0, 20, 0), __L(-20, -10, 20, -10), { type: 'TEXT', layer: 0, color: null, x: 30, y: 0, text: 'ABC', height: 3, rotation: 0 }); ensureEntityIds(); _bumpGeomEpoch();
            view.x = 400; view.y = 300; view.scale = 5; view.rotation = 0; window.matchMedia = () => ({ matches: true }); window.areaSelectEnabled = false; window.orthoMode = false; window.osnapEnabled = false; setDisplayPref('pcOps', 'acad'); setDisplayPref('rclick', 'menu');
            _ctx.recent = []; _ctx.touchAt = 0; lastTouchTime = 0; _pc.hist = []; _pc.histAt = 0; _pc.clip = null; _pc.eatCtx = 0; _pc.prev = []; commandInput.value = ''; setSurveyUnit('m');`);
    });

    it('スマホ・タブレット、指で触った直後、オプション「今まで」では、クリックで選び替え・窓なし・Delete なし（今までどおり）', () => {
        for(const off of [`window.matchMedia = () => ({ matches: false })`, `_ctx.touchAt = Date.now()`, `setDisplayPref('pcOps', 'old')`]) {
            app.eval(`_ctx.touchAt = 0; window.matchMedia = () => ({ matches: true }); setDisplayPref('pcOps', 'acad'); clearSelection(); ${off}; __click(-10, 10); __click(-10, 0);`);
            assert.deepEqual(sel(), [1], off);
            app.eval(`__click(-24, 14); __click(24, -14);`);
            assert.deepEqual(sel(), [], off);
            assert.equal(app.eval('mouse.isSelecting'), false, off);
        }
        app.eval(`window.matchMedia = () => ({ matches: false }); __click(-10, 10); __key('Delete'); __type('E');`);
        assert.equal(app.eval('entities.length'), 3, '選んでから E は、今までも消える');
        app.eval(`__type('M')`);
        assert.equal(mode(), 'WAITING_MOVE_SELECT', 'スマホの移動は今までの段階');
    });

    it('クリックで足す・Shift＋クリックで外す・空いた所のクリックでは消えない・Esc でやめる', () => {
        app.eval(`__click(-10, 10); __click(-10, 0); __click(-10, 0);`);
        assert.deepEqual(sel(), [0, 1]);
        app.eval(`__click(-10, 10, { shiftKey: true })`);
        assert.deepEqual(sel(), [1]);
        app.eval(`__click(0, 5)`);
        assert.deepEqual(sel(), [1]);
        app.eval(`__key('Escape')`);
        assert.equal(app.eval('mouse.isSelecting'), false, '1回目の Esc は窓だけ');
        assert.deepEqual(sel(), [1]);
        app.eval(`__key('Escape')`);
        assert.deepEqual(sel(), []);
        assert.deepEqual(app.errors(), []);
    });

    it('窓選択（左→右: 入ったもの）・交差選択（右→左: 触れたもの）。2回クリックでもドラッグでも。Shift で外す', () => {
        app.eval(`__click(-24, 14); __click(24, -5);`);
        assert.deepEqual(sel(), [0, 1]);
        app.eval(`clearSelection(); __drag(-24, 14, 24, -5)`);
        assert.deepEqual(sel(), [0, 1]);
        app.eval(`clearSelection(); __drag(5, 14, -5, -5)`);
        assert.deepEqual(sel(), [0, 1]);
        app.eval(`clearSelection(); __drag(-5, 14, 5, -5)`);
        assert.deepEqual(sel(), [], '窓に入りきっていない');
        app.eval(`__drag(5, 14, -5, -14); __drag(5, 5, -5, -5, { shiftKey: true })`);
        assert.deepEqual(sel(), [0, 2]);
        assert.equal(app.eval('entities.length'), 4);
    });

    it('交差選択は、外枠でなく本当の線で見る（斜めの線・円・円弧・長方形の中の空き地では選ばない）', () => {
        app.eval(`entities.length = 0; entities.push(__L(-20, -20, 20, 20), { type: 'CIRCLE', layer: 0, color: null, cx: 0, cy: 0, radius: 25 }, { type: 'ARC', layer: 0, color: null, cx: 0, cy: 0, radius: 15, startAngle: 0, endAngle: Math.PI / 2, counterclockwise: true },
            { type: 'RECTANG', layer: 0, color: null, x1: -30, y1: -30, x2: 30, y2: 30 }); ensureEntityIds(); _bumpGeomEpoch();`);
        app.eval(`__drag(12, -5, 8, -10)`);
        assert.deepEqual(sel(), [], '図形の外枠の中の空き地');
        app.eval(`__drag(-9, -6, -13, -14)`);
        assert.deepEqual(sel(), [0], '円弧の無い側の 15m では、円弧は選ばない');
        app.eval(`clearSelection(); __drag(17, 3, 13, 2)`);
        assert.deepEqual(sel(), [2]);
        app.eval(`clearSelection(); __drag(40, 3, 21, 2)`);
        assert.deepEqual(sel(), [1, 3]);
    });

    it('グループは、窓ではぜんぶ入ったとき・交差では1つでも触れたときに、まとめて選ぶ。非表示の画層・写真の印は選ばない', () => {
        app.eval(`entities[0].ogid = 'g1'; entities[1].ogid = 'g1'; layers.push({ name: 'かくす', color: '#ffffff', visible: false }); entities[2].layer = layers.length - 1; window.groupSelectEnabled = true; _bumpGeomEpoch(); __drag(-24, 14, 24, 5)`);
        assert.deepEqual(sel(), []);
        app.eval(`__drag(5, 14, -5, 5)`);
        assert.deepEqual(sel(), [0, 1]);
        app.eval(`clearSelection(); __key('a', { ctrlKey: true })`);
        assert.deepEqual(sel(), [0, 1, 3]);
        app.eval(`layers.pop(); entities[2].layer = 0`);
    });

    it('先に命令: M → 2本選ぶ → Enter → 基点 → 向き＋長さ。1回で終わる。↩ で戻る', () => {
        app.eval(`__type('m')`);
        assert.equal(mode(), 'WAITING_PC_SELECT');
        app.eval(`__click(-10, 10); __click(-10, 0); __key('Enter')`);
        assert.equal(mode(), 'WAITING_MOVE_BASE');
        app.eval(`__click(0, 5); __move(8, 5); __type('3')`);
        assert.equal(mode(), 'IDLE');
        assert.deepEqual([line(0), line(1), line(2)], [[-17, 10, 23, 10], [-17, 0, 23, 0], [-20, -10, 20, -10]]);
        app.eval(`undo()`);
        assert.deepEqual(line(0), [-20, 10, 20, 10]);
        assert.deepEqual(app.errors(), []);
    });

    it('選ぶ途中の右クリックは Enter と同じで、メニューは出ない。何も選ばずに Enter なら終わる。ALL・P・L', () => {
        app.eval(`__type('E'); __click(-10, 10); __click(0, 5, { button: 2 });`);
        assert.equal(app.eval('entities.length'), 3);
        assert.equal(mode(), 'IDLE');
        assert.equal(app.eval(`!!document.querySelector('#ctx-menu:not([hidden])')`), false);
        app.eval(`__type('E'); __key('Enter')`);
        assert.deepEqual([mode(), app.eval('entities.length')], ['IDLE', 3]);
        app.eval(`__click(-10, 0); __key('Escape'); __type('M'); __type('P')`);
        assert.deepEqual(sel(), [0], 'P は前に選んだ図形');
        app.eval(`__type('L')`);
        assert.deepEqual(sel(), [0, 2]);
        app.eval(`__type('ALL')`);
        assert.deepEqual(sel(), [0, 1, 2]);
        app.eval(`__key('Escape')`);
        assert.equal(mode(), 'IDLE');
    });

    it('複写は、Enter を押すまで続けて置ける。もとの図形は動かない', () => {
        app.eval(`__click(-10, 10); __type('cp'); __click(0, 5); __click(3, 5); __click(7, 5);`);
        assert.equal(mode(), 'WAITING_COPY_DEST');
        assert.deepEqual([line(0), line(4), line(5)], [[-20, 10, 20, 10], [-17, 10, 23, 10], [-13, 10, 27, 10]]);
        app.eval(`__key('Enter')`);
        assert.deepEqual([mode(), app.eval('entities.length')], ['IDLE', 6]);
    });

    it('Enter・スペースで直前のコマンド。Delete で削除。コマンド欄のスペースは決定。↑ で前に打った字', () => {
        app.eval(`__type('L'); __key('Escape'); __key(' ')`);
        assert.equal(mode(), 'WAITING_LINE_P1');
        app.eval(`__key('Escape'); commandInput.value = 'c'; __key(' ', {}, commandInput)`);
        assert.equal(mode(), 'WAITING_CIRCLE_CENTER');
        app.eval(`__key('Escape'); __key('ArrowUp', {}, commandInput)`);
        assert.equal(app.eval('commandInput.value'), 'c');
        app.eval(`__key('ArrowUp', {}, commandInput)`);
        assert.equal(app.eval('commandInput.value'), 'L');
        app.eval(`commandInput.value = ''; __click(-10, 10); __click(-10, 0); __key('Delete')`);
        assert.equal(app.eval('entities.length'), 2);
        app.eval(`undo()`);
        assert.equal(app.eval('entities.length'), 4);
    });

    it('入力欄・メニュー・パネルの中のキーは横取りしない（文字を書いている途中の Delete・Enter・Ctrl+A）', () => {
        app.eval(`__click(-10, 10); const i = document.createElement('input'); i.id = '__in'; document.body.appendChild(i);`);
        for(const k of [`'Delete'`, `'Enter'`, `' '`, `'a', { ctrlKey: true }`, `'c', { ctrlKey: true }`, `'v', { ctrlKey: true }`]) {
            const [key, o] = k.includes('{') ? [k.split(', ')[0], k.slice(k.indexOf('{'))] : [k, '{}'];
            assert.equal(app.eval(`__key(${key}, ${o}, document.getElementById('__in'))`), false, k);
        }
        assert.equal(app.eval('entities.length'), 4);
        app.eval(`document.getElementById('__in').remove(); commandInput.value = 'abc'`);
        assert.equal(app.eval(`__key('Delete', {}, commandInput)`), false);
        assert.equal(app.eval(`__key('c', { ctrlKey: true }, commandInput)`), false);
        assert.equal(app.eval(`__key('Enter', { isComposing: true }, commandInput)`), false, '日本語の変換の Enter');
    });

    it('線分: 向き＋長さ、@長さ<角度（左回り）、C で閉じる。長さは表示の単位', () => {
        app.eval(`__type('L'); __click(0, 0); __move(5, 0); __type('10'); __type('@10<90'); __type('@10<180'); __type('c')`);
        assert.equal(mode(), 'IDLE');
        assert.deepEqual([4, 5, 6, 7].map(line), [[0, 0, 10, 0], [10, 0, 10, 10], [10, 10, 0, 10], [0, 10, 0, 0]]);
        app.eval(`__type('L'); __click(0, 0); __type('C')`);
        assert.equal(mode(), 'WAITING_LINE_P2', '閉じられないときは続ける（円のコマンドに変わらない）');
        app.eval(`__key('Escape'); setSurveyUnit('m'); setDisplayPref('lengthDisplay', 'mm')`);
        const unit = app.eval(`fromDisplayUnit(1000, 'len')`);
        app.eval(`__type('L'); __click(0, 0); __move(5, 0); __type('1000')`);
        assert.deepEqual(app.val(`(() => { const e = entities[entities.length - 1]; return [e.x1, e.x2]; })()`), [0, unit]);
        app.eval(`setDisplayPref('lengthDisplay', 'auto')`);
    });

    it('回転は、基点のあとに角度（左回り＋）。鏡像・尺度変更も、選んで Enter から進む', () => {
        app.eval(`__type('RO'); __click(-10, 10); __key('Enter'); __click(-20, 10); __type('90')`);
        assert.deepEqual(line(0), [-20, 10, -20, 50]);
        assert.equal(mode(), 'IDLE');
        for(const c of ['MI', 'SC', 'AR']) {
            app.eval(`__type('${c}'); __click(-10, 0); __key('Enter')`);
            assert.ok(mode() !== 'IDLE' && mode() !== 'WAITING_PC_SELECT', c + ' ' + mode());
            app.eval(`__key('Escape'); resetCommand(); clearSelection()`);
        }
        assert.deepEqual(app.errors(), []);
    });

    it('コピーと貼り付け: 左下を基点に置く。別の図面（画層が無い・単位が mm）でも、画層を足して大きさを合わせる', () => {
        app.eval(`layers.push({ name: '外構', color: '#ff0000', visible: true }); entities[0].layer = layers.length - 1; __click(-10, 10); __key('c', { ctrlKey: true }); __key('v', { ctrlKey: true }); __click(0, 30)`);
        assert.deepEqual(line(4), [0, 30, 40, 30]);
        assert.equal(app.eval('entities[4].layer'), app.eval('layers.length - 1'));
        assert.equal(mode(), 'IDLE');
        app.eval(`clearSelection(); entities.length = 0; layers.length = 1; setSurveyUnit('mm'); processCommand('PASTEORIG')`);
        assert.deepEqual(line(0), [-20000, 10000, 20000, 10000]);
        assert.deepEqual(app.val(`layers.map(l => l.name)[entities[0].layer]`), '外構');
        app.eval(`undo()`);
        assert.equal(app.eval('entities.length'), 0);
        app.eval(`setSurveyUnit('m')`);
    });

    it('切り取り Ctrl+X → 貼り付けで、同じ図形が1つだけ。何も選んでいない Ctrl+C はブラウザに任せる', () => {
        assert.equal(app.eval(`__key('c', { ctrlKey: true })`), false);
        assert.equal(app.eval(`__key('v', { ctrlKey: true })`), false, 'まだコピーしていない');
        app.eval(`__click(-10, 10); __key('x', { ctrlKey: true })`);
        assert.equal(app.eval('entities.length'), 3);
        app.eval(`__key('v', { ctrlKey: true }); __click(-20, 20)`);
        assert.equal(app.eval('entities.length'), 4);
        assert.deepEqual(line(3), [-20, 20, 20, 20]);
        assert.equal(app.eval('new Set(entities.map(e => e.id)).size'), 4);
    });

    it('文字のダブルクリックで書き直す（Enter で決定・Esc でやめる・空は断る）。測点の点名なら点の名前も', () => {
        app.eval(`entities[3].ptLabel = true; entities[3].gid = 'p1'; entities.push({ type: 'POINT', layer: 0, color: null, x: 30, y: 0, name: 'ABC', gid: 'p1' }); ensureEntityIds();`);
        const dbl = `mouse.screenX = wcsToScreen(32, 1).x; mouse.screenY = wcsToScreen(32, 1).y; __ev(canvas, 'dblclick', __at(32, 1));`;
        app.eval(dbl + `document.getElementById('pc-text-edit').value = 'KBM-1'; __key('Enter', {}, document.getElementById('pc-text-edit'))`);
        assert.deepEqual(app.val(`[entities[3].text, entities[4].name, document.getElementById('pc-text-edit')]`), ['KBM-1', 'KBM-1', null]);
        app.eval(dbl + `document.getElementById('pc-text-edit').value = 'x'; __key('Escape', {}, document.getElementById('pc-text-edit'))`);
        assert.equal(app.eval('entities[3].text'), 'KBM-1');
        app.eval(dbl + `document.getElementById('pc-text-edit').value = '  '; __key('Enter', {}, document.getElementById('pc-text-edit'))`);
        assert.equal(app.eval('entities[3].text'), 'KBM-1');
        app.eval('undo()');
        assert.deepEqual(app.val(`[entities[3].text, entities[4].name]`), ['ABC', 'ABC']);
    });

    it('円はマウスのクリックだけで描ける（☑確定を待たない）。トリムは Shift で延長になり、はじめの Enter では終わらない', () => {
        app.eval(`lastParams.circleMode = 'manual'; __type('C'); __click(0, 30); __click(5, 30)`);
        assert.deepEqual(app.val(`(() => { const e = entities[entities.length - 1]; return [e.type, e.cx, e.cy, e.radius]; })()`), ['CIRCLE', 0, 30, 5]);
        app.eval(`__key('Escape'); lastParams.circleMode = 'auto'; __type('TR'); __key('Enter')`);
        assert.equal(mode(), 'WAITING_TRIM');
        app.eval(`__key('Enter')`);
        assert.equal(mode(), 'IDLE');
        app.eval(`entities.length = 0; entities.push(__L(0, 0, 10, 0), __L(20, -10, 20, 10)); ensureEntityIds(); _bumpGeomEpoch(); __type('TR'); __click(9, 0, { shiftKey: true })`);
        assert.deepEqual(line(0), [0, 0, 20, 0]);
    });

    it('Z: 窓で拡大・P で前の表示・E で全体。Z のあとの E で図形は消えない', () => {
        app.eval(`__click(-10, 10); __type('z'); __type('e')`);
        assert.equal(app.eval('entities.length'), 4);
        app.eval(`view.x = 400; view.y = 300; view.scale = 5; __type('z'); __click(0, 10); __click(20, 0)`);
        const c = app.val('screenToWcs(canvas.width / 2, canvas.height / 2)');
        assert.ok(Math.abs(c.x - 10) < 1e-6 && Math.abs(c.y - 5) < 1e-6, JSON.stringify(c));
        assert.ok(app.eval('view.scale') > 5);
        app.eval(`__type('z'); __type('p')`);
        assert.equal(app.eval('view.scale'), 5);
        assert.equal(mode(), 'IDLE');
    });

    it('オフセットは、距離を打つと設定のパネルが閉じる（図面の上に残って、側のクリックを受けない）。0 は断る', () => {
        app.eval(`__type('O'); __type('0')`);
        assert.equal(mode(), 'WAITING_OFFSET_DIST');
        app.eval(`__type('2')`);
        assert.equal(app.eval(`document.getElementById('property-panel').style.display`), 'none');
        app.eval(`__click(-10, 10); __click(-10, 13)`);
        assert.deepEqual(line(4), [-20, 12, 20, 12]);
        app.eval(`__key('Enter'); __type('O'); __key('Enter')`);
        assert.equal(app.eval('cmdState.offsetDist'), 2, '次は、前の距離のまま Enter で進む');
    });

    it('右クリックメニューのキー: 日本語版 AutoCAD と同じ字（移動 M・複写 Y・回転 O・尺度 L・削除 E・類似選択 T・選択解除 A）', () => {
        app.eval(`__click(-10, 10); __click(0, 5, { button: 2 })`);
        const k = app.val('__menuKeys()');
        assert.deepEqual([k.M, k.Y, k.O, k.L, k.E, k.G, k.A, k.T], ['移動', '複写', '回転', '尺度変更', '削除', 'グループ化', '選択解除', '類似選択（同じ種類・画層）']);
        app.eval(`__key('y', {}, document.activeElement.closest('#ctx-menu') ? document.activeElement : document.getElementById('ctx-menu'))`);
        assert.deepEqual([mode(), app.eval(`!!document.querySelector('#ctx-menu:not([hidden])')`)], ['WAITING_COPY_BASE', false]);
        // 日本語入力のまま（key は Process）でも、押したキーの場所で動く。Ctrl と一緒なら動かない
        app.eval(`__key('Escape'); clearSelection(); __click(-10, 10); __click(0, 5, { button: 2 }); __key('m', { code: 'KeyM', ctrlKey: true }, document.getElementById('ctx-menu'))`);
        assert.equal(mode(), 'IDLE');
        app.eval(`if(!document.querySelector('#ctx-menu:not([hidden])')) __click(0, 5, { button: 2 }); __key('Process', { code: 'KeyM' }, document.getElementById('ctx-menu'))`);
        assert.equal(mode(), 'WAITING_MOVE_BASE');
        // フォーカスがメニューの外にあっても、キーはメニューが受ける（Enter で裏のコマンドを始めない・Esc で閉じる）
        const open = () => app.eval(`!!document.querySelector('#ctx-menu:not([hidden])')`);
        app.eval(`__key('Escape'); clearSelection(); __click(-10, 10); __click(0, 5, { button: 2 }); document.activeElement.blur(); __key('Enter')`);
        assert.deepEqual([mode(), open()], ['IDLE', true]);
        app.eval(`document.activeElement.blur(); __key('Escape')`);
        assert.deepEqual([open(), sel()], [false, [0]]);
        app.eval(`__click(0, 5, { button: 2 }); document.activeElement.blur(); __key('o')`);
        assert.equal(mode(), 'WAITING_ROTATE_BASE');
    });

    it('右クリックメニューのキーは、どの場面でも重ならない', () => {
        const dup = () => app.val(`(() => { const k = [...document.querySelectorAll('#ctx-menu [aria-keyshortcuts]')].map(b => b.getAttribute('aria-keyshortcuts')); return k.filter((x, i) => k.indexOf(x) !== i); })()`);
        const scenes = [`1`, `__click(-10, 10); __key('c', { ctrlKey: true })`, `clearSelection()`, `__type('L'); __click(0, 5); __click(3, 5); __click(3, 7)`, `__type('PL'); __click(0, 5); __click(3, 5)`, `__type('CO'); __click(-10, 10); __key('Enter'); __click(0, 5)`, `__type('TR')`];
        for(const s of scenes) {
            app.eval(`ctxMenuClose(); resetCommand(); ${s}; __click(0, 5, { button: 2 })`);
            assert.ok(app.eval(`document.querySelectorAll('#ctx-menu [aria-keyshortcuts]').length`) > 0, s);
            assert.deepEqual(dup(), [], s);
        }
        app.eval(`ctxMenuClose(); __click(0, 5, { button: 2, shiftKey: true })`);
        assert.deepEqual(dup(), []);
        const k = app.val('__menuKeys()');
        assert.deepEqual([k.E, k.M, k.I, k.C, k.P, k.R], ['端点', '中点', '交点', '中心', '垂線', '近接点']);
    });

    it('ファイルを図面に落とすと開く。文字だけのドラッグは受け取らない', () => {
        const r = app.val(`(() => { let got = null; const o = window.openIncomingFile; window.openIncomingFile = (f) => { got = f.name; };
            const go = (type, types, files) => { const e = new Event(type, { bubbles: true, cancelable: true }); e.dataTransfer = { types, files, dropEffect: '' }; canvas.dispatchEvent(e); return e.defaultPrevented; };
            const a = go('dragover', ['text/plain'], []), b = go('dragover', ['Files'], []), on = document.body.classList.contains('pc-drop'), c = go('drop', ['Files'], [new File(['x'], '現況.dxf')]);
            window.openIncomingFile = o; return [a, b, on, c, got, document.body.classList.contains('pc-drop')]; })()`);
        assert.deepEqual(r, [false, true, true, true, '現況.dxf', false]);
    });
});
