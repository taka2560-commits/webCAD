// ===== Web CAD PC の操作を AutoCAD に寄せる（v5.71）=====
// cad-pc.js - マウスのある PC だけ。スマホ・タブレットの操作は変えない（pcOn が false のとき、どの関数も何もしない）。
//   選ぶ:     クリックで足す・Shift＋クリックで外す。空いた所から2回クリック（またはドラッグ）で窓選択・交差選択
//   先に命令: 移動・複写・削除・回転・鏡像・尺度変更・配列は「図形を選ぶ → Enter（右クリック）→ 基点」。複写は続けて置ける
//   キー:     Enter・スペース＝決定／直前のコマンド、Delete、Ctrl+A・C・X・V・S・O・P・F、↑↓＝前に打った字、Esc＝選択をやめる
//   数:       カーソルの向き＋長さだけ、@長さ<角度（右が 0°・左回り）、回転の角度、線分の C（閉じる）
//   そのほか: 中ボタンのダブルクリックで全体、文字のダブルクリックで書き直し、Z（窓ズーム・前の表示）、ファイルを図面に落として開く
// オプション「PC の操作」を「今まで」にすると、すべて切れる。
const PC_SELECT = 'WAITING_PC_SELECT', PC_ZOOM = 'WAITING_PC_ZOOM', PC_PASTE = 'WAITING_PC_PASTE';
const PC_DBL_MS = 400, PC_DBL_PX = 6, PC_DRAG_PX = 5, PC_HIST_MAX = 50, PC_PREVIEW_MAX = 300;
// 図形を選んでから進むコマンド: 打つ字 → [本当の名前, 名前]
const PC_SELECT_CMDS = {};
[['MOVE', '移動', 'M'], ['COPY', '複写', 'CO', 'CP'], ['ERASE', '削除', 'E'], ['ROTATE', '回転', 'RO'], ['MIRROR', '鏡像', 'MI'], ['SCALE', '尺度変更', 'SC'], ['ARRAY', '配列', 'AR'], ['GROUP', 'グループ化', 'G'], ['EXPLODE', '分解', 'X', 'UNGROUP']]
    .forEach(([name, label, ...alias]) => [name, ...alias].forEach((a) => { PC_SELECT_CMDS[a] = [name, label]; }));
// 長さだけ打つと、カーソルの向きにその長さだけ進む段階
const PC_DISTANCE_MODES = new Set(['WAITING_LINE_P2', 'WAITING_PLINE_NEXT', 'WAITING_MOVE_DEST', 'WAITING_COPY_DEST', 'WAITING_STRETCH_DEST', 'WAITING_GRIP_DEST', 'WAITING_MIRROR_P2', 'WAITING_ARC_P2', 'WAITING_ARC_P3', PC_PASTE]);
// Enter・スペース・右クリックで終える段階
const PC_END_MODES = new Set(['WAITING_COPY_DEST', 'WAITING_MOVE_SELECT', 'WAITING_COPY_SELECT', 'WAITING_ERASE_SELECT', 'WAITING_ROTATE_SELECT', 'WAITING_OFFSET_SELECT', 'WAITING_OFFSET_SIDE', 'WAITING_FILLET_SELECT',
    'WAITING_BREAK_SELECT', 'WAITING_TRIM', 'WAITING_EXTEND', 'WAITING_CIRCLE_CENTER', 'WAITING_TEXT_PLACE', 'WAITING_POINT_PLACE', 'WAITING_MATCH_DST', 'WAITING_DIMCONT_NEXT', PC_ZOOM]);
const _pc = {
    win: null,      // 2回クリックの窓 { wx, wy（始めの角。図面の座標）, sub（Shift: 外す）, open（1回目を離したあと）}
    eatUp: false, eatCtx: 0, mid: null, trimFresh: false,
    prev: [],       // 前に選んだ図形の id（P）
    hist: [], histAt: 0, clip: null, viewPrev: null, edit: null,
};

// 今、PC の操作（AutoCAD 風）が効くか
function pcOn() {
    return displayPref('pcOps') !== false && ctxMenuIsPc() && !document.body.classList.contains('fullscreen-mode') && !layoutActive();
}
function _pcMouseOk() { return pcOn() && Date.now() - _ctx.touchAt > 1200; } // 指で触った直後の疑似マウスは今までどおり
function _pcIsDrawing(e) { return !!e && e.type !== 'PIN' && _selVisible(e); }

