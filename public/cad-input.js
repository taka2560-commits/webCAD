// ===== Web CAD 入力イベント =====
// cad-input.js - マウス・タッチ・キーボードのイベント登録と、
//                画面の拡大縮小・移動（パン/ピンチ）・範囲選択の処理
// （cad-core.js から分割。ブラウザでは同じスコープに読み込まれるため、関数・変数はそのまま共有される）

// ===== イベントリスナー =====
let lastTouchTime = 0;
// 編集コマンド（cad-edit.js）の、図形をタップで選ぶ段階・範囲選択で選べる段階
function _isEditPick(m) { return typeof editIsPickMode === 'function' && editIsPickMode(m); }
function _isEditArea(m) { return (typeof editIsAreaSelectMode === 'function' && editIsAreaSelectMode(m)) || cmdExtCall('areaMode', m); } // あとから足した機能（プロパティコピーのコピー先）も
function updateMousePos(e) {
    const rect=canvas.getBoundingClientRect(); mouse.screenX=e.clientX-rect.left; mouse.screenY=e.clientY-rect.top;
    const wcs=screenToWcs(mouse.screenX,mouse.screenY); mouse.wcsX=wcs.x; mouse.wcsY=wcs.y;
    const uc=wcsToUcs(wcs.x,wcs.y); mouse.ucsX=uc.x; mouse.ucsY=uc.y;
}
function setupEventListeners() {
    // ボタンのハプティクスは index.html 側の click リスナーで一元管理（二重振動を防ぐため、ここでは登録しない）

    canvas.addEventListener('mousemove', (e) => {
        updateMousePos(e);
        if(mouse.isPanning) {
            view.x += e.movementX; view.y += e.movementY; // 中ボタンドラッグは画面パン（UCS原点は動かさない）
            render(); return;
        }
        if(layoutActive()) { layoutShowCoords(mouse.wcsX, mouse.wcsY); return; } // レイアウト: 座標はビューポートの中のモデルの座標（cad-layout.js）
        if(mouse.isTrimming) {
            if(cmdState.trimPath) cmdState.trimPath.push({x: mouse.wcsX, y: mouse.wcsY});
            renderOverlay(); return; // なぞった線は重ね表示
        }
        const hlBefore = cmdState.highlightIdx;
        // コマンドモード中のみスナップ計算（IDLE時は軽量化のためスキップ。座標読取モードでは座標を読むため常に計算）
        const isSelectMode = ['WAITING_PC_SELECT','WAITING_PC_ZOOM','WAITING_ERASE_SELECT','WAITING_MOVE_SELECT','WAITING_COPY_SELECT','WAITING_OFFSET_SELECT','WAITING_OFFSET_SIDE'].includes(cmdState.mode) || _isEditPick(cmdState.mode);
        const isFullscreenMouse = document.body.classList.contains('fullscreen-mode');
        if((cmdState.mode !== 'IDLE' || isFullscreenMouse) && !isSelectMode && !mouse.isSelecting) {
            snapResult = findSnap(mouse.screenX, mouse.screenY, mouse.wcsX, mouse.wcsY);
        } else { snapResult = null; }
        if(snapResult){ const su=wcsToUcs(snapResult.wcsX,snapResult.wcsY); setCoordsDisplay(su.x, su.y); if(window.updateFsCoordTooltip) window.updateFsCoordTooltip(e.clientX, e.clientY, su.x, su.y, snapResult.type); }
        else { setCoordsDisplay(mouse.ucsX, mouse.ucsY); if(window.updateFsCoordTooltip) window.updateFsCoordTooltip(e.clientX, e.clientY, mouse.ucsX, mouse.ucsY, null); }
        if(cmdState.mode==='WAITING_ERASE_SELECT'||cmdState.mode==='WAITING_MOVE_SELECT'||cmdState.mode==='WAITING_COPY_SELECT'||cmdState.mode==='WAITING_OFFSET_SELECT'||_isEditPick(cmdState.mode)) {
            if(!mouse.isSelecting) cmdState.highlightIdx=hitTestEntity(mouse.screenX,mouse.screenY);
        }
        // 図形の強調表示が変わったときだけ図形ごと描き直す（それ以外はカーソル・スナップ記号などの重ね表示だけ）
        if(cmdState.highlightIdx !== hlBefore) render(); else renderOverlay();
    });
    canvas.addEventListener('mousedown', (e) => {
        if(Date.now() - lastTouchTime < 500) return; // タッチイベントに起因する疑似マウスイベントを無視
        if(!layoutActive() && typeof pcMouseDownOther === 'function' && pcMouseDownOther(e)) return; // PC（AutoCAD 風）: 中ボタンのダブルクリックで全体・選ぶ途中の右クリック（cad-pc.js）
        if(e.button===1){mouse.isPanning=true;e.preventDefault();return;} // Middle click for panning
        if(layoutActive()) { if(e.button===0) mouse.isPanning = true; e.preventDefault(); return; } // レイアウトは見るだけ: 左ボタンでも画面を動かす
        if(e.button===0) {
            // 座標読取: 押した点（スナップしていればその点）を ＋・− の拡大の中心にする（v5.52）
            if(document.body.classList.contains('fullscreen-mode')) {
                updateMousePos(e);
                const sr = findSnap(mouse.screenX, mouse.screenY, mouse.wcsX, mouse.wcsY);
                window._fsZoomAnchor = sr ? { x: sr.wcsX, y: sr.wcsY } : { x: mouse.wcsX, y: mouse.wcsY };
            }
            // 動かさずに押したとき（ペン・自動操作などで mousemove が来ていない）も、押した所を使う（前の位置や 0,0 に置かない）
            const r0 = canvas.getBoundingClientRect();
            if(Math.abs(e.clientX - r0.left - mouse.screenX) > 1 || Math.abs(e.clientY - r0.top - mouse.screenY) > 1) {
                updateMousePos(e);
                snapResult = cmdState.mode !== 'IDLE' ? findSnap(mouse.screenX, mouse.screenY, mouse.wcsX, mouse.wcsY) : null;
            }
            if(typeof pcMouseDownLeft === 'function' && pcMouseDownLeft(e)) return; // PC（AutoCAD 風）: クリックで足す・2回クリックの窓（cad-pc.js）
            if (cmdState.mode === 'WAITING_TRIM' || cmdState.mode === 'WAITING_EXTEND') {
                mouse.isTrimming = true;
                cmdState.trimPath = [{x: mouse.wcsX, y: mouse.wcsY}];
                render();
                return;
            }

            const selectModes = ['IDLE', 'WAITING_ERASE_SELECT', 'WAITING_MOVE_SELECT', 'WAITING_COPY_SELECT', 'WAITING_ROTATE_SELECT'];
            const isSelectMode = selectModes.includes(cmdState.mode) || _isEditArea(cmdState.mode);

            if (cmdState.mode!=='IDLE' && !isSelectMode) { // Left click for point input when not in IDLE and not select mode
                const pt=getInputPoint(); handlePointInput(pt, true);
            } else {
                // 選んだ図形のグリップ（点を動かす。cad-grip.js）。押したまま動かして離すと、離した所へ動かす
                if(cmdState.mode === 'IDLE' && typeof gripTap === 'function' && gripTap(mouse.screenX, mouse.screenY)) { mouse.gripGrab = { x: mouse.screenX, y: mouse.screenY }; return; }
                // 現場写真・メモのピン（通常画面で何もしていないとき）
                if(cmdState.mode === 'IDLE' && typeof photoPinTap === 'function' && photoPinTap(mouse.screenX, mouse.screenY)) return;
                const idx = hitTestEntity(mouse.screenX, mouse.screenY);
                if(idx >= 0) {
                    if (cmdState.mode === 'IDLE') {
                        selectEntityAt(mouse.screenX, mouse.screenY);
                    } else {
                        const pt=getInputPoint(); handlePointInput(pt, true);
                    }
                } else {
                    if (cmdState.mode === 'IDLE') { cmdState.highlightIdx = -1; cmdState.selectedIndices = []; }
                    if (window.areaSelectEnabled) {
                        mouse.isSelecting = true;
                        mouse.selStartX = mouse.screenX;
                        mouse.selStartY = mouse.screenY;
                    }
                }
                updatePropertiesPanel();
                render();
            }
        }
        if(e.button===2) { // Right click
            e.preventDefault();
            if(typeof ctxMenuDown === 'function' && ctxMenuDown(e)) return; // PC の右クリックメニューを出す（このあとの contextmenu で。cad-ctxmenu.js）
            if(cmdState.mode==='IDLE') {
                cmdState.highlightIdx = -1; updatePropertiesPanel(); render();
            }
            // Original contextmenu logic
            if(cmdState.mode==='WAITING_LINE_P2'){resetCommand();addCommandLog('-> LINE終了');}
            else if(cmdState.mode==='WAITING_PLINE_NEXT'){finishPline(false);}
            else if(cmdState.mode==='WAITING_DIMCOGO_AREA'){processCommand('CANCEL');} // 求積の点の指定: そこまでの点で求積して、結果を出す（ポリラインと同じ。v5.62）
            else if(cmdState.mode==='WAITING_ERASE_SELECT'){resetCommand();addCommandLog('-> ERASE終了');}
            else if(cmdState.mode==='WAITING_MOVE_SELECT'){resetCommand();addCommandLog('-> MOVE終了');}
            else if(cmdState.mode==='WAITING_COPY_SELECT'){resetCommand();addCommandLog('-> COPY終了');}
            else if(cmdState.mode==='WAITING_OFFSET_SELECT'||cmdState.mode==='WAITING_OFFSET_SIDE'){resetCommand();addCommandLog('-> OFFSET終了');}
            else if(cmdState.mode==='WAITING_TRIM'){resetCommand(); addCommandLog('-> トリム終了');}
            else if(cmdState.mode!=='IDLE'){resetCommand();addCommandLog('-> コマンド終了');}
        }
    });
    window.addEventListener('mouseup',(e)=>{
        if(e.button===1 || (e.button===0 && mouse.isPanning)){ mouse.isPanning=false; render(); }
        if(typeof pcMouseUp === 'function' && pcMouseUp(e)) return; // 2回クリックの窓（cad-pc.js）
        // グリップを押したまま動かして離した: 離した所へ動かす（動かさずに離したときは、つかんだまま次のクリックを待つ）
        if(e.button===0 && mouse.gripGrab) {
            const g = mouse.gripGrab; mouse.gripGrab = null;
            if(cmdState.mode === 'WAITING_GRIP_DEST' && Math.hypot(mouse.screenX - g.x, mouse.screenY - g.y) > DRAG_THRESHOLD) handlePointInput(getInputPoint(), true);
        }
        if(e.button===0 && mouse.isTrimming) {
            // PC（AutoCAD 風）では、Shift を押しながらでトリムと延長が入れ替わる
            if((cmdState.mode === 'WAITING_EXTEND') !== (!!e.shiftKey && typeof pcOn === 'function' && pcOn())) executeExtend(cmdState.trimPath);
            else executeTrim(cmdState.trimPath);
            if(typeof _pc !== 'undefined') _pc.trimFresh = false;
            mouse.isTrimming = false;
            cmdState.trimPath = [];
            render();
        }
        if(e.button===0 && mouse.isSelecting) {
            performSelection(mouse.selStartX, mouse.selStartY, mouse.screenX, mouse.screenY);
            mouse.isSelecting = false;
            render();
        }
    });
    canvas.addEventListener('contextmenu',(e)=>{
        e.preventDefault();
        if(typeof pcEatContext === 'function' && pcEatContext()) return; // 右ボタンで済ませた（cad-pc.js）
        if(typeof ctxMenuOpenFromEvent === 'function' && ctxMenuOpenFromEvent(e)) return; // PC の右クリックメニュー（cad-ctxmenu.js）
        if(cmdState.mode==='WAITING_LINE_P2'){resetCommand();addCommandLog('-> LINE終了');}
        else if(cmdState.mode==='WAITING_PLINE_NEXT'){finishPline(false);}
        else if(cmdState.mode==='WAITING_DIMCOGO_AREA'){processCommand('CANCEL');}
        else if(cmdState.mode==='WAITING_ERASE_SELECT'){resetCommand();addCommandLog('-> ERASE終了');}
        else if(cmdState.mode==='WAITING_MOVE_SELECT'){resetCommand();addCommandLog('-> MOVE終了');}
        else if(cmdState.mode==='WAITING_COPY_SELECT'){resetCommand();addCommandLog('-> COPY終了');}
        else if(cmdState.mode==='WAITING_OFFSET_SELECT'||cmdState.mode==='WAITING_OFFSET_SIDE'){resetCommand();addCommandLog('-> OFFSET終了');}
        else if(cmdState.mode!=='IDLE'){resetCommand();addCommandLog('-> コマンド終了');}
    });
    canvas.addEventListener('wheel',(e)=>{
        e.preventDefault(); const zf=e.deltaY>0?0.9:1.1; const wb=screenToWcs(mouse.screenX,mouse.screenY);
        view.scale=Math.max(0.0001,Math.min(view.scale*zf,10000));
        _reanchorView(mouse.screenX, mouse.screenY, wb);
        noteViewGesture();
        render();
    },{passive:false});

    // ===== タッチイベント（スマホ対応 - AutoCADライクUX） =====
    canvas.style.touchAction = 'none';

    // 範囲選択の実行
    function performSelection(sx, sy, ex, ey) {
        const isWindow = ex >= sx;
        const minSx = Math.min(sx, ex), maxSx = Math.max(sx, ex);
        const minSy = Math.min(sy, ey), maxSy = Math.max(sy, ey);
        const selected = [];
        const isVisible = (e) => (e.layer === undefined || !layers[e.layer] || layers[e.layer].visible) && !e.hidden;

        entities.forEach((e, i) => {
            if(!isVisible(e)) return;
            const bbox = getEntityScreenBBox(e);
            if(!bbox) return;
            if(isWindow) {
                // 窓選択: エンティティが完全に矩形内に収まる
                if(bbox.minX >= minSx && bbox.maxX <= maxSx && bbox.minY >= minSy && bbox.maxY <= maxSy) {
                    selected.push(i);
                }
            } else {
                // 交差選択: エンティティが矩形と重なる
                if(bbox.maxX >= minSx && bbox.minX <= maxSx && bbox.maxY >= minSy && bbox.minY <= maxSy) {
                    selected.push(i);
                }
            }
        });

        if(selected.length > 0) {
            // 編集コマンド中の範囲選択処理
            if(typeof editAreaSelect === 'function' && editAreaSelect(selected)) {
                // 鏡像・尺度変更・配列・結合の対象（cad-edit.js）
            } else if(cmdExtCall('areaSelect', selected)) {
                // あとから足した機能（プロパティコピーのコピー先。cad-modify.js）
            } else if(cmdState.mode === 'WAITING_ERASE_SELECT') {
                // 一括削除
                saveUndo();
                const toRemove = selected.sort((a,b) => b-a);
                toRemove.forEach(i => entities.splice(i, 1));
                addCommandLog(`-> ${selected.length}個のオブジェクトを削除 (${isWindow ? '窓選択' : '交差選択'})`);
                cmdState.highlightIdx = -1;
            } else if(cmdState.mode === 'WAITING_MOVE_SELECT' || cmdState.mode === 'WAITING_COPY_SELECT') {
                cmdState.selectedIndices = selected;
                cmdState.moveTarget = undefined; // 複数選択を優先させる
                cmdState.highlightIdx = selected[0];
                addCommandLog(`-> ${selected.length}個のオブジェクトを選択 (${isWindow ? '窓選択' : '交差選択'})。基点を指定`);
                cmdState.mode = (cmdState.mode === 'WAITING_MOVE_SELECT') ? 'WAITING_MOVE_BASE' : 'WAITING_COPY_BASE';
                setPrompt('基点:');
            } else if(cmdState.mode === 'WAITING_ROTATE_SELECT') {
                cmdState.highlightIdx = selected[0];
                cmdState.mode = 'WAITING_ROTATE_BASE'; setPrompt('回転: 中心となる基点を指定');
                addCommandLog(`-> 対象選択。基点を指定`);
            } else {
                // IDLEモード: 範囲選択で複数ハイライト
                cmdState.selectedIndices = selected;
                cmdState.highlightIdx = selected[0];
                addCommandLog(`-> ${selected.length}個のオブジェクトを選択 (${isWindow ? '窓選択' : '交差選択'})`);
            }
            updatePropertiesPanel();
        } else if(!_isEditArea(cmdState.mode)) { // 結合で選んでいる途中なら、何も入らなかった範囲選択で選択を消さない
            cmdState.selectedIndices = [];
            cmdState.highlightIdx = -1;
        }
        render();
    }

    window._cadPerformSelection = performSelection; window._entityScreenBBox = getEntityScreenBBox; // cad-pc.js から使う
    // エンティティのスクリーン座標バウンディングボックスを取得
    function getEntityScreenBBox(e) {
        let pts = [];
        if(e.type === 'LINE') { pts = [wcsToScreen(e.x1, e.y1), wcsToScreen(e.x2, e.y2)]; }
        else if(e.type === 'CIRCLE') { const c = wcsToScreen(e.cx, e.cy); const r = e.radius * view.scale; return {minX:c.x-r, minY:c.y-r, maxX:c.x+r, maxY:c.y+r}; }
        else if(e.type === 'ARC') { pts = arcExtremePoints(e, view.rotation).map(p => wcsToScreen(p.x, p.y)); } // 描かれている範囲だけ（v5.70。以前は円まるごとで、囲んでも選べず、離れた所でも選ばれた）
        else if(e.type === 'RECTANG') { pts = [wcsToScreen(e.x1, e.y1), wcsToScreen(e.x2, e.y1), wcsToScreen(e.x2, e.y2), wcsToScreen(e.x1, e.y2)]; }
        else if(e.type === 'PLINE' && e.points.length > 0) { pts = e.points.map(p => wcsToScreen(p.x, p.y)); }
        else if(e.type === 'ELLIPSE') { for(let i = 0; i < 36; i++) { const p = _ellPt(e, i * Math.PI / 18); pts.push(wcsToScreen(p.x, p.y)); } }
        else if(e.type === 'HATCH' && e.target) { return getEntityScreenBBox(e.target); }
        else if(e.type === 'DIMENSION' && e._hits && e._hits.length) {
            // 寸法は最後に描いた形（寸法線・円・文字の位置）の範囲
            e._hits.forEach(h => {
                if(h.type === 'seg') pts.push(h.p1, h.p2);
                else if(h.type === 'circle') pts.push({ x: h.c.x - h.r, y: h.c.y - h.r }, { x: h.c.x + h.r, y: h.c.y + h.r });
                else if(h.type === 'text') pts.push({ x: h.p.x - 12, y: h.p.y - 8 }, { x: h.p.x + 12, y: h.p.y + 8 });
            });
        }
        else if(e.type === 'TEXT') {
            const p = wcsToScreen(e.x, e.y); const b = textLocalBox(e); const k = view.scale;
            const th = -(view.rotation + (e.rotation || 0)), c = Math.cos(th), s = Math.sin(th);
            pts = [[b.xMin, b.yMin], [b.xMax, b.yMin], [b.xMax, b.yMax], [b.xMin, b.yMax]].map(([lx, ly]) => ({ x: p.x + (lx * c - ly * s) * k, y: p.y + (lx * s + ly * c) * k }));
        }
        else if(e.type === 'POINT') { const p = wcsToScreen(e.x, e.y); return {minX:p.x-5, minY:p.y-5, maxX:p.x+5, maxY:p.y+5}; }

        if(pts.length === 0) return null;
        let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
        pts.forEach(p => { minX = Math.min(minX, p.x); minY = Math.min(minY, p.y); maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y); });
        return {minX, minY, maxX, maxY};
    }

    canvas.addEventListener('touchstart', (e) => {
        e.preventDefault();
        lastTouchTime = Date.now();
        if(e.touches.length === 1) {
            const touch = e.touches[0];
            const rect = canvas.getBoundingClientRect();
            const tx = touch.clientX - rect.left, ty = touch.clientY - rect.top;

            touchState.startX = tx; touchState.startY = ty;
            touchState.isDragging = false; touchState.hasMoved = false;
            touchState.isPinch = false; touchState.isSelecting = false;
            touchState.showLoupe = false;
            touchState.multi = false; // この操作の途中で2本目の指が触れたか（触れたら指を全部離すまで点を入れない）
            touchState.down = true;   // 指が触れている（線分の仮の点の印を薄くし、仮の線は指の所へ。cad-line.js）

            // 座標更新
            mouse.screenX = tx; mouse.screenY = ty;
            const wcs = screenToWcs(tx, ty);
            mouse.wcsX = wcs.x; mouse.wcsY = wcs.y;
            const uc = wcsToUcs(wcs.x, wcs.y);
            mouse.ucsX = uc.x; mouse.ucsY = uc.y;
            // レイアウトは見るだけ: 1本指でなぞると画面を動かす（点の入力・選択・長押しはしない。cad-layout.js）
            if(layoutActive()) { touchState.panLast = { x: tx, y: ty }; layoutShowCoords(mouse.wcsX, mouse.wcsY); return; }

            // 選んだ図形のグリップの上に指を置いたら、その点をつかむ（cad-grip.js）。
            // そのままなぞって離すと離した所へ動かし、タップだけなら、次にタップした所へ動かす
            touchState.gripGrab = cmdState.mode === 'IDLE' && !document.body.classList.contains('fullscreen-mode') && typeof gripTap === 'function' && gripTap(tx, ty);

            // 指を置いた位置でスナップを取り直す（動かさずにタップしたときに前の点が残らないように）
            const isFullscreenStart = document.body.classList.contains('fullscreen-mode');
            const isSelectModeStart = cmdState.mode==='WAITING_ERASE_SELECT'||cmdState.mode==='WAITING_MOVE_SELECT'||cmdState.mode==='WAITING_COPY_SELECT'||cmdState.mode==='WAITING_OFFSET_SELECT'||cmdState.mode==='WAITING_OFFSET_SIDE'||_isEditPick(cmdState.mode);
            if(isFullscreenStart || (cmdState.mode !== 'IDLE' && !isSelectModeStart)) snapResult = findSnap(tx, ty, mouse.wcsX, mouse.wcsY);
            else snapResult = null;

            // スワイプモード優先
            if(cmdState.mode === 'WAITING_TRIM' || cmdState.mode === 'WAITING_EXTEND') {
                touchState.isTrimming = true;
                cmdState.trimPath = [{x: mouse.wcsX, y: mouse.wcsY}];
            } else if(cmdState.mode==='WAITING_ERASE_SELECT'||cmdState.mode==='WAITING_MOVE_SELECT'||cmdState.mode==='WAITING_COPY_SELECT'||cmdState.mode==='WAITING_OFFSET_SELECT'||_isEditPick(cmdState.mode)) {
                cmdState.highlightIdx = hitTestEntity(tx, ty);
            }

            // 長押しタイマーの設定 (0.6秒)。文字・寸法を長押しすると削除する（通常画面の待機中だけ）
            const canLongPressDelete = () => cmdState.mode === 'IDLE' && !document.body.classList.contains('fullscreen-mode')
                && !touchState.multi && !(typeof guideTourActive === 'function' && guideTourActive())
                && !(typeof gripHitTest === 'function' && gripHitTest(touchState.startX, touchState.startY)); // グリップの上では消さない
            if(canLongPressDelete()) touchState.pressTimer = setTimeout(() => {
                touchState.pressTimer = null;
                if(!touchState.hasMoved && !touchState.isPinch && canLongPressDelete()) {
                    const idx = hitTestEntity(touchState.startX, touchState.startY);
                    if(idx >= 0) {
                        const hitEnt = entities[idx];
                        if(hitEnt.type === 'DIMENSION' || hitEnt.type === 'TEXT') {
                            saveUndo();
                            entities.splice(idx, 1);
                            const name = hitEnt.type === 'TEXT' ? `文字 "${hitEnt.text}"` : `寸法 (${hitEnt.subType || '不明'})`;
                            addCommandLog(`-> 長押しにより ${name} を削除しました`);
                            if(typeof showUndoSnack === 'function') showUndoSnack(`🗑 ${name} を削除しました`);
                            if(typeof guideNotify === 'function') guideNotify('longPressDelete');
                            cmdState.highlightIdx = -1;
                            if(window.hideFsCoordTooltip) window.hideFsCoordTooltip();
                            render();
                            if(navigator.vibrate) navigator.vibrate([50, 50, 50]); // 長押し成功時の振動
                            touchState.hasMoved = true;
                        }
                    }
                }
            }, 600);

            // 全画面座標ツールチップ更新
            if(snapActive()) {
                const su = wcsToUcs(snapResult.wcsX, snapResult.wcsY);
                if(window.updateFsCoordTooltip) window.updateFsCoordTooltip(touch.clientX, touch.clientY, su.x, su.y, snapResult.type, true);
            } else {
                if(window.updateFsCoordTooltip) window.updateFsCoordTooltip(touch.clientX, touch.clientY, mouse.ucsX, mouse.ucsY, null, true);
            }
            render();
        } else if(e.touches.length === 2) {
            touchState.isPinch = true; touchState.showLoupe = false; touchState.isSelecting = false; touchState.panLast = null;
            // #5 2本指の操作になったら、指を全部離すまで点の入力・なぞり（トリム）・長押しをしない
            touchState.multi = true;
            // グリップをつかんだ指のあとに2本目が触れた: 画面を動かしたいので、つかむのをやめる（図形は選んだまま）
            if(touchState.gripGrab && cmdState.mode === 'WAITING_GRIP_DEST') { touchState.gripGrab = false; processCommand('CANCEL'); }
            if(touchState.pressTimer) { clearTimeout(touchState.pressTimer); touchState.pressTimer = null; }
            if(touchState.isTrimming) { touchState.isTrimming = false; cmdState.trimPath = []; }
            const t1 = e.touches[0], t2 = e.touches[1];
            touchState.lastDist = Math.hypot(t2.clientX-t1.clientX, t2.clientY-t1.clientY);
            touchState.lastMid = { x: (t1.clientX+t2.clientX)/2, y: (t1.clientY+t2.clientY)/2 };
        }
    }, {passive:false});

    canvas.addEventListener('touchmove', (e) => {
        e.preventDefault();
        if(e.touches.length === 1 && touchState.multi) return; // ピンチのあとに残った指（点を入れない）
        if(e.touches.length === 1 && layoutActive()) { // レイアウト: 1本指で画面を動かす
            if(!touchState.panLast) return;
            const t = e.touches[0], r = canvas.getBoundingClientRect();
            const tx = t.clientX - r.left, ty = t.clientY - r.top;
            view.x += tx - touchState.panLast.x; view.y += ty - touchState.panLast.y;
            touchState.panLast = { x: tx, y: ty };
            noteViewGesture(); render();
            return;
        }
        if(e.touches.length === 1 && !touchState.isPinch) {
            const touch = e.touches[0];
            const rect = canvas.getBoundingClientRect();
            const tx = touch.clientX - rect.left, ty = touch.clientY - rect.top;
            const dx = tx - touchState.startX, dy = ty - touchState.startY;
            const moved = Math.hypot(dx, dy);

            // 座標更新
            mouse.screenX = tx; mouse.screenY = ty;
            const wcs = screenToWcs(tx, ty);
            mouse.wcsX = wcs.x; mouse.wcsY = wcs.y;
            const uc = wcsToUcs(wcs.x, wcs.y);
            mouse.ucsX = uc.x; mouse.ucsY = uc.y;

            // ドラッグ判定
            if(!touchState.hasMoved && moved > DRAG_THRESHOLD) {
                touchState.hasMoved = true;
                touchState.isDragging = true;
                // 全画面モード中は範囲選択しない（座標読取専用）
                const isFullscreen = document.body.classList.contains('fullscreen-mode');
                if(!isFullscreen) {
                    if (cmdState.mode === 'WAITING_TRIM' || cmdState.mode === 'WAITING_EXTEND') {
                        touchState.isTrimming = true;
                        if(!cmdState.trimPath || cmdState.trimPath.length === 0) {
                            cmdState.trimPath = [{x: mouse.wcsX, y: mouse.wcsY}];
                        }
                    } else {
                        // IDLEモードまたは編集コマンドのオブジェクト選択待ちの場合は範囲選択開始
                        const selectModes = ['IDLE', 'WAITING_ERASE_SELECT', 'WAITING_MOVE_SELECT', 'WAITING_COPY_SELECT', 'WAITING_ROTATE_SELECT'];
                        if((selectModes.includes(cmdState.mode) || _isEditArea(cmdState.mode)) && window.areaSelectEnabled) {
                            touchState.isSelecting = true;
                            touchState.selStartX = touchState.startX;
                            touchState.selStartY = touchState.startY;
                        }
                    }
                }
            }

            if(touchState.isTrimming) {
                if(cmdState.trimPath) cmdState.trimPath.push({x: mouse.wcsX, y: mouse.wcsY});
                renderOverlay(); return; // なぞった線は重ね表示
            }

            if(touchState.isDragging) {
                // ルーペ表示（オプション・🔍 で切にしていれば出さない。v5.57）
                touchState.showLoupe = (typeof loupeEnabled !== 'function') || loupeEnabled();
                touchState.loupeX = tx; touchState.loupeY = ty;

                // 全画面モード中は常にスナップ検索（座標読取でオブジェクトを探す用）
                const isFullscreen = document.body.classList.contains('fullscreen-mode');
                if(isFullscreen) {
                    snapResult = findSnap(tx, ty, mouse.wcsX, mouse.wcsY);
                } else if(cmdState.mode !== 'IDLE' && !touchState.isSelecting) {
                    // 通常モード: コマンドモード中のみスナップ
                    if(cmdState.mode!=='WAITING_ERASE_SELECT'&&cmdState.mode!=='WAITING_MOVE_SELECT'&&cmdState.mode!=='WAITING_COPY_SELECT'&&cmdState.mode!=='WAITING_OFFSET_SELECT'&&cmdState.mode!=='WAITING_OFFSET_SIDE'&&!_isEditPick(cmdState.mode)) {
                        snapResult = findSnap(tx, ty, mouse.wcsX, mouse.wcsY);
                    }
                }
            }

            // 座標表示更新
            if(snapActive()) {
                const su = wcsToUcs(snapResult.wcsX, snapResult.wcsY);
                setCoordsDisplay(su.x, su.y);
                if(window.updateFsCoordTooltip) window.updateFsCoordTooltip(touch.clientX, touch.clientY, su.x, su.y, snapResult.type, true);
            } else {
                setCoordsDisplay(mouse.ucsX, mouse.ucsY);
                if(window.updateFsCoordTooltip) window.updateFsCoordTooltip(touch.clientX, touch.clientY, mouse.ucsX, mouse.ucsY, null, true);
            }

            // ルーペ・スナップ記号・範囲選択枠などの重ね表示だけが変わる（図形・表示位置は変わらない）
            renderOverlay();
        } else if(e.touches.length === 2) {
            touchState.showLoupe = false;
            const t1 = e.touches[0], t2 = e.touches[1];
            const newDist = Math.hypot(t2.clientX-t1.clientX, t2.clientY-t1.clientY);
            const newMid = { x: (t1.clientX+t2.clientX)/2, y: (t1.clientY+t2.clientY)/2 };
            if(touchState.lastDist > 0 && touchState.lastMid) {
                const rect = canvas.getBoundingClientRect();
                // 変更前の中点のWCS座標を取得
                const omx = touchState.lastMid.x - rect.left;
                const omy = touchState.lastMid.y - rect.top;
                const wb = screenToWcs(omx, omy);
                // スケール更新
                const zf = newDist / touchState.lastDist;
                view.scale = Math.max(0.0001, Math.min(view.scale * zf, 10000));
                // 新しい中点に同じWCS座標が来るようにviewを再配置
                const nmx = newMid.x - rect.left;
                const nmy = newMid.y - rect.top;
                _reanchorView(nmx, nmy, wb);
            }
            touchState.lastDist = newDist;
            touchState.lastMid = newMid;
            render();
        }
    }, {passive:false});

    canvas.addEventListener('touchend', (e) => {
        e.preventDefault();
        lastTouchTime = Date.now();
        
        if(touchState.pressTimer) { clearTimeout(touchState.pressTimer); touchState.pressTimer = null; }
        if(e.touches.length === 0) touchState.down = false;
        if(layoutActive()) { // レイアウトは見るだけ（点の入力・選択はしない）
            touchState.panLast = null;
            if(e.touches.length === 0) { touchState.multi = false; touchState.isDragging = false; touchState.hasMoved = false; }
            if(e.touches.length < 2) { const wasPinch = touchState.isPinch; touchState.isPinch = false; touchState.lastDist = 0; touchState.lastMid = null; if(wasPinch) render(); }
            return;
        }

        // #5 ピンチをした操作では、指を全部離しても点を入れない（指を1本ずつ離したときに点が入っていた）
        if(e.touches.length === 0 && touchState.multi) {
            touchState.multi = false; touchState.showLoupe = false; touchState.isDragging = false; touchState.hasMoved = false;
            touchState.isSelecting = false;
            if(!cmdState.mode.startsWith('WAITING_DIM') && window.hideFsCoordTooltip) window.hideFsCoordTooltip();
            render();
        }
        else if(e.touches.length === 0 && !touchState.isPinch) {
            touchState.showLoupe = false;
            // 全画面座標ツールチップ: 寸法モード・線分の仮の点では消さない（スナップ位置を確認できるように）
            const isDimModeActive = cmdState.mode.startsWith('WAITING_DIM') || (_isLineMode(cmdState.mode) && lineTouchConfirmOn());
            if(!isDimModeActive) {
                if(window.hideFsCoordTooltip) window.hideFsCoordTooltip();
            }

            if(touchState.isTrimming) {
                if(cmdState.mode === 'WAITING_EXTEND') executeExtend(cmdState.trimPath);
                else executeTrim(cmdState.trimPath);
                touchState.isTrimming = false;
                cmdState.trimPath = [];
            } else if(touchState.isSelecting) {
                // 範囲選択完了
                performSelection(touchState.selStartX, touchState.selStartY, mouse.screenX, mouse.screenY);
                touchState.isSelecting = false;
            } else if(touchState.gripGrab && !touchState.hasMoved) {
                // グリップをタップしてつかんだだけ: 次にタップした所へ動かす（ここでは点を入れない）
            } else if(cmdState.mode !== 'IDLE') {
                // コマンドモード中: 指を離した位置でポイント確定（グリップをつかんでなぞったときは、離した所へ動かす）
                const isDimMode = cmdState.mode.startsWith('WAITING_DIM');
                
                if(isDimMode) {
                    if(typeof guideNotify === 'function') guideNotify('dimTouchEnd');
                    cmdState.dimTapped = true; // 点の横に ☑確定 を出す（cad-line.js）
                    touchState.down = false;
                    if(typeof lineFloatUpdate === 'function') lineFloatUpdate();
                    // 寸法コマンド: 全画面・通常画面問わず自動確定しない。アクションバーの「確定」を待つ
                    // ルーペは消すが、スナップ位置は保持・表示する
                    render();
                    drawSnapMarker();
                } else if(lineTouchCandidate()) {
                    // 線分: 指を離した所は仮の点。☑確定 で引く（触れてしまっても線が引かれない。cad-line.js）
                } else {
                    // 通常コマンド: 指を離した位置で即時に確定
                    const pt = getInputPoint();
                    handlePointInput(pt, false);
                }
            } else if(!touchState.hasMoved) {
                // 短いタップでIDLEモード: エンティティ選択/選択解除（グループ選択ONならブロック全体）
                if(!(typeof photoPinTap === 'function' && photoPinTap(mouse.screenX, mouse.screenY))) selectEntityAt(mouse.screenX, mouse.screenY);
            } else if(!document.body.classList.contains('fullscreen-mode') && typeof guideNotify === 'function') {
                guideNotify('idleDrag'); // 1本指でなぞった（画面を動かしたかったのかもしれない）
            }

            touchState.isDragging = false;
            touchState.hasMoved = false;
            touchState.gripGrab = false;
            render();
        }

        if(e.touches.length < 2) {
            const wasPinch = touchState.isPinch;
            touchState.isPinch = false;
            touchState.lastDist = 0;
            touchState.lastMid = null;
            if(wasPinch) render(); // 操作中はキャッシュを見せていたので正確に描き直す
        }
    }, {passive:false});

    canvas.addEventListener('touchcancel', () => {
        if(touchState.pressTimer) { clearTimeout(touchState.pressTimer); touchState.pressTimer = null; }
        touchState.down = false;
        touchState.showLoupe = false; touchState.isDragging = false; touchState.hasMoved = false;
        touchState.isPinch = false; touchState.isSelecting = false; touchState.multi = false;
        if(touchState.isTrimming) { touchState.isTrimming = false; cmdState.trimPath = []; }
        touchState.lastDist = 0; touchState.lastMid = null;
        if(!cmdState.mode.startsWith('WAITING_DIM') && window.hideFsCoordTooltip) window.hideFsCoordTooltip();
        render();
    }, {passive:true});

    // 文字キーをコマンド欄に入れてはいけない場面（図面が見えていない）: ☰ メニュー・エラーの画面・保存一覧・スナップの設定とシート・
    // 図面を覆うパネル（スマホの幅・画面いっぱい）。フォーカスがどこにあるかではなく、開いているかで見る（Esc の順と同じ）
    const _typeToCommandBlocked = () => {
        const shown = (id, v) => { const el = document.getElementById(id); return !!el && el.style.display === v; };
        if(shown('top-menu-modal', 'flex') || shown('osnap-panel', 'block')) return true;
        const ep = document.getElementById('cad-err-panel');
        if(ep && ep.classList.contains('show')) return true;
        const pl = document.getElementById('project-list-panel');
        if(pl && pl.style.display && pl.style.display !== 'none') return true;
        if(typeof snapSheetIsOpen === 'function' && snapSheetIsOpen()) return true;
        const pp = document.getElementById('property-panel');
        return !!pp && pp.style.display === 'flex' && !pp.classList.contains('win-min') && typeof panelCoversDrawing === 'function' && panelCoversDrawing();
    };
    commandInput.addEventListener('keydown',(e)=>{
        if(typeof pcCommandKey === 'function' && pcCommandKey(e)) return; // PC（AutoCAD 風）: スペースで決定・空の Enter で繰り返し・↑↓（cad-pc.js）
        // 欄が空のときの Ctrl+Z / Ctrl+Y: ポリラインの最後の点を取り消す・戻す（v5.58.4。座標を打って入れた点は、フォーカスが欄に残るので）
        if((e.ctrlKey || e.metaKey) && !e.altKey && commandInput.value === '') {
            const kk = (e.key || '').toLowerCase();
            const done = (kk === 'z' && !e.shiftKey) ? ((typeof plineUndoStep === 'function' && plineUndoStep()) || (typeof alignUndoStep === 'function' && alignUndoStep()) || (typeof cogoAreaUndoStep === 'function' && cogoAreaUndoStep()))
                : ((kk === 'y' || (kk === 'z' && e.shiftKey)) ? ((typeof plineRedoStep === 'function' && plineRedoStep()) || (typeof alignRedoStep === 'function' && alignRedoStep()) || (typeof cogoAreaRedoStep === 'function' && cogoAreaRedoStep())) : false);
            if(done) { e.preventDefault(); return; }
        }
        if(e.key==='Enter'){const v=commandInput.value.trim(); if(v){addCommandLog(v); if(processCommand(v) === false) commandInput.select(); else commandInput.value='';} else{if(cmdState.mode==='WAITING_LINE_P2'){resetCommand();addCommandLog('-> LINE終了');}else if(cmdState.mode==='WAITING_PLINE_NEXT'){finishPline(false);}else if(cmdState.mode==='WAITING_LAYOFF_TOUCH'){layoffConfirm();}else if(cmdState.mode==='WAITING_DIMCOGO_AREA' && typeof window.cogoAreaPtsFinish === 'function'){window.cogoAreaPtsFinish();}}}
        if(e.key==='Escape'){if(cmdState.mode!=='IDLE'){addCommandLog('* キャンセル *');processCommand('CANCEL');}}
    });
    window.addEventListener('keydown',(e)=>{
        const t = e.target;
        if(t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return; // 入力欄の中（文字の取り消しなど）
        if(typeof cadDialogOpen === 'function' && cadDialogOpen()) return; // 確認画面を出しているあいだ（Esc は確認画面を閉じる）
        if(typeof pcKey === 'function' && pcKey(e, _typeToCommandBlocked)) return; // PC（AutoCAD 風）: Enter・スペース・Delete・Ctrl+A/C/X/V（cad-pc.js）
        const k = (e.key || '').toLowerCase();
        const stepUndo = () => (typeof plineUndoStep === 'function' && plineUndoStep()) || (typeof alignUndoStep === 'function' && alignUndoStep()) || (typeof cogoAreaUndoStep === 'function' && cogoAreaUndoStep());   // 張り合わせの途中は、張り合わせ点を1つ戻す（v5.59.3）
        const stepRedo = () => (typeof plineRedoStep === 'function' && plineRedoStep()) || (typeof alignRedoStep === 'function' && alignRedoStep()) || (typeof cogoAreaRedoStep === 'function' && cogoAreaRedoStep()); // 求積の点を順番に指定している途中は、最後の点（v5.62）
        if((e.ctrlKey || e.metaKey) && k==='z'){ e.preventDefault(); if(e.shiftKey) { if(!stepRedo()) redo(); } else if(!stepUndo()) undo(); return; } // ポリラインの途中は、最後に打った点を取り消す・戻す
        if((e.ctrlKey || e.metaKey) && k==='y'){ e.preventDefault(); if(!stepRedo()) redo(); return; }
        // Enter: 図面をクリックしたあと（フォーカスがコマンド欄に無い）でも、線分・ポリラインを終える・タッチ非表示を確定する（v5.58.3。
        // 以前はコマンド欄の中の Enter しか見ておらず、案内の「Enter:確定」どおりに押しても何も起きなかった）。
        // ボタンなどにフォーカスがあるときは、そのボタンを押す動き（ブラウザの既定）に任せる
        if(e.key === 'Enter' && !e.isComposing && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) {
            if(t && t.closest && t.closest('button, a, summary, [role="button"], [tabindex]')) return;
            if(cmdState.mode === 'WAITING_LINE_P2') { e.preventDefault(); resetCommand(); addCommandLog('-> LINE終了'); }
            else if(cmdState.mode === 'WAITING_PLINE_NEXT') { e.preventDefault(); finishPline(false); }
            else if(cmdState.mode === 'WAITING_LAYOFF_TOUCH') { e.preventDefault(); layoffConfirm(); }
            else if(cmdState.mode === 'WAITING_DIMCOGO_AREA' && typeof window.cogoAreaPtsFinish === 'function') { e.preventDefault(); window.cogoAreaPtsFinish(); } // 求積: そこまでの点で求積（v5.62）
            return;
        }
        // 文字キー: 図面をクリックしたあと（フォーカスが入力欄に無い）でも、打った字がコマンド欄に入る（v5.58.4。たたんでいれば開く）。
        // 以前は、図面をクリックしたあとに「c」「10,20」と打っても、どこにも入らなかった。パネル・メニューの中では何もしない
        if(e.key && e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey && !e.isComposing && e.keyCode !== 229 && /^[a-zA-Z0-9@<.-]$/.test(e.key)) {
            if(t && t.closest && t.closest('#property-panel, #top-menu-modal, #project-list-panel, #cad-err-panel, #osnap-panel')) return;
            if(_typeToCommandBlocked()) return; // メニュー・一覧・画面いっぱいのパネルなどを開いているあいだは、裏のコマンド欄に入れない
            if(document.body.classList.contains('fullscreen-mode') || (typeof layoutActive === 'function' && layoutActive())) return;
            const area = document.getElementById('command-line-area');
            if(!area || !commandInput) return;
            if(area.classList.contains('collapsed')) toggleCommandLine();
            commandInput.focus(); // 押した字は、このあとブラウザがコマンド欄に入れる
            return;
        }
        if(e.key === 'Escape') {
            // ☰ メニュー・エラーの画面・プロジェクト一覧 → スナップの設定パネル → コマンド → 選択 → パネル の順に閉じる
            const menu = document.getElementById('top-menu-modal');
            if(menu && menu.style.display === 'flex') { menu.style.display = 'none'; return; }
            const ep = document.getElementById('cad-err-panel');
            if(ep && ep.classList.contains('show')) { ep.classList.remove('show'); return; }
            const pl = document.getElementById('project-list-panel');
            if(pl && pl.style.display && pl.style.display !== 'none' && typeof window.hideProjectList === 'function') { window.hideProjectList(); return; }
            const op = document.getElementById('osnap-panel');
            if(op && op.style.display === 'block') { op.style.display = 'none'; return; }
            if(cmdState.mode !== 'IDLE') { addCommandLog('* キャンセル *'); processCommand('CANCEL'); return; }
            if((cmdState.selectedIndices || []).length || cmdState.highlightIdx >= 0) { clearSelection(); if(typeof updateSelectionBar === 'function') updateSelectionBar(); render(); return; }
            const pp = document.getElementById('property-panel');
            if(pp && pp.style.display === 'flex') { hidePropertyPanel(); return; }
            if(layoutActive()) layoutShowModel(); // レイアウトを見ていたらモデルに戻る
        }
    });
}

