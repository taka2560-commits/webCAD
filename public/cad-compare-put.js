// ===== Web CAD 実測の差を図面に書く =====
// cad-compare-put.js - 「⚖ 設計と実測」（cad-compare.js）で比べた差を、図面の図形として書く（v5.74）
//   点ごとに、設計 → 実測の向きの矢印（倍率つき）と、ΔX・ΔY・距離・ΔH の文字（mm）を、1つのまとまり（グループ「実測の差」）にする。
//   画層は「実測の差」。許容差を超えた点は「実測の差_超過」（赤）に分け、白黒の印刷でも分かるように × を付ける。
//   もう一度書くと、前に書いた分と入れ替わる。文字は図面の値から自動では変わらない（書いた時の値）。
// 値は compareMatch の結果をそのまま使う（表と同じ丸め）。測点は増やさない（増やすと、次に比べるときの「図面の測点」が変わるため）

const CMP_PUT_BLOCK = '実測の差', CMP_PUT_LAYER = '実測の差', CMP_PUT_LAYER_OVER = '実測の差_超過';
const CMP_PUT_MAX = 5000;      // 一度に書ける点の数
const CMP_PUT_LONG = 12;       // 矢印は、文字の高さのこの倍までの長さ（これより長いものは、途中を切って縮める）
const _cmpPut = { open: false, only: 'all', name: null, xy: true, s: true, dh: true, h: '', mag: '', ents: null };

// ===== 計算 =====
// 矢印の倍率（自動）。list: 点ごとのずれ（図面の単位）、h: 文字の高さ。小さい方から9割の所のずれが、文字の高さの5倍以内になる 1・2・5×10^k 倍
// （一番大きいずれで決めると、1点だけの大きなまちがいで、ほかの矢印が見えなくなる）
function comparePutMag(list, h) {
    const v = list.filter((d) => d > 0).sort((a, b) => a - b);
    if(!v.length || !(h > 0)) return 1;
    const raw = h * 5 / v[Math.ceil(v.length * 0.9) - 1];
    if(!(raw > 1)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(raw) + 1e-9)), m = raw / p + 1e-9;
    return Math.round((m >= 5 ? 5 : m >= 2 ? 2 : 1) * p);
}
// 1点分の文字の行。w: { name, xy, s, dh }（書くもの）
function comparePutLines(r, w) {
    const L = [], sg = (v) => _cmpSigned(compareMm(v));
    if(w.name) L.push(r.name);
    if(w.xy) L.push('ΔX ' + sg(r.dX), 'ΔY ' + sg(r.dY));
    if(w.s) L.push('距離 ' + cogoFix(compareMm(r.dS), 1) + (r.over ? ' ×' : ''));
    if(w.dh && r.dH !== null) L.push('ΔH ' + sg(r.dH));
    if(r.over && !w.s) L[0] = L.length ? L[0] + ' ×' : '×';
    return L;
}
// 図面に書く図形。rows: compareMatch の rows。
// o: { h, mag（矢印の倍率。0 なら矢印なし）, w（書くもの）, layer, layerOver, ux（横の向き）, notes（凡例の行） }
function comparePutEntities(rows, o) {
    const f = surveyUnitFactor(), h = o.h, ux = o.ux || { x: 1, y: 0 }, uy = { x: -ux.y, y: ux.x }, ang = Math.atan2(ux.y, ux.x), out = [];
    let cut = 0, u0 = Infinity, v0 = Infinity;
    const seen = (x, y) => { u0 = Math.min(u0, x * ux.x + y * ux.y); v0 = Math.min(v0, x * uy.x + y * uy.y); };
    const lines = (list, x, y, side, layer, gid) => list.forEach((t, i) => { // (x, y): 1行目の、点の側の端の中央
        const d = i * h * 1.4;
        out.push({ type: 'TEXT', layer, color: null, x: x - uy.x * d, y: y - uy.y * d, text: t, height: h, rotation: ang, halign: side > 0 ? 'left' : 'right', valign: 'middle', gid, blockName: CMP_PUT_BLOCK });
        seen(x - uy.x * d - uy.x * h + (side > 0 ? 0 : -ux.x * _cogoTextW(t, h)), y - uy.y * d - uy.y * h + (side > 0 ? 0 : -ux.y * _cogoTextW(t, h)));
    });
    rows.forEach((r) => {
        const p = surveyToWcs(r.d.X, r.d.Y), layer = r.over ? o.layerOver : o.layer, gid = newGroupId('c'), base = { layer, color: null, gid, blockName: CMP_PUT_BLOCK };
        let len = 0, dx = 0, dy = 0;
        if(o.mag > 0 && compareMm(r.dS) > 0) { // 0.0 と書く点に、矢印は付けない
            len = r.dS * f * o.mag; dx = r.dY / r.dS; dy = r.dX / r.dS; // 測量の X は北（図面の y）、Y は東（図面の x）
            const long = len > h * CMP_PUT_LONG;
            if(long) { len = h * CMP_PUT_LONG; cut++; }
            const at = (t) => ({ x: p.x + dx * len * t, y: p.y + dy * len * t }), tip = at(1);
            (long ? [[0, 0.46], [0.54, 1]] : [[0, 1]]).forEach(([a, b]) => { const s = at(a), e = at(b); out.push(Object.assign({}, base, { type: 'LINE', x1: s.x, y1: s.y, x2: e.x, y2: e.y })); });
            const head = importArrowHead(tip, p, h * 0.9, base);
            if(head) { delete head.imp; out.push(head); }
            seen(tip.x, tip.y);
        }
        seen(p.x, p.y);
        // 文字は点の右下（右上は点名の場所）。矢印が右下へ向くときは、重ならないように左下
        const side = len > 0 && dx * ux.x + dy * ux.y > 0 && dx * uy.x + dy * uy.y < 0.2 ? -1 : 1;
        lines(comparePutLines(r, o.w), p.x + ux.x * h * 0.6 * side - uy.x * h * 0.9, p.y + ux.y * h * 0.6 * side - uy.y * h * 0.9, side, layer, gid);
    });
    if(!rows.length) return out;
    const notes = (o.notes || []).slice();
    if(o.mag > 0) notes.push(`矢印は、ずれを ${o.mag} 倍にして描いています`);
    if(cut) notes.push('途中が切れた矢印は、長いので縮めています');
    v0 -= h * 2;
    lines(notes, ux.x * u0 + uy.x * v0, ux.y * u0 + uy.y * v0, 1, o.layer, newGroupId('c'));
    return out;
}

