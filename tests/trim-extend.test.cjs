'use strict';
// トリム（なぞって切り取り）・延長のテスト
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, near } = require('./helpers/load-app.cjs');

describe('トリム・延長', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());

    beforeEach(() => {
        app.eval(`
            entities.length = 0; undoStack.length = 0; redoStack.length = 0;
            layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true });
            view.x = 0; view.y = 0; view.scale = 1; view.rotation = 0;
            cmdState.mode = 'IDLE';
        `);
    });

    const setup = (ents) => { app.window.__ents = ents; app.eval('window.__ents.forEach(e => entities.push(JSON.parse(JSON.stringify(e))));'); };
    const trimAt = (x, y) => app.eval(`executeTrim([{ x: ${x}, y: ${y} }])`);
    const extendAt = (x, y) => app.eval(`executeExtend([{ x: ${x}, y: ${y} }])`);
    const lines = () => app.val(`entities.filter(e => e.type === 'LINE').map(e => [e.x1, e.y1, e.x2, e.y2])`);
    const hasLine = (ls, x1, y1, x2, y2) => ls.some((l) => (near(l[0], x1) && near(l[1], y1) && near(l[2], x2) && near(l[3], y2)) || (near(l[0], x2) && near(l[1], y2) && near(l[2], x1) && near(l[3], y1)));
    const vbar = (x) => ({ type: 'LINE', layer: 0, x1: x, y1: -10, x2: x, y2: 10 });
    const target = { type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 100, y2: 0 };

    describe('トリム', () => {
        it('2本の境界の間をタップすると、その区間だけ取り除く', () => {
            setup([target, vbar(30), vbar(70)]);
            trimAt(50, 0);
            const ls = lines();
            assert.ok(hasLine(ls, 0, 0, 30, 0), JSON.stringify(ls));
            assert.ok(hasLine(ls, 70, 0, 100, 0), JSON.stringify(ls));
            assert.equal(ls.length, 4);
        });

        it('端の区間をタップすると、境界まで短くなる', () => {
            setup([target, vbar(30)]);
            trimAt(10, 0);
            assert.ok(hasLine(lines(), 30, 0, 100, 0), JSON.stringify(lines()));
        });

        it('どことも交わらない線はそのまま削除する', () => {
            setup([target]);
            trimAt(50, 0);
            assert.equal(app.eval('entities.length'), 0);
        });

        it('長方形の辺を境界として切り取る（以前は線ごと削除されていた）', () => {
            setup([target, { type: 'RECTANG', layer: 0, x1: 20, y1: -10, x2: 60, y2: 10 }]);
            trimAt(80, 0);
            const ls = lines();
            assert.ok(hasLine(ls, 0, 0, 60, 0), `長方形の右辺(x=60)で切れるはず: ${JSON.stringify(ls)}`);
            assert.equal(app.eval(`entities.filter(e => e.type === 'RECTANG').length`), 1, '境界の長方形は残る');
        });

        it('閉じたポリライン（取り込んだ境界線など）の辺を境界として切り取る', () => {
            setup([target, { type: 'PLINE', layer: 0, closed: true, points: [{ x: 20, y: -10 }, { x: 60, y: -10 }, { x: 60, y: 10 }, { x: 20, y: 10 }] }]);
            trimAt(10, 0);
            assert.ok(hasLine(lines(), 20, 0, 100, 0), JSON.stringify(lines()));
        });

        it('円弧は描かれている部分だけを境界にする', () => {
            const upperArc = { type: 'ARC', layer: 0, cx: 50, cy: 0, radius: 10, startAngle: 0, endAngle: Math.PI, counterclockwise: true };
            // 上半分の円弧と交わる線 → 交点(50+√75, 5)で切れる
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 5, x2: 100, y2: 5 }, upperArc]);
            trimAt(90, 5);
            const x = 50 + Math.sqrt(75);
            assert.ok(hasLine(lines(), 0, 5, x, 5), JSON.stringify(lines()));
            // 下側を通る線は、描かれていない部分としか交わらない → 境界なしとして削除
            app.eval('entities.length = 0;');
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: -5, x2: 100, y2: -5 }, upperArc]);
            trimAt(90, -5);
            assert.equal(lines().length, 0, `描かれていない部分で切れている: ${JSON.stringify(lines())}`);
        });

        it('ブロック（グループ）の線を切り取った残りは同じグループに残る', () => {
            setup([Object.assign({}, target, { gid: 'b1', blockName: 'SYM' }), vbar(30)]);
            trimAt(10, 0);
            const piece = app.val(`entities.find(e => e.type === 'LINE' && Math.abs(e.x1 - e.x2) > 50)`);
            assert.equal(piece.gid, 'b1');
            assert.equal(piece.blockName, 'SYM');
        });

        it('線以外（円など）をタップするとその図形を削除する', () => {
            setup([{ type: 'CIRCLE', layer: 0, cx: 0, cy: 0, radius: 10 }]);
            trimAt(10, 0);
            assert.equal(app.eval('entities.length'), 0);
        });

        it('円は、2本の線の間だけ消えて円弧になる。円弧は、残りが2つの円弧に（v5.72。以前は図形ごと消えていた）', () => {
            setup([{ type: 'CIRCLE', layer: 0, color: '#ff0000', gid: 'b1', cx: 0, cy: 0, radius: 10 }, { type: 'LINE', layer: 0, x1: -20, y1: 0, x2: 20, y2: 0 }]);
            trimAt(0, 10);
            const a = app.val(`entities[0]`);
            assert.deepEqual([a.type, a.color, a.gid, app.eval('entities.length')], ['ARC', '#ff0000', 'b1', 2]);
            assert.ok(near(app.eval('arcSpan(entities[0])'), Math.PI) && near(app.eval('arcExtremePoints(entities[0], 0).reduce((m, p) => Math.max(m, p.y), -99)'), 0), '下半分が残る');
            app.eval('entities.length = 0');
            setup([{ type: 'ARC', layer: 0, cx: 0, cy: 0, radius: 10, startAngle: 0, endAngle: Math.PI, counterclockwise: true }, vbar(-5), vbar(5)].map((e) => (e.type === 'LINE' ? Object.assign(e, { y2: 20 }) : e)));
            trimAt(0, 10);
            const s = app.val(`entities.filter(e => e.type === 'ARC').map(e => arcSpan(e))`);
            assert.ok(s.length === 2 && s.every((v) => near(v, Math.PI / 3)), JSON.stringify(s));
        });

        it('ポリラインは残りが2本に、長方形・閉じたポリラインは始点をまたいで1本に。どの辺でも切れる（以前、長方形の左の辺は反応しなかった）', () => {
            setup([{ type: 'PLINE', layer: 0, closed: false, points: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }] }, vbar(20), vbar(30)]);
            trimAt(25, 0);
            assert.deepEqual(app.val(`entities.filter(e => e.type === 'PLINE').map(e => e.points.map(p => [p.x, p.y]))`), [[[0, 0], [20, 0]], [[30, 0], [50, 0], [50, 50]]]);
            app.eval('entities.length = 0');
            setup([{ type: 'RECTANG', layer: 0, x1: 0, y1: 0, x2: 40, y2: 100 }, { type: 'LINE', layer: 0, x1: -5, y1: 30, x2: 5, y2: 30 }, { type: 'LINE', layer: 0, x1: -5, y1: 70, x2: 5, y2: 70 }]);
            trimAt(0, 50);
            const p = app.val('entities[0]');
            assert.deepEqual([p.type, p.closed, p.x1, p.points.map((q) => [q.x, q.y])], ['PLINE', false, undefined, [[0, 30], [0, 0], [40, 0], [40, 100], [0, 100], [0, 70]]]);
        });

        it('端がちょうど乗っているだけの線（T字）でも切れる。斜めの線・円・大きい座標でも（計算の丸めで外れない）', () => {
            for(const [ox, oy] of [[0, 0], [-35123.456, -148765.432]]) for(let k = 0; k < 40; k++) {
                const a = 0.3 + k * 0.07, L = 100, px = (t) => ox + Math.cos(a) * L * t, py = (t) => oy + Math.sin(a) * L * t, nx = -Math.sin(a) * 10, ny = Math.cos(a) * 10;
                app.eval('entities.length = 0; undoStack.length = 0');
                setup([{ type: k % 2 ? 'LINE' : 'PLINE', layer: 0, x1: px(0), y1: py(0), x2: px(1), y2: py(1), points: [{ x: px(0), y: py(0) }, { x: px(1), y: py(1) }] }, ...[1 / 3, 0.7].map((t) => ({ type: 'LINE', layer: 0, x1: px(t), y1: py(t), x2: px(t) + nx, y2: py(t) + ny }))]);
                trimAt(px(0.5), py(0.5));
                assert.equal(app.eval('entities.length'), 4, `線 ${k}`);
                app.eval('entities.length = 0');
                setup([{ type: 'CIRCLE', layer: 0, cx: ox, cy: oy, radius: 50 }, ...[a, a + 1].map((t) => ({ type: 'LINE', layer: 0, x1: ox + 50 * Math.cos(t), y1: oy + 50 * Math.sin(t), x2: ox + 90 * Math.cos(t), y2: oy + 90 * Math.sin(t) }))]);
                trimAt(ox + 50 * Math.cos(a + 0.5), oy + 50 * Math.sin(a + 0.5));
                assert.ok(near(app.eval(`entities[0].type === 'ARC' ? arcSpan(entities[0]) : 0`), 2 * Math.PI - 1, 1e-6), `円 ${k}`);
            }
        });

        it('押しただけなら一番近い1つだけ。なぞったら、横切ったものをまとめて。描く順は変えない', () => {
            setup([Object.assign({}, target, { name: 'A' }), Object.assign({}, target, { name: 'B', y1: 8, y2: 8 }), { type: 'LINE', layer: 0, x1: 40, y1: -30, x2: 40, y2: 30 }]);
            trimAt(20, 1);
            assert.deepEqual(app.val('entities.map(e => [e.name || "", e.x1])'), [['A', 40], ['B', 0], ['', 40]]);
            app.eval('undo(); executeTrim([{ x: 20, y: -30 }, { x: 20, y: 40 }])');
            assert.deepEqual(app.val('entities.map(e => [e.name || "", e.x1])'), [['A', 40], ['B', 40], ['', 40]]);
        });

        it('円弧の描かれていない側・何も無い所を押しても、何も変わらず「元に戻す」も増えない。楕円は相手の線だけ切れる', () => {
            setup([{ type: 'ARC', layer: 0, cx: 0, cy: 0, radius: 100, startAngle: 0, endAngle: Math.PI / 2, counterclockwise: true }]);
            trimAt(-100, 0); trimAt(300, 300);
            app.eval('executeExtend([{ x: 300, y: 300 }])');
            assert.deepEqual(app.val('[entities.length, undoStack.length]'), [1, 0]);
            app.eval('entities.length = 0');
            setup([target, { type: 'ELLIPSE', layer: 0, cx: 50, cy: 0, rx: 30, ry: 40, rotation: 0 }]);
            trimAt(50, 40);
            assert.deepEqual(app.val('[entities.length, undoStack.length]'), [2, 0]);
            trimAt(50, 0);
            assert.ok(hasLine(lines(), 0, 0, 20, 0) && hasLine(lines(), 80, 0, 100, 0), JSON.stringify(lines()));
        });

        it('8 の字のポリラインは、自分との交点でも切れる。非表示の図形は相手にしない', () => {
            setup([{ type: 'PLINE', layer: 0, closed: false, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 50, y: 100 }, { x: 50, y: -50 }] }]);
            trimAt(50, -30);
            assert.deepEqual(app.val(`entities.map(e => e.points[e.points.length - 1])`), [{ x: 50, y: 0 }]);
            app.eval('entities.length = 0');
            setup([target, Object.assign(vbar(50), { hidden: true })]);
            trimAt(20, 0);
            assert.equal(app.eval('entities.length'), 1, '相手が無いので線ごと消える');
        });

        it('トリムは元に戻せる', () => {
            setup([target, vbar(30), vbar(70)]);
            trimAt(50, 0);
            app.eval('undo()');
            const ls = lines();
            assert.equal(ls.length, 3);
            assert.ok(hasLine(ls, 0, 0, 100, 0));
        });
    });

    describe('延長', () => {
        it('タップした側の端点を、最も近い境界の線まで伸ばす', () => {
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 50, y2: 0 }, vbar(80), vbar(120)]);
            extendAt(45, 0);
            assert.ok(hasLine(lines(), 0, 0, 80, 0), JSON.stringify(lines()));
        });

        it('始点側をタップすると始点側を伸ばす', () => {
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 50, y2: 0 }, vbar(-20)]);
            extendAt(5, 0);
            assert.ok(hasLine(lines(), -20, 0, 50, 0), JSON.stringify(lines()));
        });

        it('長方形・ポリラインの辺も境界にする', () => {
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 50, y2: 0 }, { type: 'RECTANG', layer: 0, x1: 80, y1: -10, x2: 120, y2: 10 }]);
            extendAt(45, 0);
            assert.ok(hasLine(lines(), 0, 0, 80, 0), JSON.stringify(lines()));
            app.eval('entities.length = 0;');
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 50, y2: 0 }, { type: 'PLINE', layer: 0, closed: false, points: [{ x: 90, y: -30 }, { x: 90, y: 30 }] }]);
            extendAt(45, 0);
            assert.ok(hasLine(lines(), 0, 0, 90, 0), JSON.stringify(lines()));
        });

        it('円弧は描かれている部分だけを境界にする', () => {
            const upperArc = { type: 'ARC', layer: 0, cx: 100, cy: 0, radius: 20, startAngle: 0, endAngle: Math.PI, counterclockwise: true };
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 5, x2: 50, y2: 5 }, upperArc]);
            extendAt(45, 5);
            const x = 100 - Math.sqrt(400 - 25);
            assert.ok(hasLine(lines(), 0, 5, x, 5), JSON.stringify(lines()));
            app.eval('entities.length = 0;');
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: -5, x2: 50, y2: -5 }, upperArc]);
            extendAt(45, -5);
            assert.ok(hasLine(lines(), 0, -5, 50, -5), `描かれていない部分まで伸びている: ${JSON.stringify(lines())}`);
        });

        it('境界が無ければ何も変えない', () => {
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 50, y2: 0 }]);
            extendAt(45, 0);
            assert.ok(hasLine(lines(), 0, 0, 50, 0));
        });

        const ext = (x, y) => app.eval(`executeExtend([{ x: ${x}, y: ${y} }])`);
        it('ポリラインは、押した側の端の辺がまっすぐ伸びる（始点側・終点側・自分のほかの辺まで）（v5.73。以前は線分だけ）', () => {
            setup([{ type: 'PLINE', layer: 0, color: '#ff0000', closed: false, points: [{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 50 }] }, vbar(-40), { type: 'LINE', layer: 0, x1: 0, y1: 90, x2: 100, y2: 90 }]);
            ext(50, 45); ext(5, 0);
            const p = app.val('entities[0]');
            assert.deepEqual([p.color, p.points.map((q) => [q.x, q.y])], ['#ff0000', [[-40, 0], [50, 0], [50, 90]]]);
            app.eval('entities.length = 0');
            setup([{ type: 'PLINE', layer: 0, closed: false, points: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 50, y: 100 }, { x: 50, y: 40 }] }]);
            ext(50, 45);
            assert.deepEqual(app.val('entities[0].points[4]'), { x: 50, y: 0 });
        });

        it('円弧は、押した側の端が同じ円に沿って伸びる（右回り・左回り）。中心と半径は変わらない', () => {
            for(const ccw of [true, false]) {
                app.eval('entities.length = 0');
                setup([{ type: 'ARC', layer: 0, cx: 0, cy: 0, radius: 100, startAngle: ccw ? 0 : Math.PI / 2, endAngle: ccw ? Math.PI / 2 : 0, counterclockwise: ccw }, { type: 'LINE', layer: 0, x1: -200, y1: 0, x2: -50, y2: 0 }, { type: 'LINE', layer: 0, x1: 0, y1: -200, x2: 0, y2: -50 }]);
                ext(10, 99);
                assert.ok(near(app.eval('arcSpan(entities[0])'), Math.PI), `左へ ${ccw}`);
                ext(99, -5);
                const a = app.val('entities[0]');
                assert.ok(near(app.eval('arcSpan(entities[0])'), 1.5 * Math.PI) && a.radius === 100 && a.cx === 0 && a.counterclockwise === ccw, `下へ ${ccw}`);
            }
        });

        it('円弧の両端を1回でなぞっても、行き違って短くならない（ぶつかる所が1つなら、片方だけ伸びる）', () => {
            setup([{ type: 'ARC', layer: 0, cx: 0, cy: 0, radius: 100, startAngle: 0, endAngle: Math.PI, counterclockwise: true }, { type: 'LINE', layer: 0, x1: 0, y1: -200, x2: 0, y2: -50 }]);
            app.eval('executeExtend([{ x: -120, y: 10 }, { x: 120, y: 10 }])');
            assert.ok(near(app.eval('arcSpan(entities[0])'), 1.5 * Math.PI), String(app.eval('arcSpan(entities[0])')));
        });

        it('円・閉じた形・ぶつかる相手の無い線は、何も変わらず「元に戻す」も増えない。押しただけなら一番近い1本だけ', () => {
            setup([{ type: 'CIRCLE', layer: 0, cx: 0, cy: 0, radius: 100 }, { type: 'LINE', layer: 0, x1: 300, y1: 0, x2: 400, y2: 0 }]);
            ext(0, 100); ext(395, 0);
            assert.deepEqual(app.val('[entities[1].x2, undoStack.length]'), [400, 0]);
            app.eval('entities.length = 0');
            setup([Object.assign({}, target), Object.assign({}, target, { y1: 8, y2: 8 }), vbar(200)]);
            ext(95, 1);
            assert.deepEqual(app.val('entities.map(e => e.x2)'), [200, 100, 200]);
            app.eval('undo(); executeExtend([{ x: 95, y: -30 }, { x: 95, y: 40 }])');
            assert.deepEqual(app.val('entities.map(e => e.x2)'), [200, 200, 200], 'なぞったら、まとめて');
        });

        it('延長は元に戻せる', () => {
            setup([{ type: 'LINE', layer: 0, x1: 0, y1: 0, x2: 50, y2: 0 }, vbar(80)]);
            extendAt(45, 0);
            app.eval('undo()');
            assert.ok(hasLine(lines(), 0, 0, 50, 0), JSON.stringify(lines()));
        });
    });

    it('未捕捉エラーが起きない', () => {
        assert.deepEqual(app.errors(), []);
    });
});
