// ===== Web CAD 測点と離れ =====
// cad-station.js - 「🛣 測点と離れ」パネル（v5.64）。中心線（線分・ポリライン）に沿った測点（No.3+12.345）と、中心線からの離れ（右・左）。
//   点 → 測点: 図面の点・測点から、測点・追加距離・離れ・垂線の足を出す
//   測点 → 点: 測点と離れから、その点の座標を出して測点として追加する
//   No.杭を並べる: 測点の間隔ごとの中心の杭と、左右の幅杭をまとめて追加する
// 測点は、中心線の始点（選んだ図形の初めの点。「⇄ 向きを逆に」で入れ替え）から線に沿って測った長さ。数は m（図面が mm でも m で入れる・出す）。
// 離れは、測点の増える向きに向かって右が＋・左が−。始点より手前・終点より先は、初め・終わりの辺をまっすぐ延ばして測る。
// 点の欄（📍 でなぞって ☑確定・点名・「X,Y」）は測量計算（cad-cogo-ui.js）と同じ。

const STATION_TITLE = '🛣 測点と離れ';
const STATION_LINE_MODE = 'WAITING_STATION_LINE'; // 中心線はタップで選ぶ
const STATION_TABS = [['p2s', '点 → 測点'], ['s2p', '測点 → 点'], ['pegs', 'No.杭を並べる']];
const STATION_PEG_MAX = 2000; // 一度に追加する杭の上限
Object.assign(COGO_SLOT_LABELS, { SP: ['点', '点'] });
const _sta = {
    id: null,      // 中心線の図形の id
    rev: false,    // 向きを逆に
    tab: 'p2s', side: 'right', ends: true,
    vals: { sta0: '0', pitch: '20', sta: '', off: '', offL: '', offR: '', name: '' },
};
cogoRegisterPickOwner('station', { slots: () => (_sta.tab === 'p2s' ? ['SP'] : []), render: () => _staRender(), update: () => _staUpdate() });

