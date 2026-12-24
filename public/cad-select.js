// ===== Web CAD 類似選択・クイック選択・文字の検索と置換 =====
// cad-select.js - 図形をまとめて選ぶ・文字を探す（v5.64）。
//   類似選択（SELECTSIMILAR・SS）: 選んだ図形と、同じ種類・同じ画層の図形をすべて選ぶ（ブロックの部品なら、同じ名前のブロックの中から。v5.65）。
//   クイック選択（QSELECT・QS）: 種類・画層・色・文字で絞って選ぶ。選んだあとは、選んだときのバー（移動・削除など）がそのまま使える。
//   文字の検索・置換（FIND）: 図面の文字・点名を探して、一覧から図面の場所へ。1つずつ、またはまとめて置き換える（↩ 1回で戻せる）。
// どれも、見えている図形だけが相手（非表示の画層・隠した図形は選ばない・探さない）。

const QSELECT_TITLE = 'クイック選択';
const FIND_TITLE = '🔎 文字の検索・置換';
const SELECT_TYPE_LABELS = { LINE: '線分', PLINE: 'ポリライン', RECTANG: '長方形', CIRCLE: '円', ARC: '円弧', ELLIPSE: '楕円', TEXT: '文字', POINT: '点・測点', DIMENSION: '寸法', HATCH: '塗りつぶし', PIN: '写真・メモ' };
const FIND_LIST_MAX = 300;
function _selVisible(e) { return !!e && !e.hidden && (e.layer === undefined || !layers[e.layer] || layers[e.layer].visible !== false); }
// IDLE の選択にする（1つなら、タップで選んだときと同じ形）
function selectSetIndexes(idxs) {
    if(cmdState.mode !== 'IDLE') resetCommand();
    const list = idxs.filter((i) => entities[i]);
    cmdState.selectedIndices = list.length > 1 ? list : [];
    cmdState.highlightIdx = list.length ? list[0] : -1;
    if(typeof updatePropertiesPanel === 'function') updatePropertiesPanel();
    if(typeof updateSelectionBar === 'function') updateSelectionBar();
    render();
}

// ===================== 類似選択 =====================
// 条件の始めの形: 種類・画層（寸法は寸法の種類、点名の文字・引出線の矢印は別のものとして）と、ブロックなら同じ名前のブロック
const SIMILAR_DEFAULT = { type: true, layer: true, block: true, color: false, lt: false, height: false, radius: false };
// ブロックの名前（ブロックでない図形・自分でまとめたグループは ''）
function similarBlockName(e) { return e.gid && e.blockName && e.blockName !== 'グループ' ? String(e.blockName) : ''; }
// 同じとみなす鍵。crit: そろえる条件（省くと SIMILAR_DEFAULT）
function similarKey(e, crit) {
    const c = crit || SIMILAR_DEFAULT, k = [];
    if(c.type) k.push(e.type, e.type === 'DIMENSION' ? (e.subType || '') : '', e.type === 'TEXT' && e.ptLabel ? 'p' : '', e.type === 'HATCH' && e.arrow ? 'a' : '');
    if(c.layer) k.push(e.layer);
    if(c.block) k.push(similarBlockName(e));
    if(c.color) k.push(e.color ? String(e.color).toLowerCase() : '');
    if(c.lt) { const t = _ltKey(e.lt); k.push(t === 'BYLAYER' ? '' : (t || '')); }
    // 高さ・半径は、文字・円どうしでだけ比べる（ほかの図形は種類で分ける。高さの無い線が、ほかの全部と「同じ」にならないように）
    if(c.height) k.push(e.type === 'TEXT' ? 'h' + String(+(+e.height || 0).toPrecision(6)) : e.type);
    if(c.radius) k.push(e.type === 'CIRCLE' ? 'r' + String(+(+e.radius || 0).toPrecision(6)) : e.type);
    return JSON.stringify(k);
}
// seeds（図形の番号）と、条件（crit）が同じ、見えている図形の番号
function selectSimilarIndexes(seeds, crit) {
    const keys = new Set();
    (seeds || []).forEach((i) => { if(entities[i]) keys.add(similarKey(entities[i], crit)); });
    const out = [];
    if(!keys.size) return out;
    entities.forEach((e, i) => { if(_selVisible(e) && keys.has(similarKey(e, crit))) out.push(i); });
    return out;
}
window.selectSimilar = function() {
    const seeds = (cmdState.selectedIndices || []).slice();
    if(!seeds.length && cmdState.highlightIdx >= 0) seeds.push(cmdState.highlightIdx);
    if(cmdState.mode !== 'IDLE' || !seeds.length) { showToast('先に、もとにする図形を選んでください', 2500); return; }
    const idx = selectSimilarIndexes(seeds);
    selectSetIndexes(idx);
    addCommandLog(`-> 類似選択: ${idx.length}個を選びました（同じ種類・同じ画層）`);
    showToast(`${idx.length}個を選びました（同じ種類・同じ画層）`, 2500);
};