// ===================== 選ぶ =====================
function _pcSelection() { return _ctxSelection().filter((i) => entities[i]); }
function pcSetSelection(idxs, tapped) {
    const one = idxs.length === 1 && cmdState.mode === 'IDLE'; // 1つだけなら、タップで選んだときと同じ形（グリップが出る）
    cmdState.selectedIndices = one ? [] : idxs;
    cmdState.highlightIdx = idxs.length ? (tapped !== undefined && idxs.includes(tapped) ? tapped : idxs[idxs.length - 1]) : -1;
    if(tapped !== undefined) _selTapSerial = _selSerial;
    if(idxs.length) _pc.prev = idxs.map((i) => _idOf(entities[i]));
    if(cmdState.mode === PC_SELECT) _pcSelectPrompt();
    updatePropertiesPanel();
    updateSelectionBar();
    render();
}
function _pcMembers(i) {
    const m = window.groupSelectEnabled ? groupMembersOf(entities[i]) : [];
    return m.length > 1 ? m : [i];
}
function _pcMerge(idxs, remove) {
    const cur = new Set(_pcSelection());
    idxs.forEach((i) => { if(remove) cur.delete(i); else cur.add(i); });
    return [...cur];
}
// 線分が四角（画面の座標）に入る・横切るか
function pcSegHitsRect(ax, ay, bx, by, R) {
    let t0 = 0, t1 = 1;
    const dx = bx - ax, dy = by - ay;
    for(const [p, q] of [[-dx, ax - R.x0], [dx, R.x1 - ax], [-dy, ay - R.y0], [dy, R.y1 - ay]]) {
        if(p === 0) { if(q < 0) return false; continue; }
        const r = q / p;
        if(p < 0) { if(r > t1) return false; if(r > t0) t0 = r; } else { if(r < t0) return false; if(r < t1) t1 = r; }
    }
    return t0 <= t1;
}
// 円・円弧が四角に触れるか（四角の中に端がある、または四角の辺と交わる）
function _pcArcHitsRect(e, R) {
    const c = wcsToScreen(e.cx, e.cy), r = e.radius * view.scale, inside = (p) => p.x >= R.x0 && p.x <= R.x1 && p.y >= R.y0 && p.y <= R.y1;
    const arc = e.type === 'ARC';
    const at = (a) => wcsToScreen(e.cx + e.radius * Math.cos(a), e.cy + e.radius * Math.sin(a));
    if(inside(at(arc ? e.startAngle : 0)) || (arc && inside(at(e.endAngle)))) return true;
    const E = [[R.x0, R.y0, R.x1, R.y0], [R.x1, R.y0, R.x1, R.y1], [R.x1, R.y1, R.x0, R.y1], [R.x0, R.y1, R.x0, R.y0]];
    return E.some((s) => intersectSegCircle(s[0], s[1], s[2], s[3], c.x, c.y, r).some((p) => {
        if(!arc) return true;
        const w = screenToWcs(p.x, p.y), a = Math.atan2(w.y - e.cy, w.x - e.cx);
        return e.counterclockwise !== false ? isAngleBetweenCCW(a, e.startAngle, e.endAngle) : isAngleBetweenCCW(a, e.endAngle, e.startAngle);
    }));
}
// 交差選択: 図形の線が四角に触れるか（外枠どうしではなく、本当の線で見る。文字・寸法・点・塗りつぶしは外枠）
function pcTouchesRect(e, R, box) {
    if(!box || box.maxX < R.x0 || box.minX > R.x1 || box.maxY < R.y0 || box.minY > R.y1) return false;
    if(box.minX >= R.x0 && box.maxX <= R.x1 && box.minY >= R.y0 && box.maxY <= R.y1) return true;
    let P, closed = false;
    if(e.type === 'LINE') P = [{ x: e.x1, y: e.y1 }, { x: e.x2, y: e.y2 }];
    else if(e.type === 'RECTANG') { P = _editRectPoints(e); closed = true; }
    else if(e.type === 'PLINE') { P = e.points || []; closed = !!e.closed; }
    else if(e.type === 'ELLIPSE') { P = []; closed = true; for(let i = 0; i < 90; i++) P.push(_ellPt(e, i * Math.PI / 45)); }
    else if(e.type === 'CIRCLE' || e.type === 'ARC') return _pcArcHitsRect(e, R);
    else return true;
    const S = P.map((p) => wcsToScreen(p.x, p.y)), n = S.length;
    if(n === 1) return true;
    for(let i = 0; i < (closed ? n : n - 1); i++) { const a = S[i], b = S[(i + 1) % n]; if(pcSegHitsRect(a.x, a.y, b.x, b.y, R)) return true; }
    return false;
}
// 窓（左→右: すっかり入った図形）・交差（右→左: 触れた図形）に当たる図形。まとまり（ブロック・グループ）は1つの図形として見る
function pcIndexesInWindow(sx, sy, ex, ey) {
    const isWindow = ex >= sx, R = { x0: Math.min(sx, ex), y0: Math.min(sy, ey), x1: Math.max(sx, ex), y1: Math.max(sy, ey) };
    const units = new Map();
    entities.forEach((e, i) => {
        if(!_pcIsDrawing(e)) return;
        const key = window.groupSelectEnabled && e.ogid ? 'o:' + e.ogid : window.groupSelectEnabled && e.gid ? 'g:' + e.gid : i;
        const b = window._entityScreenBBox(e);
        if(!b) return;
        const hit = isWindow ? (b.minX >= R.x0 && b.maxX <= R.x1 && b.minY >= R.y0 && b.maxY <= R.y1) : pcTouchesRect(e, R, b);
        const u = units.get(key) || { list: [], all: true, any: false };
        u.list.push(i); u.all = u.all && hit; u.any = u.any || hit;
        units.set(key, u);
    });
    const out = [];
    units.forEach((u) => { if(isWindow ? u.all : u.any) out.push(...u.list); });
    return out;
}