// ===== 計算（図面の単位のまま。長さの単位は呼ぶ側でそろえる） =====
// 中心線の点の並び（線分・ポリライン。同じ点の続きは1つにする）。中心線にできない図形は null
function stationPath(e, rev) {
    if(!e) return null;
    let pts = null;
    if(e.type === 'LINE') pts = [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
    else if(e.type === 'PLINE' && Array.isArray(e.points)) { pts = e.points.map((p) => ({ x: p.x, y: p.y })); if(e.closed && pts.length > 2) pts.push({ x: pts[0].x, y: pts[0].y }); }
    if(!pts) return null;
    const out = [];
    pts.forEach((p) => { if(!isFinite(p.x) || !isFinite(p.y)) return; const q = out[out.length - 1]; if(!q || q.x !== p.x || q.y !== p.y) out.push(p); });
    if(out.length < 2) return null;
    const path = rev ? out.reverse() : out;
    if(e.type === 'PLINE' && e.closed && path.length > 3) path.closed = true; // 一周する線: 始点・終点の辺を外へ延ばさない
    return path;
}
// 延長
function stationLength(P) { let s = 0; for(let i = 1; i < P.length; i++) s += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y); return s; }
// 点 p から中心線への垂線の足。s: 始点からの長さ（手前は負・終点より先は延長より大きい）、off: 離れ（右が＋・左が−）、
// foot: 垂線の足、seg: 辺の番号、ext: -1 始点より手前 / 1 終点より先 / 0 線の上
function stationProject(P, p) {
    const n = P ? P.length : 0;
    let first = -1, last = -1;
    for(let i = 0; i < n - 1; i++) if(Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y) > 0) { if(first < 0) first = i; last = i; }
    if(first < 0) return null;
    const crossAt = (i) => { // 辺 i の向きに対して p がどちら側か（正 = 左）
        const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
        return L > 0 ? (dx * (p.y - a.y) - dy * (p.x - a.x)) / L : 0;
    };
    const closed = !!P.closed && last > first; // 一周する線は、始点＝終点の角もふつうの角として扱う（辺を延ばさない）
    let best = null, cum = 0;
    for(let i = first; i <= last; i++) {
        const a = P[i], b = P[i + 1], dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy);
        if(!(L > 0)) continue;
        const ux = dx / L, uy = dy / L, px = p.x - a.x, py = p.y - a.y; // 辺の始点からの差で計算する（公共座標でも桁が落ちないように）
        const t0 = px * ux + py * uy;
        let t = t0;
        if(t < 0 && (i > first || closed)) t = 0;   // 手前に延ばすのは、初めの辺だけ
        if(t > L && (i < last || closed)) t = L;    // 先に延ばすのは、終わりの辺だけ
        const fx = t * ux, fy = t * uy, d = Math.hypot(px - fx, py - fy);
        if(!best || d < best.d) best = { d, i, t, t0, L, s: cum + t, foot: { x: a.x + fx, y: a.y + fy } };
        cum += L;
    }
    let c = crossAt(best.i);
    // 垂線の足が角（頂点）に止まったとき: 点は、その角の外側にある。左に曲がる角なら右・右に曲がる角なら左
    // （90°より鋭く曲がる角では、点が手前の辺の線の向こう側に出ることがあるので、辺の線だけでは決めない）
    const atEnd = best.t0 > best.L && (best.i < last || closed), atStart = best.t0 < 0 && (best.i > first || closed);
    if((atEnd || atStart) && best.d > 0) {
        let j = atEnd ? best.i + 1 : best.i - 1;
        if(closed) { if(j > last) j = first; else if(j < first) j = last; }
        while(j > first && j < last && !(Math.hypot(P[j + 1].x - P[j].x, P[j + 1].y - P[j].y) > 0)) j += atEnd ? 1 : -1;
        const i0 = atEnd ? best.i : j, i1 = atEnd ? j : best.i; // 角の手前の辺・先の辺
        const turn = (P[i0 + 1].x - P[i0].x) * (P[i1 + 1].y - P[i1].y) - (P[i0 + 1].y - P[i0].y) * (P[i1 + 1].x - P[i1].x);
        if(turn !== 0) c = -turn;                 // 左に曲がる（turn > 0）→ 右（c < 0）
        else if(c === 0) c = crossAt(j);          // まっすぐ続く・折り返す角: 隣の辺の線で決める
    }
    const sign = c > 0 ? -1 : 1;
    // 「手前・先」と言うのは、端からはっきり外れたときだけ（端そのものの点が、丸めの差で「先」にならないように）
    const eps = best.L * 1e-12 + 1e-9;
    return { s: best.s, off: best.d === 0 ? 0 : sign * best.d, d: best.d, foot: best.foot, seg: best.i,
        ext: (best.i === first && best.t < -eps) ? -1 : ((best.i === last && best.t > best.L + eps) ? 1 : 0), total: cum };
}
// 始点から s の所で、右へ off 離れた点（s が負・延長より大きいときは、初め・終わりの辺を延ばす。角の上では、そこから始まる辺に直角）
function stationPoint(P, s, off) {
    const n = P ? P.length : 0, segs = [];
    let cum = 0;
    for(let i = 0; i < n - 1; i++) { const L = Math.hypot(P[i + 1].x - P[i].x, P[i + 1].y - P[i].y); if(L > 0) { segs.push({ i, L, c: cum }); cum += L; } }
    if(!segs.length || !isFinite(s)) return null;
    let g = segs[segs.length - 1], ext = 0;
    if(s < 0) { g = segs[0]; ext = s < -(cum * 1e-12 + 1e-9) ? -1 : 0; }
    else if(s > cum) ext = s > cum + cum * 1e-12 + 1e-9 ? 1 : 0;
    else for(let k = 0; k < segs.length; k++) { if(s < segs[k].c + segs[k].L) { g = segs[k]; break; } }
    const a = P[g.i], b = P[g.i + 1], ux = (b.x - a.x) / g.L, uy = (b.y - a.y) / g.L, t = s - g.c, o = off || 0;
    return { x: a.x + t * ux + o * uy, y: a.y + t * uy - o * ux, seg: g.i, ext, total: cum };
}
// 追加距離 → 「No.3+12.345」（間隔ぴったりは「No.3」。始点より手前は「No.0-5.000」）
function stationFormat(dist, pitch, digits) {
    const dg = digits === undefined ? 3 : digits, k = Math.pow(10, dg);
    if(typeof dist !== 'number' || !isFinite(dist) || !(pitch > 0)) return '';
    const u = Math.round(Number(dist.toFixed(dg)) * k), pu = Math.round(pitch * k);
    if(u < 0) return 'No.0-' + (-u / k).toFixed(dg);
    if(Math.abs(pitch * k - pu) > 1e-6) { // 間隔が表示の桁より細かい（12.3456 など）: 間隔を丸めずに割る
        // 表示の半分（0.0005）まで次の No. に近ければ、次の No. ぴったりとする（24.6912 ÷ 12.3456 = No.2）
        const no = Math.floor((dist + 0.5 / k) / pitch), r = Math.round(Math.max(dist - no * pitch, 0) * k);
        return 'No.' + no + (r ? '+' + (r / k).toFixed(dg) : '');
    }
    if(!(pu > 0)) return '';
    const no = Math.floor(u / pu), r = u - no * pu;
    return 'No.' + no + (r ? '+' + (r / k).toFixed(dg) : '');
}
// 「No.3+12.345」「3+12.345」「No.3」「72.345」（追加距離）→ 追加距離。読めなければ NaN
function stationParse(text, pitch) {
    // 空白は、「No.」のあとと ＋・− のまわりだけ詰める（「No.3 12」を No.312 と読まない）
    const s = cogoHalfWidth(String(text === undefined || text === null ? '' : text)).replace(/＋/g, '+').replace(/[－ー−]/g, '-').trim()
        .replace(/\s*([+-])\s*/g, '$1').replace(/^(NO\.?|№)\s+/i, '$1');
    if(!s || /\s/.test(s)) return NaN;
    const m = /^(NO\.?|№)?(\d+)(?:([+-])(\d+\.?\d*|\.\d+))?$/i.exec(s);
    if(m && (m[1] || m[3])) {
        if(!(pitch > 0)) return NaN;
        return Number(m[2]) * pitch + (m[3] ? (m[3] === '-' ? -1 : 1) * Number(m[4]) : 0);
    }
    return cogoParseNum(s);
}
// 測点の間隔ごとの杭。opt: { f（図面の1m の長さ）, pitch, sta0（始点の追加距離）, offL, offR（幅杭。0・なしなら置かない）, ends（始点・終点も入れる）, max }
// 戻り値 { list: [{ name, dist, off, x, y }], count, over }（上限を超えるときは list を空にして over = true）
function stationPegList(P, opt) {
    const o = opt || {}, f = o.f > 0 ? o.f : 1, pitch = o.pitch, sta0 = isFinite(o.sta0) ? o.sta0 : 0;
    if(!P || P.length < 2 || !(pitch > 0)) return { list: [], count: 0, over: false };
    // 端と間隔の杭が同じかどうかは、点名の細かさ（0.001 の半分）で見る。これより細かく見ると、
    // 40.0003 で終わる線に「No.2」が2つできる（どちらも名前は No.2）
    const totalW = stationLength(P), end = sta0 + totalW / f, tol = 0.0005;
    const k0 = Math.ceil((sta0 - tol) / pitch), k1 = Math.floor((end + tol) / pitch);
    const offs = [[0, '']];
    if(o.offL > 0) offs.push([-o.offL, 'L']);
    if(o.offR > 0) offs.push([o.offR, 'R']);
    // 多すぎるときは、並べる前に数だけ返す（細かすぎる間隔で固まらないように）
    const rough = (Math.max(k1 - k0 + 1, 0) + 2) * offs.length;
    if(o.max > 0 && rough - 2 * offs.length > o.max) return { list: [], count: rough, over: true };
    const dists = [];
    if(o.ends && Math.abs(k0 * pitch - sta0) > tol) dists.push(sta0);
    for(let k = k0; k <= k1; k++) dists.push(Math.min(Math.max(k * pitch, sta0), end)); // 端から 0.5mm 以内の杭は、端そのものに置く
    if(o.ends && Math.abs(k1 * pitch - end) > tol && end - sta0 > tol) dists.push(end);
    const count = dists.length * offs.length;
    if(o.max > 0 && count > o.max) return { list: [], count, over: true };
    const list = [];
    dists.forEach((d) => {
        const s = Math.min(Math.max((d - sta0) * f, 0), totalW), name = stationFormat(d, pitch);
        offs.forEach(([off, tag]) => { const q = stationPoint(P, s, off * f); if(q) list.push({ name: name + tag, dist: d, off, x: q.x, y: q.y }); });
    });
    return { list, count: list.length, over: false };
}

