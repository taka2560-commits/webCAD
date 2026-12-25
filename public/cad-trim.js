// ===== Web CAD トリム・延長 =====
// cad-trim.js - 線分・ポリライン・長方形・円・円弧のトリム（交わる所の間だけを消す。v5.72。以前は線分だけで、ほかの図形は図形ごと消えていた）
//               線分・開いたポリライン・円弧の延長（v5.73。以前は線分だけ）
//   1. 図形を「始点からの長さ u」で表す（折れ線は道のり、円・円弧は弧の長さ）
//   2. ほかの図形と交わる所の u を並べる（trimCuts）
//   3. 触った所を含む区間だけを抜いて、残りを図形にする（trimKeepRanges・trimPieces）
// ・どことも交わらない図形は、今までどおり図形ごと消える。閉じた形（円など）は、2か所で交わって初めて区間ができる
// ・交わる相手になるもの: 線分・ポリライン・長方形・円・円弧・楕円（非表示の画層・図形は相手にしない）

const TRIM_EDGES = new Set(['LINE', 'PLINE', 'RECTANG', 'CIRCLE', 'ARC', 'ELLIPSE']); // 切る相手になる図形

// 図形の道のり。トリムできない形なら null
//   折れ線 { path, P（閉じた形は始点に戻るまで）, acc（各点までの長さ）, closed, total }／円・円弧 { c, r, start, dir, closed, total }
function trimShape(e) {
    if(e.type === 'CIRCLE' || e.type === 'ARC') {
        if(!(e.radius > 0)) return null;
        const span = e.type === 'ARC' ? arcSpan(e) : Math.PI * 2, closed = span >= Math.PI * 2 - 1e-9;
        if(!(span > 1e-9)) return null; // 長さ 0 の円弧（画面に見えない）がクリックを取らないように
        return { c: { x: e.cx, y: e.cy }, r: e.radius, start: e.type === 'ARC' ? e.startAngle : 0, dir: e.type === 'ARC' && e.counterclockwise === false ? -1 : 1, closed, total: span * e.radius };
    }
    let P, closed = false;
    if(e.type === 'LINE') P = [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
    else if(e.type === 'RECTANG') { P = _editRectPoints(e); closed = true; }
    else if(e.type === 'PLINE' && e.points && e.points.length > 1) { P = e.points.map((p) => ({ x: p.x, y: p.y })); closed = !!e.closed && P.length > 2; }
    else return null;
    if(closed) P.push({ x: P[0].x, y: P[0].y });
    const acc = [0];
    for(let i = 1; i < P.length; i++) acc.push(acc[i - 1] + Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y));
    const total = acc[acc.length - 1];
    return total > 0 ? { path: true, P, acc, closed, total } : null;
}
// 折れ線 S の辺のうち、箱（x0,y0)-(x1,y1) に外枠が重なるものの番号（辺 i は P[i-1]→P[i]）。点の多い折れ線は、長い向きに区切った棚で先に絞る
function _trimSegsIn(S, x0, y0, x1, y1) {
    const n = S.P.length, out = [], add = (i) => {
        const a = S.P[i - 1], b = S.P[i];
        if(!((a.x < x0 && b.x < x0) || (a.x > x1 && b.x > x1) || (a.y < y0 && b.y < y0) || (a.y > y1 && b.y > y1))) out.push(i);
    };
    if(n <= 33) { for(let i = 1; i < n; i++) add(i); return out; }
    if(!S.bins) {
        let lx = Infinity, hx = -Infinity, ly = Infinity, hy = -Infinity;
        S.P.forEach((p) => { lx = Math.min(lx, p.x); hx = Math.max(hx, p.x); ly = Math.min(ly, p.y); hy = Math.max(hy, p.y); });
        const k = hx - lx >= hy - ly ? 'x' : 'y', lo = k === 'x' ? lx : ly, w = (k === 'x' ? hx - lx : hy - ly) / n, list = Array.from({ length: n + 1 }, () => []);
        for(let i = 1; i < n; i++) for(let j = Math.floor((Math.min(S.P[i - 1][k], S.P[i][k]) - lo) / w), e = Math.floor((Math.max(S.P[i - 1][k], S.P[i][k]) - lo) / w); j <= e; j++) list[Math.min(n, j)].push(i);
        S.bins = { k, lo, w, list, mark: new Int32Array(n), stamp: 0 };
    }
    const B = S.bins, at = (v) => Math.max(0, Math.min(n, Math.floor((v - B.lo) / B.w)));
    B.stamp++;
    for(let j = at(B.k === 'x' ? x0 : y0), e = at(B.k === 'x' ? x1 : y1); j <= e; j++) B.list[j].forEach((i) => { if(B.mark[i] !== B.stamp) { B.mark[i] = B.stamp; add(i); } });
    return out;
}
// 点 (x,y) に一番近い、図形の上の位置 { u, d（図形までの距離） }
function trimParam(S, x, y) {
    if(S.path) { const q = editPathProject(S.P, x, y); return { u: q.s, d: q.d }; }
    const T = Math.PI * 2, span = S.total / S.r, a = normalizeAngle(S.dir * (Math.atan2(y - S.c.y, x - S.c.x) - S.start));
    if(a <= span) return { u: a * S.r, d: Math.abs(Math.hypot(x - S.c.x, y - S.c.y) - S.r) };
    const u = a - span < T - a ? S.total : 0, p = trimPointAt(S, u); // 描かれていない側: 近い方の端
    return { u, d: Math.hypot(x - p.x, y - p.y) };
}
function trimPointAt(S, u) {
    if(!S.path) { const a = S.start + S.dir * u / S.r; return { x: S.c.x + S.r * Math.cos(a), y: S.c.y + S.r * Math.sin(a) }; }
    let i = 1;
    while(i < S.P.length - 1 && S.acc[i] < u) i++;
    const L = S.acc[i] - S.acc[i - 1], t = L > 0 ? (u - S.acc[i - 1]) / L : 0, a = S.P[i - 1], b = S.P[i];
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}
// 線分 → 図形 S との交点（u つき）
function _trimSegHits(S, x1, y1, x2, y2, out) {
    if(!S.path) {
        intersectSegCircle(x1, y1, x2, y2, S.c.x, S.c.y, S.r).forEach((p) => { const q = trimParam(S, p.x, p.y); if(q.d <= 1e-9 * (S.r + Math.abs(S.c.x) + Math.abs(S.c.y))) out.push({ u: q.u, p }); });
        return;
    }
    _trimSegsIn(S, Math.min(x1, x2), Math.min(y1, y2), Math.max(x1, x2), Math.max(y1, y2)).forEach((i) => {
        const a = S.P[i - 1], b = S.P[i], p = intersectLineLine(a.x, a.y, b.x, b.y, x1, y1, x2, y2);
        if(p) out.push({ u: S.acc[i - 1] + Math.hypot(p.x - a.x, p.y - a.y), p });
    });
}
// 同じ所とみなす幅（図面の 0.1mm）と、触れているとみなす幅（0.001mm。端がちょうど乗っている線の、計算の丸めを吸収する）
function _trimTol() { const f = surveyUnitFactor(); return { same: 1e-4 * f, touch: 1e-6 * f }; }
// 図形 e が、ほかの図形と交わる所 [{ u, p }]（小さい順。端と、ほぼ同じ所は除く）
function trimCuts(e, S, others) {
    const tol = _trimTol(), out = [], box = calcBBox(e), pad = tol.touch;
    const touch = (x, y) => {
        if(!S.path) { const q = trimParam(S, x, y); if(q.d <= pad) out.push({ u: q.u, p: { x, y } }); return; }
        _trimSegsIn(S, x - pad, y - pad, x + pad, y + pad).forEach((i) => { const q = editPathProject([S.P[i - 1], S.P[i]], x, y); if(q.d <= pad) out.push({ u: S.acc[i - 1] + q.s, p: { x, y } }); });
    };
    others.forEach((o) => {
        if(o === e || !TRIM_EDGES.has(o.type)) return;
        const b = o.bbox || calcBBox(o); // 外枠が離れている図形は、先に外す（大きい図面で遅くならないように）
        if(b.maxX < box.minX - pad || b.minX > box.maxX + pad || b.maxY < box.minY - pad || b.minY > box.maxY + pad) return;
        const O = o.type === 'ELLIPSE' ? null : trimShape(o), near = S.path ? _trimSegsIn(S, b.minX - pad, b.minY - pad, b.maxX + pad, b.maxY + pad) : [];
        if(S.path && !near.length) return;
        if(!O && !(o.type === 'ELLIPSE' && o.rx > 0 && o.ry > 0)) return;
        if(O && O.path) {
            for(let i = 1; i < O.P.length; i++) _trimSegHits(S, O.P[i - 1].x, O.P[i - 1].y, O.P[i].x, O.P[i].y, out);
            O.P.forEach((p) => touch(p.x, p.y));
        } else {
            if(S.path) near.forEach((i) => { const a = S.P[i - 1], c = S.P[i]; intersectSegWithEntity(a.x, a.y, c.x, c.y, o).forEach((p) => out.push({ u: S.acc[i - 1] + Math.hypot(p.x - a.x, p.y - a.y), p })); });
            else {
                const pts = O ? intersectCircleCircle({ cx: S.c.x, cy: S.c.y, radius: S.r }, { cx: o.cx, cy: o.cy, radius: o.radius })
                    : _ellRoots((t) => { const p = _ellPt(o, t); return Math.hypot(p.x - S.c.x, p.y - S.c.y) - S.r; }, 720).map((t) => _ellPt(o, t));
                pts.forEach((p) => { const q = trimParam(S, p.x, p.y), k = 1e-9 * (S.r + Math.abs(S.c.x) + Math.abs(S.c.y)) + 1e-12; if(q.d <= k && (!O || trimParam(O, p.x, p.y).d <= k)) out.push({ u: q.u, p }); });
            }
            if(O && !O.closed) [0, O.total].forEach((u) => { const p = trimPointAt(O, u); touch(p.x, p.y); });
        }
        // e の頂点が、相手の線の上にちょうど乗っているとき（丸めで、となりの辺のどちらとも交わらない）
        if(O) near.forEach((i) => { if(trimParam(O, S.P[i].x, S.P[i].y).d <= pad) out.push({ u: S.acc[i], p: S.P[i] }); });
    });
    // 自分と交わるポリライン（8 の字など）は、その交点でも切れる
    if(S.path && S.P.length > 3) for(let i = 1; i < S.P.length; i++) for(const j of _trimSegsIn(S, Math.min(S.P[i - 1].x, S.P[i].x), Math.min(S.P[i - 1].y, S.P[i].y), Math.max(S.P[i - 1].x, S.P[i].x), Math.max(S.P[i - 1].y, S.P[i].y))) {
        if(j < i + 2 || (S.closed && i === 1 && j === S.P.length - 1)) continue; // 同じ組・となりどうしの辺
        const a = S.P[i - 1], b = S.P[i], c = S.P[j - 1], d = S.P[j], p = intersectLineLine(a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y);
        if(p) out.push({ u: S.acc[i - 1] + Math.hypot(p.x - a.x, p.y - a.y), p }, { u: S.acc[j - 1] + Math.hypot(p.x - c.x, p.y - c.y), p });
    }
    out.sort((a, b) => a.u - b.u);
    const same = Math.min(tol.same, S.total * 1e-3), uniq = [];
    out.forEach((q) => {
        if(uniq.length && q.u - uniq[uniq.length - 1].u <= same) return;
        if(!S.closed && (q.u <= same || q.u >= S.total - same)) return;
        uniq.push(q);
    });
    if(S.closed && uniq.length > 1 && uniq[0].u + S.total - uniq[uniq.length - 1].u <= same) uniq.pop(); // 始点と終点は同じ所
    return uniq;
}
// 触った所 hits（u の配列）を含む区間を抜いた、残りの範囲 [[u0, u1, 始めの点, 終わりの点], …]。閉じた形で始点をまたぐときは u1 > total
function trimKeepRanges(S, cuts, hits) {
    const n = cuts.length;
    if(n < (S.closed ? 2 : 1)) return []; // 区間ができない: 図形ごと
    const B = S.closed ? cuts.map((c, i) => [c.u, i + 1 < n ? cuts[i + 1].u : cuts[0].u + S.total, c.p, cuts[(i + 1) % n].p])
        : [[0, cuts[0].u, null, cuts[0].p]].concat(cuts.map((c, i) => [c.u, i + 1 < n ? cuts[i + 1].u : S.total, c.p, i + 1 < n ? cuts[i + 1].p : null]));
    const gone = B.map(() => false);
    hits.forEach((h) => { const u = S.closed && h < cuts[0].u ? h + S.total : h; let k = B.findIndex((b) => u >= b[0] && u < b[1]); if(k < 0) k = B.length - 1; gone[k] = true; });
    if(!gone.includes(true)) return null; // 触っていない
    const out = [], m = B.length, from = S.closed ? gone.indexOf(true) : 0;
    for(let i = 0; i < m; i++) {
        const k = (from + i) % m;
        if(gone[k]) continue;
        const wrap = S.closed && k < from ? S.total : 0, prev = out[out.length - 1];
        if(prev && !gone[(k + m - 1) % m] && i > 0) { prev[1] = B[k][1] + wrap; prev[3] = B[k][3]; } // 抜いていない区間どうしはつなげたまま
        else out.push([B[k][0] + wrap, B[k][1] + wrap, B[k][2], B[k][3]]);
    }
    return out;
}
// 残りの範囲を図形にする（画層・色・ブロックなどは元の図形のまま）
function trimPieces(e, S, ranges) {
    return ranges.map(([u0, u1, p0, p1]) => {
        if(!S.path) {
            const ang = (p, u) => normalizeAngle(p ? Math.atan2(p.y - S.c.y, p.x - S.c.x) : S.start + S.dir * u / S.r);
            return _editPiece(e, { type: 'ARC', startAngle: ang(p0, u0), endAngle: ang(p1, u1), counterclockwise: S.dir > 0 });
        }
        const a = p0 || trimPointAt(S, u0), b = p1 || trimPointAt(S, u1);
        if(e.type === 'LINE') return _editPiece(e, { x1: a.x, y1: a.y, x2: b.x, y2: b.y });
        const pts = [{ x: a.x, y: a.y }], eps = Math.min(_trimTol().same, S.total * 1e-3) * 1e-2;
        for(let lap = 0; lap < 2; lap++) for(let i = lap ? 1 : 0; i < S.P.length; i++) { const u = S.acc[i] + lap * S.total; if(u > u0 + eps && u < u1 - eps) pts.push({ x: S.P[i].x, y: S.P[i].y }); }
        pts.push({ x: b.x, y: b.y });
        const n = _editPiece(e, { type: 'PLINE', closed: false, points: pts });
        ['x1', 'y1', 'x2', 'y2'].forEach((k) => { delete n[k]; });
        return n;
    });
}
// なぞった線 path が図形 S に触れた所 { hits: [u…], d }（触れていなければ null）。near: 横切っていなくても、近くを通った折れ線も見る
function _trimTouched(e, S, path, tolWcs, near) {
    const hit = [];
    for(let i = 1; i < path.length; i++) _trimSegHits(S, path[i - 1].x, path[i - 1].y, path[i].x, path[i].y, hit);
    if(hit.length) return { hits: hit.map((h) => h.u), d: 0 };
    if(!near && S.path && e.type !== 'LINE') return null; // トリムでなぞったとき、折れ線は横切ったものだけ
    let best = null;
    path.forEach((p) => { const q = trimParam(S, p.x, p.y); if(q.d <= tolWcs && (!best || q.d < best.d)) best = q; });
    return best && { hits: [best.u], d: best.d };
}