// ===================== クイック選択 =====================
const _qsel = { type: '', layer: '', color: '', text: '' };
// 絞り込みに合う、見えている図形の番号。f: { type（図形の種類）, layer（画層の番号）, color（'bylayer' か色）, text（文字・点名に含む） }。空は「すべて」
function quickSelectIndexes(f) {
    const o = f || {}, q = String(o.text || '').toLowerCase(), out = [];
    const lay = (o.layer === '' || o.layer === undefined || o.layer === null) ? null : Number(o.layer);
    entities.forEach((e, i) => {
        if(!_selVisible(e)) return;
        if(o.type && e.type !== o.type) return;
        if(lay !== null && e.layer !== lay) return;
        if(o.color) { const c = e.color ? String(e.color).toLowerCase() : 'bylayer'; if(c !== String(o.color).toLowerCase()) return; }
        if(q) { const t = e.type === 'TEXT' ? String(e.text === undefined ? '' : e.text) : (e.type === 'POINT' ? String(e.name || '') : null); if(t === null || !t.toLowerCase().includes(q)) return; }
        out.push(i);
    });
    return out;
}
function _qselPanelShown() {
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    return !!(p && p.style.display === 'flex' && t && t.textContent === QSELECT_TITLE);
}
window.showQuickSelectPanel = function() {
    if(cmdState.mode !== 'IDLE') resetCommand();
    // いまは無い種類・画層・色を選んだままにしない
    const vis = entities.filter(_selVisible);
    if(_qsel.type && !vis.some((e) => e.type === _qsel.type)) _qsel.type = '';
    if(_qsel.layer !== '' && !layers[Number(_qsel.layer)]) _qsel.layer = '';
    const types = new Map(), colors = new Map(), lays = new Map();
    vis.forEach((e) => {
        types.set(e.type, (types.get(e.type) || 0) + 1);
        const c = e.color ? String(e.color).toLowerCase() : 'bylayer'; colors.set(c, (colors.get(c) || 0) + 1);
        lays.set(e.layer, (lays.get(e.layer) || 0) + 1);
    });
    if(_qsel.color && !colors.has(String(_qsel.color).toLowerCase())) _qsel.color = '';
    const opt = (v, t, cur) => `<option value="${escapeHtml(String(v))}" ${String(cur) === String(v) ? 'selected' : ''}>${escapeHtml(t)}</option>`;
    const sel = (id, label, inner) => `<div class="prop-row cogo-row"><label class="prop-label cogo-label" for="qsel-${id}">${label}</label><select id="qsel-${id}" class="prop-val" style="min-width:0;" onchange="quickSelectSet('${id}', this.value)">${inner}</select></div>`;
    const body = sel('type', '種類', opt('', 'すべて', _qsel.type) + [...types.keys()].sort().map((k) => opt(k, `${SELECT_TYPE_LABELS[k] || k}（${types.get(k)}）`, _qsel.type)).join(''))
        + sel('layer', '画層', opt('', 'すべて', _qsel.layer) + layers.map((l, i) => (lays.has(i) ? opt(i, `${l.name}（${lays.get(i)}）`, _qsel.layer) : '')).join(''))
        + sel('color', '色', opt('', 'すべて', _qsel.color) + [...colors.keys()].sort().map((c) => opt(c, c === 'bylayer' ? `画層の色（${colors.get(c)}）` : `${c}（${colors.get(c)}）`, _qsel.color)).join(''))
        + `<div class="prop-row cogo-row"><label class="prop-label cogo-label" for="qsel-text">文字に含む</label><input id="qsel-text" class="prop-val" type="text" autocomplete="off" placeholder="文字・点名（空欄なら見ない）" value="${escapeHtml(_qsel.text)}" oninput="quickSelectSet('text', this.value)" style="min-width:0;"></div>
        <div id="qsel-count" class="cogo-note"></div>
        <div class="cogo-btns"><button class="prop-btn" onclick="quickSelectApply(false)">選択する</button><button class="prop-btn btn-sub" onclick="quickSelectApply(true)">いまの選択に足す</button></div>
        <div class="cogo-note">見えている図形だけが相手です。選んだあとは、下のバーの 移動・複写・削除・隠す などがそのまま使えます。</div>`;
    showPropertyPanel(QSELECT_TITLE, body);
    _qselCount();
};
function _qselCount() { const el = document.getElementById('qsel-count'); if(el) el.innerHTML = `当てはまる図形: <b>${quickSelectIndexes(_qsel).length}</b> 個`; }
window.quickSelectSet = function(key, v) { if(key in _qsel) _qsel[key] = v; _qselCount(); };
window.quickSelectApply = function(add) {
    let idx = quickSelectIndexes(_qsel);
    if(!idx.length) { showToast('当てはまる図形がありません', 2500); return; }
    if(add) {
        const cur = (cmdState.selectedIndices || []).slice();
        if(!cur.length && cmdState.highlightIdx >= 0) cur.push(cmdState.highlightIdx);
        idx = [...new Set(cur.concat(idx))];
    }
    if(panelCoversDrawing()) hidePropertyPanel(); // スマホ・画面いっぱいのパネルでは、選んだ様子と下のバーが見えるように閉じる
    selectSetIndexes(idx);
    addCommandLog(`-> クイック選択: ${idx.length}個を選びました`);
    showToast(`${idx.length}個を選びました`, 2000);
};

