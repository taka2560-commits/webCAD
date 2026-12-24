// ===== Web CAD パネル・一覧表示 =====
// cad-panels.js - ブロック（グループ）管理、画層の一括管理・表示切替、
//                 プロパティパネル、選択アクションバー、スナップ/直交の切り替え
// （cad-core.js から分割。ブラウザでは同じスコープに読み込まれるため、関数・変数はそのまま共有される）

// ===== ブロック/グループ管理（スマホ向け） =====
// グループ選択のON/OFF
window.setGroupSelectEnabled = function(enabled) {
    window.groupSelectEnabled = !!enabled;
    try { localStorage.setItem('cad_group_select', enabled ? '1' : '0'); } catch(e) {}
    addCommandLog(`-> タップでブロック全体を選択: ${enabled ? 'ON' : 'OFF'}`);
    if(typeof window.updateBlockManagerContent === 'function') window.updateBlockManagerContent();
};

// ブロック名ごとの集計（インスタンス数・部品数・非表示数）
function getBlockSummary() {
    const map = new Map();
    entities.forEach(e => {
        if(!e.gid) return;
        const name = e.blockName || 'グループ';
        let s = map.get(name);
        if(!s) { s = { name, gids: new Set(), count: 0, hidden: 0 }; map.set(name, s); }
        s.gids.add(e.gid); s.count++; if(e.hidden) s.hidden++;
    });
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name, 'ja'));
}
let _blockNameCache = [];

// 指定 index 群にズーム
function zoomToEntities(indices) {
    if(typeof layoutActive === 'function' && layoutActive()) layoutShowModel(); // モデルの図形へ寄るのはモデルの画面で（cad-layout.js）
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    indices.forEach(i => {
        const e = entities[i]; if(!e) return;
        const b = (e.type === 'HATCH' && e.target) ? calcBBox(e.target) : (e.bbox || (e.bbox = calcBBox(e)));
        if(!b) return;
        if(b.minX < minX) minX = b.minX; if(b.minY < minY) minY = b.minY;
        if(b.maxX > maxX) maxX = b.maxX; if(b.maxY > maxY) maxY = b.maxY;
    });
    if(!isFinite(minX)) return;
    const pad = 60, w = maxX - minX || 1, h = maxY - minY || 1;
    view.scale = Math.min((canvas.width - pad * 2) / w, (canvas.height - pad * 2) / h, 50);
    _reanchorView(canvas.width / 2, canvas.height / 2, { x: (minX + maxX) / 2, y: (minY + maxY) / 2 });
    render();
}

window.showBlockManagerPanel = function() {
    showPropertyPanel('ブロック管理', '<div id="block-manager-container"></div>');
    window.updateBlockManagerContent();
};
window.toggleBlockManagerPanel = function() {
    const panel = document.getElementById('property-panel');
    const title = document.getElementById('property-panel-title');
    if(panel && panel.style.display === 'flex' && title && title.textContent === 'ブロック管理') hidePropertyPanel();
    else window.showBlockManagerPanel();
};

window.updateBlockManagerContent = function() {
    const c = document.getElementById('block-manager-container');
    if(!c) return;
    const summary = getBlockSummary();
    _blockNameCache = summary.map(s => s.name);
    const sel = cmdState.selectedIndices || [];
    const selIdx = sel.length ? sel : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : []);
    const selGids = new Set(); selIdx.forEach(i => { const e = entities[i]; if(e && e.gid) selGids.add(e.gid); });
    const selOuter = selIdx.some(i => entities[i] && entities[i].ogid); // 外側のグループ（v5.59.3）
    const selKeys = new Set(); selIdx.forEach(i => { const e = entities[i]; if(e && e.ogid) selKeys.add('o:' + e.ogid); else if(e && e.gid) selKeys.add(e.gid); }); // まとまりの数（外側のグループは、それを1つと数える。下のバーと同じ数え方）
    const btn = (label, onclick, color, extra) => `<button class="status-btn" style="font-size:11px; padding:2px 8px; height:26px; border-radius:8px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.15); color:${color || '#ddd'}; cursor:pointer; ${extra || ''}" onclick="${onclick}">${label}</button>`;

    let html = `
    <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:10px; padding-bottom:10px; border-bottom:1px solid rgba(255,255,255,0.1);">
        <label style="display:flex; align-items:center; gap:8px; padding:4px 8px; background:rgba(255,255,255,0.05); border-radius:6px; cursor:pointer; font-size:12px; color:#ddd; font-weight:bold;">
            <input type="checkbox" class="sw" role="switch" ${window.groupSelectEnabled ? 'checked' : ''} onchange="setGroupSelectEnabled(this.checked)">
            タップでブロック全体を選択
        </label>`;
    // 選択中のグループに対する操作
    if(selIdx.length > 0) {
        const first = entities[selIdx[0]];
        const isGroup = selGids.size >= 1 || selOuter;
        // 選んだ図形が、ちょうど1つのまとまりの中だけか（そうでなければ、まとめてグループにできる）
        const og0 = first && first.ogid;
        const oneGroup = !!first && selIdx.every(i => { const e = entities[i]; return !!e && (og0 ? e.ogid === og0 : (!e.ogid && !!e.gid && e.gid === first.gid)); });
        const label = isGroup ? `🧩 ${escapeHtml(selOuter ? 'グループ' : (first && first.blockName || 'グループ'))}${selKeys.size > 1 ? ` 他${selKeys.size - 1}` : ''} (${selIdx.length}個)` : `${selIdx.length}個を選択中`;
        html += `<div style="font-size:12px; color:var(--brand); font-weight:bold;">${label}</div>
        <div style="display:flex; gap:6px; flex-wrap:wrap;">
            ${isGroup ? btn('分解（グループ解除）', 'explodeSelection()', '#ffcc00') : ''}
            ${(selIdx.length > 1 && !oneGroup) ? btn('🧩 グループ化', 'groupSelection()', '#00ff88') : ''}
            ${btn('🔍 ズーム', 'zoomToSelection()', '#61afef')}
            ${btn('🚫 隠す', 'hideSelectedEntities()', '#ff6b6b')}
            ${btn('✕ 選択解除', 'clearSelection(); render();', '#aaa')}
        </div>`;
    } else {
        html += `<div style="font-size:11px; color:#888;">図形をタップするとブロック（同じ挿入のまとまり）を選択できます。複数選択して「グループ化」もできます。</div>`;
    }
    html += `</div>`;

    // ブロック一覧
    if(summary.length === 0) {
        html += `<div style="color:#666; font-size:11px; font-style:italic; padding:6px 8px;">ブロック・グループはありません（DXF/DWGのブロックは取り込み時に自動でグループになります）</div>`;
    } else {
        html += `<div style="font-size:11px; color:#888; margin-bottom:4px;">ブロック一覧 (${summary.length}種類)</div>`;
        html += `<div style="max-height:260px; overflow-y:auto; display:flex; flex-direction:column; gap:6px; padding-right:4px;">`;
        summary.forEach((s, i) => {
            const allHidden = s.hidden === s.count;
            const eye = allHidden ? '➖' : '👁️';
            const nameStyle = allHidden ? 'color:#888;' : 'color:#ddd;';
            html += `
            <div class="prop-row" style="display:flex; align-items:center; gap:6px; background:rgba(255,255,255,0.02); padding:4px 6px; border-radius:4px; margin:0;">
                <button class="status-btn" style="padding:2px 5px; font-size:12px; width:28px; text-align:center; background:${allHidden ? 'rgba(255,255,255,0.05)' : 'rgba(0,255,136,0.1)'}; border:1px solid ${allHidden ? 'rgba(255,255,255,0.15)' : 'rgba(0,255,136,0.3)'}; color:${allHidden ? '#888' : '#00ff88'}; border-radius:3px; cursor:pointer;" onclick="toggleBlockVisibility(${i})" title="${allHidden ? '表示する' : '非表示にする'}">${eye}</button>
                <div style="flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:12px; ${nameStyle}" title="${escapeHtml(s.name)}">${escapeHtml(s.name)} <span style="color:#888; font-size:10px;">×${s.gids.size} (${s.count}個)</span></div>
                <button class="status-btn" style="padding:2px 6px; font-size:12px; background:rgba(97,175,239,0.12); border:1px solid rgba(97,175,239,0.3); color:#61afef; border-radius:3px; cursor:pointer;" onclick="zoomToBlock(${i})" title="この種類のブロックへズーム">🔍</button>
                <button class="status-btn" style="padding:2px 6px; font-size:12px; background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.15); color:#ddd; border-radius:3px; cursor:pointer;" onclick="selectBlockByName(${i})" title="この種類のブロックをすべて選択">☑</button>
            </div>`;
        });
        html += `</div>`;
    }
    c.innerHTML = html;
};