// なぞった線・押した点 path に触れた図形 { tap, seen（見えている図形）, jobs: [{ e, S, hits, d }] }。px: 近いとみなす幅（画面の点）
function _trimPick(path, px, near) {
    const seen = entities.filter((e) => e && (e.layer === undefined || !layers[e.layer] || layers[e.layer].visible) && !e.hidden);
    const scale = view.scale || 1, tolWcs = px / scale, p0 = path[0], tap = path.every((p) => Math.hypot(p.x - p0.x, p.y - p0.y) * scale <= 4);
    const X = path.map((p) => p.x), Y = path.map((p) => p.y), x0 = Math.min(...X) - tolWcs, x1 = Math.max(...X) + tolWcs, y0 = Math.min(...Y) - tolWcs, y1 = Math.max(...Y) + tolWcs;
    const jobs = [];
    seen.forEach((e) => {
        if(!TRIM_EDGES.has(e.type)) return;
        const b = e.bbox || calcBBox(e);
        if(b.maxX < x0 || b.minX > x1 || b.maxY < y0 || b.minY > y1) return;
        const S = trimShape(e);
        const t = S && _trimTouched(e, S, tap ? [p0] : path, tolWcs, tap || near);
        if(t) jobs.push({ e, S, hits: t.hits, d: t.d });
    });
    return { tap, seen, jobs, p0, tolWcs };
}

