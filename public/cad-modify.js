// ===== Web CAD 引出線・ストレッチ・プロパティコピー =====
// cad-modify.js - AutoCAD でよく使う3つのコマンド（v5.64）。点の入力・コマンド・重ね表示は cad-core.js の受け口（cmdExtRegister）で受ける。
//   引出線（LEADER・LE）: 矢印の先 → 文字の位置。折れ線・矢印・文字を1つのまとまり（グループ「引出線」）にする。
//     文字は、矢印の先から見て右なら左ぞろえ・左なら右ぞろえ。横の向きは UCS の X 軸。タッチは寸法と同じ（なぞって ☑確定）。
//   ストレッチ（STRETCH・S）: 範囲の角 2点 → 基点 → 目的点。範囲の中にある点（線の端・ポリラインの頂点・寸法の測った点など）だけを動かす。
//     円・楕円・文字・点は、基準の点（中心・置いた点）が中なら全体を動かす。四角の一部だけが中なら、ポリラインに変えて伸ばす。
//   プロパティコピー（MATCHPROP・MA）: コピー元 → コピー先を次々にタップ（範囲選択も）。画層・色・線種・線の太さ・文字の高さを写す。

// ===================== 引出線 =====================
const LEADER_TITLE = '引出線 設定';
const LEADER_TIP_MODE = 'WAITING_DIMLEADER_TIP';   // 「WAITING_DIM」で始まる段階は、指を離しても決まらず ☑確定 で決まる
const LEADER_TEXT_MODE = 'WAITING_DIMLEADER_TEXT';
// 引出線の図形（折れ線・矢印・文字）。tip: 矢印の先、elbow: 折れる点（文字の側）、
// o: { text, h（文字の高さ）, arrow（矢印の長さ。0・なしなら h）, layer, ux（横の向きの単位ベクトル。なしなら +X） }
function leaderEntities(tip, elbow, o) {
    const L = Math.hypot(elbow.x - tip.x, elbow.y - tip.y), h = o.h;
    if(!(L > 0) || !(h > 0)) return [];
    const ux = o.ux || { x: 1, y: 0 }, base = { layer: o.layer, color: null };
    const side = ((elbow.x - tip.x) * ux.x + (elbow.y - tip.y) * ux.y) >= 0 ? 1 : -1; // 文字の側（矢印の先から見て 右 = 1・左 = -1）
    const text = String(o.text === undefined || o.text === null ? '' : o.text), hasText = text.trim() !== '';
    const end = { x: elbow.x + ux.x * h * side, y: elbow.y + ux.y * h * side };      // 横の線の先（文字の高さと同じ長さ）
    const pts = (hasText ? [tip, elbow, end] : [tip, elbow]).map((p) => ({ x: p.x, y: p.y }));
    const out = [Object.assign({}, base, { type: 'PLINE', points: pts, closed: false })];
    const a = importArrowHead(tip, elbow, o.arrow > 0 ? o.arrow : h, base);
    if(a) { delete a.imp; out.push(a); }
    if(hasText) out.push(Object.assign({}, base, { type: 'TEXT', x: end.x + ux.x * h * 0.3 * side, y: end.y + ux.y * h * 0.3 * side, text, height: h,
        rotation: Math.atan2(ux.y, ux.x), halign: side > 0 ? 'left' : 'right', valign: 'middle' }));
    return out;
}
function _leaderUx() {
    const o = ucsToWcs(0, 0), x = ucsToWcs(1, 0), L = Math.hypot(x.x - o.x, x.y - o.y);
    return L > 0 ? { x: (x.x - o.x) / L, y: (x.y - o.y) / L } : { x: 1, y: 0 };
}
function _leaderShowPanel() {
    materializeSizeDefault('textHeight', 18); // 一度も変えていなければ、画面で読める大きさにする
    const h = parseFloat(lastParams.textHeight) || 20, ar = parseFloat(lastParams.leaderArrow);
    showPropertyPanel(LEADER_TITLE, `
        <div class="prop-row"><label for="leader-text">文字:</label><input type="text" id="leader-text" value="${escapeHtml(lastParams.leaderText || '')}" placeholder="空欄なら矢印と線だけ" autocomplete="off"></div>
        <div class="prop-row"><label for="leader-h">文字の高さ${displayUnitTag('len')}:</label><input type="number" id="leader-h" value="${displayUnitNum(h, 'len')}" min="0" step="any"></div>
        <div class="prop-row"><label for="leader-arrow">矢印の長さ${displayUnitTag('len')}:</label><input type="number" id="leader-arrow" value="${ar > 0 ? displayUnitNum(ar, 'len') : ''}" min="0" step="any" placeholder="文字の高さと同じ"></div>
        <button class="prop-btn" onclick="leaderStart()">配置開始</button>
        <div style="color:#888;font-size:10px;margin-top:4px;">矢印の先 → 文字の位置 の順に指定します（タッチは、なぞって ☑確定）。続けて次の引出線を描けます。終わりは ❌・Esc。</div>`);
}
window.leaderStart = function() {
    const tEl = document.getElementById('leader-text'), hEl = document.getElementById('leader-h'), aEl = document.getElementById('leader-arrow');
    if(!hEl) return;
    const hv = fieldNum(hEl, { gt: 0, what: '文字の高さ' });
    if(hv === undefined || hv === null) return;
    const av = aEl ? fieldNum(aEl, { gt: 0, allowEmpty: true, what: '矢印の長さ' }) : null;
    if(av === undefined) return;
    const h = fromDisplayUnit(hv, 'len'), arrow = av > 0 ? fromDisplayUnit(av, 'len') : 0;
    lastParams.leaderText = tEl ? tEl.value : ''; lastParams.textHeight = String(h); lastParams.leaderArrow = arrow > 0 ? String(arrow) : '';
    saveLastParams();
    resetCommand();
    cmdState.mode = LEADER_TIP_MODE;
    cmdState.leader = { text: lastParams.leaderText, h, arrow, tip: null };
    activeCommandName = 'LEADER'; setActiveTool('LEADER');
    setPrompt('引出線: 矢印の先を指定');
    addCommandLog('-> [引出線] 矢印の先を指定してください（タッチは、なぞって ☑確定）');
    showActionbarControls({ showMode: false });
    render();
};
function _leaderPoint(mode, wcs) {
    const s = cmdState.leader;
    if(!s) { resetCommand(); return; }
    if(mode === LEADER_TIP_MODE) {
        s.tip = { x: wcs.x, y: wcs.y };
        cmdState.mode = LEADER_TEXT_MODE;
        setPrompt('引出線: 文字の位置を指定');
        addCommandLog('-> 文字の位置を指定してください');
        showActionbarControls({ showMode: false });
        render();
        return;
    }
    const ents = leaderEntities(s.tip, wcs, { text: s.text, h: s.h, arrow: s.arrow, layer: currentLayerIndex, ux: _leaderUx() });
    if(!ents.length) { showToast('矢印の先と違う所を指定してください', 2500); return; }
    saveUndo();
    const gid = newGroupId('ld');
    ents.forEach((e) => { e.gid = gid; e.blockName = '引出線'; entities.push(e); });
    ensureEntityIds(); _bumpGeomEpoch();
    addCommandLog(`-> 引出線を描きました${s.text.trim() ? `: "${s.text}"` : ''}（続けて次の矢印の先を指定できます）`);
    if(navigator.vibrate) navigator.vibrate(20);
    s.tip = null;
    cmdState.mode = LEADER_TIP_MODE;
    setPrompt('次の引出線: 矢印の先を指定（終了は ❌）');
    showActionbarControls({ showMode: false });
    render();
}
function _leaderOverlay() {
    const s = cmdState.leader;
    if(cmdState.mode !== LEADER_TEXT_MODE || !s || !s.tip) return;
    const p = getInputPoint();
    if(!p || !isFinite(p.x) || !isFinite(p.y)) return;
    ctx.save();
    ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.globalAlpha = 0.9;
    leaderEntities(s.tip, p, { text: s.text, h: s.h, arrow: s.arrow, layer: currentLayerIndex, ux: _leaderUx() }).forEach((e) => drawOneEntity(e, '#ffff00'));
    ctx.restore();
}