window.toggleBlockVisibility = function(i) {
    const name = _blockNameCache[i]; if(name === undefined) return;
    const idxs = []; entities.forEach((e, k) => { if(e.gid && (e.blockName || 'グループ') === name) idxs.push(k); });
    if(idxs.length === 0) return;
    const allHidden = idxs.every(k => entities[k].hidden);
    saveUndo();
    idxs.forEach(k => { entities[k].hidden = !allHidden; delete entities[k].hiddenBy; }); // 自分で出す・隠す: 隠した理由（種類で絞る 'type' など）は消す（残ると、あとで「すべて表示」で勝手に出る。v5.60.1）
    if(!allHidden) { cmdState.selectedIndices = (cmdState.selectedIndices || []).filter(k => !idxs.includes(k)); if(idxs.includes(cmdState.highlightIdx)) cmdState.highlightIdx = -1; }
    addCommandLog(`-> ブロック「${name}」を${allHidden ? '表示' : '非表示'}にしました (${idxs.length}個)`);
    updatePropertiesPanel();
    window.updateBlockManagerContent();
    if(typeof window.updateLayerManagerContent === 'function') window.updateLayerManagerContent();
    render();
};
window.zoomToBlock = function(i) {
    const name = _blockNameCache[i]; if(name === undefined) return;
    const idxs = []; entities.forEach((e, k) => { if(e.gid && (e.blockName || 'グループ') === name) idxs.push(k); });
    zoomToEntities(idxs);
};
window.selectBlockByName = function(i) {
    const name = _blockNameCache[i]; if(name === undefined) return;
    const idxs = []; entities.forEach((e, k) => { if(e.gid && (e.blockName || 'グループ') === name && !e.hidden) idxs.push(k); });
    if(idxs.length === 0) { addCommandLog(`-> ブロック「${name}」に表示中の図形がありません`); return; }
    cmdState.selectedIndices = idxs; cmdState.highlightIdx = idxs[0];
    addCommandLog(`-> ブロック「${name}」を ${idxs.length}個 選択しました`);
    updatePropertiesPanel();
    window.updateBlockManagerContent();
    render();
};
window.zoomToSelection = function() {
    const sel = (cmdState.selectedIndices && cmdState.selectedIndices.length) ? cmdState.selectedIndices : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : []);
    if(sel.length) zoomToEntities(sel);
};
// 図形の集まりを1つのグループにする（↩ の記録は呼ぶ側）。戻り値: 'outer'（外側のグループ）・'gid'（ふつうのグループ）。
// まとまり（ブロック・測点と点名・寸法・グループ）を含むときは、中のまとまりを残して外側のグループ（ogid）にする。
// 以前は全部を1つの gid に書き換えていて、測点と点名の組・ブロックの測点の一覧が壊れた（v5.59.3）
function groupEntities(idxs) {
    const list = (idxs || []).map(i => entities[i]).filter(Boolean);
    if(list.some(e => e.gid || e.ogid)) {
        // 中のまとまりは割らない: 選んだ図形と同じまとまり（gid）の仲間は、選んでいなくても一緒に入れる
        // （ブロックの円だけ・測点の点だけを入れると、動かしたときに属性の文字・点名の文字が置いていかれる）
        const gids = new Set(list.filter(e => e.gid).map(e => e.gid)), all = new Set(list);
        entities.forEach(e => { if(e && e.gid && gids.has(e.gid)) all.add(e); });
        const og = newGroupId('o');
        all.forEach(e => { e.ogid = og; });
        return 'outer';
    }
    const gid = newGroupId('u');
    list.forEach(e => { e.gid = gid; if(!e.blockName) e.blockName = 'グループ'; });
    return 'gid';
}
// 選択図形をグループ化（既にブロック名があるものはその名前を保持）
window.groupSelection = function() {
    const sel = (cmdState.selectedIndices && cmdState.selectedIndices.length) ? cmdState.selectedIndices.slice() : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : []);
    if(sel.length < 2) { addCommandLog('-> グループ化するには2個以上の図形を選択してください（範囲選択やブロック一覧の☑で複数選択できます）'); showToast('2個以上選択してからグループ化してください'); return; }
    saveUndo();
    const kind = groupEntities(sel);
    if(typeof scheduleAutoSave === 'function') scheduleAutoSave();
    addCommandLog(`-> ${sel.length}個の図形をグループ化しました` + (kind === 'outer' ? '（中のブロック・測点・寸法などのまとまりは、そのまま残しています）' : ''));
    showToast(`${sel.length}個をグループ化しました`);
    updatePropertiesPanel();
    if(typeof window.updateBlockManagerContent === 'function') window.updateBlockManagerContent();
    render();
};
// 選択中のグループを分解（gid/blockName を外す）。ブロックの部品を個別に編集したいときに使う
window.explodeSelection = function() {
    const sel = (cmdState.selectedIndices && cmdState.selectedIndices.length) ? cmdState.selectedIndices : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : []);
    // 外側のグループ（v5.59.3）: 先に外側だけを外す（中のブロック・測点・寸法のまとまりは残る。もう一度 分解 で、中のまとまりを分解）
    const ogs = new Set(); sel.forEach(i => { const e = entities[i]; if(e && e.ogid) ogs.add(e.ogid); });
    if(ogs.size > 0) {
        saveUndo();
        let m = 0;
        entities.forEach(e => { if(e && e.ogid && ogs.has(e.ogid)) { delete e.ogid; m++; } });
        if(typeof scheduleAutoSave === 'function') scheduleAutoSave();
        addCommandLog(`-> ${ogs.size}個のグループを分解しました（${m}個の図形。中のブロック・測点・寸法などのまとまりは残ります）`);
        showToast(`グループを分解しました（${m}個）`);
        cmdState.selectedIndices = [];
        updatePropertiesPanel();
        if(typeof window.updateBlockManagerContent === 'function') window.updateBlockManagerContent();
        render();
        return;
    }
    const gids = new Set(); sel.forEach(i => { const e = entities[i]; if(e && e.gid) gids.add(e.gid); });
    if(gids.size === 0) { addCommandLog('-> 分解できるグループが選択されていません'); return; }
    saveUndo();
    let n = 0;
    entities.forEach(e => { if(e.gid && gids.has(e.gid)) { delete e.gid; delete e.blockName; n++; } });
    addCommandLog(`-> ${gids.size}個のグループを分解しました（${n}個の図形を個別化）`);
    showToast(`グループを分解しました（${n}個）`);
    cmdState.selectedIndices = [];
    updatePropertiesPanel();
    if(typeof window.updateBlockManagerContent === 'function') window.updateBlockManagerContent();
    render();
};
// 選択図形を非表示（再表示は画層管理の「隠れ図形を再表示」）
window.hideSelectedEntities = function() {
    const sel = (cmdState.selectedIndices && cmdState.selectedIndices.length) ? cmdState.selectedIndices.slice() : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : []);
    if(sel.length === 0) return;
    saveUndo();
    sel.forEach(i => { if(entities[i]) { entities[i].hidden = true; delete entities[i].hiddenBy; } }); // 自分で隠した図形にする（種類で隠れていた部品も。「すべて表示」では出さない。v5.60.1）
    addCommandLog(`-> ${sel.length}個の図形を非表示にしました（再表示: 画層管理の「隠れ図形を再表示」）`);
    showToast(`${sel.length}個を非表示にしました`);
    clearSelection();
    if(typeof window.updateBlockManagerContent === 'function') window.updateBlockManagerContent();
    if(typeof window.updateLayerManagerContent === 'function') window.updateLayerManagerContent();
    render();
};
// ハイライト中の図形が属するグループ全体を選択
window.selectGroupOfHighlighted = function() {
    const e = entities[cmdState.highlightIdx];
    if(!e || !e.gid) return;
    cmdState.selectedIndices = getGroupMembers(e.gid);
    updatePropertiesPanel();
    render();
};
// 選択アクションバー（IDLEで図形を選択中に表示。移動/複写/回転/削除/隠す/グループ化）
function updateSelectionBar() {
    const bar = document.getElementById('sel-actionbar');
    if(!bar) return;
    const sel = cmdState.selectedIndices || [];
    const n = sel.length > 0 ? sel.length : (cmdState.highlightIdx >= 0 ? 1 : 0);
    if(cmdState.mode !== 'IDLE' || n === 0) { bar.style.display = 'none'; if(typeof layoutTabsUpdate === 'function') layoutTabsUpdate(); return; }
    const idxs = sel.length ? sel : [cmdState.highlightIdx];
    const gids = new Set(); idxs.forEach(i => { const e = entities[i]; if(e && e.ogid) gids.add('o:' + e.ogid); else if(e && e.gid) gids.add(e.gid); }); // 外側のグループは、それを1つと数える
    const first = entities[idxs[0]];
    const label = document.getElementById('sel-label');
    if(label) {
        if(gids.size >= 1 && first && (first.gid || first.ogid)) label.textContent = `🧩 ${first.ogid ? 'グループ' : (first.blockName || 'グループ')}${gids.size > 1 ? ` 他${gids.size - 1}` : ''} (${n}個)`;
        else label.textContent = `${n}個選択`;
    }
    const gbtn = document.getElementById('sel-group-btn');
    if(gbtn) {
        if(gids.size > 0) { gbtn.style.display = ''; gbtn.textContent = '分解'; gbtn.dataset.action = 'explode'; }
        else if(n > 1) { gbtn.style.display = ''; gbtn.textContent = '🧩 グループ化'; gbtn.dataset.action = 'group'; }
        else gbtn.style.display = 'none';
    }
    // 選んだ中に文字があれば「🔠 文字」（文字の大きさをまとめて変える。cad-textsize.js）
    const tbtn = document.getElementById('sel-textsize-btn');
    if(tbtn) tbtn.style.display = idxs.some(i => entities[i] && entities[i].type === 'TEXT') ? '' : 'none';
    bar.style.display = 'flex';
    if(typeof layoutTabsUpdate === 'function') layoutTabsUpdate(); // 選んだときのバーと重なるので、モデル｜レイアウトのタブは隠す
}
window.toggleGroupOfSelection = function() {
    const gbtn = document.getElementById('sel-group-btn');
    if(gbtn && gbtn.dataset.action === 'explode') window.explodeSelection(); else window.groupSelection();
};