// ===== パネル =====
function _staEntity() { const i = (_sta.id === null || _sta.id === undefined) ? -1 : entityIndexById(_sta.id); return i >= 0 ? entities[i] : null; }
function _staPath() { const e = _staEntity(); return (e && !e.hidden) ? stationPath(e, _sta.rev) : null; }
function _staParams() {
    const pitch = cogoParseNum(_sta.vals.pitch), sta0 = stationParse(String(_sta.vals.sta0 || '').trim() === '' ? '0' : _sta.vals.sta0, pitch);
    return { pitch, sta0, ok: pitch > 0 && isFinite(sta0) };
}
function _staPanelShown() {
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    return !!(p && p.style.display === 'flex' && t && t.textContent === STATION_TITLE);
}
function _staPicking() { return cmdState.mode === STATION_LINE_MODE || (cmdState.mode === COGO_PICK_MODE && !!_cogo.pick && _cogo.pick.owner === 'station'); }
function _staStopPick() { if(_staPicking()) { _cogo.pick = null; resetCommand(); } }
function _staInput(id, label, ph, numeric) {
    return `<div class="prop-row cogo-row"><div class="prop-label cogo-label">${label}</div>
        <input id="sta-v-${id}" class="prop-val" type="text" autocomplete="off" ${numeric ? 'inputmode="decimal"' : ''} placeholder="${escapeHtml(ph)}"
            value="${escapeHtml(_sta.vals[id] || '')}" oninput="stationValInput('${id}', this.value)" style="min-width:0;"></div>`;
}
function _staLineInfo() {
    const e = _staEntity(), P = _staPath();
    if(!P) return '<span style="color:#ffcc00;">まだ選んでいません</span>';
    return `${e.type === 'LINE' ? '線分' : 'ポリライン'}（${P.length}点・延長 ${cogoFix(stationLength(P) / surveyUnitFactor(), 3)} m${_sta.rev ? '・逆向き' : ''}）`;
}
window.showStationPanel = function() {
    // 線を選んでから開いたときは、それを中心線にする
    if(cmdState.mode === 'IDLE' && cmdState.highlightIdx >= 0) { const e = entities[cmdState.highlightIdx]; if(e && stationPath(e)) { ensureEntityIds(); if(_sta.id !== e.id) { _sta.id = e.id; _sta.rev = false; } } }
    _staRender();
    render();
};
function _staRender() {
    const P = _staPath();
    let body = `<div class="cogo-note">中心線: <b id="sta-line-info">${_staLineInfo()}</b></div>
        <div class="cogo-btns"><button class="prop-btn" onclick="stationPickLine()">👆 中心線をタップ</button>
            <button class="prop-btn btn-sub" onclick="stationReverse()" ${P ? '' : 'disabled'} title="測点の増える向きを逆にする">⇄ 向きを逆に</button></div>`
        + _staInput('sta0', '始点の測点', '0（例 No.5・100）') + _staInput('pitch', '測点の間隔(m)', '20', true)
        + _cogoSeg(_sta.tab, STATION_TABS, 'stationSetTab');
    if(_sta.tab === 'p2s') body += _cogoSlotHtml('SP', 'station');
    else if(_sta.tab === 's2p') {
        body += _staInput('sta', '測点', '例 No.3+12.345・72.345')
            + `<div class="prop-row cogo-row"><div class="prop-label cogo-label">離れの側</div>${_cogoSeg(_sta.side, [['left', '左'], ['right', '右']], 'stationSetSide')}</div>`
            + _staInput('off', '離れ(m)', '0（中心線の上）', true) + _staInput('name', '点名', '');
    } else {
        body += _staInput('offL', '幅杭 左(m)', 'なし', true) + _staInput('offR', '幅杭 右(m)', 'なし', true)
            + `<div class="prop-row cogo-row"><label for="sta-ends" class="prop-label cogo-label" style="flex:1;">始点・終点も入れる</label><input type="checkbox" class="sw" role="switch" id="sta-ends" ${_sta.ends ? 'checked' : ''} onchange="stationSetEnds(this.checked)"></div>`;
    }
    body += '<div id="sta-result" class="cogo-result"></div>';
    showPropertyPanel(STATION_TITLE, body);
    _staUpdate();
}
window.stationSetTab = function(t) { _staStopPick(); _sta.tab = t; _staRender(); render(); };
window.stationSetSide = function(s) { _sta.side = s === 'left' ? 'left' : 'right'; _staRender(); render(); };
window.stationSetEnds = function(on) { _sta.ends = !!on; _staUpdate(); renderOverlay(); };
window.stationValInput = function(id, v) { _sta.vals[id] = v; _staUpdate(); renderOverlay(); };
window.stationReverse = function() { if(!_staPath()) return; _sta.rev = !_sta.rev; _staRender(); render(); };
window.stationPickLine = function() {
    _cogo.pick = null;
    resetCommand();
    cmdState.mode = STATION_LINE_MODE;
    setPrompt('中心線（線分・ポリライン）をタップ');
    addCommandLog('-> [測点と離れ] 中心線にする線分・ポリラインをタップしてください');
    _cogoShowBar(false);
    if(!panelCoversDrawing()) _staRender(); else hidePropertyPanel();
    render();
};
function _staLineTapped() {
    const idx = hitTestEntity(mouse.screenX, mouse.screenY), e = idx >= 0 ? entities[idx] : null;
    if(!e || !stationPath(e)) { showToast('線分かポリラインをタップしてください（ばらばらの線は「⋈ 結合」で1本にしてから）', 3500); return; }
    ensureEntityIds();
    _sta.id = e.id; _sta.rev = false;
    addCommandLog(`-> 中心線: ${e.type === 'LINE' ? '線分' : 'ポリライン'}（延長 ${cogoFix(stationLength(stationPath(e)) / surveyUnitFactor(), 3)} m）`);
    if(navigator.vibrate) navigator.vibrate(20);
    resetCommand();
    _staRender();
    render();
}

