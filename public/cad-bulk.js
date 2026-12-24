// ===== Web CAD 一括変更（選んだ図形・似た図形の性質をまとめて変える） =====
// cad-bulk.js - 選んだときのバーの「🎛 一括変更」・右クリック・コマンド CHPROP（CH・PR）。v5.65
//   対象: 「選んだ図形」か「似た図形ぜんぶ」（種類・画層・色・線種・文字の高さ・円の半径・ブロック名のうち、選んだ条件がもとの図形と同じもの）。
//         対象は、そのまま図面の選択になる（光る）ので、変わる図形が図面で分かる。図面で選び直すと、窓の対象も変わる
//   変えられるもの: 画層・色・線種・線の太さ・線種の尺度・文字の高さ・円の半径・表示（隠す／これだけ表示）。
//         値がそろっていないものは「いろいろ」。変えたものだけが変わり、1回の変更が ↩ 1回分
//   これだけ表示: ほかの図形を隠す（e.hidden ＋ hiddenBy 'iso'）。「戻す」で、これで隠した分だけを出す（取り込みで隠した円弧や、🚫 隠す の分は出さない）
// どれも、見えている図形だけが相手（非表示の画層・隠した図形・写真のピンは変えない）。

const BULK_TITLE = '🎛 一括変更';
const BULK_ISO_BY = 'iso';
const BULK_LINE_TYPES = ['LINE', 'PLINE', 'RECTANG', 'CIRCLE', 'ARC', 'ELLIPSE'];
// 似た図形を集める条件（並び順）
const BULK_CRITERIA = [['type', '種類'], ['layer', '画層'], ['block', 'ブロック'], ['color', '色'], ['lt', '線種'], ['height', '文字の高さ'], ['radius', '円の半径']];
// すぐ押せる色（AutoCAD の 1〜7 番と灰色）
const BULK_COLORS = [['#ff0000', '赤'], ['#ffff00', '黄'], ['#00ff00', '緑'], ['#00ffff', '水色'], ['#0000ff', '青'], ['#ff00ff', '紫'], ['#ffffff', '白'], ['#808080', '灰色']];
// seeds: もとの図形の id。crit: 条件。ids: この窓が決めた対象の id（図面の選択がこれと違えば、選び直されたと分かる）。epoch: 中身を作ったときの図面の世代
// drawn: 窓に出ている欄の対象の id と単位（数を打ったまま別の図形を押しても、打ったときの対象に入れるため）。press: 窓の中のボタンを押している途中
// show: 変えたあと、選んだ図形を本当の色で見せているか
const _bulk = { mode: 'sel', seeds: [], crit: Object.assign({}, SIMILAR_DEFAULT), ids: [], epoch: -1, show: false, drawn: { ids: [], unit: '', k: 1 }, press: false, soon: false, pend: false };

// いま選んでいる、変えられる図形の番号
function _bulkSelection() {
    const sel = cmdState.selectedIndices || [];
    const list = sel.length ? sel : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : []);
    return list.filter((i) => entities[i] && entities[i].type !== 'PIN' && _selVisible(entities[i]));
}
function _bulkPanelShown() {
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    return !!(p && p.style.display === 'flex' && t && t.textContent === BULK_TITLE);
}
// 選んだ図形を、選択の色（オレンジ・赤）でなく本当の色で描くか。変えたあと、選び直す・対象を変える・窓を閉じるまで
// （選択の色のままだと、色を変えても変わったように見えない）
function bulkTrueColor() { return _bulk.show && cmdState.mode === 'IDLE' && _bulkPanelShown(); }
function _bulkSeedIdx() { return _bulk.seeds.map((id) => entityIndexById(id)).filter((i) => i >= 0); }
// 図面の選択を、この窓の対象として覚える
function _bulkRemember(idx) { _bulk.show = false; _bulk.ids = idx.map((i) => _idOf(entities[i])); _bulk.epoch = _geomEpoch; }
// 図面の選択をもとの図形にして、始めの様子（選んだ図形だけ）にする
function _bulkAdopt() {
    const idx = _bulkSelection();
    _bulk.mode = 'sel';
    _bulk.crit = Object.assign({}, SIMILAR_DEFAULT); // 前の図形で変えた条件（いまは出ていないもの）が効き続けないように
    _bulk.seeds = idx.map((i) => _idOf(entities[i]));
    _bulkRemember(idx);
}
// 条件に合う図形（写真のピンは除く）
//   出ていない条件は効かせない。もとがブロックでないとき: 種類を見るあいだはブロックの部品を除き、種類を外したら「その画層の図形ぜんぶ」（ブロックも）にする
function _bulkCritNow() {
    const c = {};
    _bulkCritShown().forEach(([k]) => { c[k] = !!_bulk.crit[k]; });
    if(c.block === undefined) c.block = !!c.type;
    return c;
}
function _bulkSimilar() { return selectSimilarIndexes(_bulkSeedIdx(), _bulkCritNow()).filter((i) => entities[i].type !== 'PIN'); }

