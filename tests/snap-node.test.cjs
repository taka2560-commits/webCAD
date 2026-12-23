'use strict';
// スナップの「点」（v5.63）のテスト:
//   点・測点の図形（POINT）は「点」で吸い付く。「端点」とは別に入・切できる（それまでは「端点」に相乗りだった）。
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, near } = require('./helpers/load-app.cjs');

describe('スナップの「点」（点・測点に吸い付く）', () => {
    let app;
    let first; // 開いた直後の設定（ほかのテストが書き換える前）
    before(async () => { app = await loadApp(); first = { ...app.val('osnapState') }; });
    after(() => app.close());

    // 線（端 (0,0)〜(50,0)）と、線から離れた点 (30,20)、線の端と同じ位置の測点 (50,0)
    const LINE = { type: 'LINE', layer: 0, color: null, x1: 0, y1: 0, x2: 50, y2: 0 };
    const PT = { type: 'POINT', layer: 0, color: null, x: 30, y: 20, name: 'K1' };
    const PT_ON_END = { type: 'POINT', layer: 0, color: null, x: 50, y: 0, name: 'K2' };

    beforeEach(() => {
        app.eval(`
            resetCommand(); entities.length = 0; localStorage.removeItem('cad_osnap');
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true });
            view.x = 0; view.y = 0; view.scale = 1; view.rotation = 0;
            ucs = { originX: 0, originY: 0, angle: 0 };
            osnapState = { main: true, end: true, node: true, mid: true, cen: true, int: true, near: true, perp: true, tan: true, ins: true, qua: true, ext: true, gce: false, div: false, divN: 3 };
            snapResult = null; _lastInputWcs = null; cmdState.mode = 'WAITING_LINE_P1';
        `);
    });
    function put(ents) {
        app.window.__ents = ents;
        app.eval(`window.__ents.forEach(e => { const c = JSON.parse(JSON.stringify(e)); c.bbox = calcBBox(c); entities.push(c); }); _bumpGeomEpoch();`);
    }
    function snapAt(x, y, dx = 0, dy = 0) {
        return app.val(`(function () {
            const s = wcsToScreen(${x}, ${y}); const sx = s.x + ${dx}, sy = s.y + ${dy}; const w = screenToWcs(sx, sy);
            const r = findSnap(sx, sy, w.x, w.y); snapResult = r; return r;
        })()`);
    }

    it('種類の一覧に「点」がある（端点のすぐ次）。初めから入', () => {
        assert.deepEqual([...app.val('SNAP_TYPES.map(t => t.key)')].slice(0, 3), ['end', 'node', 'mid']);
        assert.equal(app.val(`SNAP_TYPES.find(t => t.key === 'node').label`), '点');
        assert.equal(first.node, true, '開いた直後から「点」は入');
        assert.equal(first.end, true);
    });

    it('点の図形の近くでは「点」に吸い付く（位置は点そのもの）', () => {
        put([LINE, PT]);
        const s = snapAt(30, 20, 4, -3);
        assert.equal(s && s.type, '点');
        assert.ok(near(s.wcsX, 30) && near(s.wcsY, 20));
        // 線の端は今までどおり「端点」
        const e = snapAt(0, 0, 3, 2);
        assert.equal(e && e.type, '端点');
    });

    it('「点」を切ると、点の図形には吸い付かない（端点が入でも）。線の端には今までどおり', () => {
        put([LINE, PT]);
        app.eval('osnapState.node = false');
        assert.equal(snapAt(30, 20, 4, -3), null);
        const e = snapAt(50, 0, -3, 2);
        assert.equal(e && e.type, '端点');
    });

    it('「端点」を切っても、「点」が入なら点の図形に吸い付く（線の端には吸い付かない）', () => {
        put([LINE, PT]);
        app.eval('osnapState.end = false; osnapState.near = false; osnapState.mid = false; osnapState.ext = false; osnapState.perp = false;');
        const s = snapAt(30, 20, 4, -3);
        assert.equal(s && s.type, '点');
        assert.equal(snapAt(0, 0, 3, 2), null, '線の端（端点は切）');
    });

    it('線の端と測点がぴったり同じ位置: どちらも入なら「点」と出る（図形の並び順によらない）。位置は同じ', () => {
        for (const ents of [[LINE, PT_ON_END], [PT_ON_END, LINE]]) {
            app.eval('entities.length = 0;');
            put(ents);
            const s = snapAt(50, 0, 3, -2);
            assert.equal(s && s.type, '点', ents.map((e) => e.type).join('→'));
            assert.ok(s.wcsX === 50 && s.wcsY === 0);
            assert.equal(s.count, 1, '同じ位置の候補は 1 つ（⇄ で同じ点が 2 回出ない）');
        }
        // ぴったりでない（画面で 0.3px だけ離れた）ときは、名前を付け替えない（位置を動かさないため。先に並んだほうのまま）
        app.eval('entities.length = 0;');
        put([LINE, { ...PT_ON_END, x: 50.3 }]);
        const n = snapAt(50, 0, -3, 2);
        assert.ok(n && ((n.type === '端点' && n.wcsX === 50) || (n.type === '点' && n.wcsX === 50.3)), JSON.stringify(n));
    });

    it('測量計算の点の指定: 「点」が切のときは、記録で「吸い付きます」と言わずに、切だと知らせる', () => {
        put([LINE, PT]);
        app.eval(`showCogoPanel('inv'); cogoPick('IA')`);
        assert.match(app.val(`document.getElementById('command-log').textContent`), /を指定（測点に吸い付きます）/);
        app.eval(`issueCommand('CANCEL'); osnapState.node = false; cogoPick('IA')`);
        const log = app.val(`document.getElementById('command-log').textContent`);
        assert.match(log, /を指定（スナップの「点」が切です。測点に吸い付かせるときは、OSNAP の ▼ で「点」を入に）/);
        app.eval(`issueCommand('CANCEL'); hidePropertyPanel();`);
    });

    it('線の端と測点が同じ位置: どちらかが入なら、その位置に吸い付く', () => {
        put([LINE, PT_ON_END]);
        for (const [end, node, want] of [[true, true, ['点']], [false, true, ['点']], [true, false, ['端点']]]) {
            app.eval(`osnapState.end = ${end}; osnapState.node = ${node}; osnapState.near = false; osnapState.mid = false; osnapState.ext = false; osnapState.perp = false; _bumpGeomEpoch();`);
            const s = snapAt(50, 0, 3, -2);
            assert.ok(s && want.includes(s.type), `端点 ${end}・点 ${node} → ${s && s.type}`);
            assert.ok(near(s.wcsX, 50) && near(s.wcsY, 0));
        }
        app.eval('osnapState.end = false; osnapState.node = false; _bumpGeomEpoch();');
        assert.equal(snapAt(50, 0, 3, -2), null, 'どちらも切');
    });

    it('次の1点だけ「点」: 点の図形だけに吸い付く（OSNAP が切でも）。「端点」だけのときは点の図形に吸い付かない', () => {
        put([LINE, PT]);
        app.eval(`osnapState.main = false; setSnapOverride('node');`);
        assert.equal(app.eval('snapOverrideLabel()'), '点');
        assert.equal(app.eval(`document.getElementById('btn-osnap').textContent`), '点のみ');
        const s = snapAt(30, 20, 4, -3);
        assert.equal(s && s.type, '点');
        assert.equal(snapAt(0, 0, 3, 2), null, '線の端には吸い付かない');
        app.eval(`setSnapOverride('end');`);
        assert.equal(snapAt(30, 20, 4, -3), null, '「端点」だけのときは、点の図形に吸い付かない');
        assert.equal(snapAt(0, 0, 3, 2).type, '端点');
        app.eval(`clearSnapOverride && clearSnapOverride();`);
    });

    it('非表示の点・非表示の画層の点には吸い付かない', () => {
        put([{ ...PT, hidden: true }]);
        assert.equal(snapAt(30, 20, 4, -3), null);
        app.eval(`entities.length = 0; layers.push({ name: 'L1', color: '#ffffff', visible: false }); _bumpGeomEpoch();`);
        put([{ ...PT, layer: 1 }]);
        assert.equal(snapAt(30, 20, 4, -3), null);
    });

    it('前の版で保存した設定（「点」の項目がない）を読んでも、「点」は入のまま。切にして保存すると、次も切', () => {
        app.eval(`localStorage.setItem('cad_osnap', JSON.stringify({ end: false, mid: true, cen: true, int: true, near: true, perp: true, tan: true, ins: true, qua: true, ext: true, gce: false, div: false, divN: 3 })); _loadOsnapPrefs();`);
        assert.equal(app.val('osnapState.node'), true, '項目がなければ入のまま');
        assert.equal(app.val('osnapState.end'), false, 'ほかの項目は保存どおり');
        app.eval('buildOsnapPanel()');
        app.eval(`const cb = document.querySelector('#osnap-panel input[data-snap="node"]'); cb.checked = false; cb.dispatchEvent(new Event('change'));`);
        assert.equal(JSON.parse(app.eval(`localStorage.getItem('cad_osnap')`)).node, false);
        app.eval('osnapState.node = true; _loadOsnapPrefs();');
        assert.equal(app.val('osnapState.node'), false);
    });

    it('設定パネルとスナップのシートに「点」が出る', () => {
        app.eval('buildOsnapPanel()');
        assert.equal(app.eval(`document.querySelector('#osnap-panel input[data-snap="node"]').parentElement.textContent.trim()`), '点');
        assert.equal(app.eval(`document.querySelector('#osnap-panel .osnap-once[data-snap="node"]').textContent`), '点');
        app.eval('snapSheetOpen()');
        assert.equal(app.eval(`document.querySelector('#snap-sheet [data-ss="node"]').textContent`), '点');
        assert.equal(app.eval(`document.querySelector('#snap-sheet [data-ss="once:node"]').textContent`), '点');
        app.eval('snapSheetClose()');
    });

    it('記号は丸に×（中心の丸・交点の×・図心の丸に＋と、取りちがえない形）', () => {
        const calls = app.val(`(function () {
            const log = []; const g = { beginPath() { log.push('b'); }, arc() { log.push('arc'); }, moveTo() { log.push('m'); }, lineTo() { log.push('l'); }, rect() { log.push('rect'); }, closePath() { log.push('c'); }, stroke() { log.push('s'); }, setLineDash() {} };
            drawSnapShape('点', 100, 100, 6, g); return log.join(',');
        })()`);
        assert.equal(calls, 'b,arc,m,l,m,l,s');
        // 「その他」の四角（知らない種類のときの形）になっていない
        assert.equal(calls.includes('rect'), false);
    });

    it('未捕捉エラーが起きない', () => {
        assert.deepEqual(app.errors(), []);
    });
});