// 非表示画層のうっすら表示切り替え
window.toggleGhostLayerMode = function(enabled) {
    window.ghostLayerMode = !!enabled;
    render();
    addCommandLog(`-> 非表示画層のうっすら表示を ${window.ghostLayerMode ? '有効' : '無効'} にしました`);
};
// うっすら表示の濃さ（非表示の画層を描く不透明度）。画層一括管理のスライダーで 5〜70%（以前は 15% に決まっていた）。端末に覚える
const GHOST_ALPHA_KEY = 'cad_ghost_alpha';
const GHOST_ALPHA_MIN = 0.05, GHOST_ALPHA_MAX = 0.7, GHOST_ALPHA_DEF = 0.15;
let _ghostAlpha = (() => {
    try { const v = parseFloat(localStorage.getItem(GHOST_ALPHA_KEY)); return v >= GHOST_ALPHA_MIN && v <= GHOST_ALPHA_MAX ? v : GHOST_ALPHA_DEF; } catch { return GHOST_ALPHA_DEF; }
})();
function ghostLayerAlpha() { return _ghostAlpha; }
// スライダーを動かしたとき（pct: 5〜70）。うっすら表示が切なら入にする（見ながら濃さを合わせられるように）
window.setGhostLayerAlpha = function(pct) {
    const v = Math.min(GHOST_ALPHA_MAX, Math.max(GHOST_ALPHA_MIN, (parseFloat(pct) || 0) / 100));
    _ghostAlpha = Math.round(v * 100) / 100;
    try { localStorage.setItem(GHOST_ALPHA_KEY, String(_ghostAlpha)); } catch { /* 保存できなくても、今回の表示には反映する */ }
    const lab = document.getElementById('ghost-alpha-val');
    if(lab) lab.textContent = Math.round(_ghostAlpha * 100) + '%';
    if(!window.ghostLayerMode) {
        window.ghostLayerMode = true;
        const cb = document.getElementById('ghost-layer-toggle');
        if(cb) cb.checked = true;
    }
    render();
};

// ===== タッチで非表示（LAYOFF）=====
// 図形をタップすると、その画層を「消す候補」にする（図面で赤く示す。もう一度タップで外す。いくつでも選べる）。
// ☑確定（または Enter）で、候補の画層をまとめて非表示にする。以前はタップしたとたんに消えたため、
// なぞっただけ・押し間違いでも画層が消えていた
function layoffPickAt(sx, sy) {
    const idx = hitTestEntity(sx, sy);
    const e = idx >= 0 ? entities[idx] : null;
    if(!e || e.layer === undefined || !layers[e.layer]) { addCommandLog('-> 図形がタッチされませんでした'); return; }
    const pick = cmdState.layoffPick || (cmdState.layoffPick = []);
    const k = pick.indexOf(e.layer);
    if(k >= 0) pick.splice(k, 1); else pick.push(e.layer);
    addCommandLog(`-> 画層「${layers[e.layer].name}」を${k >= 0 ? '消す候補から外しました' : '消す候補にしました（☑確定 で非表示）'}`);
    if(navigator.vibrate) navigator.vibrate(10);
    _layoffShowState();
    render();
}
// 消す候補の画層を非表示にする（☑確定・Enter）。タッチ非表示は続ける
function layoffConfirm() {
    const pick = (cmdState.layoffPick || []).filter((i) => layers[i]);
    if(!pick.length) { showToast('非表示にする画層の図形をタップしてから ☑確定 を押します'); return; }
    saveUndo();
    pick.forEach((i) => { layers[i].visible = false; });
    if(cmdState.highlightIdx >= 0 && entities[cmdState.highlightIdx] && pick.includes(entities[cmdState.highlightIdx].layer)) cmdState.highlightIdx = -1;
    if(cmdState.selectedIndices) cmdState.selectedIndices = cmdState.selectedIndices.filter((i) => entities[i] && !pick.includes(entities[i].layer));
    const names = pick.map((i) => `「${layers[i].name}」`).join('');
    addCommandLog(`-> 画層${names}を非表示にしました（元に戻すは ↩）`);
    showToast(`画層${names}を非表示にしました`, 2500);
    cmdState.layoffPick = [];
    if(navigator.vibrate) navigator.vibrate(30);
    updatePropertiesPanel();
    updateLayerPanel();
    _layoffShowState(); // 画層一括管理の一覧もここで描き直す
    render();
}
// タッチ非表示の途中で、消す候補にした画層の集まり（図面で赤く示す）。途中でなければ null
function layoffPickSet() {
    return (cmdState.mode === 'WAITING_LAYOFF_TOUCH' && cmdState.layoffPick && cmdState.layoffPick.length) ? new Set(cmdState.layoffPick) : null;
}
// プロンプト・☑確定のボタン（候補の数。候補が無いあいだは出さない）・画層一括管理の一覧を、いまの候補に合わせる
function _layoffShowState() {
    const pick = cmdState.layoffPick || [];
    setPrompt(pick.length ? `タッチ非表示: ${pick.map((i) => `「${layers[i].name}」`).join('')}→ ☑確定 で非表示（もう一度タップで外す）` : 'タッチ非表示: 非表示にする画層の図形をタップ → ☑確定');
    const ab = document.getElementById('fs-dim-actionbar');
    const cb = ab && ab.querySelector('button[onclick="dimConfirmPoint()"]');
    if(cb) { cb.style.display = pick.length ? '' : 'none'; cb.textContent = `☑️ 確定（${pick.length}）`; }
    if(typeof window.updateLayerManagerContent === 'function') window.updateLayerManagerContent();
}
// 色の入力欄（type="color"）に入れられる #rrggbb（#rgb も直す。読めない色は白）
function _layerColorHex(c) {
    const rgb = _hexRgb(safeColor(c));
    return rgb ? _rgbHex(rgb) : '#ffffff';
}

// 全画層の表示・非表示一括設定
window.setAllLayersVisibility = function(visible) {
    saveUndo();
    layers.forEach((l) => {
        l.visible = !!visible;
    });
    // 非表示にした場合、選択中オブジェクトが非表示画層にあれば選択解除
    if (!visible) {
        cmdState.highlightIdx = -1;
        cmdState.selectedIndices = [];
        updatePropertiesPanel();
    }
    if (typeof window.updateLayerManagerContent === 'function') {
        window.updateLayerManagerContent();
    }
    updateLayerPanel();
    render();
    addCommandLog(`-> すべての画層を${visible ? '表示' : '非表示'}にしました`);
    if(typeof showUndoSnack === 'function') showUndoSnack(`すべての画層を${visible ? '表示' : '非表示'}にしました`);
};

// 全画層の表示状態反転
window.invertLayersVisibility = function() {
    saveUndo();
    layers.forEach((l) => {
        l.visible = (l.visible === false) ? true : false;
    });
    // 非表示になった画層にある選択中オブジェクトをクリア
    layers.forEach((l, i) => {
        if (l.visible === false) {
            if (cmdState.highlightIdx >= 0 && entities[cmdState.highlightIdx] && entities[cmdState.highlightIdx].layer == i) {
                cmdState.highlightIdx = -1;
            }
            if (cmdState.selectedIndices) {
                cmdState.selectedIndices = cmdState.selectedIndices.filter(idx => entities[idx] && entities[idx].layer !== i);
            }
        }
    });
    updatePropertiesPanel();
    if (typeof window.updateLayerManagerContent === 'function') {
        window.updateLayerManagerContent();
    }
    updateLayerPanel();
    render();
    addCommandLog('-> 画層の表示状態を反転しました');
    if(typeof showUndoSnack === 'function') showUndoSnack('画層の表示・非表示を反転しました');
};

// 画層管理フローティングパネルの表示
window.showLayerManagerPanel = function() {
    _lmBulk = null; // 開き直したら、色をまとめて変えるのはやめる
    showPropertyPanel('画層一括管理', '<div id="layer-manager-container"></div>');
    window.updateLayerManagerContent();
};