// 指定されたパス（なぞった線・押した点）に触れた図形を、交わる所の間だけ消す
function executeTrim(trimPath) {
    if(!trimPath || trimPath.length === 0) return;
    const { tap, seen, p0, tolWcs, jobs: found } = _trimPick(trimPath, 15, false);
    let jobs = found;
    if(tap && jobs.length > 1) jobs = [jobs.reduce((a, b) => (b.d < a.d ? b : a))]; // 押しただけなら、一番近い1つだけ（近くの線まで消さない）
    if(!jobs.length) {
        if(seen.some((e) => e.type === 'ELLIPSE' && _trimNearEllipse(e, p0, tolWcs))) addCommandLog('-> 楕円はトリムできません（相手の線を切ることはできます）');
        render();
        return;
    }
    jobs.forEach((j) => { j.list = trimPieces(j.e, j.S, trimKeepRanges(j.S, trimCuts(j.e, j.S, seen), j.hits)); }); // 全部を切る前の形で計算してから、まとめて置き換える
    saveUndo();
    const whole = jobs.filter((j) => !j.list.length).length, to = new Map(jobs.map((j) => [j.e, j.list]));
    for(let i = entities.length - 1; i >= 0; i--) { const L = to.get(entities[i]); if(L) entities.splice(i, 1, ...L); } // 同じ場所に入れて、描く順を保つ
    _bumpGeomEpoch();
    addCommandLog(`-> ${jobs.length}個をトリムしました${whole ? `（うち ${whole}個は、残る部分がないので図形ごと消えました）` : ''}`);
    render();
}
function _trimNearEllipse(e, p, tol) { const q = _ellNearest(e, p.x, p.y); return Math.hypot(q.x - p.x, q.y - p.y) <= tol; }
window.executeTrim = executeTrim;

