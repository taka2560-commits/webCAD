// ===== Web CAD 右クリックメニュー（PC だけ）=====
// cad-ctxmenu.js - AutoCAD のような、図面の右クリックメニュー（v5.64）。マウスのある PC だけ（タッチの長押しでは出さない）。
//   何もしていないとき: 直前のコマンドの繰り返し・最近のコマンド・元に戻す・全体表示・クイック選択・文字の検索・オプション
//   図形を選んでいるとき: 移動・複写・回転・鏡像・尺度・削除・グループ化・類似選択・プロパティコピー・隠す・選択解除
//     （選んでいない図形の上で右クリックすると、その図形を選んでから出す）
//   コマンドの途中: 終える（Enter）・キャンセル・1点戻す・閉じて終える・スナップ（次の1点だけ）。Shift＋右クリックは、スナップだけ
// 項目の (Y) などは、メニューを出したまま押すキー（v5.71）。日本語版 AutoCAD の右クリックと同じ字: 移動 M・複写 Y・回転 O・尺度変更 L・削除 E・類似選択 T・選択解除 A・繰り返し R
// オプション「右クリック（PC）」: メニュー（初め）・作図中はすぐ終了（何もしていないときだけメニュー）・メニューなし（今までどおり）
const CTX_RECENT_MAX = 5;
const CTX_CMD_LABELS = {
    L: '線分', LINE: '線分', PL: 'ポリライン', PLINE: 'ポリライン', C: '円', CIRCLE: '円', A: '円弧', ARC: '円弧', REC: '長方形', RECTANG: '長方形', EL: '楕円', ELLIPSE: '楕円',
    T: '文字', TEXT: '文字', PO: '点', POINT: '点', H: 'ハッチング', HATCH: 'ハッチング', LE: '引出線', LEADER: '引出線',
    M: '移動', MOVE: '移動', CO: '複写', COPY: '複写', RO: '回転', ROTATE: '回転', MI: '鏡像', MIRROR: '鏡像', SC: '尺度変更', SCALE: '尺度変更', AR: '配列', ARRAY: '配列',
    J: '結合', JOIN: '結合', E: '削除', ERASE: '削除', O: 'オフセット', OFFSET: 'オフセット', TR: 'トリム', TRIM: 'トリム', EX: '延長', EXTEND: '延長', F: 'フィレット', FILLET: 'フィレット',
    S: 'ストレッチ', STRETCH: 'ストレッチ', MA: 'プロパティコピー', MATCHPROP: 'プロパティコピー', CH: '一括変更', PR: '一括変更', CHPROP: '一括変更', PROPERTIES: '一括変更', QS: 'クイック選択', QSELECT: 'クイック選択', FIND: '文字の検索・置換',
    DI: '距離', DIST: '距離', DIM: '寸法', DLI: '長さ寸法', DAL: '平行寸法', DAN: '角度寸法', DRA: '半径寸法', COGO: '測量計算', STA: '測点と離れ', STATION: '測点と離れ',
    CMP: '設計と実測', COMPARE: '設計と実測', HALIGN: '張り合わせ', AL: '張り合わせ', ALIGN: '張り合わせ', LA: '画層', LAYER: '画層', PRINT: '印刷', PLOT: '印刷',
};
// 繰り返しに入れないもの（取り消し・表示だけ・選択だけのもの）
const CTX_NO_REPEAT = new Set(['CANCEL', 'U', 'UNDO', 'REDO', 'Z', 'ZOOM', 'ZE', 'ZA', 'RE', 'REGEN', 'SS', 'SELECTSIMILAR', 'SIMILAR', 'SHOWALL', 'ISOLATE', 'ISOLATEOBJECTS', 'UNISOLATE', 'UNISOLATEOBJECTS', 'SAVE', 'QSAVE', 'HELP', 'FAV']);
const _ctx = { el: null, recent: [], pending: null, down: null, downAt: 0, touchAt: 0, items: [] };