// 画層管理フローティングパネルのコンテンツ更新
window.updateLayerManagerContent = function() {
    const container = document.getElementById('layer-manager-container');
    if (!container) return;

    // 表示中・非表示中の画層を分類
    const visibleLayers = [];
    const hiddenLayers = [];
    layers.forEach((l, i) => {
        const item = { ...l, index: i };
        if (l.visible !== false) {
            visibleLayers.push(item);
        } else {
            hiddenLayers.push(item);
        }
    });

    // タッチ非表示モードのアクティブ状態チェック（消す候補の画層は、一覧でも赤く示す）
    const isLayoffActive = cmdState.mode === 'WAITING_LAYOFF_TOUCH';
    const pick = isLayoffActive ? (cmdState.layoffPick || []).filter((i) => layers[i]) : [];
    const ghostPct = Math.round(ghostLayerAlpha() * 100);
    const bulk = _lmBulk; // 色をまとめて変えているとき（v5.52）
    // 画層の1行: 👁️（表示・非表示）・色（押すと色を選ぶ）・名前（押すと作図画層）。画面いっぱいのときは CSS で大きく・何列かに並べる。
    // 線種の選択は v5.53.1 で外した（名前が「TL_…」と切れて読めなかったため。画層の線種はプロパティの「画層の線」で変える）
    const layerRow = (l, hidden) => {
        const isCurrent = l.index === currentLayerIndex;
        const curColor = hidden ? '#ffcc00' : '#00ff88';
        const currentMark = isCurrent ? `<span style="color:${curColor}; font-weight:bold; margin-right:4px;" title="現在の作図画層">📌</span>` : '';
        const textStyle = isCurrent ? `font-weight:bold; color:${curColor};` : (hidden ? 'color:#888;' : 'color:#ddd;');
        const eye = hidden
            ? `<button class="status-btn lm-eye" style="background:rgba(255,255,255,0.05); border:1px solid rgba(255,255,255,0.15); color:#888;" onclick="toggleLayerVisibility(${l.index})" title="表示する">➖</button>`
            : `<button class="status-btn lm-eye" style="background:rgba(0,255,136,0.1); border:1px solid rgba(0,255,136,0.3); color:#00ff88;" onclick="toggleLayerVisibility(${l.index})" title="非表示にする">👁️</button>`;
        const picked = pick.includes(l.index);
        const bulkOn = bulk && bulk.names.has(l.name);
        const bulkBox = bulk ? `<input type="checkbox" class="lm-cpick" data-li="${l.index}" ${bulkOn ? 'checked' : ''} onchange="lmBulkToggle(${l.index}, this.checked)" aria-label="画層「${escapeHtml(l.name)}」を色をまとめて変える画層に選ぶ">` : '';
        const nameClick = bulk ? `lmBulkToggle(${l.index}, null)` : `changeCurrentLayer('${l.index}')`;
        const nameTitle = bulk ? `押すと選ぶ／外す: ${escapeHtml(l.name)}` : `クリックで作図画層に設定: ${escapeHtml(l.name)}`;
        return `
            <div class="prop-row lm-row${hidden ? ' lm-off' : ''}${picked ? ' lm-pick' : ''}${bulkOn ? ' lm-bulk-on' : ''}">
                ${bulkBox}${eye}
                <input type="color" class="lm-color" value="${_layerColorHex(l.color)}" onchange="changeLayerColorGlobal(${l.index}, this.value)" title="画層の色を変える: ${escapeHtml(l.name)}" aria-label="画層「${escapeHtml(l.name)}」の色">
                <div class="lm-name" style="${textStyle}" onclick="${nameClick}" title="${nameTitle}">
                    ${currentMark}${escapeHtml(l.name)}
                </div>
                ${picked ? '<span class="lm-pick-badge">消す候補</span>' : ''}
            </div>`;
    };
    const layoffBtnStyle = isLayoffActive 
        ? 'background:#00ff88; color:#1e2228; border:1px solid #00ff88; font-weight:bold; padding:6px 12px; border-radius:14px; cursor:pointer; flex:1;'
        : 'background:rgba(40,44,52,0.9); color:#ffcc00; border:1px solid #ffcc00; font-weight:bold; padding:6px 12px; border-radius:14px; cursor:pointer; flex:1;';

    let html = '';

    // 1. グローバル設定・操作エリア
    html += `
    <div style="display:flex; flex-direction:column; gap:8px; margin-bottom:12px; padding-bottom:12px; border-bottom:1px solid rgba(255,255,255,0.1);">
        <div style="display:flex; flex-direction:column; gap:4px; padding:4px 8px; background:rgba(255,255,255,0.05); border-radius:6px;">
            <div style="display:flex; align-items:center; gap:8px;">
                <input type="checkbox" class="sw" role="switch" id="ghost-layer-toggle" ${window.ghostLayerMode ? 'checked' : ''} onchange="toggleGhostLayerMode(this.checked)" style="cursor:pointer; width:16px; height:16px;">
                <label for="ghost-layer-toggle" style="cursor:pointer; font-weight:bold; color:#ddd; font-size:12px; user-select:none;">非表示画層をうっすら表示する</label>
            </div>
            <div class="lm-ghost-row" title="うっすら表示の濃さ（動かすと、うっすら表示を入にします）">
                <span>濃さ</span>
                <input type="range" id="ghost-alpha" min="${Math.round(GHOST_ALPHA_MIN * 100)}" max="${Math.round(GHOST_ALPHA_MAX * 100)}" step="5" value="${ghostPct}" oninput="setGhostLayerAlpha(this.value)" aria-label="うっすら表示の濃さ">
                <span id="ghost-alpha-val">${ghostPct}%</span>
            </div>
        </div>
        <div style="display:flex; gap:8px;">
            <button class="prop-btn" style="${layoffBtnStyle}" onclick="issueCommand('LAYOFF')" title="図面の図形をタップして消す候補にし、☑確定 でその画層を非表示にします（続けてできます）">
                ${isLayoffActive ? '👆 タッチ非表示中' : '👆 タッチで非表示'}
            </button>
            <button class="prop-btn" style="background:rgba(40,44,52,0.9); color:#00ff88; border:1px solid #00ff88; font-weight:bold; padding:6px 12px; border-radius:14px; cursor:pointer; flex:1;" onclick="invertLayersVisibility()" title="すべての画層の表示・非表示を反転します">
                🔄 表示反転
            </button>
        </div>
        ${(!bulk && typeof typeViewHtml === 'function') ? typeViewHtml() : ''}
        ${bulk ? `
        <div class="lm-bulk" role="group" aria-label="画層の色・線種をまとめて変える">
            <div class="lm-bulk-help">変える画層にチェックを付け、下でする事を選んで、いちばん下のボタンを押します</div>
            <div class="lm-bulk-row">
                <span>選ぶ:</span>
                <button class="status-btn" onclick="lmBulkPickAll('all')">すべて</button>
                <button class="status-btn" onclick="lmBulkPickAll('shown')">表示中</button>
                <button class="status-btn" onclick="lmBulkPickAll('none')">外す</button>
            </div>
            <label class="lm-bulk-opt">
                <input type="checkbox" id="lm-bulk-setcolor" ${bulk.setColor ? 'checked' : ''} onchange="lmBulkSetOpt('setColor', this.checked)">
                <span>画層の色を変える（右下の色の四角で選んだ色に）</span>
            </label>
            <label class="lm-bulk-opt">
                <input type="checkbox" id="lm-bulk-bylayer" ${bulk.byLayer ? 'checked' : ''} onchange="lmBulkSetOpt('byLayer', this.checked)">
                <span>図形の色も ByLayer にする（個別の色の図形 <b id="lm-bulk-nown">${_lmBulkOwnCount()}</b>個 も、画層の色になります）</span>
            </label>
            <label class="lm-bulk-opt">
                <input type="checkbox" id="lm-bulk-ltbylayer" ${bulk.ltByLayer ? 'checked' : ''} onchange="lmBulkSetOpt('ltByLayer', this.checked)">
                <span>図形の線種も ByLayer にする（破線などの個別の線種の図形 <b id="lm-bulk-nlt">${_lmBulkLtIdx().length}</b>個 も、画層の線種になります）</span>
            </label>
            <div class="lm-bulk-row">
                <input type="color" id="lm-bulk-color" class="lm-color lm-bulk-color" value="${_layerColorHex(bulk.color)}" oninput="lmBulkSetColor(this.value)" aria-label="まとめて付ける色"${bulk.setColor ? '' : ' disabled'}>
                <button class="prop-btn lm-bulk-apply" id="lm-bulk-apply" onclick="lmBulkApply()"${_lmBulkCanApply() ? '' : ' disabled'}>${_lmBulkLabel()}</button>
                <button class="prop-btn lm-bulk-cancel" onclick="lmBulkColorMode(false)">やめる</button>
            </div>
        </div>` : `
        <button class="prop-btn lm-bulk-start" onclick="lmBulkColorMode(true)" title="いくつかの画層（すべてでも）を選んで、色をまとめて変えます。図形の個別の色・線種を外して画層に従わせることもできます">🎨 画層の色・線種をまとめて変える</button>`}
        ${(() => {
            // 取り込み時に非表示にした図形を、種類ごとに表示する（円弧・塗りつぶし・そのほか）。取り込んだ塗りつぶしは、また隠せる
            const nIso = entities.filter(en => en.hidden && en.hiddenBy === 'iso').length; // 「これだけ表示」で隠した図形（cad-bulk.js）
            const hid = entities.filter(en => en.hidden && en.hiddenBy !== 'type' && en.hiddenBy !== 'iso'); // 「種類で絞る」で隠した図形は、上の「すべて表示」で戻す（cad-typeview.js）
            const nFill = hid.filter(en => en.hiddenBy === 'fill').length, nArc = hid.filter(en => en.hiddenBy !== 'fill' && en.type === 'ARC').length;
            const nOther = hid.length - nFill - nArc;
            const nShownFill = entities.filter(en => en.type === 'HATCH' && en.imp && !en.arrow && !en.hidden).length;
            const btn = (kind, label, n, title) => n ? `<button class="prop-btn" style="background:rgba(40,44,52,0.9); color:#61afef; border:1px solid #61afef; font-weight:bold; padding:6px 12px; border-radius:14px; cursor:pointer;" onclick="${kind}" title="${title}">${label} (${n}個)</button>` : '';
            const html = btn('bulkUnisolate()', '👁 「これだけ表示」を戻す', nIso, '「これだけ表示」で隠した図形を表示します') + btn("showHiddenEntities('arc')", '◠ 円弧を表示', nArc, '取り込み時に非表示にした円弧を表示します') +
                btn("showHiddenEntities('fill')", '▨ 塗りつぶしを表示', nFill, '取り込み時に非表示にした塗りつぶし（塗り・斜線などの模様）を表示します') +
                btn('hideImportedFills()', '▨ 塗りつぶしを隠す', nShownFill, '取り込んだ塗りつぶしを、また非表示にします（寸法・引出線の矢印は残します）') +
                btn("showHiddenEntities('other')", '⭕ 隠れ図形を再表示', nOther, 'ファイルで非表示だった図形などを表示します');
            return html ? `<div style="display:flex; gap:6px; flex-wrap:wrap; justify-content:center;">${html}</div>` : '';
        })()}
        ${isLayoffActive ? `<div style="color:#ffcc00; font-size:10px; text-align:center; margin-top:2px; font-weight:bold;">図面の図形をタップすると、その画層が赤く光ります（もう一度タップで外す）。☑確定 で非表示にします（Escで終了）${pick.length ? `<br><span style="color:#ff6b6b;">消す候補: ${pick.map((i) => `「${escapeHtml(layers[i].name)}」`).join('')}</span>` : ''}</div>` : ''}
    </div>
    `;

    // 2. スクロール可能な画層リストエリア（ふつうは高さ 250px まで。画面いっぱいのときはパネルの高さいっぱい。index.html の .lm-list）
    html += `<div class="lm-list">`;

    // A. 表示中の画層セクション
    html += `
    <div>
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.05); padding-bottom:3px;">
            <span style="font-weight:bold; color:#00ff88; font-size:12px;">👁️ 表示中 (${visibleLayers.length})</span>
            <button class="status-btn" style="font-size:10px; padding:1px 5px; border-radius:3px; background:rgba(255,107,107,0.15); border:1px solid rgba(255,107,107,0.3); color:#ff6b6b; cursor:pointer;" onclick="setAllLayersVisibility(false)">すべて非表示</button>
        </div>
    `;
    if (visibleLayers.length === 0) {
        html += `<div style="color:#666; font-size:11px; font-style:italic; padding:6px 8px;">表示中の画層はありません</div>`;
    } else {
        html += `<div class="lm-rows">${visibleLayers.map((l) => layerRow(l, false)).join('')}</div>`;
    }
    html += `</div>`;

    // B. 非表示の画層セクション
    html += `
    <div style="margin-top:8px;">
        <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:6px; border-bottom:1px solid rgba(255,255,255,0.05); padding-bottom:3px;">
            <span style="font-weight:bold; color:#aaa; font-size:12px;">➖ 非表示中 (${hiddenLayers.length})</span>
            <button class="status-btn" style="font-size:10px; padding:1px 5px; border-radius:3px; background:rgba(97,175,239,0.15); border:1px solid rgba(97,175,239,0.3); color:#61afef; cursor:pointer;" onclick="setAllLayersVisibility(true)">すべて表示</button>
        </div>
    `;
    if (hiddenLayers.length === 0) {
        html += `<div style="color:#666; font-size:11px; font-style:italic; padding:6px 8px;">非表示の画層はありません</div>`;
    } else {
        html += `<div class="lm-rows">${hiddenLayers.map((l) => layerRow(l, true)).join('')}</div>`;
    }
    html += `</div>`;

    html += `</div>`; // スクロール領域の閉じタグ

    container.innerHTML = html;
};