// ===== 2回クリックの窓 =====
function _pcWinBegin(sub) {
    _pc.win = { wx: mouse.wcsX, wy: mouse.wcsY, sub: !!sub, open: false, mode: cmdState.mode };
    mouse.isSelecting = true; mouse.selStartX = mouse.screenX; mouse.selStartY = mouse.screenY;
    renderOverlay();
}
// 窓の始めの角を、今の表示に合わせる（途中でホイールの拡大・移動をしても、図面の同じ所から）。描く前にも呼ぶ（cad-render.js）
function pcWindowAnchor() {
    if(!_pc.win) return;
    const s = wcsToScreen(_pc.win.wx, _pc.win.wy);
    mouse.selStartX = s.x; mouse.selStartY = s.y;
}
function pcWinCancel() {
    if(!_pc.win) return false;
    _pc.win = null; mouse.isSelecting = false;
    renderOverlay();
    return true;
}
function _pcWinFinish() {
    const w = _pc.win; if(!w) return;
    pcWindowAnchor();
    const sx = mouse.selStartX, sy = mouse.selStartY, ex = mouse.screenX, ey = mouse.screenY;
    _pc.win = null; mouse.isSelecting = false;
    if(Math.abs(ex - sx) < 2 || Math.abs(ey - sy) < 2) { render(); return; } // 同じ所をもう一度押した: 窓をやめる
    if(cmdState.mode === PC_ZOOM) { pcZoomWindow(sx, sy, ex, ey); return; }
    if(cmdState.mode !== 'IDLE' && cmdState.mode !== PC_SELECT) { window._cadPerformSelection(sx, sy, ex, ey); return; } // ほかのコマンドの図形を選ぶ段階
    const idxs = pcIndexesInWindow(sx, sy, ex, ey), sel = _pcMerge(idxs, w.sub);
    addCommandLog(`-> ${idxs.length}個を${w.sub ? '選択から外しました' : '選択'}（${ex >= sx ? '窓選択' : '交差選択'}）。計 ${sel.length}個`);
    pcSetSelection(sel);
}

// ===== マウス（cad-input.js から。true なら、今までの動きをしない）=====
// 中ボタン・右ボタン
function pcMouseDownOther(ev) {
    if(ev.button === 1) {
        const p = _pc.mid, now = Date.now();
        _pc.mid = { t: now, x: ev.clientX, y: ev.clientY };
        if(!p || now - p.t > PC_DBL_MS || Math.hypot(ev.clientX - p.x, ev.clientY - p.y) > PC_DBL_PX || !_pcMouseOk()) return false;
        _pc.mid = null; ev.preventDefault();
        pcViewRemember(); zoomExtents();
        return true;
    }
    if(ev.button !== 2 || !_pcMouseOk()) return false;
    const eat = () => { _pc.eatCtx = Date.now(); ev.preventDefault(); return true; };
    if(pcWinCancel()) return eat();
    if(cmdState.mode === PC_SELECT && !ev.shiftKey) { pcSelectDone(); return eat(); } // 図形を選ぶ途中の右クリックは Enter と同じ
    return false;
}
// 右ボタンで済ませた直後の contextmenu（メニューも「終了」もしない）
function pcEatContext() {
    const hit = Date.now() - _pc.eatCtx < 1500;
    _pc.eatCtx = 0;
    return hit;
}
function pcMouseDownLeft(ev) {
    _pc.eatUp = false;
    if(!_pcMouseOk()) return false;
    const m = cmdState.mode;
    if(_pc.win) { _pc.eatUp = true; _pcWinFinish(); return true; } // 窓の2つ目の角
    if(m === PC_ZOOM) { _pcWinBegin(false); return true; }
    const idle = m === 'IDLE';
    if(idle || m === PC_SELECT) {
        if(idle && !ev.shiftKey && gripTap(mouse.screenX, mouse.screenY)) { mouse.gripGrab = { x: mouse.screenX, y: mouse.screenY }; return true; }
        if(idle && photoPinTap(mouse.screenX, mouse.screenY)) return true;
        const i = hitTestEntity(mouse.screenX, mouse.screenY);
        if(i < 0) _pcWinBegin(ev.shiftKey);
        else pcSetSelection(_pcMerge(_pcMembers(i), ev.shiftKey), ev.shiftKey ? undefined : i);
        return true;
    }
    // ほかのコマンドで図形を範囲選択できる段階: 空いた所から始めたら窓
    if((['WAITING_ERASE_SELECT', 'WAITING_MOVE_SELECT', 'WAITING_COPY_SELECT', 'WAITING_ROTATE_SELECT'].includes(m) || _isEditArea(m)) && hitTestEntity(mouse.screenX, mouse.screenY) < 0) { _pcWinBegin(false); return true; }
    return false;
}
function pcMouseUp(ev) {
    if(ev.button !== 0) return false;
    if(_pc.eatUp) { _pc.eatUp = false; return true; }
    if(!_pc.win) return false;
    pcWindowAnchor();
    if(_pc.win.open || Math.hypot(mouse.screenX - mouse.selStartX, mouse.screenY - mouse.selStartY) > PC_DRAG_PX) _pcWinFinish();
    else _pc.win.open = true; // 押しただけ: 2つ目の角のクリックを待つ
    return true;
}