// ===================== ストレッチ =====================
const STRETCH_C1 = 'WAITING_STRETCH_C1', STRETCH_C2 = 'WAITING_STRETCH_C2', STRETCH_BASE = 'WAITING_STRETCH_BASE', STRETCH_DEST = 'WAITING_STRETCH_DEST';
const STRETCH_PREVIEW_MAX = 400;
// 図形 e の、範囲 box（{ minX, minY, maxX, maxY }）の中にある点だけを (dx, dy) 動かす（e を書き換える）。
// 動かす点の数を返す（0 なら何も変えない）。dry が true なら数えるだけ
function stretchEntity(e, box, dx, dy, dry) {
    if(!e) return 0;
    const inb = (x, y) => x >= box.minX && x <= box.maxX && y >= box.minY && y <= box.maxY;
    const whole = (n) => { if(!dry) _editXformShape(e, editMoveXform(dx, dy)); return n; };
    const movePts = (pts) => { let n = 0; (pts || []).forEach((p) => { if(p && inb(p.x, p.y)) { n++; if(!dry) { p.x += dx; p.y += dy; } } }); return n; };
    // ブロックの部品（測点の記号など。挿入点 ins が座標一覧の座標）: 形は変えず、挿入点が範囲の中なら丸ごと動かす（移動と同じく ins も動く）
    if(e.ins && isFinite(e.ins.x) && isFinite(e.ins.y)) return inb(e.ins.x, e.ins.y) ? whole(1) : 0;
    let n = 0;
    switch(e.type) {
    case 'LINE': {
        const a = inb(e.x1, e.y1), b = inb(e.x2, e.y2);
        if(!dry) { if(a) { e.x1 += dx; e.y1 += dy; } if(b) { e.x2 += dx; e.y2 += dy; } }
        n = (a ? 1 : 0) + (b ? 1 : 0); break;
    }
    case 'PLINE': n = movePts(e.points); (e.holes || []).forEach((r) => { n += movePts(r); }); break;
    case 'RECTANG': {
        const c = [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y1 }, { x: e.x2, y: e.y2 }, { x: e.x1, y: e.y2 }], k = c.filter((p) => inb(p.x, p.y)).length;
        if(k === 4) return whole(4);
        if(k && !dry) { // 一部だけ: ポリラインに変えて、中の角だけ動かす
            movePts(c);
            e.type = 'PLINE'; e.points = c; e.closed = true;
            delete e.x1; delete e.y1; delete e.x2; delete e.y2;
        }
        n = k; break;
    }
    case 'CIRCLE': case 'ELLIPSE': if(inb(e.cx, e.cy)) return whole(1); break;
    case 'ARC': {
        const sx = e.cx + e.radius * Math.cos(e.startAngle), sy = e.cy + e.radius * Math.sin(e.startAngle);
        const tx = e.cx + e.radius * Math.cos(e.endAngle), ty = e.cy + e.radius * Math.sin(e.endAngle);
        const a = inb(sx, sy), b = inb(tx, ty);
        if(a && b) return whole(2);
        if(a || b) { // 端の片方だけ: その端を動かした円弧にする（グリップで端を動かすのと同じ）
            if(!dry) { const g = gripPoints(e).find((q) => q.kind === (a ? 'as' : 'ae')); if(!g || gripApply(e, g, { x: g.x + dx, y: g.y + dy })) return 0; }
            n = 1;
        }
        break;
    }
    case 'TEXT': case 'POINT': if(inb(e.x, e.y)) return whole(1); break; // 写真・メモの PIN は、ほかの編集と同じく動かさない
    case 'DIMENSION': {
        const defs = gripPoints(e).filter((g) => g.kind === 'd1' || g.kind === 'd2');
        if(defs.length) {
            const ins = defs.filter((g) => inb(g.x, g.y));
            if(ins.length === defs.length) return whole(ins.length);
            if(!dry) ins.forEach((g0) => { const g = gripPoints(e).find((q) => q.kind === g0.kind); if(g) gripApply(e, g, { x: g.x + dx, y: g.y + dy }); });
            n = ins.length;
        } else { const r = e.center || e.vertex || e.point; if(r && inb(r.x, r.y)) return whole(1); }
        break;
    }
    case 'HATCH': {
        if(!e.target) break;
        // 矢印（引出線・寸法の三角）: 形をつぶさない。先（初めの点）が範囲の中なら丸ごと動かす
        if(e.arrow && Array.isArray(e.target.points) && e.target.points.length) { const t = e.target.points[0]; return inb(t.x, t.y) ? whole(1) : 0; }
        n = stretchEntity(e.target, box, 0, 0, true);
        // 全部の点が中: 塗りつぶしごと動かす（模様の基点も一緒に動く）。一部だけ: 輪郭の中の点だけ
        if(n && n === stretchEntity(e.target, { minX: -Infinity, minY: -Infinity, maxX: Infinity, maxY: Infinity }, 0, 0, true)) return whole(n);
        if(n && !dry) stretchEntity(e.target, box, dx, dy, false);
        break;
    }
    default: break;
    }
    if(n && !dry) { delete e.bbox; delete e._hits; }
    return n;
}
// 測点の点名の文字は、その測点（同じまとまりの点）と一緒に動かす（点だけ動いて、名前が置き去りにならないように）。
// 戻り値: 一緒に動かす点（無ければ null）
function _stretchLabelOwner(e) {
    if(!e || e.type !== 'TEXT' || !e.ptLabel || e.gid === undefined || e.gid === null) return null;
    return entities.find((q) => q && q.type === 'POINT' && q.gid === e.gid) || null;
}
// 図形 e をストレッチで動かす（dry なら数えるだけ）。動かす点の数を返す
function _stretchOne(e, box, dx, dy, dry, ownerIn) {
    const o = _stretchLabelOwner(e);
    if(o) { // 点名の文字: 点が範囲の中かどうかで決める（ownerIn: 点を動かす前に調べた結果）
        const inside = ownerIn !== undefined ? ownerIn : (o.x >= box.minX && o.x <= box.maxX && o.y >= box.minY && o.y <= box.maxY);
        if(!inside) return 0;
        if(!dry) _editXformShape(e, editMoveXform(dx, dy));
        return 1;
    }
    return stretchEntity(e, box, dx, dy, dry);
}
// 範囲の中に点がある図形（見えているものだけ。写真・メモの PIN は除く）の番号
function stretchTargets(box) {
    const out = [];
    entities.forEach((e, i) => {
        if(!e || e.hidden || e.type === 'PIN' || (e.layer !== undefined && layers[e.layer] && layers[e.layer].visible === false)) return;
        if(_stretchOne(e, box, 0, 0, true) > 0) out.push(i);
    });
    return out;
}
// 引出線の矢印を、線の向きに合わせ直す（先だけ・折れ点だけを動かしたあと）
function _stretchAlignArrows(gids) {
    entities.forEach((h) => {
        if(!h || h.type !== 'HATCH' || !h.arrow || h.blockName !== '引出線' || !gids.has(h.gid)) return;
        const t = h.target && h.target.points;
        if(!Array.isArray(t) || t.length < 3) return;
        const tip = t[0], tolr = 1e-9 * (1 + Math.abs(tip.x) + Math.abs(tip.y));
        const line = entities.find((q) => q && q.type === 'PLINE' && q.gid === h.gid && Array.isArray(q.points) && q.points.length >= 2 && Math.hypot(q.points[0].x - tip.x, q.points[0].y - tip.y) <= tolr);
        if(!line) return;
        const mx = (t[1].x + t[2].x) / 2 - tip.x, my = (t[1].y + t[2].y) / 2 - tip.y, wx = line.points[1].x - tip.x, wy = line.points[1].y - tip.y;
        if(!(Math.hypot(mx, my) > 0) || !(Math.hypot(wx, wy) > 0)) return;
        const da = Math.atan2(wy, wx) - Math.atan2(my, mx), c = Math.cos(da), s = Math.sin(da);
        if(Math.abs(da) < 1e-12) return;
        for(let k = 1; k < t.length; k++) { const x = t[k].x - tip.x, y = t[k].y - tip.y; t[k].x = tip.x + x * c - y * s; t[k].y = tip.y + x * s + y * c; }
        delete h.bbox; delete h._hits; delete h.target.bbox; delete h.target._hits;
    });
}
function _stretchStart() {
    resetCommand();
    cmdState.mode = STRETCH_C1;
    cmdState.stretch = { c1: null, box: null, ids: [], base: null };
    activeCommandName = 'STRETCH'; setActiveTool('STRETCH');
    setPrompt('ストレッチ: 動かす点を囲む範囲の、1つ目の角を指定');
    addCommandLog('-> [ストレッチ] 動かす点を囲む範囲の角を、2点で指定してください（範囲の中の点だけが動きます）');
    showActionbarControls({ hideConfirm: true });
    render();
}
function _stretchPoint(mode, wcs, fromMouse) {
    const s = cmdState.stretch;
    if(!s) { resetCommand(); return; }
    // 範囲の角は、スナップさせない（押した所そのもの）
    // （座標を打ったときも fromMouse で届くので、届いた点が今のポインターの点と同じときだけ、押した所を使う）
    const ip = fromMouse ? getInputPoint() : null;
    const clicked = !!ip && Math.abs(ip.x - wcs.x) < 1e-9 && Math.abs(ip.y - wcs.y) < 1e-9 && isFinite(mouse.wcsX) && isFinite(mouse.wcsY);
    const raw = clicked ? { x: mouse.wcsX, y: mouse.wcsY } : { x: wcs.x, y: wcs.y };
    if(mode === STRETCH_C1) { s.c1 = raw; cmdState.mode = STRETCH_C2; setPrompt('ストレッチ: 範囲のもう1つの角を指定'); render(); return; }
    if(mode === STRETCH_C2) {
        const box = { minX: Math.min(s.c1.x, raw.x), minY: Math.min(s.c1.y, raw.y), maxX: Math.max(s.c1.x, raw.x), maxY: Math.max(s.c1.y, raw.y) };
        const idx = stretchTargets(box);
        if(!idx.length) {
            showToast('範囲の中に、動かせる点がありません。囲み直してください', 3000);
            s.c1 = null; cmdState.mode = STRETCH_C1; setPrompt('ストレッチ: 動かす点を囲む範囲の、1つ目の角を指定'); render(); return;
        }
        ensureEntityIds();
        s.box = box; s.ids = idx.map((i) => entities[i].id);
        cmdState.mode = STRETCH_BASE;
        setPrompt('ストレッチ: 基点を指定');
        addCommandLog(`-> ${idx.length}個の図形の点を動かします。基点を指定してください`);
        render(); return;
    }
    if(mode === STRETCH_BASE) { s.base = { x: wcs.x, y: wcs.y }; cmdState.mode = STRETCH_DEST; setPrompt('ストレッチ: 目的点を指定（@X,Y でも）'); addCommandLog('-> 目的点を指定してください'); render(); return; }
    const dx = wcs.x - s.base.x, dy = wcs.y - s.base.y;
    if(dx === 0 && dy === 0) { showToast('基点と違う所を指定してください', 2500); return; }
    const inBox = (q) => q.x >= s.box.minX && q.x <= s.box.maxX && q.y >= s.box.minY && q.y <= s.box.maxY;
    // 動かす前に、どれを動かすか・点名の文字の点が中かを調べておく（点を動かしたあとでは判定が変わる）
    const plan = s.ids.map((id) => entityIndexById(id)).filter((i) => i >= 0).map((i) => { const e = entities[i], o = _stretchLabelOwner(e); return { e, ownerIn: o ? inBox(o) : undefined }; })
        .filter((p) => _stretchOne(p.e, s.box, 0, 0, true, p.ownerIn) > 0);
    if(!plan.length) { showToast('動かせる図形が、もうありません', 2500); resetCommand(); return; } // 途中で消えた（空の ↩ を積まない）
    saveUndo();
    let n = 0;
    const gids = new Set();
    plan.forEach((p) => { if(_stretchOne(p.e, s.box, dx, dy, false, p.ownerIn) > 0) { n++; if(p.e.gid !== undefined && p.e.gid !== null) gids.add(p.e.gid); } });
    if(gids.size) _stretchAlignArrows(gids);
    _bumpGeomEpoch();
    addCommandLog(`-> ストレッチ: ${n}個の図形を伸ばしました（${moveLogText(dx, dy)}）`);
    if(navigator.vibrate) navigator.vibrate(20);
    resetCommand();
    showToast(`↔ ${n}個の図形を伸ばしました`, 2500);
}
function _stretchOverlay() {
    const s = cmdState.stretch, m = cmdState.mode;
    if(!s || (m !== STRETCH_C2 && m !== STRETCH_BASE && m !== STRETCH_DEST)) return;
    ctx.save();
    const rect = (a, b, fill) => {
        const p = wcsToScreen(a.x, a.y), q = wcsToScreen(b.x, b.y);
        ctx.beginPath(); ctx.moveTo(p.x, p.y); const c1 = wcsToScreen(b.x, a.y), c2 = wcsToScreen(a.x, b.y);
        ctx.lineTo(c1.x, c1.y); ctx.lineTo(q.x, q.y); ctx.lineTo(c2.x, c2.y); ctx.closePath();
        if(fill) { ctx.fillStyle = 'rgba(0,255,136,0.10)'; ctx.fill(); }
        ctx.stroke();
    };
    ctx.strokeStyle = '#00ff88'; ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
    if(m === STRETCH_C2) { if(isFinite(mouse.wcsX)) rect(s.c1, { x: mouse.wcsX, y: mouse.wcsY }, true); ctx.restore(); return; }
    rect({ x: s.box.minX, y: s.box.minY }, { x: s.box.maxX, y: s.box.maxY }, false);
    if(m === STRETCH_DEST) {
        const p = getInputPoint();
        if(p && isFinite(p.x) && isFinite(p.y)) {
            const dx = p.x - s.base.x, dy = p.y - s.base.y, a = wcsToScreen(s.base.x, s.base.y), b = wcsToScreen(p.x, p.y);
            ctx.strokeStyle = '#ffff00'; ctx.setLineDash([4, 4]);
            ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
            if(s.ids.length <= STRETCH_PREVIEW_MAX) {
                ctx.globalAlpha = 0.85;
                s.ids.forEach((id) => {
                    const i = entityIndexById(id); if(i < 0) return;
                    const e = entities[i], o = _stretchLabelOwner(e), c = JSON.parse(JSON.stringify(e)); delete c.bbox; delete c._hits;
                    if(o) { if(o.x >= s.box.minX && o.x <= s.box.maxX && o.y >= s.box.minY && o.y <= s.box.maxY) { _editXformShape(c, editMoveXform(dx, dy)); editDrawShape(c, '#ffff00'); } }
                    else if(stretchEntity(c, s.box, dx, dy) > 0) editDrawShape(c, '#ffff00');
                });
            }
        }
    }
    ctx.restore();
}