// ===== 画層の色をまとめて変える（v5.52） =====
// 選んだ画層は名前で持つ（↩・別の図面を開くなどで画層の並びが変わっても、違う画層を変えない）
// { names: Set<画層名>, color: '#rrggbb', setColor: 画層の色を変えるか, byLayer: 図形の個別の色も外すか, ltByLayer: 図形の個別の線種も外すか（v5.53） }。
// null なら使っていない
let _lmBulk = null;
function _lmBulkIdx() {
    if(!_lmBulk) return [];
    const out = [];
    layers.forEach((l, i) => { if(l && _lmBulk.names.has(l.name)) out.push(i); });
    return out;
}
// 選んだ画層にある、個別の色を持つ図形（ByLayer でない図形）の番号
function _lmBulkOwnIdx() {
    const set = new Set(_lmBulkIdx());
    const out = [];
    if(!set.size) return out;
    entities.forEach((e, i) => { if(e && e.color && set.has(Number(e.layer))) out.push(i); });
    return out;
}
function _lmBulkOwnCount() { return _lmBulkOwnIdx().length; }
// 選んだ画層にある、個別の線種を持つ図形（線種が ByLayer でない図形。取り込んだ図面の HIDDEN などの破線）の番号
function _lmBulkLtIdx() {
    const set = new Set(_lmBulkIdx());
    const out = [];
    if(!set.size) return out;
    entities.forEach((e, i) => { if(e && e.lt && String(e.lt).trim().toUpperCase() !== 'BYLAYER' && set.has(Number(e.layer))) out.push(i); });
    return out;
}
// 押せるのは、画層を選んでいて、する事が1つ以上あるとき
function _lmBulkCanApply() { return !!_lmBulk && _lmBulkIdx().length > 0 && (_lmBulk.setColor || _lmBulk.byLayer || _lmBulk.ltByLayer); }
function _lmBulkLabel() {
    const n = _lmBulkIdx().length;
    if(!n) return '🎨 画層を選んでください';
    if(!(_lmBulk.setColor || _lmBulk.byLayer || _lmBulk.ltByLayer)) return 'する事を選んでください';
    return _lmBulk.setColor ? `🎨 ${n}個の画層をこの色に` : `✔ ${n}個の画層に行う`;
}
// 一覧を作り直さずに、ボタンの文字だけ合わせる（作り直すと一覧のスクロールが先頭に戻るため）
function _lmBulkSyncApply() {
    const b = document.getElementById('lm-bulk-apply');
    if(b) { b.textContent = _lmBulkLabel(); b.disabled = !_lmBulkCanApply(); }
    const n = document.getElementById('lm-bulk-nown');
    if(n) n.textContent = String(_lmBulkOwnCount());
    const nl = document.getElementById('lm-bulk-nlt');
    if(nl) nl.textContent = String(_lmBulkLtIdx().length);
    const c = document.getElementById('lm-bulk-color');
    if(c && _lmBulk) c.disabled = !_lmBulk.setColor;
}
window.lmBulkColorMode = function(on) {
    if(on) {
        const cur = layers[currentLayerIndex];
        _lmBulk = { names: new Set(), color: _layerColorHex(cur ? cur.color : '#ffffff'), setColor: true, byLayer: true, ltByLayer: false }; // 図形の個別の色も外すのが初め（v5.52.1）。線種は選んだときだけ（v5.53）
    } else _lmBulk = null;
    window.updateLayerManagerContent();
};
// checked: true 選ぶ・false 外す・null 入れ替える（名前を押したとき）
window.lmBulkToggle = function(i, checked) {
    const l = layers[i];
    if(!_lmBulk || !l) return;
    const on = (checked === null) ? !_lmBulk.names.has(l.name) : !!checked;
    if(on) _lmBulk.names.add(l.name); else _lmBulk.names.delete(l.name);
    document.querySelectorAll(`.lm-cpick[data-li="${i}"]`).forEach((cb) => {
        cb.checked = on;
        const row = cb.closest('.lm-row');
        if(row) row.classList.toggle('lm-bulk-on', on);
    });
    _lmBulkSyncApply();
};
window.lmBulkPickAll = function(kind) {
    if(!_lmBulk) return;
    _lmBulk.names = new Set(kind === 'none' ? [] : layers.filter((l) => l && (kind === 'all' || l.visible !== false)).map((l) => l.name));
    window.updateLayerManagerContent();
};
window.lmBulkReset = function() {
    if(!_lmBulk) return;
    _lmBulk = null;
    window.updateLayerManagerContent();
};
window.lmBulkSetOpt = function(key, on) {
    if(!_lmBulk || !['setColor', 'byLayer', 'ltByLayer'].includes(key)) return;
    _lmBulk[key] = !!on;
    _lmBulkSyncApply();
};
window.lmBulkSetByLayer = function(on) { window.lmBulkSetOpt('byLayer', on); };
window.lmBulkSetColor = function(color) { if(_lmBulk) _lmBulk.color = color; };
window.lmBulkApply = function() {
    const idx = _lmBulkIdx();
    if(!_lmBulkCanApply()) return;
    const color = _layerColorHex(_lmBulk.color), setColor = !!_lmBulk.setColor;
    const own = _lmBulk.byLayer ? _lmBulkOwnIdx() : [];
    const lts = _lmBulk.ltByLayer ? _lmBulkLtIdx() : [];
    if(!setColor && !own.length && !lts.length) { if(typeof showToast === 'function') showToast('選んだ画層に、変える図形はありません', { kind: 'warn', ms: 2500 }); return; }
    saveUndo(); // まとめて1回の ↩ で戻る（図形の色・線種も）
    if(setColor) idx.forEach((i) => { layers[i].color = color; });
    own.forEach((i) => { entities[i].color = null; }); // ByLayer（画層の色で描く）
    lts.forEach((i) => { entities[i].lt = null; }); // ByLayer（画層の線種で描く）
    const parts = [setColor ? `画層 ${idx.length}個 の色を ${color} に` : '', own.length ? `図形 ${own.length}個 の色を ByLayer に` : '', lts.length ? `図形 ${lts.length}個 の線種を ByLayer に` : ''].filter(Boolean);
    const msg = parts.join('・') + 'しました';
    addCommandLog(`-> ${msg}`);
    _lmBulk = null;
    render();
    updatePropertiesPanel();
    updateLayerColorDisplay();
    updateLayerPanel();
    if(typeof showUndoSnack === 'function') showUndoSnack(msg);
};