// ===================== 文字の検索・置換 =====================
const _find = { q: '', rep: '', items: [], focus: -1, epoch: -1 }; // epoch: 一覧を作ったときの図面の世代（図面が変わったら作り直す）
function _findRe(q) { return new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'); }
// 文字 text の中の q を rep に（大文字・小文字は区別しない。すべての箇所）
function findReplaceText(text, q, rep) {
    if(String(q) === '') return String(text);
    return String(text).replace(_findRe(q), () => String(rep));
}
// 文字・点名に q を含む、見えている図形。[{ idx, kind: 'text' | 'point', text, hits }]。
// 点名は、測点の点名の文字（同じまとまりの文字）があればそちらで数える（同じ名前を2つ数えない）
function findTextItems(q) {
    const s = String(q === undefined || q === null ? '' : q);
    if(s === '') return [];
    const out = [], labelled = new Set();
    ensureEntityIds();
    entities.forEach((e) => { if(e && e.type === 'TEXT' && e.ptLabel && e.gid) labelled.add(e.gid); });
    entities.forEach((e, i) => {
        if(!_selVisible(e)) return;
        let t = null, kind = '';
        if(e.type === 'TEXT') { t = String(e.text === undefined || e.text === null ? '' : e.text); kind = 'text'; }
        else if(e.type === 'POINT' && e.name && !(e.gid && labelled.has(e.gid))) { t = String(e.name); kind = 'point'; }
        if(t === null) return;
        const m = t.match(_findRe(s));
        if(m) out.push({ idx: i, id: e.id, kind, text: t, hits: m.length }); // 図形は id で覚える（idx は作ったときの番号。図形が増える・消えるとずれる）
    });
    return out;
}
// 見つけた1つを置き換える（測点の点名の文字なら、同じまとまりの点の名前も合わせる）。変えたら true
// 一覧の1つ → いまの図形（消えた・種類が変わったなら null）
function _findEntity(it) {
    if(!it) return null;
    const i = entityIndexById(it.id), e = i >= 0 ? entities[i] : null;
    return (e && e.type === (it.kind === 'point' ? 'POINT' : 'TEXT')) ? e : null;
}
// 置き換えたあとの文字（変わらない・空になるなら null。空の文字は、見えないのにタップで当たる図形として残るので作らない）
function _findNewText(it, q, rep) {
    const e = _findEntity(it);
    if(!e) return null;
    const old = it.kind === 'point' ? String(e.name || '') : String(e.text === undefined || e.text === null ? '' : e.text), n = findReplaceText(old, q, rep);
    return (n === old || n.trim() === '') ? null : n;
}
function _findReplaceOne(it, q, rep) {
    const e = _findEntity(it), n = _findNewText(it, q, rep);
    if(!e || n === null) return false;
    if(it.kind === 'point') { e.name = n; return true; }
    const old = String(e.text === undefined || e.text === null ? '' : e.text);
    e.text = n; delete e.bbox; delete e._hits;
    if(e.ptLabel && e.gid) entities.forEach((p) => { if(p && p.type === 'POINT' && p.gid === e.gid && String(p.name || '') === old) p.name = n; });
    return true;
}
function _findPanelShown() {
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    return !!(p && p.style.display === 'flex' && t && t.textContent === FIND_TITLE);
}
window.showFindPanel = function() {
    if(cmdState.mode !== 'IDLE') resetCommand();
    showPropertyPanel(FIND_TITLE, `
        <div class="prop-row cogo-row"><label class="prop-label cogo-label" for="find-q">検索</label><input id="find-q" class="prop-val" type="text" autocomplete="off" placeholder="探す文字" value="${escapeHtml(_find.q)}" oninput="findSetQuery(this.value)" style="min-width:0;"></div>
        <div class="prop-row cogo-row"><label class="prop-label cogo-label" for="find-rep">置換</label><input id="find-rep" class="prop-val" type="text" autocomplete="off" placeholder="置き換える文字（空欄なら消す）" value="${escapeHtml(_find.rep)}" oninput="findSetReplace(this.value)" style="min-width:0;"></div>
        <div id="find-result" class="cogo-result"></div>`);
    _findUpdate();
    render();
};
window.findSetQuery = function(v) { _find.q = v; _find.focus = -1; _findUpdate(); renderOverlay(); };
window.findSetReplace = function(v) { _find.rep = v; const b = document.getElementById('find-one'); if(b) b.disabled = _find.focus < 0; };
function _findUpdate() {
    const box = document.getElementById('find-result'); if(!box) return;
    _find.items = findTextItems(_find.q);
    _find.epoch = _geomEpoch;
    if(_find.focus >= _find.items.length) _find.focus = -1;
    if(String(_find.q) === '') { box.innerHTML = '<div class="cogo-note">探す文字を入れると、図面の文字・点名から探します（大文字・小文字は区別しません。見えている文字だけ）。</div>'; return; }
    const n = _find.items.length;
    if(!n) { box.innerHTML = `<div class="cogo-note" style="color:#ffcc00;">「${escapeHtml(_find.q)}」は見つかりません。</div>`; return; }
    const re = _findRe(_find.q);
    const mark = (t) => { let out = '', last = 0; const s = t.replace(/\n/g, ' ⏎ '); s.replace(re, (m, off) => { out += escapeHtml(s.slice(last, off)) + '<mark>' + escapeHtml(m) + '</mark>'; last = off + m.length; return m; }); return out + escapeHtml(s.slice(last)); };
    box.innerHTML = `<div class="cogo-note">見つかった文字: <b>${n}</b> 件${n > FIND_LIST_MAX ? `（一覧は初めの ${FIND_LIST_MAX} 件）` : ''}</div>
        <div class="find-list" tabindex="0">${_find.items.slice(0, FIND_LIST_MAX).map((it, i) => `<button type="button" class="find-row${i === _find.focus ? ' active' : ''}" onclick="findGo(${i})" title="${escapeHtml(it.text)}">
            <span class="find-text">${mark(it.text)}</span><span class="find-meta">${it.kind === 'point' ? '点名' : '画層 ' + escapeHtml((layers[(_findEntity(it) || {}).layer] || {}).name || '')}</span></button>`).join('')}</div>
        <div class="cogo-btns"><button id="find-one" class="prop-btn btn-sub" onclick="findReplaceFocused()" ${_find.focus < 0 ? 'disabled' : ''}>選んだ1つを置換</button><button class="prop-btn" onclick="findReplaceAll()">すべて置換（${n}件）</button></div>
        <div class="cogo-note">一覧の行をタップすると、その文字を図面の中央に出します。置換は ↩ で元に戻せます。</div>`;
}
// 一覧の行: その文字を画面の中央に（小さすぎるときは読める大きさまで寄る）
window.findGo = function(i) {
    const it = _find.items[i], e = _findEntity(it);
    if(!e) { _find.focus = -1; _findUpdate(); showToast('図面が変わったので、探し直しました', 2500); render(); return; }
    _find.focus = i;
    const h = e.type === 'TEXT' ? (e.height || 0) : 0;
    if(h > 0 && h * view.scale < 14) view.scale = 14 / h;
    const s = wcsToScreen(e.x, e.y);
    view.x += canvas.width / 2 - s.x; view.y += canvas.height / 2 - s.y;
    document.querySelectorAll('#find-result .find-row').forEach((b, k) => b.classList.toggle('active', k === i));
    const one = document.getElementById('find-one'); if(one) one.disabled = false;
    render();
};
// 置き換える前から重なっていた点名（あとで増えた分だけ知らせるため）
let _findDupBefore = null;
function _findNoteDup() {
    const seen = new Map();
    entities.forEach((e) => { if(e && e.type === 'POINT' && e.name) seen.set(String(e.name), (seen.get(String(e.name)) || 0) + 1); });
    _findDupBefore = new Set([...seen].filter(([, c]) => c > 1).map(([nm]) => nm));
}
function _findAfter(changed, msg) {
    _bumpGeomEpoch();
    addCommandLog(`-> ${msg}`);
    if(typeof showUndoSnack === 'function') showUndoSnack(`🔎 ${msg}`);
    _find.focus = -1;
    if(_findPanelShown()) _findUpdate();
    // 置き換えて、同じ点名の測点ができたら知らせる（杭打ち・比べは点名で見分けるので）
    const seen = new Map();
    entities.forEach((e) => { if(e && e.type === 'POINT' && e.name) seen.set(String(e.name), (seen.get(String(e.name)) || 0) + 1); });
    const dup = [...seen].filter(([, c]) => c > 1).map(([nm]) => nm).filter((nm) => _findDupBefore && !_findDupBefore.has(nm));
    if(dup.length) showToast(`⚠ 同じ点名の測点ができました: ${dup.slice(0, 3).join('・')}${dup.length > 3 ? ' ほか' : ''}`, 5000);
    _findDupBefore = null;
    if(typeof updateCoordListContent === 'function' && document.getElementById('coord-list-rows')) window.updateCoordListContent();
    render();
}
window.findReplaceFocused = function() {
    const it = _find.items[_find.focus];
    if(!it) { showToast('一覧から、置き換える文字を選んでください', 2500); return; }
    const e = _findEntity(it);
    // 一覧を作ったあとで図面が変わっていたら（消えた・文字が変わった）、探し直してからにする（別の文字を置き換えない）
    if(!e || (it.kind === 'point' ? String(e.name || '') : String(e.text === undefined || e.text === null ? '' : e.text)) !== it.text) { _find.focus = -1; _findUpdate(); showToast('図面が変わったので、探し直しました。もう一度選んでください', 3000); render(); return; }
    if(_findNewText(it, _find.q, _find.rep) === null) { // 変わらないときは ↩ を積まない
        showToast(findReplaceText(it.text, _find.q, _find.rep).trim() === '' ? '文字が空になるので、置き換えません（消すときは、図形を選んで削除）' : '同じ文字なので、変わりません', 3000); return;
    }
    saveUndo();
    _findNoteDup();
    _findReplaceOne(it, _find.q, _find.rep);
    _findAfter(1, `文字を置き換えました: 「${_find.q}」→「${_find.rep}」（1件）`);
};
window.findReplaceAll = function() {
    const items = findTextItems(_find.q);
    if(!items.length) return;
    if(findReplaceText(_find.q, _find.q, _find.rep) === _find.q) { showToast('検索と置換が同じ文字です', 2500); return; }
    const run = () => {
        const todo = items.filter((it) => _findNewText(it, _find.q, _find.rep) !== null), skip = items.length - todo.length;
        if(!todo.length) { showToast(skip ? '文字が空になるので、置き換えません（消すときは、図形を選んで削除）' : '変わる文字がありません', 3000); return; }
        saveUndo();
        _findNoteDup();
        let n = 0;
        todo.forEach((it) => { if(_findReplaceOne(it, _find.q, _find.rep)) n++; });
        _findAfter(n, `文字を置き換えました: 「${_find.q}」→「${_find.rep}」（${n}件${skip ? `。空になる ${skip}件はそのまま` : ''}）`);
    };
    if(items.length >= 20) cadConfirm({ title: '文字の置換', message: `${items.length}件の文字の「${_find.q}」を「${_find.rep}」に置き換えます。よろしいですか？（↩ で元に戻せます）`, ok: 'すべて置換' }, (ok) => { if(ok) run(); });
    else run();
};
function _findOverlay() {
    if(!_findPanelShown()) return;
    // 図面が変わった（↩・削除・追加など）: 一覧を作り直す（古い一覧のまま、別の文字を指さないように）
    if(_find.epoch !== _geomEpoch && String(_find.q) !== '') { _find.focus = -1; _findUpdate(); }
    if(_find.focus < 0) return;
    const e = _findEntity(_find.items[_find.focus]);
    if(!e) return;
    const s = wcsToScreen(e.x, e.y);
    ctx.save();
    ctx.setLineDash([]); ctx.strokeStyle = '#00ffff'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(s.x, s.y, 16, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(s.x - 24, s.y); ctx.lineTo(s.x - 9, s.y); ctx.moveTo(s.x + 9, s.y); ctx.lineTo(s.x + 24, s.y); ctx.moveTo(s.x, s.y - 24); ctx.lineTo(s.x, s.y - 9); ctx.moveTo(s.x, s.y + 9); ctx.lineTo(s.x, s.y + 24); ctx.stroke();
    ctx.restore();
}

// ===================== コマンド・受け口 =====================
cmdExtRegister({
    command(cmd) {
        if(cmd === 'SELECTSIMILAR' || cmd === 'SIMILAR' || cmd === 'SS') { window.selectSimilar(); return true; }
        if(cmd === 'QSELECT' || cmd === 'QS') { window.showQuickSelectPanel(); return true; }
        if(cmd === 'FIND' || cmd === 'KENSAKU' || cmd === 'REPLACE') { window.showFindPanel(); return true; }
        return false;
    },
    overlay() { _findOverlay(); },
    drawingReset() { _find.items = []; _find.focus = -1; },
});
