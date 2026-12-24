'use strict';
// 円弧の外枠（v5.70）: 円まるごとではなく、描かれている範囲で測る。「全体」・範囲選択・印刷の範囲・画面の外の図形を飛ばす判定に使う。
// 中心へのスナップは、円弧から離れた中心の近くでも、これまでどおり効くこと
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp, near } = require('./helpers/load-app.cjs');

describe('円弧の外枠', () => {
    let app;
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    beforeEach(() => app.eval(`resetCommand(); clearSelection(); entities.length = 0; undoStack.length = 0;
        layers.splice(0, layers.length, { name: '0', color: '#ffffff', visible: true }); currentLayerIndex = 0; initLayers();
        view.x = 0; view.y = 0; view.scale = 1; view.rotation = 0; osnapState = { main: true, end: true, mid: true, cen: true, int: true, near: true, perp: true };`));
    const D = Math.PI / 180;
    const arc = (o) => Object.assign({ type: 'ARC', layer: 0, color: null, cx: 0, cy: 0, radius: 1, startAngle: 0, endAngle: 1, counterclockwise: true }, o);
    const put = (...es) => app.eval(`entities.push(...${JSON.stringify(es)}); ensureEntityIds(); _bumpGeomEpoch();`);
    const road = arc({ cx: 0, cy: -1000, radius: 1000, startAngle: 84.5 * D, endAngle: 95.5 * D }); // 半径 1000m・11°（幅 192m）

    it('「全体」が、半径の大きい円弧の見えている部分に合う（前は 2000m 四方に引いた）', () => {
        put(road); app.eval('zoomExtents(true)');
        const s = app.val(`({ w: canvas.width / view.scale, c: screenToWcs(canvas.width / 2, canvas.height / 2) })`);
        assert.ok(s.w > 191 && s.w < 400, `画面の幅 ${s.w}m`);
        assert.ok(Math.abs(s.c.x) < 1 && Math.abs(s.c.y + 2.3) < 1, JSON.stringify(s.c));
    });

    it('半径・直径の寸法は、描かれる線の両端で測る', () => {
        const dim = (subType) => ({ type: 'DIMENSION', subType, layer: 0, color: null, center: { x: 0, y: 0 }, radius: 100, angle: 0 });
        const box = (t) => { app.eval('entities.length = 0'); put(dim(t)); const b = app.val('_extentsItems()[0]'); return [b.minX, b.minY, b.maxX, b.maxY]; };
        assert.deepEqual(box('RADIUS'), [0, 0, 100, 0]); assert.deepEqual(box('DIAMETER'), [-100, 0, 100, 0]);
    });

    it('範囲選択: 円弧だけを囲めば選べる。円の描かれていない側を囲んでも選ばれない（画面を回していても）', () => {
        const drag = (x0, y0, x1, y1) => { // 図面の座標の2点を画面で囲む（左→右 = 窓選択、右→左 = 交差選択）
            app.eval(`clearSelection(); (() => { const a = wcsToScreen(${x0}, ${y0}), b = wcsToScreen(${x1}, ${y1});
                mouse.selStartX = a.x; mouse.selStartY = a.y; mouse.screenX = b.x; mouse.screenY = b.y; mouse.isSelecting = true;
                window.dispatchEvent(new MouseEvent('mouseup', { button: 0 })); })()`);
            return app.val('cmdState.selectedIndices');
        };
        for(const rot of [0, 0.7, -2.2]) {
            app.eval(`entities.length = 0; view.rotation = ${rot}; view.x = 400; view.y = 300; view.scale = 1;`);
            put(arc({ cx: 0, cy: 0, radius: 200, startAngle: -20 * D - rot, endAngle: 20 * D - rot })); // 画面でいつも右側に見える円弧
            const at = (sx, sy) => app.val(`screenToWcs(400 + ${sx}, 300 + ${sy})`);
            const sel = (a, b) => { const p = at(...a), q = at(...b); return drag(p.x, p.y, q.x, q.y); };
            assert.deepEqual(sel([170, -90], [215, 90]), [0], `窓選択 ${rot}`);
            assert.deepEqual(sel([-150, 50], [-210, -50]), [], `円の反対側の交差選択 ${rot}`);
            assert.deepEqual(sel([210, 20], [150, -20]), [0], `円弧にかかる交差選択 ${rot}`);
        }
    });

    it('中心へのスナップは、円弧から離れた中心の近くでも効く（図形が多くて索引を使うときも）', () => {
        const far = arc({ cx: 300, cy: 300, radius: 150, startAngle: 10 * D, endAngle: 40 * D });
        const at = (x, y) => app.val(`(() => { const s = wcsToScreen(${x}, ${y}), w = screenToWcs(s.x + 3, s.y - 2); const r = findSnap(s.x + 3, s.y - 2, w.x, w.y); return r && [r.type, r.wcsX, r.wcsY]; })()`);
        put(far); app.eval(`entities.forEach((e) => { e.bbox = calcBBox(e); }); cmdState.mode = 'WAITING_LINE_P1';`);
        assert.deepEqual(at(300, 300), ['中心', 300, 300]);
        app.eval(`cmdState.mode = 'IDLE'; for(let i = 0; i < 1200; i++) entities.push({ type: 'LINE', layer: 0, color: null, x1: 1000 + i * 7, y1: 900 + (i % 40) * 31, x2: 1003 + i * 7, y2: 904 + (i % 40) * 31 }); ensureEntityIds(); _bumpGeomEpoch(); cmdState.mode = 'WAITING_LINE_P1';`);
        assert.ok(app.val('Array.isArray(_spatialCandidates(299, 299, 301, 301))'), '索引を使う数');
        assert.deepEqual(at(300, 300), ['中心', 300, 300]);
        app.eval(`cmdState.mode = 'IDLE'`);
    });

    it('半径寸法の対象は、描かれている円弧を押したときだけ', () => {
        put(arc({ cx: 300, cy: -300, radius: 100, startAngle: 10 * D, endAngle: 80 * D })); app.eval('entities[0].bbox = calcBBox(entities[0])');
        const hit = (a) => app.val(`(() => { const s = wcsToScreen(${300 + 100 * Math.cos(a * D)}, ${-300 + 100 * Math.sin(a * D)}); return hitTestCircleArc(s.x, s.y); })()`);
        assert.equal(hit(45), 0); assert.equal(hit(10), 0); assert.equal(hit(200), -1); assert.equal(hit(120), -1);
    });

    it('円1周・角度の無い円弧は、円の大きさのまま（図形が消えない）', () => {
        const b = (o) => { const q = app.val(`calcBBox(${JSON.stringify(arc(Object.assign({ radius: 5 }, o)))})`); return [q.minX, q.minY, q.maxX, q.maxY].map((v) => Math.round(v * 1e6) / 1e6 + 0); };
        [{ startAngle: 0, endAngle: 2 * Math.PI }, { startAngle: 1, endAngle: 1 }, { startAngle: 0, endAngle: -2 * Math.PI, counterclockwise: false }].forEach((o) => assert.deepEqual(b(o), [-5, -5, 5, 5]));
        assert.ok(near(app.val(`calcBBox(${JSON.stringify(arc({ startAngle: 0, endAngle: 90 * D }))})`).minX, 0));
    });
});