// 画層パネルの追加関数
window.toggleLayerPanel = function() {
    // 従来のサイドパネルを開く代わりに、フローティング形式の画層管理パネルをトグル表示
    const panel = document.getElementById('property-panel');
    if (panel && panel.style.display === 'flex' && document.getElementById('property-panel-title').textContent === '画層一括管理') {
        hidePropertyPanel();
    } else {
        window.showLayerManagerPanel();
    }
};
window.updateLayerPanel = function() {
    // フローティングパネルの表示内容を更新
    if (typeof window.updateLayerManagerContent === 'function') {
        window.updateLayerManagerContent();
    }

    const list = document.getElementById('layer-list');
    if(!list) return;
    let html = '';
    layers.forEach((l, i) => {
        const eyeIcon = l.visible !== false ? '👁️' : '➖';
        html += `<div class="prop-row" style="margin-bottom:8px; display:flex; align-items:center;">
            <button class="status-btn" style="padding:2px 5px; margin-right:5px; font-size:14px; width:30px; text-align:center;" onclick="toggleLayerVisibility(${i})" title="表示/非表示切替">${eyeIcon}</button>
            <div style="width:12px;height:12px;background-color:${safeColor(l.color)};border:1px solid #777;border-radius:2px;margin-right:5px;"></div>
            <div style="flex:1; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;" title="${escapeHtml(l.name)}">${escapeHtml(l.name)}</div>
        </div>`;
    });
    list.innerHTML = html;
};
window.toggleLayerVisibility = function(idx) {
    if(layers[idx]) {
        saveUndo();
        layers[idx].visible = (layers[idx].visible === false) ? true : false;
        if(layers[idx].visible === false && cmdState.highlightIdx >= 0) {
            if(entities[cmdState.highlightIdx] && entities[cmdState.highlightIdx].layer == idx) {
                cmdState.highlightIdx = -1;
                updatePropertiesPanel();
            }
        }
        updateLayerPanel();
        render();
    }
};
window.hideLayerOfSelected = function() {
    if(cmdState.highlightIdx < 0 || !entities[cmdState.highlightIdx]) return;
    const layerIdx = entities[cmdState.highlightIdx].layer;
    if(layerIdx === undefined || !layers[layerIdx]) return;
    saveUndo();
    layers[layerIdx].visible = false;
    cmdState.highlightIdx = -1;
    // 選択解除されたインデックスも含め、同じ画層の選択をすべてクリア
    if(cmdState.selectedIndices) {
        cmdState.selectedIndices = cmdState.selectedIndices.filter(i => entities[i] && entities[i].layer !== layerIdx);
    }
    updateLayerPanel();
    updatePropertiesPanel();
    render();
    addCommandLog(`-> 画層「${layers[layerIdx].name}」を非表示にしました`);
};

// プロパティパネルの更新
window.togglePropertiesPanel = function() {
    const p = document.getElementById('properties-panel');
    // 畳んだパネルは画面の外へずらすだけなので inert にする（Tab・フォーカスで中に入ると、
    // ブラウザがそれを見せようと body を横にスクロールし、画面全体が左にずれる）
    if(p) p.toggleAttribute('inert', p.classList.toggle('collapsed'));
    if(typeof quickPropsUpdate === 'function') quickPropsUpdate(true); // 選んだ図形のカードは、この欄を開いている間はしまう
};

// プロパティ欄の数（座標・長さ）。表示の単位（オプション。「図面どおり」なら図面の1単位）で、m は小数3桁（1mm まで）、mm は小数1桁。
// 以前は「図面どおり」の m の図面で、線・円・長方形・楕円・文字の座標と長さを小数1桁（0.1m）に丸めて出していた
// （真の値 1.250m が「1.3」、半径 2.457m が「2.5」）。測点だけ3桁だったので、測点の X・Y は合っていた
function _propNum(v, kind) {
    return toDisplayUnit(v, kind).toFixed(displayUnit(kind) === 'mm' ? 1 : 3);
}
// プロパティ欄で座標・長さとして入れる項目（入れた数は表示の単位なので、図面の単位に直す）
const PROP_COORD_KEYS = ['x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy'];
const PROP_LENGTH_KEYS = ['radius', 'rx', 'ry', 'height'];
// 数ではない欄（文字・色・名前・点番号・表示・標高（空欄＝なし））
const PROP_TEXT_KEYS = ['color', 'text', 'name', 'num', 'z', 'textOverride', 'hidden', 'lt', 'lw'];