// ===================== 図形を選んでから進むコマンド =====================
function _pcSelectPrompt() {
    const n = (cmdState.selectedIndices || []).length, L = (PC_SELECT_CMDS[cmdState.pcCmd] || ['', ''])[1];
    setPrompt(n ? `${L}: ${n}個を選択中。Enter・右クリックで次へ` : `${L}: 図形を選択（クリック・窓。選んだら Enter）`);
}
function pcSelectBegin(name) {
    resetCommand();
    cmdState.mode = PC_SELECT; cmdState.pcCmd = name;
    setActiveTool(name);
    addCommandLog(`-> [${PC_SELECT_CMDS[name][1]}] 図形を選んで Enter（Shift＋クリックで外す・ALL すべて・P 前に選んだ図形・L 最後の図形）`);
    _pcSelectPrompt();
    render();
}
function pcSelectDone() {
    const name = cmdState.pcCmd, sel = cmdState.selectedIndices.slice();
    resetCommand();
    if(!sel.length) { addCommandLog('-> 何も選ばれていないので、終わりました'); return; }
    cmdState.selectedIndices = sel;
    if(name === 'ROTATE') cmdState.highlightIdx = sel[0];
    processCommand(name);
}
function _pcSelectWord(cmd) {
    let idxs;
    if(cmd === 'ALL') idxs = entities.map((e, i) => i).filter((i) => _pcIsDrawing(entities[i]));
    else if(cmd === 'P') idxs = _pcByIds(cmdState.pcPrev || []);
    else if(cmd === 'L') { for(let i = entities.length - 1; i >= 0 && !idxs; i--) if(_pcIsDrawing(entities[i])) idxs = _pcMembers(i); }
    else return false;
    idxs = idxs || [];
    addCommandLog(idxs.length ? `-> ${idxs.length}個を選択` : '-> 当てはまる図形がありません');
    if(idxs.length) pcSetSelection(_pcMerge(idxs, false));
    return true;
}
function _pcByIds(ids) { return ids.map((id) => entityIndexById(id)).filter((i) => i >= 0 && _pcIsDrawing(entities[i])); }

// ===================== Enter・スペース =====================
// 何かしたら true
function pcEnter() {
    const m = cmdState.mode, end = () => { resetCommand(); addCommandLog('-> 終了'); return true; };
    if(pcWinCancel()) return true;
    if(m === 'IDLE') {
        const last = ctxRecent()[0];
        if(!last) return false;
        issueCommand(last);
        return true;
    }
    if(m === PC_SELECT) { pcSelectDone(); return true; }
    if(m === 'WAITING_LINE_P2') { resetCommand(); addCommandLog('-> LINE終了'); return true; }
    if(m === 'WAITING_PLINE_NEXT') { finishPline(false); return true; }
    if(m === 'WAITING_LAYOFF_TOUCH') { layoffConfirm(); return true; }
    if(m === 'WAITING_DIMCOGO_AREA') { window.cogoAreaPtsFinish(); return true; }
    if(m === 'WAITING_OFFSET_DIST' && document.getElementById('prop-offset-d')) { applyOffsetPreset(); return true; } // 距離は欄の数のまま
    if(m === 'WAITING_JOIN_SELECT' || m === 'WAITING_ARRAY_SET') return !!editConfirm();
    if(m === 'WAITING_TRIM' || m === 'WAITING_EXTEND') { // 切り取りの境界を選ぶ所で Enter を押す手くせ: 初めの1回は「すべての線が境界」として続ける
        if(_pc.trimFresh) { _pc.trimFresh = false; addCommandLog('-> すべての線を境界にします。線をクリックしてください（Enter で終了）'); return true; }
        return end();
    }
    return PC_END_MODES.has(m) ? end() : false;
}
function pcEnterEnds(m) { return PC_END_MODES.has(m); }