// ===== パネル（⚖ 設計と実測 の下） =====
// 文字の高さの初めの値: 図面にある点名の 0.8 倍（無ければ、点の広がりから）
function _cmpPutAutoH(rows) {
    let h = ptLabelFixedHeight();
    if(!h) for(let i = entities.length - 1; i >= 0; i--) { const e = entities[i]; if(e && e.type === 'TEXT' && e.ptLabel && e.height > 0) { h = e.height; break; } }
    if(!h) h = _autoLabelHeight(rows.map((r) => surveyToWcs(r.d.X, r.d.Y)));
    return Number((h * 0.8).toPrecision(2));
}
function _cmpPutNum(text, min) { const r = parseNumInput(text, { allowEmpty: true, gt: min > 0 ? 0 : undefined, min: min > 0 ? undefined : 0 }); return r.ok && r.value !== null && String(text).trim() !== '' ? r.value : null; }
// いまの設定。{ rows, h, mag, w, over }
function _cmpPutPlan() {
    const res = _cmp.res;
    if(!res || !res.rows.length) return null;
    const rows = _cmpPut.only === 'over' ? res.rows.filter((r) => r.over) : res.rows;
    const hv = _cmpPutNum(_cmpPut.h, 1), h = hv !== null ? fromDisplayUnit(hv, 'len') : _cmpPutAutoH(res.rows), mv = _cmpPutNum(_cmpPut.mag, 0);
    // 点名は、設計が図面の測点なら、もう書いてあるので初めは付けない
    const w = { name: _cmpPut.name === null ? _cmp.src.d === 'file' : _cmpPut.name, xy: _cmpPut.xy, s: _cmpPut.s, dh: _cmpPut.dh && res.stats.maxH !== null };
    return { rows, h, mag: mv !== null ? mv : comparePutMag(rows.map((r) => r.dS * surveyUnitFactor()), h), w };
}
function _cmpPutCount() { const g = new Set(); entities.forEach((e) => { if(e && e.blockName === CMP_PUT_BLOCK && e.gid) g.add(e.gid); }); return g.size; }
// 差の画層に、まとまりの印が無い図形があるか（DXF に出して読み直すと、印が消える）。自分で描いた図形かもしれないので、消さずに知らせる
function _cmpPutLoose() {
    const L = new Set(); layers.forEach((l, i) => { if(l.name === CMP_PUT_LAYER || l.name === CMP_PUT_LAYER_OVER) L.add(i); });
    return L.size > 0 && entities.some((e) => e && L.has(e.layer) && e.blockName !== CMP_PUT_BLOCK);
}
function comparePutHtml(tol) {
    const old = _cmpPutCount(), del = old ? '<button class="prop-btn btn-sub" onclick="comparePutErase()">🗑 書いた差を消す</button>' : '';
    if(!_cmpPut.open) return `<div class="cogo-btns"><button class="prop-btn" onclick="comparePutToggle()">✏ 図面に差を書く…</button>${del}</div>`;
    const sw = (k, label, on) => `<label class="edit-chk"><input type="checkbox" class="sw" role="switch" id="cmp-put-${k}" ${on ? 'checked' : ''} onchange="comparePutSet('${k}', this.checked)"> ${label}</label>`;
    const P = _cmpPutPlan(), hasH = _cmp.res.stats.maxH !== null;
    return `<div class="cmp-put" id="cmp-put"><div class="cmp-put-head">✏ 図面に差を書く</div>
        ${tol > 0 ? _cogoSeg(_cmpPut.only, [['all', '全部の点'], ['over', '超えた点だけ']], 'comparePutOnly') : ''}
        <div class="cmp-put-sw">${sw('name', '点名', P.w.name)}${sw('xy', 'ΔX・ΔY', _cmpPut.xy)}${sw('s', '距離', _cmpPut.s)}${hasH ? sw('dh', 'ΔH', _cmpPut.dh) : ''}</div>
        <div class="prop-row cogo-row"><label for="cmp-put-h" class="prop-label cogo-label">文字の高さ${displayUnitTag('len')}</label><input id="cmp-put-h" class="prop-val" type="text" inputmode="decimal" data-num="positive" autocomplete="off" value="${escapeHtml(_cmpPut.h)}" oninput="comparePutSet('h', this.value)" style="min-width:0;"></div>
        <div class="prop-row cogo-row"><label for="cmp-put-mag" class="prop-label cogo-label">矢印の倍率</label><input id="cmp-put-mag" class="prop-val" type="text" inputmode="decimal" data-num="positive" autocomplete="off" value="${escapeHtml(_cmpPut.mag)}" oninput="comparePutSet('mag', this.value)" style="min-width:0;"></div>
        <div class="cogo-note" id="cmp-put-note"></div>
        <div class="cogo-btns"><button class="prop-btn" onclick="comparePutWrite()">✏ 図面に書く</button><button class="prop-btn btn-sub" onclick="comparePutToggle()">やめる</button>${del}</div></div>`;
}
// 欄の薄い字（自動の値）・説明・下書きを、いまの設定に合わせる
function comparePutRefresh() {
    _cmpPut.ents = null;
    const P = _cmpPut.open ? _cmpPutPlan() : null, box = document.getElementById('cmp-put-note');
    if(!P || !box) return;
    const hEl = document.getElementById('cmp-put-h'), mEl = document.getElementById('cmp-put-mag');
    if(hEl) hEl.placeholder = `自動（${displayUnitNum(_cmpPutAutoH(_cmp.res.rows), 'len')}）`;
    if(mEl) mEl.placeholder = `自動（${comparePutMag(P.rows.map((r) => r.dS * surveyUnitFactor()), P.h)} 倍）`;
    box.textContent = `${P.rows.length} 点に書きます。${P.mag > 0 ? `矢印は設計 → 実測の向きで、ずれを ${P.mag} 倍にして描きます（0 なら矢印なし）。` : '矢印は描きません。'}黄色は下書きです。${_cmpPutCount() ? '前に書いた差とは入れ替わります。' : ''}${_cmpPutLoose() ? `⚠ 画層「${CMP_PUT_LAYER}」に、DXF などから読んだ図形があります。前に書いた差なら、重なるので先に消してください。` : ''}`;
    if(P.rows.length <= 500) _cmpPut.ents = comparePutEntities(P.rows, { h: P.h, mag: P.mag, w: P.w, layer: 0, layerOver: 0, ux: _leaderUx(), notes: _cmpPutNotes() });
}
function _cmpPutNotes() {
    const tol = _cmpTol();
    return [`設計と実測の差（mm。実測から設計を引いた値）`, `ΔX は北へ +、ΔY は東へ +${tol > 0 ? `\u3000許容差 ${tol} mm（超えた点は ×）` : ''}`];
}
window.comparePutToggle = function() { _cmpPut.open = !_cmpPut.open; _cmpUpdate(); renderOverlay(); };
window.comparePutOnly = function(v) { _cmpPut.only = v === 'over' ? 'over' : 'all'; _cmpUpdate(); renderOverlay(); };
window.comparePutSet = function(k, v) { _cmpPut[k] = v; comparePutRefresh(); renderOverlay(); };
// 前に書いた差を図面から外す。外したまとまりの数を返す
function _cmpPutRemove() {
    const n = _cmpPutCount();
    if(!n) return 0;
    let k = 0;
    for(let i = 0; i < entities.length; i++) { const e = entities[i]; if(!(e && e.blockName === CMP_PUT_BLOCK)) entities[k++] = e; }
    entities.length = k;
    return n;
}
function _cmpPutDone(msg) {
    ensureEntityIds(); _bumpGeomEpoch(); initLayers();
    if(typeof updateLayerPanel === 'function') updateLayerPanel();
    addCommandLog('-> [設計と実測] ' + msg);
    showUndoSnack(msg);
    _cmpUpdate(); render();
}
window.comparePutErase = function() {
    if(!_cmpPutCount()) return;
    saveUndo(); _cmpPutRemove();
    _cmpPutDone('図面に書いた差を消しました');
};
window.comparePutWrite = function() {
    if(fieldNum(document.getElementById('cmp-put-h'), { gt: 0, allowEmpty: true, what: '文字の高さ' }) === undefined) return;
    if(fieldNum(document.getElementById('cmp-put-mag'), { min: 0, allowEmpty: true, what: '矢印の倍率' }) === undefined) return;
    const P = _cmpPutPlan();
    if(!P) return;
    if(!P.rows.length) { showToast('許容差を超えた点がありません', 2500); return; }
    if(P.rows.length > CMP_PUT_MAX) { showToast(`点が多すぎます（${P.rows.length}点。${CMP_PUT_MAX}点まで）。「超えた点だけ」にしてください`, 4500); return; }
    if(!(P.mag > 0) && !P.w.name && !P.w.xy && !P.w.s && !P.w.dh) { showToast('書くもの（ΔX・ΔY・距離など）を選んでください', 3000); return; }
    saveUndo();
    const old = _cmpPutRemove();
    const layer = _ensureSurveyLayer(CMP_PUT_LAYER, '#00ff88'), over = P.rows.some((r) => r.over), layerOver = over ? _ensureSurveyLayer(CMP_PUT_LAYER_OVER, '#ff5a5a') : layer;
    layers[layer].visible = true; layers[layerOver].visible = true; // 隠したままだと、書いても見えない
    comparePutEntities(P.rows, { h: P.h, mag: P.mag, w: P.w, layer, layerOver, ux: _leaderUx(), notes: _cmpPutNotes() }).forEach((e) => entities.push(e));
    _cmpPut.open = false;
    _cmpPutDone(`差を ${P.rows.length}点、図面に書きました${old ? '（前に書いた分と入れ替え）' : ''}`);
};
// 下書き（黄色）
function drawComparePutPreview() {
    if(!_cmpPut.open || !_cmpPut.ents) return false;
    ctx.save(); ctx.setLineDash([]);
    _cmpPut.ents.forEach((e) => drawOneEntity(e, '#ffff00'));
    ctx.restore();
    return true;
}