function _propCalcHtml(e) {
    return entityFacts(e).filter(f => f[0] !== '半径').map(([k, v, tip]) =>
        `<div class="prop-row"><div class="prop-label">${escapeHtml(k)}</div><div title="${escapeHtml(tip || '')}" style="flex:1;min-width:0;overflow-wrap:anywhere;color:var(--green);">${escapeHtml(v)}</div></div>`).join('');
}
// 欄で数を直したあと: 計算して出す値だけ入れ直す（欄を丸ごと作り直すと、Tab で移った次の欄から外れるため）
function _propCalcRefresh(e) {
    const box = document.getElementById('prop-calc');
    if(box && e && box.dataset.eid === String(_idOf(e))) box.innerHTML = _propCalcHtml(e);
}
function updatePropertiesPanel() {
    const p = document.getElementById('props-content');
    if(!p) return;
    if(cmdState.mode === 'IDLE' && cmdState.highlightIdx >= 0 && entities[cmdState.highlightIdx]) {
        const e = entities[cmdState.highlightIdx];
        const eid = _idOf(e); // 入力欄の onchange には配列番号ではなくIDを埋め込む（画面を開いたまま配列が変わっても別の図形を編集しない）
        const layerColor = layers[e.layer] ? layers[e.layer].color : '#ffffff';
        // いくつも選んでいるとき、この欄が直すのは最初の1個だけ。まとめて変える窓へ（v5.65）
        const nSel = (cmdState.selectedIndices || []).length;
        let html = nSel > 1 ? `<div class="bulk-hint"><span>${nSel}個を選択中。下の欄は最初の1個だけを直します。</span><button class="prop-btn" onclick="showBulkPanel()">🎛 まとめて変える</button></div>` : '';
        html += `<div style="font-weight:bold;margin-bottom:10px;color:var(--highlight-color);">${escapeHtml(entityTypeLabel(e))}</div>`;
        // 単位を選んでいるときは、欄の数の単位を示す（オプションの表示・操作）
        if(displayUnitChosen('coord') || displayUnitChosen('len')) {
            html += `<div class="prop-unit-note" style="font-size:10px;color:#888;margin:-6px 0 8px;">単位: 座標 ${displayUnit('coord')}・長さ ${displayUnit('len')}</div>`;
        }
        if(e.gid) {
            const gcount = getGroupMembers(e.gid).length;
            html += `<div class="prop-row"><div class="prop-label">ブロック</div><div style="flex:1;display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <span style="color:var(--green);font-weight:600;">🧩 ${escapeHtml(e.blockName || 'グループ')}</span><span style="color:#888;font-size:10px;">(${gcount}個)</span>
                <button class="status-btn" style="font-size:10px;padding:2px 6px;border:1px solid #666;border-radius:3px;" onclick="selectGroupOfHighlighted()">全選択</button>
                <button class="status-btn" style="font-size:10px;padding:2px 6px;border:1px solid #666;border-radius:3px;" onclick="showBlockManagerPanel()">🧩管理</button>
            </div></div>`;
        }
        html += `<div class="prop-row"><div class="prop-label">画層</div>
            <div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <input class="prop-val" style="width:60px;" type="text" value="${escapeHtml(layers[e.layer]?layers[e.layer].name:e.layer)}" readonly title="画層名">
                <input class="prop-val" type="color" value="${safeColor(layerColor)}" onchange="changeLayerColorGlobal('${e.layer}', this.value)" title="この画層の色を変更">
                <button class="status-btn" style="font-size:10px;padding:2px 6px;border:1px solid #666;border-radius:3px;" onclick="hideLayerOfSelected()" title="この画層のオブジェクトをすべて非表示">🚫画層非表示</button>
            </div>
        </div>`;
        if(layers[e.layer] && typeof ltypeOptionsHtml === 'function') {
            // 画層の線種・線の太さ（画層に従う図形がこの線で描かれる）
            html += `<div class="prop-row"><div class="prop-label">画層の線</div><div style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;">
                <select class="prop-val" style="max-width:140px;" onchange="changeLayerLinetype(${e.layer}, this.value)" title="この画層の線種">${ltypeOptionsHtml(layers[e.layer].lt, false)}</select>
                <select class="prop-val" style="max-width:96px;" onchange="changeLayerLineweight(${e.layer}, this.value)" title="この画層の線の太さ">${lweightOptionsHtml(layers[e.layer].lw, false)}</select>
            </div></div>`;
        }
        html += `<div class="prop-row"><div class="prop-label">色</div><div style="display:flex;align-items:center;gap:5px;">
            <input class="prop-val" type="color" value="${getEntityColor(e)}" onchange="changeEntityPropById(${eid}, 'color', this.value)">
            ${e.color ? `<button class="prop-btn" style="font-size:10px;padding:2px 4px;" onclick="changeEntityPropById(${eid}, 'color', null)">ByLayer</button>` : `<span style="font-size:10px;color:#888;">ByLayer</span>`}
        </div></div>`;
        if(['LINE', 'PLINE', 'RECTANG', 'CIRCLE', 'ARC', 'ELLIPSE'].includes(e.type) && typeof ltypeOptionsHtml === 'function') {
            // 線種・線の太さ（画層に従う／図形ごと）・線種の尺度。cad-ltype.js
            html += `<div class="prop-row"><div class="prop-label">線種</div><select class="prop-val" onchange="changeEntityPropById(${eid}, 'lt', this.value)">${ltypeOptionsHtml(e.lt, true)}</select></div>`;
            html += `<div class="prop-row"><div class="prop-label">線の太さ</div><select class="prop-val" onchange="changeEntityPropById(${eid}, 'lw', this.value)">${lweightOptionsHtml(e.lw, true)}</select></div>`;
            html += `<div class="prop-row"><div class="prop-label">線種の尺度</div><input class="prop-val prop-lts" type="number" step="any" value="${e.ltScale > 0 ? e.ltScale : 1}" onchange="changeEntityPropById(${eid}, 'ltScale', this.value, this)"></div>`;
        }
        html += `<div class="prop-row"><div class="prop-label">表示</div><input class="sw" role="switch" type="checkbox" ${e.hidden?'':'checked'} onchange="changeEntityPropById(${eid}, 'hidden', !this.checked)"></div>`;
        if(e.type === 'POINT') { // 印の大きさ（10 が標準。cad-ltype.js）
            html += `<div class="prop-row"><div class="prop-label" title="点の印の大きさ。10 が標準">サイズ</div><input class="prop-val" type="number" step="1" min="1" max="100" title="10 が標準（1〜100）" value="${pointSizeOf(e)}" onchange="changeEntityPropById(${eid}, 'size', this.value, this)"></div>`;
        }
        if(e.type === 'POINT') {
            // 測点の情報（SIMA・座標CSV・座標一覧で使う）。座標は画面表示と同じ X＝北・Y＝東
            const pu = wcsToUcs(e.x, e.y);
            html += `<div class="prop-row"><div class="prop-label">点名</div><input class="prop-val" type="text" value="${escapeHtml(e.name || '')}" onchange="changeEntityPropById(${eid}, 'name', this.value)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">点番号</div><input class="prop-val" type="text" value="${escapeHtml(e.num || '')}" onchange="changeEntityPropById(${eid}, 'num', this.value)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">X</div><input class="prop-val" type="number" step="any" value="${_propNum(pu.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'y', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">Y</div><input class="prop-val" type="number" step="any" value="${_propNum(pu.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'x', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">標高</div><input class="prop-val" type="number" step="0.001" value="${typeof e.z === 'number' ? e.z : ''}" placeholder="なし" onchange="changeEntityPropById(${eid}, 'z', this.value, this)"></div>`;
        }
        if(!['TEXT', 'POINT', 'HATCH', 'PIN'].includes(e.type)) {
            // 長さ・方向角・面積など、計算して出す値（直せない欄。選んだときのカードと同じ。cad-quickprops.js）。半径は下に入力欄がある
            html += `<div id="prop-calc" data-eid="${eid}">${_propCalcHtml(e)}</div>`;
        }
        
        // escapeHtml はグローバル版（cad-core.js 先頭付近で定義）を使う
        
        if(e.type === 'LINE') {
            const p1 = wcsToUcs(e.x1, e.y1); const p2 = wcsToUcs(e.x2, e.y2);
            html += `<div class="prop-row"><div class="prop-label">始点 X</div><input class="prop-val" type="number" step="any" value="${_propNum(p1.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'y1', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">始点 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(p1.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'x1', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">終点 X</div><input class="prop-val" type="number" step="any" value="${_propNum(p2.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'y2', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">終点 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(p2.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'x2', this.value, this)"></div>`;
        } else if(e.type === 'CIRCLE' || e.type === 'ARC') {
            const c = wcsToUcs(e.cx, e.cy);
            html += `<div class="prop-row"><div class="prop-label">中心 X</div><input class="prop-val" type="number" step="any" value="${_propNum(c.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'cy', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">中心 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(c.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'cx', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">半径</div><input class="prop-val" type="number" step="any" value="${_propNum(e.radius, 'len')}" onchange="changeEntityPropById(${eid}, 'radius', this.value, this)"></div>`;
        } else if(e.type === 'RECTANG') {
            const p1 = wcsToUcs(e.x1, e.y1); const p2 = wcsToUcs(e.x2, e.y2);
            html += `<div class="prop-row"><div class="prop-label">角1 X</div><input class="prop-val" type="number" step="any" value="${_propNum(p1.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'y1', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">角1 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(p1.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'x1', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">角2 X</div><input class="prop-val" type="number" step="any" value="${_propNum(p2.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'y2', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">角2 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(p2.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'x2', this.value, this)"></div>`;
        } else if(e.type === 'ELLIPSE') {
            const c = wcsToUcs(e.cx, e.cy);
            html += `<div class="prop-row"><div class="prop-label">中心 X</div><input class="prop-val" type="number" step="any" value="${_propNum(c.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'cy', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">中心 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(c.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'cx', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">X半径</div><input class="prop-val" type="number" step="any" value="${_propNum(e.rx, 'len')}" onchange="changeEntityPropById(${eid}, 'rx', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">Y半径</div><input class="prop-val" type="number" step="any" value="${_propNum(e.ry, 'len')}" onchange="changeEntityPropById(${eid}, 'ry', this.value, this)"></div>`;
        } else if(e.type === 'TEXT') {
            const p = wcsToUcs(e.x, e.y);
            html += `<div class="prop-row"><div class="prop-label">始点 X</div><input class="prop-val" type="number" step="any" value="${_propNum(p.y, 'coord')}" onchange="changeEntityPropById(${eid}, 'y', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">始点 Y</div><input class="prop-val" type="number" step="any" value="${_propNum(p.x, 'coord')}" onchange="changeEntityPropById(${eid}, 'x', this.value, this)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">テキスト</div><input class="prop-val" type="text" value="${escapeHtml(e.text)}" onchange="changeEntityPropById(${eid}, 'text', this.value)"></div>`;
            html += `<div class="prop-row"><div class="prop-label">高さ</div><input class="prop-val" type="number" step="any" value="${_propNum(e.height, 'len')}" onchange="changeEntityPropById(${eid}, 'height', this.value, this)"></div>`;
        } else if(e.type === 'HATCH') {
            html += `<div class="prop-row"><div class="prop-label">対象図形</div><input class="prop-val" type="text" value="${e.target.type}" readonly></div>`;
            html += `<div class="prop-row"><div class="prop-label" title="0 = べた塗り。大きいほど透ける">透過度（%）</div><input class="prop-val" type="number" step="5" min="0" max="90" title="0 = べた塗り。大きいほど透ける（0〜90）" value="${hatchTransp(e)}" onchange="changeEntityPropById(${eid}, 'transp', this.value, this)"></div>`;
        } else if(e.type === 'DIMENSION') {
            html += `<div class="prop-row"><div class="prop-label">種類</div><input class="prop-val" type="text" value="${e.subType}" readonly></div>`;
            html += `<div class="prop-row"><div class="prop-label">文字上書き</div><input class="prop-val" type="text" value="${escapeHtml(e.textOverride||'')}" placeholder="自動" onchange="changeEntityPropById(${eid}, 'textOverride', this.value)"></div>`;
        }
        p.innerHTML = html;
    } else {
        p.innerHTML = '<div style="color:#888; text-align:center; padding:20px 0;">図形が選択されていません</div>';
    }
    if(typeof updateSelectionBar === 'function') updateSelectionBar();
    if(typeof quickPropsUpdate === 'function') quickPropsUpdate(true); // 選んだ図形の内容のカード（cad-quickprops.js）
}