// PC（マウスがあって、指で触る画面ではない）か
function ctxMenuIsPc() {
    try { return typeof window.matchMedia === 'function' && window.matchMedia('(hover: hover) and (pointer: fine)').matches; } catch { return false; }
}
function _ctxPref() { return (typeof displayPref === 'function' && displayPref('rclick')) || 'menu'; }
// この右クリックで、メニューを出すか（出さないときは、今までどおりの動き＝コマンドを終える）
function ctxMenuWants(ev) {
    const pref = _ctxPref();
    if(pref === 'off' || !ctxMenuIsPc()) return false;
    if(ev && ev.pointerType && ev.pointerType !== 'mouse') return false;          // タッチ・ペンの長押し
    if(Date.now() - _ctx.touchAt < 1200) return false;                              // 指で触った直後（長押しのメニュー）
    if(typeof layoutActive === 'function' && layoutActive()) return false;         // レイアウトの画面は見るだけ
    if(pref === 'quick' && cmdState.mode !== 'IDLE') return false;                  // 作図中はすぐ終了
    return true;
}
// マウスの右ボタンを押したとき（cad-input.js）。true なら、今までの動き（終了）をしない
function ctxMenuDown(ev) {
    _ctx.down = ctxMenuWants(ev); _ctx.downAt = Date.now();
    return _ctx.down;
}
// contextmenu のとき（cad-input.js）。メニューを出したら true
function ctxMenuOpenFromEvent(ev) {
    // 直前の右ボタンで決めたことに合わせる（「作図中はすぐ終了」で終えた直後に、何もしていないときのメニューを出さない）
    const wants = (Date.now() - _ctx.downAt < 1500 && _ctx.down !== null) ? _ctx.down : ctxMenuWants(ev);
    _ctx.down = null;
    if(!wants) return false;
    ctxMenuOpen(ev.clientX, ev.clientY, { snapOnly: !!ev.shiftKey });
    return true;
}