// 非表示フラグ付き図形（取り込み時に非表示にした円弧・塗りつぶしなど）の再表示。kind: 'arc' 円弧・'fill' 塗りつぶし・'other' そのほか・省くと全部
// 「種類で絞る」で隠した図形（hiddenBy 'type'）は別の種類（'type'）: 円弧・そのほかのボタンでは出さない（省いたとき＝SHOWALL は全部出す）
// 「これだけ表示」で隠した図形（'iso'）も別の種類（cad-bulk.js の「戻す」で出す）
function _hiddenKindOf(e) { return e.hiddenBy === 'type' ? 'type' : e.hiddenBy === 'iso' ? 'iso' : e.hiddenBy === 'fill' ? 'fill' : e.type === 'ARC' ? 'arc' : 'other'; }
window.showHiddenEntities = function(kind) {
    const list = entities.filter(e => e.hidden && (!kind || _hiddenKindOf(e) === kind));
    const hiddenCount = list.length;
    const inLayouts = (typeof layoutsShowHidden === 'function') ? layoutsShowHidden(kind) : 0; // レイアウトの図形も（cad-layout.js）
    const what = kind === 'fill' ? '塗りつぶし' : kind === 'arc' ? '円弧' : '図形';
    if(inLayouts) { addCommandLog(`-> レイアウトの非表示だった${what} ${inLayouts}個 を表示しました`); if(typeof _frameCache !== 'undefined') _frameCache = null; }
    if(hiddenCount === 0) { if(!inLayouts) addCommandLog('-> 非表示の図形はありません'); else render(); return; }
    saveUndo();
    list.forEach(e => { e.hidden = false; delete e.hiddenBy; });
    if(typeof _bumpGeomEpoch === 'function') _bumpGeomEpoch();
    addCommandLog(`-> 非表示だった${what} ${hiddenCount}個 を表示しました（元に戻すにはUndo）`);
    if (typeof window.updateLayerManagerContent === 'function') window.updateLayerManagerContent();
    if(typeof typeViewSync === 'function') typeViewSync(true); // 上のバーの 👁 の印（種類で絞っているか）
    render();
};