// ===================== プロパティコピー =====================
const MATCH_TITLE = 'プロパティコピー';
const MATCH_SRC_MODE = 'WAITING_MATCH_SRC', MATCH_DST_MODE = 'WAITING_MATCH_DST';
const MATCH_PROPS = [['layer', '画層'], ['color', '色'], ['lt', '線種'], ['lw', '線の太さ'], ['height', '文字の高さ']];
function _matchOn() {
    const s = (lastParams.matchProps && typeof lastParams.matchProps === 'object') ? lastParams.matchProps : {};
    const o = {};
    MATCH_PROPS.forEach(([k]) => { o[k] = s[k] !== false; });
    return o;
}
// src の性質を dst に写す。on: 写すもの（{ layer, color, lt, lw, height }）。変えた項目の数を返す
function matchApply(src, dst, on) {
    if(!src || !dst || src === dst) return 0;
    let n = 0;
    const set = (k, v) => {
        if(v === undefined) { if(dst[k] !== undefined) { delete dst[k]; n++; } }
        else if(dst[k] !== v) { dst[k] = v; n++; }
    };
    if(on.layer && Number.isInteger(src.layer) && layers[src.layer]) set('layer', src.layer);
    if(on.color) set('color', src.color === undefined ? null : src.color);
    if(on.lt) { set('lt', src.lt); set('ltScale', src.ltScale); } // 線種の尺度も（v5.65。以前は名前ちがいで写っていなかった）
    if(on.lw) set('lw', src.lw);
    if(on.height && src.type === 'TEXT' && dst.type === 'TEXT' && src.height > 0) set('height', src.height);
    if(n) { delete dst.bbox; delete dst._hits; }
    return n;
}
function _matchSrc() { const s = cmdState.match; const i = s && s.id !== null ? entityIndexById(s.id) : -1; return i >= 0 ? entities[i] : null; }
function _matchPanel() {
    const on = _matchOn(), src = _matchSrc();
    const L = src && layers[src.layer] ? layers[src.layer].name : '';
    showPropertyPanel(MATCH_TITLE, `
        <div class="cogo-note">コピー元: <b>${src ? `${escapeHtml(src.type)}（画層 ${escapeHtml(L)}）` : 'まだ選んでいません'}</b></div>
        ${MATCH_PROPS.map(([k, t]) => `<div class="prop-row"><label for="match-${k}" style="flex:1;">${t}</label><input type="checkbox" class="sw" role="switch" id="match-${k}" ${on[k] ? 'checked' : ''} onchange="matchSetProp('${k}', this.checked)"></div>`).join('')}
        <div style="color:#888;font-size:10px;margin-top:4px;">${src ? 'コピー先の図形を、次々にタップします（範囲選択でまとめても）。' : 'コピー元の図形をタップします。'}終わりは Enter・Esc・❌。↩ で、まとめて元に戻せます。</div>`);
}
window.matchSetProp = function(k, v) { const on = _matchOn(); on[k] = !!v; lastParams.matchProps = on; saveLastParams(); };
function _matchStart() {
    // 図形を1つ選んでから始めたときは、それをコピー元にする
    let src = null;
    const sel = (cmdState.selectedIndices || []).slice();
    if(!sel.length && cmdState.highlightIdx >= 0) sel.push(cmdState.highlightIdx); // ボタンから始めたときは、選んだ1つが selectedIndices に移っている（issueCommand）
    if(cmdState.mode === 'IDLE' && sel.length === 1) src = entities[sel[0]] || null;
    ensureEntityIds();
    resetCommand();
    cmdState.match = { id: src ? src.id : null, saved: false, n: 0 };
    activeCommandName = 'MATCHPROP'; setActiveTool('MATCHPROP');
    _matchStage();
}
function _matchStage() {
    const src = _matchSrc();
    cmdState.mode = src ? MATCH_DST_MODE : MATCH_SRC_MODE;
    setPrompt(src ? 'プロパティコピー: コピー先の図形をタップ（終了は Enter・❌）' : 'プロパティコピー: コピー元の図形をタップ');
    addCommandLog(src ? '-> コピー先の図形をタップしてください（範囲選択でまとめても。終わりは Enter・Esc）' : '-> [プロパティコピー] コピー元の図形をタップしてください');
    showActionbarControls({ hideConfirm: true });
    if(!panelCoversDrawing()) _matchPanel(); else hidePropertyPanel();
    render();
}
function _matchApplyTo(idxs) {
    const s = cmdState.match, src = _matchSrc(), on = _matchOn();
    if(!s || !src) return 0;
    const list = idxs.map((i) => entities[i]).filter((e) => e && e !== src && matchApply(src, JSON.parse(JSON.stringify(e)), on) > 0);
    if(!list.length) return 0;
    // ↩ は、このコマンドで 1 つ。ただし途中で ↩（Ctrl+Z）されたあとの分は、新しい ↩ として積む（積まないと、そのあとの変更が戻せない）
    if(!s.saved || undoStack.length < s.undoLen) { saveUndo(); s.saved = true; s.undoLen = undoStack.length; }
    list.forEach((e) => matchApply(src, e, on));
    s.n += list.length;
    _bumpGeomEpoch(); initLayers();
    if(typeof updateLayerPanel === 'function') updateLayerPanel();
    return list.length;
}
function _matchPoint(mode) {
    const idx = hitTestEntity(mouse.screenX, mouse.screenY);
    if(mode === MATCH_SRC_MODE) {
        if(idx < 0) { showToast('コピー元の図形をタップしてください', 2500); return; }
        ensureEntityIds();
        cmdState.match.id = entities[idx].id;
        if(navigator.vibrate) navigator.vibrate(20);
        _matchStage();
        return;
    }
    if(idx < 0) return;
    const n = _matchApplyTo(expandGroupTargets(idx));
    if(n) { addCommandLog(`-> ${n}個の図形に写しました`); if(navigator.vibrate) navigator.vibrate(20); }
    else showToast(entities[idx] === _matchSrc() ? 'コピー元の図形です' : '同じ性質なので、変わりません', 2000);
    render();
}
function _matchOverlay() {
    if(cmdState.mode !== MATCH_DST_MODE) return;
    const src = _matchSrc();
    if(!src) return;
    ctx.save();
    ctx.setLineDash([6, 4]); ctx.lineWidth = 2; ctx.globalAlpha = 0.9;
    editDrawShape(JSON.parse(JSON.stringify(src)), '#00ffff');
    ctx.restore();
}