// 値をそろえて見る。全部同じならその値、ちがえば undefined（mixed: true）
function bulkCommon(idx, get) {
    let v, first = true;
    for(const i of idx) {
        const w = get(entities[i]);
        if(first) { v = w; first = false; } else if(w !== v) return { mixed: true, value: undefined };
    }
    return { mixed: false, value: v };
}
const _bulkGet = {
    layer: (e) => e.layer,
    color: (e) => (e.color ? String(e.color).toLowerCase() : ''),
    lt: (e) => { const k = _ltKey(e.lt); return k === 'BYLAYER' ? '' : (k || ''); },
    lw: (e) => (typeof e.lw === 'number' && e.lw >= 0 ? e.lw : ''),
    ltScale: (e) => (e.ltScale > 0 ? e.ltScale : 1),
    height: (e) => +(+e.height || 0).toPrecision(9),
    radius: (e) => +(+e.radius || 0).toPrecision(12),
    size: pointSizeOf, transp: hatchTransp, // cad-ltype.js
};
// その項目を持つ図形だけ
const _bulkHas = {
    layer: () => true, color: () => true,
    lt: (e) => BULK_LINE_TYPES.includes(e.type), lw: (e) => BULK_LINE_TYPES.includes(e.type), ltScale: (e) => BULK_LINE_TYPES.includes(e.type),
    height: (e) => e.type === 'TEXT', radius: (e) => e.type === 'CIRCLE',
    size: (e) => e.type === 'POINT', transp: (e) => e.type === 'HATCH' && !e.arrow, // 引出線の矢印は塗りつぶしに数えない
};
const BULK_LABELS = { layer: '画層', color: '色', lt: '線種', lw: '線の太さ', ltScale: '線種の尺度', height: '文字の高さ', radius: '円の半径', size: '点のサイズ', transp: '塗りの透過度' };
// 数の範囲（書いていないものは、0 より大きい数）
const BULK_RANGE = { size: { min: POINT_SIZE_MIN, max: POINT_SIZE_MAX }, transp: { min: 0, max: HATCH_TRANSP_MAX } };

/**
 * idx の図形の性質 prop を v にする（↩ 1回分）。変えた数を返す（もう同じ・その項目を持たない図形は数えない。0 なら ↩ も積まない）
 *   v: layer は画層の番号、color は '#rrggbb' か ''（画層の色）、lt は線種の名前か ''、lw は 1/100mm か ''、ltScale は倍率、height・radius は図面の単位の長さ、size は 1〜100（10 が標準）、transp は %（0 = べた塗り）
 */