function _ctxSelection() {
    const sel = (cmdState.selectedIndices || []).slice();
    if(!sel.length && cmdState.highlightIdx >= 0) sel.push(cmdState.highlightIdx);
    return sel;
}
function _ctxCmdLabel(cmd) { return CTX_CMD_LABELS[cmd] ? `${CTX_CMD_LABELS[cmd]}（${cmd}）` : cmd; }
// スナップのキー（AutoCAD の Shift＋右クリックと同じ字）
const CTX_SNAP_KEYS = { end: 'E', mid: 'M', int: 'I', ext: 'X', cen: 'C', qua: 'Q', tan: 'G', perp: 'P', node: 'D', ins: 'S', near: 'R' };
function _ctxSnapItems(keys) {
    const list = (typeof SNAP_TYPES !== 'undefined' ? SNAP_TYPES : []).map((t) => ({ label: t.label, key: keys ? CTX_SNAP_KEYS[t.key] : '', run: () => window.setSnapOverride(t.key) }));
    if(typeof window.startMid2P === 'function') list.push({ label: '2点の中点', key: keys ? 'T' : '', run: () => window.startMid2P() });
    return list;
}
// 今の様子に合ったメニューの中身。[{ label, hint, run, disabled, danger } | 'sep' | { head } | { grid: [{ label, run }] }]
function ctxMenuItems(opt) {
    const o = opt || {}, m = cmdState.mode, items = [];
    if(m !== 'IDLE') {
        if(!o.snapOnly) {
            if(m === 'WAITING_LINE_P2') {
                items.push({ label: '線分を終える', key: 'E', hint: 'Enter', run: () => { resetCommand(); addCommandLog('-> LINE終了'); } });
                if((cmdState.lineIds || []).length >= 2 && pcOn()) items.push({ label: '閉じて終える', hint: 'C', run: () => processCommand('C') });
            }
            else if(m === 'WAITING_PLINE_NEXT') {
                items.push({ label: 'ポリラインを終える', key: 'E', hint: 'Enter', run: () => finishPline(false) });
                if((cmdState.points || []).length >= 3) items.push({ label: '閉じて終える', hint: 'C', run: () => finishPline(true) });
            }
            else if(m === 'WAITING_DIMCOGO_AREA') items.push({ label: 'ここまでの点で求積する', key: 'E', hint: 'Enter', run: () => processCommand('CANCEL') });
            else if(m === 'WAITING_LAYOFF_TOUCH') items.push({ label: '☑ 確定（選んだ画層を非表示）', key: 'E', hint: 'Enter', run: () => layoffConfirm() });
            else if(pcEnterEnds(m)) items.push({ label: '終える', key: 'E', hint: 'Enter', run: () => { resetCommand(); addCommandLog('-> 終了'); } });
            if(['WAITING_LINE_P2', 'WAITING_PLINE_NEXT', 'WAITING_DIMCOGO_AREA'].includes(m) || (typeof _alignPicking === 'function' && _alignPicking()))
                items.push({ label: '1点戻す', key: 'U', hint: 'Ctrl+Z', run: () => { if(typeof lineUndoStep === 'function') lineUndoStep(); render(); } });
            items.push({ label: 'キャンセル', key: 'C', hint: 'Esc', run: () => { addCommandLog('* キャンセル *'); processCommand('CANCEL'); } });
            items.push('sep');
        }
        items.push({ head: 'スナップ（次の1点だけ）' });
        items.push({ grid: _ctxSnapItems(!!o.snapOnly) });
        if(!o.snapOnly) { items.push('sep'); items.push({ label: '全体表示', key: 'Z', run: () => zoomExtents() }); }
        return items;
    }
    const sel = _ctxSelection();
    if(sel.length) {
        const cmdItem = (label, cmd, hint, key, danger) => ({ label, key, hint: hint || cmd, danger: !!danger, run: () => issueCommand(cmd) });
        items.push({ head: `${sel.length}個を選択中` });
        const again = _ctx.recent[0];
        if(again) items.push({ label: `繰り返し: ${_ctxCmdLabel(again)}`, key: 'R', run: () => issueCommand(again) }, 'sep');
        items.push(cmdItem('移動', 'MOVE', 'M', 'M'), cmdItem('複写', 'COPY', 'CO', 'Y'), cmdItem('回転', 'ROTATE', 'RO', 'O'), cmdItem('尺度変更', 'SCALE', 'SC', 'L'), cmdItem('鏡像', 'MIRROR', 'MI'), cmdItem('配列', 'ARRAY', 'AR'));
        if(pcOn()) items.push({ label: 'クリップボードにコピー', hint: 'Ctrl+C', run: () => pcClipCopy(false) });
        items.push('sep');
        const grouped = sel.some((i) => entities[i] && entities[i].gid);
        items.push({ label: grouped && sel.every((i) => entities[i] && entities[i].gid) ? 'グループ解除' : 'グループ化', key: 'G', run: () => window.toggleGroupOfSelection(), disabled: sel.length < 2 && !grouped });
        items.push({ label: '一括変更（色・画層・線種…）', key: 'S', hint: 'CH', run: () => window.showBulkPanel() });
        items.push({ label: '似た図形をぜんぶ一括変更…', run: () => window.showBulkPanel(true) });
        items.push({ label: '類似選択（同じ種類・画層）', key: 'T', hint: 'SS', run: () => window.selectSimilar() });
        items.push({ label: 'プロパティコピー', hint: 'MA', run: () => issueCommand('MATCHPROP'), disabled: sel.length !== 1 });
        items.push({ label: '隠す', key: 'H', run: () => window.hideSelectedEntities() });
        items.push({ label: 'これだけ表示', key: 'I', run: () => window.bulkIsolate() });
        items.push({ label: '選択へズーム', key: 'Z', run: () => window.zoomToSelection() });
        items.push('sep');
        items.push(cmdItem('削除', 'ERASE', 'Del', 'E', true));
        items.push({ label: '選択解除', key: 'A', hint: 'Esc', run: () => { clearSelection(); if(typeof updateSelectionBar === 'function') updateSelectionBar(); render(); } });
        return items;
    }
    const last = _ctx.recent[0];
    items.push({ label: last ? `繰り返し: ${_ctxCmdLabel(last)}` : '繰り返し（まだコマンドを使っていません）', key: 'R', disabled: !last, run: () => issueCommand(last) });
    if(_ctx.recent.length > 1) {
        items.push({ head: '最近のコマンド' });
        _ctx.recent.slice(1).forEach((c) => items.push({ label: _ctxCmdLabel(c), run: () => issueCommand(c) }));
    }
    items.push('sep');
    if(_pc.clip && pcOn()) items.push({ label: '貼り付け', key: 'P', hint: 'Ctrl+V', run: () => pcPasteStart() }, { label: '元の座標に貼り付け', key: 'D', run: () => pcPasteOriginal() }, 'sep');
    items.push({ label: '元に戻す', key: 'U', hint: 'Ctrl+Z', run: () => undo(), disabled: typeof undoStack !== 'undefined' && !undoStack.length });
    items.push({ label: 'やり直し', hint: 'Ctrl+Y', run: () => redo(), disabled: typeof redoStack !== 'undefined' && !redoStack.length });
    items.push('sep');
    if(_bulkIsoCount()) items.push({ label: '「これだけ表示」を戻す', run: () => window.bulkUnisolate() });
    items.push({ label: '全体表示', key: 'Z', run: () => zoomExtents() });
    items.push({ label: 'クイック選択…', key: 'Q', hint: 'QS', run: () => issueCommand('QSELECT') });
    items.push({ label: '文字の検索・置換…', key: 'F', hint: 'FIND', run: () => issueCommand('FIND') });
    items.push({ label: 'ストレッチ', hint: 'S', run: () => issueCommand('STRETCH') });
    items.push('sep');
    items.push({ label: 'オプション…', key: 'O', run: () => showOptionsPanel() });
    return items;
}