// ===================== コマンド・受け口 =====================
cmdExtRegister({
    point(mode, wcs, fromMouse) {
        if(mode === LEADER_TIP_MODE || mode === LEADER_TEXT_MODE) { _leaderPoint(mode, wcs); return true; }
        if(mode === STRETCH_C1 || mode === STRETCH_C2 || mode === STRETCH_BASE || mode === STRETCH_DEST) { _stretchPoint(mode, wcs, fromMouse); return true; }
        if(mode === MATCH_SRC_MODE || mode === MATCH_DST_MODE) { _matchPoint(mode); return true; }
        return false;
    },
    command(cmd) {
        if(cmd === 'LE' || cmd === 'LEADER' || cmd === 'QLEADER' || cmd === 'HIKIDASHI') { resetCommand(); activeCommandName = 'LEADER'; _leaderShowPanel(); return true; }
        if(cmd === 'S' || cmd === 'STRETCH') { _stretchStart(); return true; }
        if(cmd === 'MA' || cmd === 'MATCHPROP' || cmd === 'PAINTER') { _matchStart(); return true; }
        return false;
    },
    base(mode) {
        if(mode === LEADER_TEXT_MODE && cmdState.leader) return cmdState.leader.tip;
        if(mode === STRETCH_DEST && cmdState.stretch) return cmdState.stretch.base;
        return null;
    },
    areaMode(mode) { return mode === MATCH_DST_MODE; },
    areaSelect(selected) {
        if(cmdState.mode !== MATCH_DST_MODE) return false;
        const n = _matchApplyTo(selected);
        addCommandLog(n ? `-> ${n}個の図形に写しました（範囲選択）` : '-> 変わる図形はありませんでした');
        return true;
    },
    overlay() { _leaderOverlay(); _stretchOverlay(); _matchOverlay(); },
});