function bulkApply(idx, prop, v) {
    const has = _bulkHas[prop], get = _bulkGet[prop];
    if(!has) return 0;
    if(prop === 'layer' && !(Number.isInteger(v) && layers[v])) return 0;
    if(['ltScale', 'height', 'radius'].includes(prop) && !(v > 0 && isFinite(v))) return 0;
    const R = BULK_RANGE[prop];
    if(R && !(v >= R.min && v <= R.max)) return 0;
    if(prop === 'transp') v = Math.round(v); // 1% きざみ（端数があると、同じ値でも「変わった」になる）
    const want = prop === 'transp' ? v : get({ [prop]: v });
    const list = idx.filter((i) => { const e = entities[i]; return e && has(e) && get(e) !== want; });
    if(!list.length) return 0;
    if(prop === 'height') return textSizeSetHeights(list, () => v); // 点名の位置も合わせる・↩ も積む（cad-textsize.js）
    saveUndo();
    list.forEach((i) => {
        const e = entities[i];
        if(prop === 'layer') e.layer = v;
        else if(prop === 'color') e.color = v ? String(v) : null;
        else if(prop === 'radius') e.radius = v;
        else if(prop === 'size') setPointSize(e, v);
        else if(prop === 'transp') setHatchTransp(e, v);
        else if(v === '' || (prop === 'ltScale' && v === 1)) delete e[prop]; // 画層に従う・尺度 1（書かないのと同じ）
        else e[prop] = v;
        delete e.bbox; delete e._hits;
    });
    _bumpGeomEpoch();
    return list.length;
}