function ctxMenuClose() {
    const el = _ctx.el;
    if(!el || el.hidden) return;
    el.hidden = true; el.innerHTML = ''; _ctx.items = [];
}
function ctxMenuIsOpen() { return !!(_ctx.el && !_ctx.el.hidden); }
function _ctxRun(i) {
    const it = _ctx.items[i];
    ctxMenuClose();
    if(it && !it.disabled && typeof it.run === 'function') it.run();
    if(typeof updateSelectionBar === 'function') updateSelectionBar();
}
function _ctxEnsureEl() {
    if(_ctx.el) return _ctx.el;
    const el = document.createElement('div');
    _ctx.el = el;
    el.id = 'ctx-menu'; el.className = 'ctx-menu'; el.hidden = true;
    el.setAttribute('role', 'menu'); el.setAttribute('aria-label', '右クリックメニュー'); el.tabIndex = -1;
    el.addEventListener('click', (ev) => { const b = ev.target.closest('[data-ctx]'); if(b) _ctxRun(Number(b.dataset.ctx)); });
    el.addEventListener('contextmenu', (ev) => ev.preventDefault());
    const onKey = (ev) => {
        const btns = [...el.querySelectorAll('button[data-ctx]:not(:disabled)')], cur = btns.indexOf(document.activeElement);
        // 項目のキー（移動 M・複写 Y など）。日本語入力のままでも、押したキーの場所で見る
        const letter = ev.ctrlKey || ev.altKey || ev.metaKey ? '' : /^[a-z]$/i.test(ev.key || '') ? ev.key.toUpperCase() : /^Key[A-Z]$/.test(ev.code || '') ? ev.code.slice(3) : '';
        const hit = letter ? _ctx.items.findIndex((it) => it.key === letter && !it.disabled) : -1;
        if(hit >= 0) { ev.preventDefault(); ev.stopPropagation(); if(!ev.repeat) _ctxRun(hit); return; }
        const go = (k) => { if(btns.length) btns[(k + btns.length) % btns.length].focus(); };
        if(ev.key === 'Escape') { ctxMenuClose(); }
        else if(ev.key === 'ArrowDown') go(cur + 1);
        else if(ev.key === 'ArrowUp') go(cur < 0 ? btns.length - 1 : cur - 1);
        else if(ev.key === 'Home') go(0);
        else if(ev.key === 'End') go(btns.length - 1);
        else if(ev.key === 'Tab') { ctxMenuClose(); return; }
        else { if(ev.key && ev.key.length === 1 && ev.key !== ' ') ctxMenuClose(); return; } // Enter・スペースは、ボタンの既定の動き（押す）に任せる。文字を打ったら閉じる（コマンド欄へ）
        ev.preventDefault(); ev.stopPropagation();
    };
    el.addEventListener('keydown', onKey);
    // メニューの見出しを押したときなど、フォーカスがメニューの外にあっても、キーはメニューが受ける（v5.71）
    document.addEventListener('keydown', (ev) => {
        if(!ctxMenuIsOpen() || el.contains(ev.target)) return;
        if(ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); el.focus({ preventScroll: true }); return; }
        onKey(ev);
    }, true);
    document.body.appendChild(el);
    // メニューの外を押した・回した・画面が変わったら閉じる
    document.addEventListener('mousedown', (ev) => { if(ctxMenuIsOpen() && !el.contains(ev.target)) ctxMenuClose(); }, true);
    document.addEventListener('touchstart', (ev) => { if(ctxMenuIsOpen() && !el.contains(ev.target)) ctxMenuClose(); }, { capture: true, passive: true });
    document.addEventListener('wheel', (ev) => { if(ctxMenuIsOpen() && !el.contains(ev.target)) ctxMenuClose(); }, { capture: true, passive: true });
    window.addEventListener('resize', ctxMenuClose);
    window.addEventListener('blur', ctxMenuClose);
    return el;
}
// メニューを出す（x, y: 画面の位置）。opt.snapOnly: スナップだけ
function ctxMenuOpen(x, y, opt) {
    const o = opt || {};
    // 選んでいない図形の上なら、その図形を選んでから（何もしていないときだけ）
    if(cmdState.mode === 'IDLE' && typeof hitTestEntity === 'function') {
        const idx = hitTestEntity(mouse.screenX, mouse.screenY);
        if(idx >= 0 && !_ctxSelection().includes(idx)) {
            const members = window.groupSelectEnabled ? groupMembersOf(entities[idx]) : [];
            cmdState.highlightIdx = idx; cmdState.selectedIndices = members.length > 1 ? members : [];
            if(typeof updatePropertiesPanel === 'function') updatePropertiesPanel();
            if(typeof updateSelectionBar === 'function') updateSelectionBar();
            render();
        }
    }
    const items = ctxMenuItems(o), el = _ctxEnsureEl(), flat = [];
    const btn = (it, cls) => { flat.push(it); return `<button type="button" role="menuitem" class="${cls}${it.danger ? ' danger' : ''}" data-ctx="${flat.length - 1}" ${it.disabled ? 'disabled' : ''} ${it.key ? `aria-keyshortcuts="${it.key}"` : ''}><span class="ctx-label">${escapeHtml(it.label)}${it.key ? `<span class="ctx-key">(<u>${it.key}</u>)</span>` : ''}</span>${it.hint ? `<span class="ctx-hint">${escapeHtml(it.hint)}</span>` : ''}</button>`; };
    el.innerHTML = items.map((it) => {
        if(it === 'sep') return '<div class="ctx-sep" role="separator"></div>';
        if(it.head) return `<div class="ctx-head">${escapeHtml(it.head)}</div>`;
        if(it.grid) return `<div class="ctx-grid">${it.grid.map((g) => btn(g, 'ctx-chip')).join('')}</div>`;
        return btn(it, 'ctx-item');
    }).join('');
    _ctx.items = flat;
    el.hidden = false;
    // 画面からはみ出さない所に置く
    const w = el.offsetWidth || 220, h = el.offsetHeight || 300, vw = window.innerWidth || 1024, vh = window.innerHeight || 768;
    el.style.left = Math.max(4, Math.min(x, vw - w - 4)) + 'px';
    el.style.top = Math.max(4, Math.min(y, vh - h - 4)) + 'px';
    el.focus({ preventScroll: true });
}
// 最近使ったコマンド（新しい順）
function ctxRecent() { return _ctx.recent.slice(); }
// 指で触った時刻は、初めから覚える（メニューを一度も開いていなくても、長押しの contextmenu でメニューを出さない）
if(typeof document !== 'undefined') document.addEventListener('touchstart', () => { _ctx.touchAt = Date.now(); }, { capture: true, passive: true });

cmdExtRegister({
    // 使ったコマンドを覚える（何もしていないときに始めたものだけ。途中の「C」「3P」などは数えない）
    seen(cmd) {
        _ctx.pending = null;
        if(ctxMenuIsOpen()) ctxMenuClose();
        if(cmdState.mode !== 'IDLE' || !/^[A-Z][A-Z0-9]*$/.test(cmd) || CTX_NO_REPEAT.has(cmd)) return;
        _ctx.pending = _ctx.recent.slice();
        const label = CTX_CMD_LABELS[cmd] || cmd;
        _ctx.recent = [cmd].concat(_ctx.recent.filter((c) => (CTX_CMD_LABELS[c] || c) !== label)).slice(0, CTX_RECENT_MAX);
    },
    // 打ち間違い（不明なコマンド）は覚えない
    unknown() { if(_ctx.pending) { _ctx.recent = _ctx.pending; _ctx.pending = null; } },
    drawingReset() { ctxMenuClose(); },
});