// ===== 結果 =====
function _staOffText(off) {
    const t = cogoFix(Math.abs(off), 3);
    return Number(t) === 0 ? `${t} m（中心線の上）` : `${off > 0 ? '右' : '左'} ${t} m`;
}
// いまのタブの計算。{ err } か、タブごとの結果
function _staCompute() {
    const P = _staPath(), par = _staParams(), f = surveyUnitFactor();
    if(!P) return { err: '「👆 中心線をタップ」で、中心線にする線分・ポリラインを選んでください。' };
    if(!(par.pitch > 0)) return { err: '測点の間隔は、0 より大きい数で入れてください。' };
    if(!isFinite(par.sta0)) return { err: '始点の測点が読めません（例 0・100・No.5・No.5+3.2）。' };
    if(_sta.tab === 'p2s') {
        const s = _cogo.slots.SP;
        if(!s) return { hint: '点を入れると、測点と離れが出ます。' };
        const r = stationProject(P, s);
        if(!r) return { err: '中心線の長さが 0 です。' };
        return { P, par, f, r, dist: par.sta0 + r.s / f, off: r.off / f, pt: s };
    }
    if(_sta.tab === 's2p') {
        if(String(_sta.vals.sta || '').trim() === '') return { hint: '測点（例 No.3+12.345）か追加距離（例 72.345）を入れると、その点の座標が出ます。' };
        const dist = stationParse(_sta.vals.sta, par.pitch);
        if(!isFinite(dist)) return { err: '測点が読めません（例 No.3+12.345・3+12.345・72.345）。' };
        const ot = String(_sta.vals.off || '').trim(), ov = ot === '' ? 0 : cogoParseNum(ot);
        if(!isFinite(ov)) return { err: '離れは数で入れてください（例 2.5）。' };
        const off = (_sta.side === 'left' ? -1 : 1) * ov;
        const q = stationPoint(P, (dist - par.sta0) * f, off * f);
        if(!q) return { err: '中心線の長さが 0 です。' };
        return { P, par, f, q, dist, off };
    }
    const num = (key) => { const t = String(_sta.vals[key] || '').trim(); return t === '' ? 0 : cogoParseNum(t); };
    const offL = num('offL'), offR = num('offR');
    if(!(offL >= 0) || !(offR >= 0)) return { err: '幅杭の離れは、0 以上の数で入れてください（空欄なら置きません）。' };
    const pegs = stationPegList(P, { f, pitch: par.pitch, sta0: par.sta0, offL, offR, ends: _sta.ends, max: STATION_PEG_MAX });
    return { P, par, f, pegs, offL, offR };
}
function _staDefaultName(c) {
    const base = stationFormat(c.dist, c.par.pitch), o = cogoFix(Math.abs(c.off), 3);
    return Number(o) === 0 ? base : `${base}${c.off > 0 ? 'R' : 'L'}${o}`;
}
function _staExtNote(ext) {
    return ext ? `<div class="cogo-note" style="color:#ffcc00;">⚠ ${ext < 0 ? '始点より手前' : '終点より先'}です。${ext < 0 ? '初め' : '終わり'}の辺をまっすぐ延ばして測っています。</div>` : '';
}
function _staUpdate() {
    const info = document.getElementById('sta-line-info'); if(info) info.innerHTML = _staLineInfo();
    const box = document.getElementById('sta-result'); if(!box) return;
    const c = _staCompute();
    if(c.err || c.hint) { box.innerHTML = `<div class="cogo-note"${c.err ? ' style="color:#ffcc00;"' : ''}>${c.err || c.hint}</div>`; return; }
    if(_sta.tab === 'p2s') {
        const sv = wcsToSurvey(c.r.foot.x, c.r.foot.y);
        box.innerHTML = _cogoKv([['測点', stationFormat(c.dist, c.par.pitch), 'cogo-big'], ['追加距離', `${cogoFix(c.dist, 3)} m`], ['離れ', _staOffText(c.off), 'cogo-big'],
            ['垂線の足 X', cogoFix(sv.X, 3)], ['垂線の足 Y', cogoFix(sv.Y, 3)]]) + _staExtNote(c.r.ext)
            + '<div class="cogo-btns"><button class="prop-btn" onclick="stationAddFoot()">＋ 垂線の足を測点として追加</button></div>';
        return;
    }
    if(_sta.tab === 's2p') {
        const sv = wcsToSurvey(c.q.x, c.q.y), nm = document.getElementById('sta-v-name');
        if(nm) nm.placeholder = _staDefaultName(c);
        box.innerHTML = _cogoKv([['測点', stationFormat(c.dist, c.par.pitch), 'cogo-big'], ['追加距離', `${cogoFix(c.dist, 3)} m`], ['離れ', _staOffText(c.off)],
            ['X', cogoFix(sv.X, 3), 'cogo-big'], ['Y', cogoFix(sv.Y, 3), 'cogo-big']]) + _staExtNote(c.q.ext)
            + '<div class="cogo-btns"><button class="prop-btn" onclick="stationAddPoint()">＋ 測点として追加</button></div>';
        return;
    }
    const g = c.pegs;
    if(g.over) { box.innerHTML = `<div class="cogo-note" style="color:#ffcc00;">杭が ${g.count} 点になります。一度に追加できるのは ${STATION_PEG_MAX} 点までです。測点の間隔を広げてください。</div>`; return; }
    if(!g.count) { box.innerHTML = '<div class="cogo-note">この間隔では、置く杭がありません。</div>'; return; }
    const side = (c.offL > 0 ? 1 : 0) + (c.offR > 0 ? 1 : 0), center = g.count / (1 + side);
    const rows = [['中心の杭', `${center} 点`]];
    if(side) rows.push(['幅杭', `${center * side} 点（${c.offL > 0 ? '左 ' + cogoFix(c.offL, 3) + ' m' : ''}${c.offL > 0 && c.offR > 0 ? '・' : ''}${c.offR > 0 ? '右 ' + cogoFix(c.offR, 3) + ' m' : ''}）`]);
    rows.push(['範囲', `${g.list[0].name.replace(/[LR]$/, '')} 〜 ${stationFormat(g.list[g.list.length - 1].dist, c.par.pitch)}`]);
    box.innerHTML = _cogoKv(rows) + `<div class="cogo-btns"><button class="prop-btn" onclick="stationAddPegs()">＋ ${g.count} 点を測点として追加</button></div>`
        + '<div class="cogo-note">幅杭の点名は、左が「No.3L」・右が「No.3R」です。</div>';
}