// ===================== キー =====================
function pcEraseSelection() {
    const sel = _pcSelection();
    if(!sel.length || (cmdState.mode !== 'IDLE' && cmdState.mode !== PC_SELECT)) return false;
    if(cmdState.mode === PC_SELECT) resetCommand();
    cmdState.selectedIndices = sel;
    processCommand('ERASE');
    return true;
}
function _pcEscape() {
    if(pcWinCancel()) return true;
    return false;
}
// Ctrl＋キー（図面・空のコマンド欄で）
function _pcCtrlKey(k) {
    if(k === 'a') {
        if(cmdState.mode !== 'IDLE' && cmdState.mode !== PC_SELECT) return false;
        const all = entities.map((e, i) => i).filter((i) => _pcIsDrawing(entities[i]));
        pcSetSelection(all); addCommandLog(`-> すべて選択（${all.length}個）`);
        return true;
    }
    if(k === 'c' || k === 'x') return pcClipCopy(k === 'x');
    if(k === 'v') return pcPasteStart();
    return false;
}
// 図面を見ているとき（入力欄の外。cad-input.js から）。blocked: メニュー・一覧などを開いている
function pcKey(ev, blocked) {
    if(!pcOn() || ev.isComposing) return false;
    const t = ev.target, inPanel = !!(t && t.closest && t.closest('#property-panel, #top-menu-modal, #project-list-panel, #cad-err-panel, #osnap-panel, #ctx-menu'));
    if(ev.key === 'Escape') { if(!_pcEscape()) return false; ev.preventDefault(); return true; }
    if(inPanel || blocked()) return false;
    let done = false;
    const mod = ev.ctrlKey || ev.metaKey;
    if(mod && !ev.altKey && !ev.shiftKey) done = _pcCtrlKey((ev.key || '').toLowerCase());
    else if(!mod && !ev.altKey && ev.key === 'Delete') done = pcEraseSelection();
    else if(!mod && !ev.altKey && (ev.key === 'Enter' || ev.key === ' ')) {
        if(t && t.closest && t.closest('button, a, summary, [role="button"], [tabindex]')) return false; // ボタンを押す動きに任せる
        if(!ev.repeat) pcEnter();
        done = true;
    }
    if(done) ev.preventDefault();
    return done;
}
// コマンド欄の中（cad-input.js から）
function pcCommandKey(ev) {
    if(!pcOn() || ev.isComposing || ev.keyCode === 229) return false;
    const v = commandInput.value.trim(), mod = ev.ctrlKey || ev.metaKey;
    let done = false;
    if(ev.key === 'Enter' || (ev.key === ' ' && !mod)) {
        if(ev.repeat) { ev.preventDefault(); return true; }
        if(v) {
            _pc.hist = _pc.hist.filter((h) => h !== v).concat([v]).slice(-PC_HIST_MAX); _pc.histAt = _pc.hist.length;
            addCommandLog(v);
            if(processCommand(v) === false) commandInput.select(); else commandInput.value = '';
        } else { commandInput.value = ''; pcEnter(); }
        done = true;
    } else if(ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
        const n = _pc.hist.length, i = Math.max(0, Math.min(n, _pc.histAt + (ev.key === 'ArrowUp' ? -1 : 1)));
        if(n) { _pc.histAt = i; commandInput.value = _pc.hist[i] || ''; commandInput.setSelectionRange(commandInput.value.length, commandInput.value.length); }
        done = true;
    } else if(ev.key === 'Escape') {
        if(v) { commandInput.value = ''; if(cmdState.mode === 'IDLE') done = true; }
        else if(_pcEscape()) done = true;
        else if(cmdState.mode === 'IDLE' && _pcSelection().length) { clearSelection(); updateSelectionBar(); render(); done = true; }
    } else if(!commandInput.value) {
        if(ev.key === 'Delete' && !mod) done = pcEraseSelection();
        else if(mod && !ev.altKey && !ev.shiftKey) done = _pcCtrlKey((ev.key || '').toLowerCase());
    }
    if(done) ev.preventDefault();
    return done;
}
// ブラウザの「ページを保存」などの代わり（入力欄の中でも）
function _pcFileKey(ev) {
    if(!(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey || !ctxMenuIsPc() || displayPref('pcOps') === false) return;
    const run = { s: () => window.saveProject(), o: () => document.getElementById('dxf-file-input').click(), p: () => window.showPrintPanel(), f: () => issueCommand('FIND') }[(ev.key || '').toLowerCase()];
    if(!run) return;
    ev.preventDefault(); ev.stopPropagation();
    if(!ev.repeat && !cadDialogOpen()) run();
}

// ===================== 打った字 =====================
const _PC_NUM = '[-+]?(?:\\d+\\.?\\d*|\\.\\d+)';
const _PC_RE_NUM = new RegExp(`^${_PC_NUM}$`), _PC_RE_POLAR = new RegExp(`^@\\s*(${_PC_NUM})\\s*<\\s*(${_PC_NUM})$`);
// 長さ len・角度 deg（UCS の右が 0°・左回り）の動き
function pcPolarDelta(len, deg) {
    const q = ((deg % 360) + 360) % 360, a = q * Math.PI / 180;
    const c = q === 90 || q === 270 ? 0 : q === 180 ? -1 : Math.cos(a), s = q === 0 || q === 180 ? 0 : q === 270 ? -1 : Math.sin(a); // 直角はぴったり
    return { dx: len * c, dy: len * s };
}
// base から to の向きに len だけ進んだ点。向きが決まらなければ null
function pcPointToward(base, to, len) {
    const dx = to.x - base.x, dy = to.y - base.y, d = Math.hypot(dx, dy);
    return d > 0 ? { x: base.x + dx / d * len, y: base.y + dy / d * len } : null;
}
function _pcTypedNumber(cmd) {
    const m = cmdState.mode;
    if(PC_DISTANCE_MODES.has(m)) {
        const base = m === PC_PASTE ? null : (getBaseWcs() || cmdExtFirst('base', m));
        if(!base) return false;
        const p = pcPointToward(base, getInputPoint(), fromDisplayUnit(parseFloat(cmd), 'len'));
        if(!p || !(Math.abs(parseFloat(cmd)) > 0)) { notify('カーソルを進みたい向きに動かしてから、長さを打ってください', 2500); return true; }
        handlePointInput(p, true);
        return true;
    }
    if(m === 'WAITING_ROTATE_REF1') {
        const deg = parseFloat(cmd), rt = _getRotateTargets(), b = cmdState.rotateBase;
        saveUndo();
        rt.forEach((i) => { if(entities[i]) rotateEntity(entities[i], b.x, b.y, deg * Math.PI / 180); });
        addCommandLog(`-> 回転完了 (角度: ${angleText(deg)}${rt.length > 1 ? ', ' + rt.length + '個' : ''})`);
        resetCommand();
        return true;
    }
    return false;
}
function _pcLineClose() {
    const i = entityIndexById((cmdState.lineIds || [])[0]), e = entities[i];
    if(!e || cmdState.lineIds.length < 2) { notify('閉じるには、続けて2本以上の線が要ります', 2500); return true; }
    handlePointInput({ x: e.x1, y: e.y1 }, true);
    resetCommand(); addCommandLog('-> 始点につないで終わりました');
    return true;
}
// AutoCAD の別名 → する事（この端末がスマホでも使える。今までは「不明なコマンド」）
const PC_ALIASES = {
    LA: () => window.showLayerManagerPanel(), LAYER: () => window.showLayerManagerPanel(),
    MT: () => processCommand('TEXT'), MTEXT: () => processCommand('TEXT'), DT: () => processCommand('TEXT'), DTEXT: () => processCommand('TEXT'),
    OP: () => showOptionsPanel(), OPTIONS: () => showOptionsPanel(), OS: () => window.toggleOsnapPanel(), OSNAP: () => window.toggleOsnapPanel(), DS: () => window.toggleOsnapPanel(),
    RE: () => { _bumpGeomEpoch(); render(); }, REGEN: () => { _bumpGeomEpoch(); render(); }, CP: () => processCommand('COPY'), QSAVE: () => window.saveProject(),
    LAYMCUR: () => pcLayerCurrent(), ED: () => pcEditSelectedText(), DDEDIT: () => pcEditSelectedText(),
    COPYCLIP: () => pcClipCopy(false), CUTCLIP: () => pcClipCopy(true), PASTECLIP: () => pcPasteStart(), PASTEORIG: () => pcPasteOriginal(),
};
function pcLayerCurrent() {
    const i = _pcSelection()[0];
    if(i === undefined) { notify('先に、画層を合わせる図形を1つ選んでください', 2500); return; }
    const k = entities[i].layer || 0;
    window.changeCurrentLayer(String(k));
    addCommandLog(`-> 今の画層を「${(layers[k] || {}).name || k}」にしました`);
}

// ===================== ズーム（Z）=====================
function pcViewRemember() { _pc.viewPrev = { x: view.x, y: view.y, scale: view.scale, rotation: view.rotation }; }
function _pcZoomBegin() {
    resetCommand();
    cmdState.mode = PC_ZOOM;
    setPrompt('ズーム: 2つの角をクリック、または [全体(E)/前の表示(P)]');
    addCommandLog('-> [ズーム] 見たい所を2つの角で囲む。E: 全体・P: 前の表示・Enter: やめる');
}
function pcZoomWindow(sx, sy, ex, ey) {
    const a = screenToWcs((sx + ex) / 2, (sy + ey) / 2), k = Math.min(canvas.width / Math.abs(ex - sx), canvas.height / Math.abs(ey - sy));
    pcViewRemember();
    view.scale = Math.max(0.0001, Math.min(view.scale * k, 10000));
    _reanchorView(canvas.width / 2, canvas.height / 2, a);
    resetCommand();
}
function _pcZoomWord(cmd) {
    if(cmd === 'E' || cmd === 'A') { pcViewRemember(); resetCommand(); if(cmd === 'A') zoomExtentsAll(); else zoomExtents(); return true; }
    if(cmd === 'P') {
        const v = _pc.viewPrev;
        resetCommand();
        if(!v) { addCommandLog('-> 前の表示はありません'); return true; }
        pcViewRemember(); Object.assign(view, v); render();
        return true;
    }
    if(cmd === 'W') { addCommandLog('-> 1つ目の角をクリック'); return true; }
    return false;
}

// ===================== コピーと貼り付け（この画面の中。別の図面を開いたあとでも貼れる）=====================
function pcClipCopy(cut) {
    const sel = _pcSelection();
    if(!sel.length || cmdState.mode !== 'IDLE') return false;
    const src = sel.map((i) => entities[i]).filter((e) => e.type !== 'PIN'), b = editBoundsOf(src);
    if(!b) return false;
    _pc.clip = { json: JSON.stringify(src.map((e) => editCloneEntity(e))), base: { x: b.minX, y: b.minY }, unit: getSurveyUnit(),
        layers: layers.map((l) => ({ name: l.name, color: l.color, lt: l.lt, lw: l.lw })) };
    addCommandLog(`-> ${src.length}個を${cut ? '切り取りました' : 'コピーしました'}。Ctrl+V で貼り付け`);
    if(cut) pcEraseSelection();
    return true;
}
// 貼る図形を作る（画層は名前で合わせる。無ければ足す。図面の単位が違えば大きさを合わせる）。addLayer: 本当に足すとき
function _pcClipShapes(addLayer) {
    const c = _pc.clip, list = JSON.parse(c.json), now = getSurveyUnit(), k = c.unit === now ? 1 : (now === 'mm' ? 1000 : 0.001), gid = {};
    const find = (i) => {
        const L = c.layers[i || 0] || { name: '0' };
        let n = layers.findIndex((l) => l.name === L.name);
        if(n < 0 && addLayer) { layers.push(Object.assign({ color: '#FFFFFF' }, JSON.parse(JSON.stringify(L)), { visible: true })); n = layers.length - 1; }
        return n < 0 ? 0 : n;
    };
    return { k, base: { x: c.base.x * k, y: c.base.y * k }, list: list.map((e) => {
        const n = editCloneEntity(e, gid);
        if(k !== 1) _editXformShape(n, editScaleXform({ x: 0, y: 0 }, k));
        n.layer = find(e.layer);
        return n;
    }) };
}
function pcPasteStart() {
    if(!_pc.clip || cmdState.mode !== 'IDLE') return false;
    const P = _pcClipShapes(false);
    resetCommand();
    cmdState.mode = PC_PASTE; cmdState.pcPaste = P;
    setPrompt(`貼り付け: ${P.list.length}個を置く所を指定`);
    render();
    return true;
}
function pcPasteOriginal() {
    if(!_pc.clip) { notify('先に、図形を選んで Ctrl+C でコピーしてください', 2500); return; }
    resetCommand();
    _pcPastePut(0, 0, '元の座標に貼り付けました');
}
function _pcPastePut(dx, dy, msg) {
    saveUndo();
    const n0 = layers.length, P = _pcClipShapes(true), at = entities.length;
    P.list.forEach((e) => { moveEntity(e, dx, dy); entities.push(e); });
    ensureEntityIds(); _bumpGeomEpoch();
    if(layers.length !== n0) initLayers();
    resetCommand();
    addCommandLog(`-> ${P.list.length}個を${msg}${P.k === 1 ? '' : `（図面の単位に合わせて ${P.k} 倍）`}`);
    pcSetSelection(P.list.map((e, i) => at + i));
}

// ===================== 文字の書き直し =====================
function pcEditSelectedText() {
    const i = _pcSelection().find((k) => entities[k].type === 'TEXT');
    if(i === undefined) { notify('先に、書き直す文字を1つ選んでください', 2500); return; }
    pcTextEditOpen(i);
}
function pcTextEditOpen(idx) {
    pcTextEditClose(true);
    const e = entities[idx], old = String(e.text === undefined || e.text === null ? '' : e.text), p = wcsToScreen(e.x, e.y), r = canvas.getBoundingClientRect(), el = document.createElement('textarea');
    el.id = 'pc-text-edit'; el.className = 'pc-text-edit'; el.value = old; el.rows = Math.max(1, old.split('\n').length);
    el.setAttribute('aria-label', '文字を書き直す（Enter で決定・Shift＋Enter で改行・Esc でやめる）'); el.title = 'Enter: 決定　Shift＋Enter: 改行　Esc: やめる';
    const w = Math.max(160, Math.min(520, old.length * 15 + 40));
    el.style.width = w + 'px';
    el.style.left = Math.max(8, Math.min(p.x + r.left, window.innerWidth - w - 8)) + 'px';
    el.style.top = Math.max(8, Math.min(p.y + r.top - 34, window.innerHeight - 60)) + 'px';
    el.addEventListener('keydown', (ev) => {
        ev.stopPropagation();
        if(ev.isComposing || ev.keyCode === 229) return;
        if(ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); pcTextEditClose(true); }
        else if(ev.key === 'Escape') { ev.preventDefault(); pcTextEditClose(false); }
    });
    el.addEventListener('blur', () => pcTextEditClose(true));
    _pc.edit = { el, id: _idOf(e), old };
    document.body.appendChild(el);
    el.focus(); el.select();
}
function pcTextEditClose(save) {
    const E = _pc.edit; if(!E) return;
    _pc.edit = null;
    const v = E.el.value;
    E.el.remove();
    const i = entityIndexById(E.id), e = entities[i];
    if(!save || !e || v === E.old) return;
    if(!v.trim()) { notify('空の文字にはできません（消すときは、選んで Delete）', 2500); return; }
    saveUndo();
    e.text = v; delete e.bbox; delete e._hits;
    if(e.ptLabel && e.gid) entities.forEach((p) => { if(p && p.type === 'POINT' && p.gid === e.gid && String(p.name || '') === E.old) p.name = v; }); // 測点の点名の文字なら、点の名前も
    _bumpGeomEpoch(); updatePropertiesPanel(); render();
    addCommandLog(`-> 文字を「${v.replace(/\n/g, ' ')}」にしました`);
}
function _pcDblClick(ev) {
    if(!_pcMouseOk() || ev.button !== 0) return;
    if(cmdState.mode === 'WAITING_GRIP_DEST') processCommand('CANCEL'); // 1回目のクリックで選ばれ、2回目が文字の点をつかんだとき
    if(cmdState.mode !== 'IDLE') return;
    const i = hitTestEntity(mouse.screenX, mouse.screenY);
    if(i < 0) return;
    ev.preventDefault();
    if(entities[i].type === 'TEXT') { pcTextEditOpen(i); return; }
    const p = document.getElementById('properties-panel');
    if(p && p.classList.contains('collapsed')) window.togglePropertiesPanel(); // ほかの図形はプロパティ欄
}