// ===== 窓 =====
window.showBulkPanel = function(similar) {
    if(cmdState.mode !== 'IDLE') { const keep = _bulkSelection(); resetCommand(); if(keep.length) selectSetIndexes(keep); }
    ensureEntityIds();
    if(!_bulkSelection().length && panelCoversDrawing()) { showToast('先に、変えたい図形を選んでください', 2500); return; }
    _bulkAdopt();
    if(similar && _bulk.seeds.length) { window.bulkMode('sim'); return; }
    _bulkRender();
};
// 対象を切り替える: 'sel' もとの図形だけ / 'sim' 似た図形ぜんぶ
window.bulkMode = function(m) {
    if(!_bulkReady()) return;
    if(!_bulkSeedIdx().length) { showToast('先に、もとにする図形を選んでください', 2500); return; }
    _bulk.mode = m === 'sim' ? 'sim' : 'sel';
    _bulkRetarget();
};
window.bulkCrit = function(k) {
    if(!(k in _bulk.crit) || !_bulkReady()) return;
    const next = Object.assign({}, _bulk.crit, { [k]: !_bulk.crit[k] });
    const shown = _bulkCritShown().map(([key]) => key);
    if(!shown.some((key) => next[key])) { showToast('条件を 1 つは残してください', 2500); return; }
    _bulk.crit = next; _bulk.mode = 'sim';
    _bulkRetarget();
};
function _bulkRetarget() {
    const idx = _bulk.mode === 'sim' ? _bulkSimilar() : _bulkSeedIdx().filter((i) => _selVisible(entities[i]));
    selectSetIndexes(idx);
    _bulkRemember(idx);
    _bulkRender();
}
// コマンドの途中（移動で行き先を待っているなど）に変えない
function _bulkReady() {
    if(cmdState.mode === 'IDLE') return true;
    showToast('コマンドの途中です。終えてから変えてください', 2500);
    return false;
}
// いまのもとの図形で意味のある条件だけを出す
function _bulkCritShown() {
    const seeds = _bulkSeedIdx().map((i) => entities[i]);
    return BULK_CRITERIA.filter(([k]) => (k === 'block' ? seeds.some((e) => similarBlockName(e)) : k === 'height' ? seeds.some((e) => e.type === 'TEXT')
        : k === 'radius' ? seeds.some((e) => e.type === 'CIRCLE') : k === 'lt' ? seeds.some((e) => BULK_LINE_TYPES.includes(e.type)) : true));
}
function _bulkKinds(idx) {
    const m = new Map();
    idx.forEach((i) => { const t = SELECT_TYPE_LABELS[entities[i].type] || entities[i].type; m.set(t, (m.get(t) || 0) + 1); });
    const a = [...m.entries()].sort((x, y) => y[1] - x[1]);
    return a.slice(0, 4).map(([t, n]) => `${t} ${n}`).join('・') + (a.length > 4 ? ' ほか' : '');
}
function _bulkIsoCount() { let n = 0; entities.forEach((e) => { if(e && e.hidden && e.hiddenBy === BULK_ISO_BY) n++; }); return n; }
function _bulkRender() {
    const idx = _bulkSelection(), iso = _bulkIsoCount();
    const isoBtn = iso ? `<button class="prop-btn btn-sub" onclick="bulkUnisolate()">👁 隠した ${iso}個 を戻す</button>` : '';
    let h = '';
    if(!idx.length) {
        h = `<div class="cogo-note">図面で、変えたい図形を選んでください（タップ、または範囲で囲む）。選ぶと、ここに変えられるものが出ます。</div>
            <div class="cogo-btns"><button class="prop-btn btn-sub" onclick="showQuickSelectPanel()">⚡ 絞って選ぶ</button>${isoBtn}</div>`;
        _bulkShow(h);
        return;
    }
    const seg = (on, call, label) => `<button type="button" class="prop-btn opt-bg-btn${on ? ' active' : ''}" aria-pressed="${on}" onclick="${call}">${label}</button>`;
    const nSeed = _bulkSeedIdx().filter((i) => _selVisible(entities[i])).length;
    const nSim = _bulk.mode === 'sim' ? idx.length : _bulkSimilar().length;
    h += `<div class="ts-sec">変える図形</div>
        <div class="opt-pref-seg" style="margin:4px 0;">${seg(_bulk.mode === 'sel', "bulkMode('sel')", `選んだ図形（${nSeed}）`)}${seg(_bulk.mode === 'sim', "bulkMode('sim')", `似た図形ぜんぶ（${nSim}）`)}</div>`;
    if(_bulk.mode === 'sim') {
        h += `<div class="cogo-note">もとの図形と、次が同じもの:</div><div class="tsz-chips" id="bulk-crit">${_bulkCritShown().map(([k, t]) => seg(!!_bulk.crit[k], `bulkCrit('${k}')`, t)).join('')}</div>`;
    }
    h += `<div class="cogo-note" id="bulk-count"><b>${idx.length}個</b>（${escapeHtml(_bulkKinds(idx))}）を変えます。${_bulk.show ? 'いまは本当の色で見せています' : '図面でオレンジに光っています'}。↩ で戻せます。</div>`;

    const of = (p) => idx.filter((i) => _bulkHas[p](entities[i]));
    const val = (p) => bulkCommon(of(p), _bulkGet[p]);
    const row = (id, label, inner) => `<div class="prop-row cogo-row"><label class="prop-label cogo-label" for="bulk-${id}">${label}</label>${inner}</div>`;
    const varies = (c) => (c.mixed ? '<option value="__mixed" selected disabled>（いろいろ）</option>' : '');
    // 画層
    const L = val('layer');
    h += '<div class="ts-sec" style="margin-top:8px;">性質</div>';
    h += row('layer', '画層', `<select id="bulk-layer" class="prop-val" style="min-width:0;" onchange="bulkSet('layer', this.value)">${varies(L)}${layers.map((l, i) => `<option value="${i}"${!L.mixed && L.value === i ? ' selected' : ''}>${escapeHtml(l.name)}${l.visible === false ? '（非表示）' : ''}</option>`).join('')}</select>`);
    // 色
    const C = val('color'), cv = C.mixed ? null : C.value;
    h += `<div class="prop-row cogo-row"><span class="prop-label cogo-label" id="bulk-color-label">色</span><div class="bulk-colors" role="group" aria-labelledby="bulk-color-label">
        <button type="button" class="prop-btn opt-bg-btn${cv === '' ? ' active' : ''}" aria-pressed="${cv === ''}" onclick="bulkSet('color', '')">画層の色</button>
        ${BULK_COLORS.map(([c, t]) => `<button type="button" class="bulk-sw${cv === c ? ' on' : ''}" style="background:${c};" aria-label="${t}" title="${t}" aria-pressed="${cv === c}" onclick="bulkSet('color', '${c}')"></button>`).join('')}
        <input type="color" id="bulk-color" class="bulk-sw-any" value="${_layerColorHex(cv || '#ffffff')}" onchange="bulkSet('color', this.value)" aria-label="ほかの色" title="ほかの色">
        <span class="bulk-now">${C.mixed ? 'ほかの色（いま: いろいろ）' : (cv && !BULK_COLORS.some(([c]) => c === cv) ? `いま: ${escapeHtml(cv)}` : 'ほかの色')}</span></div></div>`;
    // 線
    const nLine = of('lt').length;
    if(nLine) {
        const lt = val('lt'), lw = val('lw'), ls = val('ltScale');
        h += row('lt', '線種', `<select id="bulk-lt" class="prop-val" style="min-width:0;" onchange="bulkSet('lt', this.value)">${varies(lt)}${lt.mixed ? ltypeOptionsHtml('', true).replace(' selected', '') : ltypeOptionsHtml(lt.value, true)}</select>`);
        h += row('lw', '線の太さ', `<select id="bulk-lw" class="prop-val" style="min-width:0;" onchange="bulkSet('lw', this.value)">${varies(lw)}${lw.mixed ? lweightOptionsHtml('', true).replace(' selected', '') : lweightOptionsHtml(lw.value, true)}</select>`);
        h += row('ltScale', '線種の尺度', _bulkNumInput('ltScale', ls, ls.mixed ? '' : String(ls.value), ''));
    }
    if(of('height').length) { const t = val('height'); h += row('height', '文字の高さ', _bulkNumInput('height', t, t.mixed ? '' : displayUnitNum(t.value, 'len'), displayUnitTag('len'))); }
    if(of('radius').length) { const r = val('radius'); h += row('radius', '円の半径', _bulkNumInput('radius', r, r.mixed ? '' : displayUnitNum(r.value, 'len'), displayUnitTag('len'))); }
    if(of('size').length) { const s = val('size'); h += row('size', '点のサイズ', _bulkNumInput('size', s, s.mixed ? '' : String(s.value), '10 が標準')); }
    if(of('transp').length) { const t = val('transp'); h += row('transp', '塗りの透過度', _bulkNumInput('transp', t, t.mixed ? '' : String(t.value), '%（0 = べた）')); }
    if(nLine && nLine < idx.length) h += '<div class="cogo-note">線種・線の太さは線と円に、文字の高さは文字にだけ効きます。</div>';
    // 表示
    h += `<div class="ts-sec" style="margin-top:8px;">表示</div><div class="cogo-btns">
        <button class="prop-btn btn-sub" onclick="bulkHide()">🚫 隠す</button><button class="prop-btn btn-sub" onclick="bulkIsolate()">👁 これだけ表示</button>${isoBtn}</div>`;
    _bulkShow(h);
}
function _bulkNumInput(id, c, v, unit) {
    return `<input id="bulk-${id}" class="prop-val" data-num="positive" type="text" inputmode="decimal" autocomplete="off" style="min-width:0;" value="${escapeHtml(v)}" placeholder="${c.mixed ? 'いろいろ' : ''}" onchange="bulkSetNum('${id}', this)" onkeydown="bulkNumKey(event, this)">${unit ? `<span class="bulk-unit">${unit}</span>` : ''}`;
}
// 描き直しても、見ていた所（スクロール）といまの欄を保つ
function _bulkShow(html) {
    const box = document.getElementById('property-panel-content'), same = _bulkPanelShown();
    const top = same && box ? box.scrollTop : 0, a = document.activeElement, fid = same && box && a && box.contains(a) ? a.id : '';
    showPropertyPanel(BULK_TITLE, html);
    _bulk.drawn = { ids: _bulkSelection().map((i) => _idOf(entities[i])), unit: displayUnit('len'), k: fromDisplayUnit(1, 'len') };
    if(box) box.scrollTop = top;
    const f = fid ? document.getElementById(fid) : null;
    if(f) f.focus({ preventScroll: true });
}