// ===== 測点として追加 =====
// まとめて追加（↩ 1回で戻せる）。list: [{ x, y, name }]（図面の座標）
function _staAddPoints(list) {
    saveUndo();
    let h = ptLabelFixedHeight();
    if(!h) for(let i = entities.length - 1; i >= 0; i--) { const e = entities[i]; if(e && e.type === 'TEXT' && e.ptLabel && e.height > 0) { h = e.height; break; } }
    if(!h) h = _autoLabelHeight(entities.filter((e) => e && e.type === 'POINT').map((e) => ({ x: e.x, y: e.y })).concat(list.map((p) => ({ x: p.x, y: p.y }))));
    const lp = _ensureSurveyLayer(SURVEY_LAYER_POINT, '#ffff00'), ll = _ensureSurveyLayer(SURVEY_LAYER_LABEL, '#ffffff');
    list.forEach((p) => makeSurveyPointEntities({ x: p.x, y: p.y, name: String(p.name || ''), num: '', z: null }, h, lp, ll).forEach((e) => entities.push(e)));
    ensureEntityIds(); _bumpGeomEpoch(); initLayers();
    if(typeof updateLayerPanel === 'function') updateLayerPanel();
}
function _staAddConfirmed(list, msg) {
    const used = new Set(collectSurveyPoints().map((p) => p.name)), dup = list.filter((p) => used.has(p.name));
    const go = () => {
        _staAddPoints(list);
        addCommandLog(`-> [測点と離れ] ${msg}`);
        if(typeof showUndoSnack === 'function') showUndoSnack(`📍 ${msg}`);
        if(_staPanelShown()) _staRender();
        render();
    };
    if(!dup.length) { go(); return; }
    cadConfirm({ title: '測点を追加', message: list.length === 1 ? `点名「${dup[0].name}」はすでにあります。同じ名前で追加しますか？` : `同じ名前の点が ${dup.length} 点あります（${dup[0].name} など）。同じ名前で追加しますか？`, ok: '同じ名前で追加' }, (ok) => { if(ok) go(); });
}
window.stationAddFoot = function() {
    const c = _staCompute();
    if(!c.r) { showToast('点と中心線を入れてください', 2500); return; }
    const name = stationFormat(c.dist, c.par.pitch);
    _staAddConfirmed([{ x: c.r.foot.x, y: c.r.foot.y, name }], `点「${name}」を追加しました`);
};
window.stationAddPoint = function() {
    const c = _staCompute();
    if(!c.q) { showToast('測点を入れてください', 2500); return; }
    const name = String(_sta.vals.name || '').trim() || _staDefaultName(c);
    _sta.vals.name = '';
    _staAddConfirmed([{ x: c.q.x, y: c.q.y, name }], `点「${name}」を追加しました`);
};
window.stationAddPegs = function() {
    const c = _staCompute();
    if(!c.pegs || c.pegs.over || !c.pegs.count) return;
    _staAddConfirmed(c.pegs.list.map((p) => ({ x: p.x, y: p.y, name: p.name })), `No.杭を ${c.pegs.count} 点追加しました`);
};