// ===================== そのほか =====================
// 点を入れたあと（cad-command.js の handlePointInput から）。マウスのクリックなら、円・文字は ☑確定 を待たずに決める
function pcAfterPoint(before, fromMouse) {
    if(!fromMouse || !pcOn()) return;
    const m = cmdState.mode;
    const ready = (before === 'WAITING_CIRCLE_CENTER' && m === before && cmdState.startWcs) || (before === 'WAITING_CIRCLE_RADIUS' && m === before && cmdState.lastInputWcs)
        || (before === 'WAITING_TEXT_PLACE' && m === before && cmdState.previewWcs) || (_CIRCLE_NEW_MODES.has(m) && cmdState.circlePreview);
    if(ready) window.dimConfirmPoint();
}
// 図面にファイルを落として開く
function _pcFileDrag(ev) {
    const has = ev.dataTransfer && [...(ev.dataTransfer.types || [])].includes('Files');
    if(!has || !ctxMenuIsPc()) return;
    ev.preventDefault();
    if(ev.type === 'dragover') { ev.dataTransfer.dropEffect = 'copy'; document.body.classList.add('pc-drop'); return; }
    document.body.classList.remove('pc-drop');
    const files = [...(ev.dataTransfer.files || [])];
    if(!files.length || cadDialogOpen()) return;
    if(files.length > 1) notify(`1つずつ開きます: ${files[0].name}`, 3000);
    resetCommand();
    addCommandLog(`-> 図面に落とされたファイル: ${files[0].name}`);
    openIncomingFile(files[0]);
}
document.addEventListener('keydown', _pcFileKey, true);
document.addEventListener('dragover', _pcFileDrag);
document.addEventListener('drop', _pcFileDrag);
document.addEventListener('dragleave', (ev) => { if(!ev.relatedTarget) document.body.classList.remove('pc-drop'); });
canvas.addEventListener('dblclick', _pcDblClick);