// ===== 変える =====
function _bulkWhat(prop, v) {
    return prop === 'layer' ? `画層「${layers[v].name}」` : prop === 'color' ? (v ? `色 ${v}` : '画層の色') : prop === 'lt' ? `線種 ${v ? ltypeLabel(v) : '画層に従う'}`
        : prop === 'lw' ? `線の太さ ${v === '' ? '画層に従う' : (v / 100).toFixed(2) + ' mm'}` : prop === 'ltScale' ? `線種の尺度 ${v}` : prop === 'size' ? `点のサイズ ${v}` : prop === 'transp' ? `塗りの透過度 ${Math.round(v)}%` : `${BULK_LABELS[prop]} ${lengthText(v)}`;
}
// 欄・ボタンから。画層は番号、線の太さは数にする
window.bulkSet = function(prop, raw) {
    if(!_bulkReady()) { _bulkRender(); return; }
    const v = prop === 'layer' ? parseInt(raw, 10) : (prop === 'lw' && raw !== '') ? Number(raw) : raw;
    const idx = _bulkSelection(), n = bulkApply(idx, prop, v);
    if(!n) { showToast(idx.length ? 'もう同じなので、変わりません' : '変える図形がありません', 2000); _bulkRender(); return; }
    _bulkDone(n, _bulkWhat(prop, v));
    if(prop === 'layer' && layers[v].visible === false) {
        // 非表示の画層へ移すと見えなくなる: 選んだままにしない
        selectSetIndexes(idx.filter((i) => _selVisible(entities[i])));
        _bulkAdopt();
        showToast(`画層「${layers[v].name}」は非表示なので、${n}個は見えなくなりました（↩ で戻せます）`, { kind: 'warn', ms: 4500 });
    }
    _bulkRender();
};
// 数の欄。相手は「いまの選択」でなく、欄を出したときの対象（図面の別の図形を押すと、選択が替わったあとにここが呼ばれる）。
// 単位も、欄を出したときのもの。描き直しは、押している途中のボタンが消えないように、押し終わってから
window.bulkSetNum = function(prop, el) {
    if(el.value === el.defaultValue) return;
    if(String(el.value).trim() === '') { _bulkRenderSoon(); return; } // 空にしただけなら変えない
    const v = fieldNum(el, Object.assign({ what: BULK_LABELS[prop] }, BULK_RANGE[prop] || { gt: 0 }));
    if(v === undefined || v === null) return;
    if(!_bulkReady()) { _bulkRenderSoon(); return; }
    const d = _bulk.drawn, w = prop !== 'height' && prop !== 'radius' ? v : (displayUnit('len') === d.unit ? fromDisplayUnit(v, 'len') : v * d.k);
    const idx = d.ids.map((id) => entityIndexById(id)).filter((i) => i >= 0 && _selVisible(entities[i]));
    const n = bulkApply(idx, prop, w);
    el.defaultValue = el.value; // 同じ欄からもう一度呼ばれても、二重に変えない
    if(n) _bulkDone(n, _bulkWhat(prop, w)); else showToast(idx.length ? 'もう同じなので、変わりません' : '変える図形がありません', 2000);
    _bulkRenderSoon();
};
window.bulkNumKey = function(ev, el) {
    if(ev.key === 'Enter') { ev.preventDefault(); el.blur(); }
    else if(ev.key === 'Escape') { ev.stopPropagation(); el.value = el.defaultValue; el.blur(); } // 打った数をやめる（選択は残す）
};
// 窓の中を押している途中なら、離してクリックが届いたあとに描き直す
function _bulkRenderSoon() {
    if(_bulk.soon) return;
    _bulk.soon = true;
    setTimeout(() => {
        _bulk.soon = false;
        if(_bulk.press) { _bulk.pend = true; return; } // ボタンを押しているあいだは、離したときに（下の pointerup）
        if(!_bulkPanelShown()) return;
        const a = document.activeElement; // 画層・線種・色の選ぶ欄を開いたところなら、描き直さない（開いた一覧が閉じてしまう）
        if(a && (a.tagName === 'SELECT' || a.type === 'color') && /^bulk-/.test(a.id)) return;
        _bulk.epoch = -1; _bulkSync();
    }, 30);
}
if(typeof document !== 'undefined') {
    document.addEventListener('pointerdown', (ev) => { const p = document.getElementById('property-panel-content'); _bulk.press = !!(p && p.contains(ev.target) && ev.target.closest('button') && _bulkPanelShown()); }, true);
    ['pointerup', 'pointercancel'].forEach((t) => document.addEventListener(t, () => { _bulk.press = false; if(_bulk.pend) { _bulk.pend = false; _bulkRenderSoon(); } }, true));
}
function _bulkDone(n, what) {
    addCommandLog(`-> [一括変更] ${n}個を ${what} にしました`);
    initLayers();
    if(typeof updateLayerPanel === 'function') updateLayerPanel();
    updatePropertiesPanel();
    _bulk.epoch = _geomEpoch; _bulk.show = true;
    showUndoSnack(`${n}個を ${what} にしました`);
    render();
}
window.bulkHide = function() {
    if(!_bulkReady()) return;
    const idx = _bulkSelection();
    if(!idx.length) return;
    selectSetIndexes(idx); // 見えている分だけ（写真のピンは除く）
    window.hideSelectedEntities();
    showUndoSnack(`${idx.length}個を隠しました`);
    _bulkAdopt(); _bulkRender();
};
/** これだけ表示: idx のほかの、見えている図形を隠す（写真のピンは残す）。隠した数を返す */
function bulkIsolateIndexes(idx) {
    const keep = new Set(idx), hide = [];
    entities.forEach((e, i) => { if(e && e.type !== 'PIN' && !keep.has(i) && _selVisible(e)) hide.push(e); });
    if(!idx.length || !hide.length) return 0;
    saveUndo();
    hide.forEach((e) => { e.hidden = true; e.hiddenBy = BULK_ISO_BY; });
    _bumpGeomEpoch();
    return hide.length;
}
window.bulkIsolate = function() {
    if(!_bulkReady()) return;
    const idx = _bulkSelection();
    if(!idx.length) { showToast('先に、残す図形を選んでください', 2500); return; }
    const n = bulkIsolateIndexes(idx);
    if(!n) { showToast('ほかに見えている図形はありません', 2500); return; }
    addCommandLog(`-> [これだけ表示] ${idx.length}個だけを表示しています（ほかの ${n}個 を隠しました。戻す: UNISOLATE・👁 画層管理）`);
    if(typeof window.updateLayerManagerContent === 'function') window.updateLayerManagerContent();
    showUndoSnack(`${idx.length}個だけを表示しています（ほかの ${n}個 を隠しました）`);
    if(_bulkPanelShown()) _bulkRender();
    render();
};
// 「これだけ表示」で隠した図形を出す
window.bulkUnisolate = function() {
    if(!_bulkReady()) return;
    const n = _bulkIsoCount();
    if(!n) { showToast('「これだけ表示」で隠した図形はありません', 2500); return; }
    window.showHiddenEntities(BULK_ISO_BY);
    showUndoSnack(`隠した ${n}個 を戻しました`); // 前の「これだけ表示」の知らせと入れ替える
    if(_bulkPanelShown()) _bulkRender();
};