// ===== 重ね表示（中心線の向き・測点の目盛り・点と垂線の足） =====
function drawStationOverlay() {
    if(!_staPicking() && !_staPanelShown()) return;
    const P = _staPath();
    if(!P) return;
    const amber = '#ffb020', green = '#00ff88', cyan = '#00ffff', f = surveyUnitFactor(), par = _staParams();
    const S = P.map((p) => wcsToScreen(p.x, p.y));
    ctx.save();
    ctx.setLineDash([]); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.strokeStyle = amber; ctx.fillStyle = amber; ctx.globalAlpha = 0.55; ctx.lineWidth = 4;
    ctx.beginPath(); S.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.stroke();
    ctx.globalAlpha = 1; ctx.lineWidth = 2;
    // 向きの矢印（辺のまん中。画面で短い辺には出さない）
    for(let i = 0; i < S.length - 1; i++) {
        const a = S[i], b = S[i + 1], L = Math.hypot(b.x - a.x, b.y - a.y);
        if(L < 46) continue;
        const ux = (b.x - a.x) / L, uy = (b.y - a.y) / L, mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
        ctx.beginPath(); ctx.moveTo(mx + ux * 7, my + uy * 7); ctx.lineTo(mx - ux * 6 - uy * 6, my - uy * 6 + ux * 6); ctx.lineTo(mx - ux * 6 + uy * 6, my - uy * 6 - ux * 6); ctx.closePath(); ctx.fill();
    }
    ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    ctx.beginPath(); ctx.arc(S[0].x, S[0].y, 7, 0, Math.PI * 2); ctx.stroke();
    ctx.fillText(par.ok ? `始点 ${stationFormat(par.sta0, par.pitch)}` : '始点', S[0].x + 10, S[0].y - 6);
    // 測点の目盛り（画面で詰まりすぎないときだけ）
    if(par.ok) {
        const stepPx = par.pitch * f * view.scale, total = stationLength(P), end = par.sta0 + total / f;
        const k0 = Math.ceil(par.sta0 / par.pitch - 1e-9), k1 = Math.floor(end / par.pitch + 1e-9);
        if(stepPx >= 26 && k1 - k0 <= 4000) {
            ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = '11px sans-serif'; ctx.lineWidth = 1.5;
            for(let k = k0; k <= k1; k++) {
                const s = Math.min(Math.max((k * par.pitch - par.sta0) * f, 0), total);
                const q = stationPoint(P, s, 0), l = stationPoint(P, s, -1), c = wcsToScreen(q.x, q.y);
                if(c.x < -40 || c.y < -40 || c.x > canvas.width + 40 || c.y > canvas.height + 40) continue;
                const ls = wcsToScreen(l.x, l.y), nL = Math.hypot(ls.x - c.x, ls.y - c.y) || 1, nx = (ls.x - c.x) / nL, ny = (ls.y - c.y) / nL; // 画面での左向き
                ctx.beginPath(); ctx.moveTo(c.x - nx * 6, c.y - ny * 6); ctx.lineTo(c.x + nx * 6, c.y + ny * 6); ctx.stroke();
                if(stepPx >= 64 && Math.hypot(c.x - S[0].x, c.y - S[0].y) > 40) ctx.fillText('No.' + k, c.x + nx * 18, c.y + ny * 18); // 始点の所は「始点 No.0」と重なるので出さない
            }
        }
    }
    const c = _staCompute();
    ctx.font = 'bold 13px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom'; ctx.lineWidth = 2;
    if(c.r) { // 点 → 測点: 点・垂線・垂線の足
        const p = wcsToScreen(c.pt.x, c.pt.y), q = wcsToScreen(c.r.foot.x, c.r.foot.y);
        ctx.strokeStyle = cyan; ctx.fillStyle = cyan;
        ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(p.x, p.y, 6, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = green; ctx.fillStyle = green;
        ctx.beginPath(); ctx.moveTo(q.x - 6, q.y - 6); ctx.lineTo(q.x + 6, q.y + 6); ctx.moveTo(q.x - 6, q.y + 6); ctx.lineTo(q.x + 6, q.y - 6); ctx.stroke();
        ctx.fillText(stationFormat(c.dist, c.par.pitch), q.x + 9, q.y - 6);
    } else if(c.q) { // 測点 → 点: 中心線の上の点と、離した点
        const o = stationPoint(c.P, (c.dist - c.par.sta0) * c.f, 0), a = wcsToScreen(o.x, o.y), q = wcsToScreen(c.q.x, c.q.y);
        ctx.strokeStyle = green; ctx.fillStyle = green;
        ctx.setLineDash([6, 4]); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(q.x, q.y); ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.moveTo(q.x - 7, q.y); ctx.lineTo(q.x + 7, q.y); ctx.moveTo(q.x, q.y - 7); ctx.lineTo(q.x, q.y + 7); ctx.stroke();
        ctx.beginPath(); ctx.arc(q.x, q.y, 4, 0, Math.PI * 2); ctx.stroke();
        ctx.fillText(_staDefaultName(c), q.x + 9, q.y - 6);
    } else if(c.pegs && !c.pegs.over) { // No.杭: 置く所
        ctx.fillStyle = green;
        c.pegs.list.slice(0, 800).forEach((p) => { const q = wcsToScreen(p.x, p.y); ctx.beginPath(); ctx.arc(q.x, q.y, 3, 0, Math.PI * 2); ctx.fill(); });
    }
    ctx.restore();
}

// ===== コマンド・受け口 =====
cmdExtRegister({
    point(mode) { if(mode !== STATION_LINE_MODE) return false; _staLineTapped(); return true; },
    command(cmd) { if(cmd === 'STATION' || cmd === 'STA' || cmd === 'SOKUTEN') { window.showStationPanel(); return true; } return false; },
    overlay() { drawStationOverlay(); },
    cancelled(prev) { if(prev === STATION_LINE_MODE) { _staRender(); render(); } },
    drawingReset() { _sta.id = null; _sta.rev = false; _sta.vals.sta = ''; _sta.vals.name = ''; },
});