// ===== 延長 =====
// 開いた図形 e の端（end: 0 始点・1 終点）を、伸ばした先で最初にぶつかる点。無ければ null
//   線分・ポリライン: 端の辺をまっすぐ／円弧: 同じ円に沿って（もう一方の端まで）
function trimExtendTo(e, S, end, others) {
    const rest = others.filter((o) => o !== e);
    if(!S.path) {
        const a = end ? S.start + S.dir * S.total / S.r : S.start, round = 2 * Math.PI * S.r; // 端から外へ向かって、円を1周する道のり
        const C = trimCuts({ type: 'CIRCLE', cx: S.c.x, cy: S.c.y, radius: S.r }, { c: S.c, r: S.r, start: a, dir: end ? S.dir : -S.dir, closed: true, total: round }, rest), same = _trimTol().same;
        const hit = C.find((q) => q.u > same && q.u < round - S.total - same);
        return hit ? { x: hit.p.x, y: hit.p.y } : null;
    }
    const P = end ? S.P : S.P.slice().reverse(), z = P[P.length - 1];
    let k = P.length - 2;
    while(k > 0 && P[k].x === z.x && P[k].y === z.y) k--; // 端に同じ点が続いていたら、その手前の点からの向き
    const L = Math.hypot(z.x - P[k].x, z.y - P[k].y);
    if(!(L > 0)) return null;
    if(k > 0) rest.push({ type: 'PLINE', closed: false, points: P.slice(0, k + 1) }); // 自分のほかの辺にもぶつかる
    let far = 0; // 一番遠い図形まで届く長さ（長すぎる線にすると、交点の桁が落ちる）
    rest.forEach((o) => { if(!TRIM_EDGES.has(o.type)) return; const b = o.bbox || calcBBox(o), d = Math.max(Math.abs(b.minX - z.x), Math.abs(b.maxX - z.x)) + Math.max(Math.abs(b.minY - z.y), Math.abs(b.maxY - z.y)); if(d > far && isFinite(d)) far = d; });
    if(!(far > 0)) return null;
    const ray = { type: 'LINE', x1: z.x, y1: z.y, x2: z.x + (z.x - P[k].x) / L * far * 1.01, y2: z.y + (z.y - P[k].y) / L * far * 1.01 };
    const hit = trimCuts(ray, trimShape(ray), rest)[0];
    return hit ? { x: hit.p.x, y: hit.p.y } : null;
}
// なぞった線・押した点に近い方の端を、次にぶつかる線まで伸ばす
function executeExtend(extendPath) {
    if(!extendPath || extendPath.length === 0) return;
    const { tap, seen, jobs: found } = _trimPick(extendPath, 20, true);
    let jobs = found.filter((j) => !j.S.closed);
    if(tap && jobs.length > 1) jobs = [jobs.reduce((a, b) => (b.d < a.d ? b : a))]; // 押しただけなら、一番近い1つだけ
    const done = [];
    jobs.forEach((j) => { // 全部を伸ばす前の形で計算してから、まとめて動かす
        const ends = new Set((j.e.type === 'LINE' ? j.hits.slice(0, 1) : j.hits).map((u) => (u < j.S.total / 2 ? 0 : 1)));
        const w = Object.assign({}, j.e), rest = seen.filter((o) => o !== j.e); // 円弧の両端を一度に伸ばすときは、先に伸ばした端までで止める（行き違わないように）
        ends.forEach((end) => {
            const p = trimExtendTo(w, trimShape(w), end, rest);
            if(!p) return;
            if(w.type === 'ARC') w[end ? 'endAngle' : 'startAngle'] = normalizeAngle(Math.atan2(p.y - w.cy, p.x - w.cx));
            done.push({ e: j.e, end, p });
        });
    });
    if(!done.length) {
        if(jobs.length) addCommandLog('-> 伸ばした先に、ぶつかる線がありません');
        else if(found.length) addCommandLog('-> 円や閉じた形は延長できません（線分・円弧・開いたポリラインの端を押してください）');
        render();
        return;
    }
    saveUndo();
    done.forEach(({ e, end, p }) => {
        if(e.type === 'LINE') { e[end ? 'x2' : 'x1'] = p.x; e[end ? 'y2' : 'y1'] = p.y; }
        else if(e.type === 'ARC') e[end ? 'endAngle' : 'startAngle'] = normalizeAngle(Math.atan2(p.y - e.cy, p.x - e.cx));
        else e.points[end ? e.points.length - 1 : 0] = { x: p.x, y: p.y };
        delete e.bbox; delete e._hits;
    });
    _bumpGeomEpoch();
    addCommandLog(`-> ${done.length}本の線を延長しました`);
    render();
}
window.executeExtend = executeExtend;