window.changeEntityPropById = function(id, prop, val, el) {
    const idx = entityIndexById(id);
    if(idx < 0) { if(typeof showToast === 'function') showToast('対象の図形が見つかりません（削除された可能性があります）'); updatePropertiesPanel(); return; }
    return window.changeEntityProp(idx, prop, val, el);
};
// el: 入力した欄（あれば、まちがいの理由を欄のそばに出し、打った字を残す）
window.changeEntityProp = function(idx, prop, val, el) {
    if(!entities[idx]) return;
    // 数の欄: 数でない値（空欄など）や、0 以下の長さ（半径・高さ）は受け付けず、欄を元の値に戻す
    // （以前は NaN やマイナスの半径がそのまま入り、図形が描けなくなった）
    if(!PROP_TEXT_KEYS.includes(prop)) {
        const num = parseFloat(typeof cogoHalfWidth === 'function' ? cogoHalfWidth(val) : val);
        const bad = !isFinite(num) ? '数を入れてください'
            : ((PROP_LENGTH_KEYS.includes(prop) || prop === 'ltScale') && num <= 0) ? '0 より大きい数を入れてください'
            : (prop === 'size' && (num < POINT_SIZE_MIN || num > POINT_SIZE_MAX)) ? `${POINT_SIZE_MIN}〜${POINT_SIZE_MAX} の数を入れてください（10 が標準）`
            : (prop === 'transp' && (num < 0 || num > HATCH_TRANSP_MAX)) ? `0〜${HATCH_TRANSP_MAX} の数を入れてください（0 = べた塗り）` : '';
        if(bad) {
            if(el && typeof fieldError === 'function') { fieldError(el, `${bad}（この欄はまだ変わっていません）`); return; }
            if(typeof showToast === 'function') showToast(`${bad}（元の値に戻しました）`, 2500);
            updatePropertiesPanel();
            return;
        }
        val = String(num);
    }
    saveUndo();
    if(prop==='color') {
        entities[idx].color = (val === '' || val === 'null' || val === null) ? null : val;
    }
    else if(prop==='text') entities[idx].text = val;
    else if(prop==='name' || prop==='num') {
        const e0 = entities[idx];
        e0[prop] = String(val === null || val === undefined ? '' : val).trim();
        if(prop === 'name' && e0.gid) {
            const lbl = entities.find(t => t && t.gid === e0.gid && t.ptLabel);
            if(lbl) { lbl.text = e0.name; delete lbl.bbox; }
        }
    }
    else if(prop==='z') {
        const zv = parseFloat(val);
        entities[idx].z = (val === '' || val === null || !isFinite(zv)) ? null : zv;
    }
    else if(prop==='textOverride') entities[idx].textOverride = val===''?null:val;
    else if(prop==='lt') { if(!val || String(val).toUpperCase() === 'BYLAYER') delete entities[idx].lt; else entities[idx].lt = String(val); } // 線種（空は画層に従う）
    else if(prop==='lw') { const w = Number(val); if(val === '' || val === null || !(w >= 0)) delete entities[idx].lw; else entities[idx].lw = w; } // 線の太さ（1/100 mm）
    else if(prop==='size') setPointSize(entities[idx], Number(val));
    else if(prop==='transp') setHatchTransp(entities[idx], Number(val));
    else if(prop==='hidden') { entities[idx].hidden = (val === 'true' || val === true); delete entities[idx].hiddenBy; } // 自分で切り替えた: 隠した理由は消す（v5.60.1）
    else {
        let num = parseFloat(val);
        // 座標・長さの欄は表示の単位（オプションの座標・長さの単位）で入るので、図面の単位に直す
        if(PROP_COORD_KEYS.includes(prop)) num = fromDisplayUnit(num, 'coord');
        else if(PROP_LENGTH_KEYS.includes(prop)) num = fromDisplayUnit(num, 'len');
        // UCSで入力された座標をWCSに変換して格納する
        // 回転UCSでは1成分の変更が両WCS成分に影響するため、ペア座標と合わせて変換する
        const pairMap = { x:['x','y'], y:['x','y'], x1:['x1','y1'], y1:['x1','y1'], x2:['x2','y2'], y2:['x2','y2'], cx:['cx','cy'], cy:['cx','cy'] };
        const pair = pairMap[prop];
        if(pair) {
            const [xk, yk] = pair;
            const e2 = entities[idx];
            const u = wcsToUcs(e2[xk], e2[yk]);
            if(prop === xk) u.x = num; else u.y = num;
            const w = ucsToWcs(u.x, u.y);
            e2[xk] = w.x; e2[yk] = w.y;
        } else {
            entities[idx][prop] = num;
        }
    }
    delete entities[idx].bbox; // 座標・寸法が変わった可能性があるのでbboxを再計算させる
    _bumpGeomEpoch();
    _propCalcRefresh(entities[idx]);
    render();
};

// 交差・範囲選択モードの切り替え
window.toggleAreaSelect = function() {
    window.areaSelectEnabled = !window.areaSelectEnabled;
    const btn = document.getElementById('btn-area-select');
    if(btn) {
        btn.className = window.areaSelectEnabled ? 'status-btn active' : 'status-btn';
        // 初めの表示（範囲: OFF）とそろえる。「: ON／OFF」はスマホの幅では隠す（入・切は色で分かる。座標に場所を譲る。v5.57）
        btn.innerHTML = '範囲<span class="sb-state">: ' + (window.areaSelectEnabled ? 'ON' : 'OFF') + '</span>';
        btn.setAttribute('aria-pressed', String(!!window.areaSelectEnabled));
    }
    addCommandLog(`-> 交差選択（範囲選択）: ${window.areaSelectEnabled ? 'ON' : 'OFF'}`);
};

// UI連携関数(グローバル)
window.toggleOrtho = function() {
    orthoMode = !orthoMode;
    const btn = document.getElementById('btn-ortho');
    if(btn) { btn.className = orthoMode ? 'status-btn active' : 'status-btn'; btn.setAttribute('aria-pressed', String(!!orthoMode)); }
    addCommandLog(`-> 直交モード: ${orthoMode?'ON':'OFF'}`);
    render();
};
window.toggleOsnapMain = function() {
    osnapState.main = !osnapState.main;
    const btn = document.getElementById('btn-osnap');
    if(btn) { btn.className = osnapState.main ? 'status-btn active' : 'status-btn'; btn.setAttribute('aria-pressed', String(!!osnapState.main)); }
    addCommandLog(`-> OSNAP: ${osnapState.main?'ON':'OFF'}`);
    render();
};
window.toggleOsnapPanel = function(e) {
    const p = document.getElementById('osnap-panel');
    if(!p) return;
    if(p.style.display === 'block') {
        p.style.display = 'none';
    } else {
        p.style.display = 'block';
        if(e && e.target) {
            const rect = e.target.getBoundingClientRect();
            // ふつうはボタンの上に開く。上が狭く下のほうが広いとき（スマホを横にした全画面では、ボタンが画面の上のほうにある）は下に開く（v5.63.1）。
            // 高さは空いている所まで（余白・枠を含む。中身はスクロール）
            const up = rect.top - 10, down = window.innerHeight - rect.bottom - 10;
            const above = up >= 240 || up >= down;
            p.style.bottom = above ? (window.innerHeight - rect.top + 5) + 'px' : 'auto';
            p.style.top = above ? 'auto' : (rect.bottom + 5) + 'px';
            p.style.maxHeight = Math.max(80, above ? up : down) + 'px';
            let leftPos = rect.left - 60; // ボタンより少し左側を基準
            // 画面の左右どちらにもはみ出さないよう調整（パネルの幅は中身で決まる）
            leftPos = Math.min(leftPos, window.innerWidth - p.offsetWidth - 5);
            if(leftPos < 5) leftPos = 5;
            p.style.left = leftPos + 'px';
            p.style.right = 'auto';
        } else {
            p.style.bottom = '60px';
            p.style.top = 'auto';
            p.style.left = '10px';
            p.style.right = 'auto';
        }
    }
};

// 画層の色を変える（プロパティ欄・画層一括管理の色の欄）。上のバーの作図画層の色・画層一括管理の一覧も合わせる
window.changeLayerColorGlobal = function(layerId, color) {
    if(layers[layerId]) {
        saveUndo();
        layers[layerId].color = color;
        addCommandLog(`-> 画層「${layers[layerId].name}」の色を ${color} に変更しました`);
        render();
        updatePropertiesPanel();
        if(String(layerId) === String(currentLayerIndex)) updateLayerColorDisplay();
        updateLayerPanel(); // 画層一括管理の一覧も描き直す
    }
};