cmdExtRegister({
    command(cmd) {
        const m = cmdState.mode;
        if(pcOn()) {
            if(m === PC_ZOOM && _pcZoomWord(cmd)) return true;
            if(m === PC_SELECT && _pcSelectWord(cmd)) return true;
            if(cmd === 'Z') { _pcZoomBegin(); return true; }
            if((cmd === 'C' || cmd === 'CLOSE') && m === 'WAITING_LINE_P2') return _pcLineClose();
            const pol = cmd.match(_PC_RE_POLAR);
            if(pol && m !== 'IDLE') {
                const d = pcPolarDelta(fromDisplayUnit(parseFloat(pol[1]), 'len'), parseFloat(pol[2])), w = relativeCommandPoint(d.dx, d.dy);
                if(!w) { notify('先に1点を入れてください', 2500); return true; }
                addCommandLog('-> 角度は、右が 0°・左回り');
                handlePointInput(w, true);
                return true;
            }
            if(_PC_RE_NUM.test(cmd) && _pcTypedNumber(cmd)) return true;
            const S = PC_SELECT_CMDS[cmd];
            if(S && !(cmdState.selectedIndices || []).length && !(m === 'IDLE' && cmdState.highlightIdx >= 0)) { const prev = _pc.prev; pcSelectBegin(S[0]); cmdState.pcPrev = prev; return true; }
            if(cmd === 'TR' || cmd === 'TRIM' || cmd === 'EX' || cmd === 'EXTEND') _pc.trimFresh = true;
        }
        if(m === 'IDLE' && Object.prototype.hasOwnProperty.call(PC_ALIASES, cmd)) { PC_ALIASES[cmd](); return true; }
        return false;
    },
    point(mode, wcs) {
        if(mode === PC_PASTE && cmdState.pcPaste) { const b = cmdState.pcPaste.base; _pcPastePut(wcs.x - b.x, wcs.y - b.y, '貼り付けました'); return true; }
        if(!pcOn()) return false;
        if(mode === 'WAITING_MOVE_DEST') { handleDimPointInput(mode, wcs); resetCommand(); return true; } // 1回動かしたら終わる
        if(mode === 'WAITING_COPY_DEST') { // 続けて置ける
            const t = _getMoveTargets(), b = cmdState.moveBase;
            handleDimPointInput(mode, wcs);
            cmdState.selectedIndices = t; cmdState.moveBase = b; cmdState.mode = mode;
            setPrompt('コピー先（続けて置けます。Enter で終了）:');
            render();
            return true;
        }
        return false;
    },
    overlay() {
        if(cmdState.mode !== PC_PASTE || !cmdState.pcPaste) return;
        const P = cmdState.pcPaste, to = getInputPoint(), dx = to.x - P.base.x, dy = to.y - P.base.y;
        ctx.save(); ctx.setLineDash([4, 4]); ctx.lineWidth = 1; ctx.globalAlpha = 0.85;
        P.list.slice(0, PC_PREVIEW_MAX).forEach((e) => { const c = JSON.parse(JSON.stringify(e)); moveEntity(c, dx, dy); editDrawShape(c, '#ffff00'); });
        ctx.restore();
    },
    seen() { pcWinCancel(); },
    reset() { if(_pc.win) { _pc.win = null; mouse.isSelecting = false; } },
    drawingReset() { pcWinCancel(); pcTextEditClose(false); _pc.prev = []; _pc.viewPrev = null; },
});