// 図面で選び直した・↩ などで図面が変わったら、窓の中身を合わせる（描き直しのたびに見る。入力の途中は、確かめてから）
function _bulkSync() {
    if(!_bulkPanelShown() || cmdState.mode !== 'IDLE' || _bulk.press) return;
    const idx = _bulkSelection();
    const same = idx.length === _bulk.ids.length && idx.every((i, k) => _idOf(entities[i]) === _bulk.ids[k]);
    const unit = _bulk.drawn.unit === displayUnit('len');
    if(same && unit && _bulk.epoch === _geomEpoch) return;
    // 数を打っている途中: 同じ対象なら、打った字を消さない。選び直した・単位を変えたなら、打ったときの対象・単位で先に入れる
    const a = document.activeElement;
    if(a && a.type === 'text' && /^bulk-/.test(a.id) && a.value !== a.defaultValue) {
        if(same && unit) return;
        a.blur();
        if(_bulk.soon) return; // このあと描き直す
    }
    if(!same) _bulkAdopt(); else _bulk.epoch = _geomEpoch;
    _bulkRender();
}

cmdExtRegister({
    command(cmd) {
        if(cmd === 'CHPROP' || cmd === 'CH' || cmd === 'PR' || cmd === 'PROPERTIES') { window.showBulkPanel(); return true; }
        if(cmd === 'ISOLATE' || cmd === 'ISOLATEOBJECTS') { window.bulkIsolate(); return true; }
        if(cmd === 'UNISOLATE' || cmd === 'UNISOLATEOBJECTS') { window.bulkUnisolate(); return true; }
        return false;
    },
    overlay() { _bulkSync(); },
    drawingReset() { _bulk.seeds = []; _bulk.ids = []; _bulk.epoch = -1; _bulk.mode = 'sel'; _bulk.drawn.ids = []; },
});
