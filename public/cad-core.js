// ===== Web CAD コア（状態と共通の土台） =====
// cad-core.js - 図形・画層・表示位置などの状態、図形の固有ID、グループ、
//               画面まわりの共通処理（トースト・パネル・コマンド欄）、初期化、元に戻す/やり直し
//
// 画面描画は cad-render.js、座標変換とUCSは cad-view.js、スナップとタップ判定は cad-geom.js、
// コマンド処理は cad-command.js、入力イベントは cad-input.js、各パネルは cad-panels.js、
// 起動処理は cad-boot.js にあります（すべて同じスコープに読み込まれます）。

// ===== DOM参照 =====
const canvas = document.getElementById('cad-canvas'), ctx = canvas.getContext('2d');
const container = document.getElementById('canvas-container'), coordsDisplay = document.getElementById('coords-display');
const commandInput = document.getElementById('command-input'), commandLog = document.getElementById('command-log');

// ===== キャンバス背景色（オプション: 黒/グレー/白） =====
let canvasBg = (function(){ try { return localStorage.getItem('cad_canvas_bg') || '#000'; } catch(e){ return '#000'; } })();
(function(){ if(container) container.style.backgroundColor = canvasBg; })();
function bgLuminance(){
    let c = String(canvasBg).replace('#','');
    if(c.length===3) c=c.split('').map(x=>x+x).join('');
    const r=parseInt(c.substr(0,2),16), g=parseInt(c.substr(2,2),16), b=parseInt(c.substr(4,2),16);
    if(isNaN(r)) return 0;
    return (0.299*r + 0.587*g + 0.114*b)/255;
}
function isLightCanvasBg(){ return bgLuminance() > 0.6; }
function colorLum(col){
    if(!col) return 1;
    if(col[0]==='#'){ let c=col.slice(1); if(c.length===3)c=c.split('').map(x=>x+x).join('');
        const r=parseInt(c.substr(0,2),16),g=parseInt(c.substr(2,2),16),b=parseInt(c.substr(4,2),16);
        if(isNaN(r)) return 1; return (0.299*r+0.587*g+0.114*b)/255; }
    if(col==='white') return 1;
    return 0.5; // 不明（rgb()や名前色）はフリップしない
}
// 明るい背景では白系の図形色を黒に置き換えて視認性を確保
function adjustColorForBg(col){ if(isLightCanvasBg() && colorLum(col) > 0.8) return '#111'; return col; }
function setCanvasBackground(c){
    canvasBg = c;
    try { localStorage.setItem('cad_canvas_bg', c); } catch(e){}
    if(container) container.style.backgroundColor = c;
    render();
    document.querySelectorAll('.opt-bg-btn[data-bg]').forEach(b=>b.classList.toggle('active', b.dataset.bg===c)); // 背景色のボタンだけ（ほかの切り替えボタンの選択は外さない）
}
function showOptionsPanel(){
    const opts = [['#000','黒'],['#808080','グレー'],['#ffffff','白']];
    const btns = opts.map(o=>`<button class="prop-btn opt-bg-btn ${canvasBg===o[0]?'active':''}" data-bg="${o[0]}" onclick="setCanvasBackground('${o[0]}')" style="flex:1;">${o[1]}</button>`).join('');
    const hideArcs = (typeof shouldHideImportedArcs === 'function') ? shouldHideImportedArcs() : true;
    const hideFills = (typeof shouldHideImportedFills === 'function') ? shouldHideImportedFills() : true;
    const html = `
        <div class="prop-row"><label>背景色:</label></div>
        <div style="display:flex;gap:6px;">${btns}</div>
        ${(typeof displayPrefsSectionHtml === 'function') ? displayPrefsSectionHtml() : ''}
        <div style="border-top:1px solid rgba(255,255,255,0.1); margin-top:10px; padding-top:10px; display:flex; flex-direction:column; gap:8px;">
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:#ddd;"><input type="checkbox" class="sw" role="switch" ${window.groupSelectEnabled?'checked':''} onchange="setGroupSelectEnabled(this.checked)"> タップでブロック全体を選択</label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:#ddd;"><input type="checkbox" class="sw" role="switch" ${hideArcs?'checked':''} onchange="setImportHideArcs(this.checked)"> 取り込み時に円弧を非表示にする</label>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:#ddd;"><input type="checkbox" class="sw" role="switch" ${hideFills?'checked':''} onchange="setImportHideFills(this.checked)"> 取り込み時に塗りつぶしを非表示にする</label>
            <div style="color:#888;font-size:10px;">非表示にした円弧・塗りつぶし（塗り・斜線などの模様）は、画層管理の「円弧を表示」「塗りつぶしを表示」で表示できます</div>
            <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-size:12px;color:#ddd;"><input type="checkbox" class="sw" role="switch" ${(typeof showLineweights === 'undefined' || showLineweights)?'checked':''} onchange="setShowLineweights(this.checked)"> 線の太さを表示する</label>
            <label style="display:flex;align-items:center;gap:8px;font-size:12px;color:#ddd;">線種の尺度（LTSCALE）<input class="prop-val" type="number" step="any" style="width:90px;" value="${typeof getDrawingLtscale === 'function' ? getDrawingLtscale() : 1}" onchange="setDrawingLtscale(this.value)"></label>
            <div style="color:#888;font-size:10px;">破線・一点鎖線などの模様の長さの倍率です（AutoCAD の LTSCALE。DWG・DXF を開くとファイルの値になります）</div>
        </div>
        ${(typeof dropboxOptionsHtml === 'function') ? dropboxOptionsHtml() : ''}
        ${(typeof aireadOptionsHtml === 'function') ? aireadOptionsHtml() : ''}
        <div style="border-top:1px solid rgba(255,255,255,0.1); margin-top:10px; padding-top:10px; display:flex; flex-direction:column; gap:8px;">
            <div style="font-size:11px;color:#aaa;font-weight:700;">オフライン・データ</div>
            <div id="opt-dwg-status" style="font-size:11px;color:#ddd;">DWG・PDF の読込エンジン: 確認中…</div>
            <button class="prop-btn btn-sub" id="opt-dwg-cache-btn" onclick="cacheDwgEngine()" style="display:none;">DWG・PDF の読込エンジンを端末に保存（初回のみ数MB）</button>
            <div id="opt-autosave-status" style="font-size:11px;color:#ddd;">自動保存: 確認中…</div>
            <div id="opt-storage-status" style="font-size:11px;color:#888;">保存領域: 確認中…</div>
            <button class="prop-btn btn-warn" onclick="if(window.cadErrors) window.cadErrors.show()">⚠ エラーログ（<span class="cad-err-count">${window.cadErrors ? window.cadErrors.count() : 0}</span>件）</button>
            <div id="opt-build-info" style="font-size:10px;color:#666;"></div>
        </div>
        <div style="border-top:1px solid rgba(255,255,255,0.1); margin-top:10px; padding-top:10px; display:flex; flex-direction:column; gap:8px;">
            <div style="font-size:11px;color:#aaa;font-weight:700;">測量（SIMA・座標CSV・現在地）</div>
            <div style="font-size:11px;color:#ddd;">図面の1単位の長さ:</div>
            <div id="opt-survey-unit" style="display:flex;gap:6px;">
                <button class="prop-btn opt-bg-btn ${(typeof getSurveyUnit === 'function' && getSurveyUnit() === 'm') ? 'active' : ''}" style="flex:1;" onclick="setSurveyUnit('m')">1 = 1m</button>
                <button class="prop-btn opt-bg-btn ${(typeof getSurveyUnit === 'function' && getSurveyUnit() === 'mm') ? 'active' : ''}" style="flex:1;" onclick="setSurveyUnit('mm')">1 = 1mm</button>
            </div>
            <div style="display:flex;align-items:center;gap:8px;font-size:11px;color:#ddd;">
                <span style="flex:1;">現在地の座標系: ${(typeof getGnssZone === 'function' && getGnssZone()) ? ROMAN[getGnssZone()] + '系' : '未設定'}</span>
                <button class="prop-btn btn-sub" style="margin-top:0;" onclick="showGnssZonePanel(false)">系番号を選ぶ</button>
            </div>
        </div>
    `;
    showPropertyPanel('オプション', html);
    refreshOfflineStatus();
}

// ===== オフライン・データの状態表示 =====
function _swRequest(type) {
    return new Promise((resolve, reject) => {
        const ctrl = navigator.serviceWorker && navigator.serviceWorker.controller;
        if(!ctrl) { reject(new Error('no-sw')); return; }
        const ch = new MessageChannel();
        const timer = setTimeout(() => reject(new Error('timeout')), type === 'lazy-cache' ? 180000 : 5000);
        ch.port1.onmessage = (ev) => { clearTimeout(timer); resolve(ev.data || {}); };
        ctrl.postMessage({ type }, [ch.port2]);
    });
}
function _fmtBytes(n) {
    if(n == null) return '?';
    if(n >= 1073741824) return (n / 1073741824).toFixed(1) + 'GB';
    if(n >= 1048576) return (n / 1048576).toFixed(1) + 'MB';
    return Math.max(1, Math.round(n / 1024)) + 'KB';
}
function _setDwgStatus(text, showBtn) {
    const st = document.getElementById('opt-dwg-status');
    const btn = document.getElementById('opt-dwg-cache-btn');
    if(st) st.textContent = text;
    if(btn) btn.style.display = showBtn ? '' : 'none';
}
async function refreshOfflineStatus() {
    const bi = window.cadErrors ? window.cadErrors.buildInfo() : { id: '?', at: '' };
    const binfo = document.getElementById('opt-build-info');
    if(binfo) binfo.textContent = `バージョン: build ${bi.id}${bi.at ? '（' + new Date(bi.at).toLocaleString('ja-JP') + '）' : ''}`;

    _swRequest('lazy-status').then(r => {
        if(!r.ok) { _setDwgStatus('DWG・PDF の読込エンジン: 状態を確認できません', true); return; }
        if(r.total === 0) _setDwgStatus('DWG・PDF の読込エンジン: 同梱済み', false);
        else if(r.cached >= r.total) _setDwgStatus('DWG・PDF の読込エンジン: 端末に保存済み（オフラインでも DWG・PDF の下絵を開けます）', false);
        else _setDwgStatus('DWG・PDF の読込エンジン: 未保存（電波のある場所で1回 DWG・PDF を開くか、下のボタンで保存）', true);
    }).catch(() => _setDwgStatus('DWG・PDF の読込エンジン: オフライン機能が無効です（開発版、または初回表示）', false));

    if(typeof window.getStorageStatus === 'function') {
        const s = await window.getStorageStatus();
        const as = document.getElementById('opt-autosave-status');
        if(as) {
            const t = s.lastAutoSave ? new Date(s.lastAutoSave).toLocaleTimeString('ja-JP', { hour: '2-digit', minute: '2-digit' }) : null;
            as.textContent = '自動保存: ' + (t ? `${t} に保存` : 'この起動ではまだ保存していません') + (s.unsaved ? '（未保存の変更あり・まもなく保存）' : '');
        }
        const el = document.getElementById('opt-storage-status');
        if(el) {
            const used = s.usage != null ? `使用 ${_fmtBytes(s.usage)}${s.quota ? ' / 上限 ' + _fmtBytes(s.quota) : ''}` : '使用量不明';
            const keep = s.persisted === true ? '自動削除されない設定' : (s.persisted === false ? '容量不足時にブラウザが削除する可能性あり。重要な図面はDXFでも保存してください' : '');
            el.textContent = `保存領域: ${used}${keep ? '（' + keep + '）' : ''}`;
        }
    }
}
window.cacheDwgEngine = async function() {
    _setDwgStatus('DWG・PDF の読込エンジン: 保存中…（数MBの通信があります）', false);
    try {
        const r = await _swRequest('lazy-cache');
        if(!r.ok) throw new Error(r.error || '保存に失敗しました');
        _setDwgStatus('DWG・PDF の読込エンジン: 端末に保存済み（オフラインでも DWG・PDF の下絵を開けます）', false);
        showToast('DWG・PDF の読込エンジンを端末に保存しました');
    } catch(err) {
        _setDwgStatus('DWG読込エンジン: 保存に失敗しました（電波を確認してください）', true);
        if(window.cadErrors) window.cadErrors.record('offline', 'DWG読込エンジンの保存に失敗: ' + (err && err.message || err), '', { silent: true });
    }
};
window.setImportHideArcs = function(v) {
    try { localStorage.setItem('cad_import_hide_arcs', v ? '1' : '0'); } catch(e) {}
    addCommandLog(`-> 取り込み時の円弧非表示: ${v ? 'ON' : 'OFF'}`);
};

// ===== 作図設定の永続化（localStorage連携） =====
const DEFAULT_LAST_PARAMS = {
    circleMode: 'auto', // 'auto' (固定半径で連続配置) or 'manual' (2点指定で手動)
    radius: '50',
    rectW: '100',
    rectH: '50',
    offset: '10',
    angle: '90',
    textStr: 'テキスト',
    textHeight: '20',
    textCont: true
};

// 画面上で px ぶんの長さを、切りのよい値（1・2・5 × 10のべき乗）にする。図面の単位（m・mm）によらず見やすい大きさ
function suggestLengthForScreen(px) {
    const raw = px / (view.scale || 1);
    if(!(raw > 0) || !isFinite(raw)) return 1;
    const p = Math.pow(10, Math.floor(Math.log10(raw)));
    let best = p, bestR = Infinity;
    [1, 2, 5, 10].forEach(c => { const v = c * p, r = Math.abs(Math.log(raw / v)); if(r < bestR) { bestR = r; best = v; } });
    return +best.toPrecision(6);
}
// 文字の高さ 20・円の半径 50 のような初期値のままなら、画面に合った大きさに置き換える
// （以前は 1単位＝1m の図面でも 20m の文字・50m の円になっていた。変えた値はそのまま使う）
function materializeSizeDefault(key, px) {
    if(String(lastParams[key]) === String(DEFAULT_LAST_PARAMS[key])) lastParams[key] = String(suggestLengthForScreen(px));
}
let lastParams = (function() {
    try {
        const saved = localStorage.getItem('webcad_last_params');
        if (saved) return Object.assign({}, DEFAULT_LAST_PARAMS, JSON.parse(saved));
    } catch(e) {}
    return Object.assign({}, DEFAULT_LAST_PARAMS);
})();

function saveLastParams() {
    try {
        localStorage.setItem('webcad_last_params', JSON.stringify(lastParams));
    } catch(e) {}
}

// 円の描き方を選ぶ（下のバーの 🔄。固定半径・中心と半径・3点・2点（直径）・接線・接線・半径。cad-circle.js）
window.toggleCircleMode = function() { circleChooseMode(); };

function updateCircleActionBar() {
    const modeBtn = document.getElementById('dim-mode-toggle');
    if(modeBtn && String(cmdState.mode).startsWith('WAITING_CIRCLE_')) {
        modeBtn.style.display = '';
        modeBtn.textContent = circleModeButtonText();
        modeBtn.onclick = window.toggleCircleMode;
    }
}

// 半径の欄を使う描き方（固定半径・接線・接線・半径）
function _circleUsesRadius(m) { return m === 'auto' || m === 'ttr'; }
function showCirclePanel() {
    const mode = circleMode(), useR = _circleUsesRadius(mode);
    const radios = CIRCLE_MODES.map(([k, label, desc]) => `
            <label title="${escapeHtml(desc)}">
                <input type="radio" name="circle-mode-radio" value="${k}" ${k === mode ? 'checked' : ''} onchange="onCircleModeRadioChange('${k}')"> ${escapeHtml(label)}
            </label>`).join('');
    const html = `
        <div class="circle-modes" role="radiogroup" aria-label="円の描き方">${radios}
        </div>
        <div class="cogo-note" id="circle-mode-desc" style="margin:-2px 0 6px;">${escapeHtml(CIRCLE_MODES.find(([k]) => k === mode)[2])}</div>
        <div class="prop-row" id="circle-r-row" style="${useR ? '' : 'opacity:0.5;'}">
            <label>半径${displayUnitTag('len')}:</label>
            <input type="number" id="prop-circle-r" data-ls="${displayUnitScale('len')}" value="${displayUnitNum(parseFloat(lastParams.radius) || 50, 'len')}" min="0" step="any" placeholder="半径を入力">
        </div>
        <button class="prop-btn" onclick="applyCirclePreset()">この設定で作図開始</button>
        ${circleCoordSectionHtml()}
    `;
    showPropertyPanel('円 作図設定', html);
}

window.onCircleModeRadioChange = function(mode) {
    lastParams.circleMode = mode;
    const rRow = document.getElementById('circle-r-row');
    if (rRow) rRow.style.opacity = _circleUsesRadius(mode) ? '1' : '0.5';
    const d = document.getElementById('circle-mode-desc'), row = CIRCLE_MODES.find(([k]) => k === mode);
    if (d && row) d.textContent = row[2];
};

// 円: 半径を確定して作図開始
function applyCirclePreset(){
    const el=document.getElementById('prop-circle-r');
    if(el && _circleUsesRadius(circleMode())) { // 固定半径・接線接線半径: 読めない・0 以下なら欄に理由を出して始めない（以前は黙って前の半径で始めた）
        const v = fieldNum(el, { gt: 0, what: '半径' });
        if(v === undefined) return;
        const ls = parseFloat(el.dataset.ls); // 欄を出したときの単位で読む（開いたまま単位を切り替えても見出しどおり）
        lastParams.radius = String((isFinite(ls) && ls > 0) ? _circleFromScale(v, ls) : fromDisplayUnit(v, 'len')); // 入力は表示の単位（オプションの長さの単位）
    }
    saveLastParams();
    hidePropertyPanel();
    
    circleBeginMode('panel'); // cad-circle.js
}
// 長方形: 幅・高さを確定して1点クリックで作図
function applyRectPreset(){
    const ew=document.getElementById('prop-rect-w'), eh=document.getElementById('prop-rect-h');
    // 両方空欄なら2点で作図。片方だけ・0 以下・読めないときは、欄に理由を出して止める
    const empty = (e) => !e || String(e.value).trim() === '';
    let w0=NaN, h0=NaN;
    if(!(empty(ew) && empty(eh))) {
        w0 = fieldNum(ew, { gt: 0, what: '幅' }); if(w0 === undefined) return;
        h0 = fieldNum(eh, { gt: 0, what: '高さ' }); if(h0 === undefined) return;
    }
    if(w0>0&&h0>0){
        const w=fromDisplayUnit(w0, 'len'), h=fromDisplayUnit(h0, 'len'); // 入力は表示の単位
        cmdState.presetW=w; cmdState.presetH=h; lastParams.rectW=String(w); lastParams.rectH=String(h); saveLastParams();
        addCommandLog(`-> ${lengthText(w)}×${lengthText(h)} を設定。基準点をクリック`);
    }
    setPrompt('1点目:'); hidePropertyPanel();
}
// オフセット: 距離を確定して対象選択へ
function applyOffsetPreset(){
    const el=document.getElementById('prop-offset-d');
    const v0 = fieldNum(el, { gt: 0, what: '距離' });
    if(v0 === undefined) return;
    const v=fromDisplayUnit(v0, 'len'); // 入力は表示の単位
    cmdState.offsetDist=Math.abs(v); lastParams.offset=String(v); saveLastParams();
    cmdState.mode='WAITING_OFFSET_SELECT'; setPrompt('オフセット対象:');
    addCommandLog(`-> 距離 ${lengthText(v)} を設定。対象を選択`); hidePropertyPanel();
}
// 回転: 角度を確定し、対象選択→基点クリックで確定
function applyRotatePreset(){
    // 度の数、または度 分 秒（角度の表示が度分秒のとき）。空欄なら参照点方式
    const el=document.getElementById('prop-rotate-a'); const v=(el && String(el.value).trim()!=='')?parseAngleInput(el.value):NaN;
    if(el && String(el.value).trim()!=='' && !isFinite(v)) { fieldError(el, '角度は 45.5（度）か 45 30 15（度 分 秒）のように入れてください'); return; }
    if(!isNaN(v)){ cmdState.presetAngleDeg=v; lastParams.angle=String(v); saveLastParams(); addCommandLog(`-> 角度 ${angleText(v)} を設定。対象を選択→基点で確定`); }
    hidePropertyPanel();
}
const ucsStatusDisplay = document.getElementById('ucs-status-display'), ucsLabel = document.getElementById('ucs-label');
const snapIndicator = document.getElementById('snap-indicator');

// ===== 状態変数// グローバル状態
let layers = [{name:'0', color:'#00ffff', visible:true}];
let currentLayerIndex = 0;
window.ghostLayerMode = false; // 非表示画層をうっすら表示するモード
window.areaSelectEnabled = false; // 交差・範囲選択を有効化するフラグ（基本OFF）
let entities = [];

// ===== 図形の固有ID =====
// 選択状態を「配列の何番目か」で持つと、削除・トリム・元に戻す等で配列が詰まったとき別の図形を指してしまう
// （例: 長押しで文字を消した後に選択中の図形がずれ、続けて ERASE すると違う図形が消える）。
// そこで各図形に固有ID(e.id)を付け、選択・ハイライト・移動対象などは内部的にIDで保持する。
// 既存コードの cmdState.selectedIndices / highlightIdx は「その時点の配列番号」を返すアクセサとして残す。
let _nextEntityId = 1;
// 図形データの変更世代。編集（saveUndo）・元に戻す・読込・外形の更新のたびに増やし、
// 空間索引（タップ判定・スナップ用）や描画キャッシュを作り直す合図にする
let _geomEpoch = 0;
function _bumpGeomEpoch() { _geomEpoch++; }
let _idIndexCache = null; // Map<id, 配列番号>（配列が変わったら参照時に検出して作り直す）

// IDが無い図形・重複したID（JSON 複製で生じる）に新しいIDを付ける。既存の正しいIDは変えない
function ensureEntityIds() {
    for(const e of entities) {
        if(e && typeof e.id === 'number' && isFinite(e.id) && e.id >= _nextEntityId) _nextEntityId = Math.floor(e.id) + 1;
    }
    const seen = new Set();
    let changed = false;
    for(const e of entities) {
        if(!e) continue;
        if(typeof e.id !== 'number' || !isFinite(e.id) || seen.has(e.id)) { e.id = _nextEntityId++; changed = true; }
        seen.add(e.id);
    }
    if(changed) _idIndexCache = null;
}
// IDから現在の配列番号を求める（見つからなければ -1）
function entityIndexById(id) {
    if(id === null || id === undefined) return -1;
    if(_idIndexCache) {
        const i = _idIndexCache.get(id);
        if(i !== undefined && entities[i] && entities[i].id === id) return i;
    }
    _idIndexCache = new Map();
    entities.forEach((e, i) => { if(e && !_idIndexCache.has(e.id)) _idIndexCache.set(e.id, i); });
    const j = _idIndexCache.get(id);
    return (j !== undefined && entities[j] && entities[j].id === id) ? j : -1;
}
function getEntityById(id) { const i = entityIndexById(id); return i >= 0 ? entities[i] : null; }
// 図形のIDを返す（未設定・重複なら先に付け直す）
function _idOf(e) {
    if(typeof e.id !== 'number' || entities[entityIndexById(e.id)] !== e) ensureEntityIds();
    return e.id;
}
// obj[prop] を「図形の配列番号」として読み書きできるようにし、内部ではIDで保持する
function _defineEntityRef(obj, prop, emptyValue) {
    let id = null;
    Object.defineProperty(obj, prop, {
        enumerable: true, configurable: true,
        get() {
            if(id === null) return emptyValue;
            const i = entityIndexById(id);
            if(i < 0) { id = null; return emptyValue; } // 削除された図形は選択から外す
            return i;
        },
        set(i) { id = (typeof i === 'number' && i >= 0 && entities[i]) ? _idOf(entities[i]) : null; }
    });
}
// 複数選択（配列番号の配列として読み書き。内部はIDの配列）
let _selSerial = 0, _selTapSerial = -1; // 選択を入れ替えるたびに増える番号と、図形を1つ押して選んだときの番号（選んだ図形のカードが、変わったかを軽く知るため）
function _defineEntityRefList(obj, prop) {
    let ids = [];
    Object.defineProperty(obj, prop, {
        enumerable: true, configurable: true,
        get() {
            if(!ids.length) return [];
            const out = [], keep = [];
            for(const id of ids) { const i = entityIndexById(id); if(i >= 0) { out.push(i); keep.push(id); } }
            if(keep.length !== ids.length) ids = keep;
            return out;
        },
        set(arr) {
            ids = []; _selSerial++;
            if(!Array.isArray(arr)) return;
            const seen = new Set();
            for(const i of arr) {
                if(typeof i !== 'number' || !entities[i]) continue;
                const id = _idOf(entities[i]);
                if(!seen.has(id)) { seen.add(id); ids.push(id); }
            }
        }
    });
}
function _makeCmdState() {
    const st = { mode: 'IDLE', startWcs: null, points: [] };
    _defineEntityRef(st, 'highlightIdx', -1);
    _defineEntityRefList(st, 'selectedIndices');
    _defineEntityRef(st, 'moveTarget', undefined);
    _defineEntityRef(st, 'offsetTarget', undefined);
    return st;
}

let view = { x:0, y:0, scale:1, rotation:0 };
let mouse = { screenX:0, screenY:0, wcsX:0, wcsY:0, ucsX:0, ucsY:0, isPanning:false, isSelecting:false, selStartX:0, selStartY:0 };
let ucs = { originX:0, originY:0, angle:0 }; // angle: ラジアン（WCSからの回転角）
let undoStack = [], redoStack = [];
let savedUCSList = [];
let cmdState = _makeCmdState();
let snapResult = null;
const SNAP_R = 10, ERASE_R = 5;
// スナップ・直交状態
// 端点・点・中点・中心・交点・近接点・垂線・接線・挿入点・四半円点・延長は既定でON、図心・等分点はOFF（cad-snap.js で端末に保存）
let osnapState = { main: true, end: true, node: true, mid: true, cen: true, int: true, near: true, perp: true,
    tan: true, ins: true, qua: true, ext: true, gce: false, div: false, divN: 3 };
let orthoMode = false;
let touchState = {
    lastDist: 0, lastMid: null, isPinch: false,
    startX: 0, startY: 0, isDragging: false, hasMoved: false,
    pressTimer: null,
    selStartX: 0, selStartY: 0, isSelecting: false,
    showLoupe: false, loupeX: 0, loupeY: 0
};
const DRAG_THRESHOLD = 8;

// ===== ブロック / グループ =====
// インポートしたブロック(INSERT)や寸法は、展開後の図形に gid（グループID）と blockName を付けて
// 「1つのまとまり」として扱えるようにしている。ユーザーが選択図形をグループ化することもできる。
let _gidCounter = 0;
function newGroupId(prefix) { _gidCounter++; return (prefix || 'g') + Date.now().toString(36) + '_' + _gidCounter; }
// タップでブロック全体を選択するか（スマホでは部品を個別に拾うのが難しいため既定ON）
window.groupSelectEnabled = (function() { try { const v = localStorage.getItem('cad_group_select'); return v === null ? true : v === '1'; } catch(e) { return true; } })();
function getGroupMembers(gid) {
    const out = [];
    if(!gid) return out;
    entities.forEach((e, i) => { if(e.gid === gid) out.push(i); });
    return out;
}
// 外側のグループ（v5.59.3）: ブロック・測点・寸法などのまとまり（gid）を含む図形を、中のまとまりを壊さずに1つにまとめる。
// 図形の ogid が同じものが仲間。中のまとまりの gid はそのまま残す（測点と点名の組・ブロックの部品・寸法の部品は gid で見分けているため）
function getOuterGroupMembers(ogid) {
    const out = [];
    if(!ogid) return out;
    entities.forEach((e, i) => { if(e && e.ogid === ogid) out.push(i); });
    return out;
}
// 図形 e を含むまとまりの全 index（外側のグループがあればそれ、無ければ gid のまとまり）。まとまりに入っていなければ []
function groupMembersOf(e) {
    if(!e) return [];
    if(e.ogid) { const m = getOuterGroupMembers(e.ogid); if(m.length) return m; }
    return e.gid ? getGroupMembers(e.gid) : [];
}
// 図形1つの index から、グループ選択ONなら同じグループの全 index を返す
function expandGroupTargets(idx) {
    const e = entities[idx];
    if(!e) return [];
    if(window.groupSelectEnabled) { const m = groupMembersOf(e); if(m.length) return m; }
    return [idx];
}
function escapeHtml(s) {
    if(s === undefined || s === null) return '';
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
}
// 色の値として使ってよいものだけを通す（取り込んだファイルの値を HTML の属性・style に入れるため）
function safeColor(c) { return (typeof c === 'string' && /^#[0-9a-fA-F]{3,8}$/.test(c)) ? c : '#ffffff'; }
// 画面上部の一時的なメッセージ（showToast）・「元に戻す」つきのお知らせは cad-notify.js
function clearSelection() {
    cmdState.highlightIdx = -1;
    cmdState.selectedIndices = [];
    updatePropertiesPanel();
}
// IDLE時のタップ/クリック選択。グループ選択ONならブロック全体（同じgid）を選択し、同じ対象の再タップで解除
function selectEntityAt(sx, sy) {
    const idx = hitTestEntity(sx, sy);
    if(idx < 0) { clearSelection(); return; }
    const e = entities[idx];
    const members = window.groupSelectEnabled ? groupMembersOf(e) : [];
    const sel = cmdState.selectedIndices || [];
    const sameSingle = cmdState.highlightIdx === idx && sel.length === 0;
    const sameGroup = members.length > 1 && sel.length === members.length && sel.includes(idx);
    if(sameSingle || sameGroup) { clearSelection(); return; }
    cmdState.highlightIdx = idx;
    cmdState.selectedIndices = members.length > 1 ? members : [];
    _selTapSerial = _selSerial;
    updatePropertiesPanel();
}
// 回転の対象（複数選択があれば全部、無ければハイライト1つ）
function _getRotateTargets() {
    if(cmdState.selectedIndices && cmdState.selectedIndices.length > 0) return cmdState.selectedIndices.slice();
    return cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : [];
}
// 文字のローカル矩形（WCS単位、文字方向x・下向きy）。描画の textAlign/textBaseline と対応させる
function textLocalBox(e) {
    const h = e.height || 10;
    const lines = String(e.text === undefined ? '' : e.text).split('\n');
    let w = 0;
    try {
        ctx.save(); ctx.font = `${h}px sans-serif`;
        lines.forEach(l => { w = Math.max(w, ctx.measureText(l).width); });
        ctx.restore();
    } catch(err) { w = Math.max(...lines.map(l => l.length)) * h * 0.7; }
    let xMin = 0, xMax = w;
    if(e.halign === 'center') { xMin = -w / 2; xMax = w / 2; }
    else if(e.halign === 'right') { xMin = -w; xMax = 0; }
    let yMin, yMax;
    if(e.valign === 'top') { yMin = 0; yMax = h; }
    else if(e.valign === 'middle') { yMin = -h / 2; yMax = h / 2; }
    else { yMin = -h; yMax = h * 0.25; }
    yMax += (lines.length - 1) * h * 1.4; // 複数行は下に伸びる
    return { xMin, xMax, yMin, yMax, w, h };
}

// 文字のヒット距離（画面px）。文字の矩形内なら0、外なら矩形までの距離
function textHitDistance(e, sx, sy) {
    const p = wcsToScreen(e.x, e.y);
    const b = textLocalBox(e);
    const th = -(view.rotation + (e.rotation || 0)); // 描画時の canvas 回転角
    const c = Math.cos(th), s = Math.sin(th);
    const dx = sx - p.x, dy = sy - p.y;
    const lx = dx * c + dy * s, ly = -dx * s + dy * c;   // 文字ローカル座標（画面px）
    const k = view.scale;
    const x0 = b.xMin * k, x1 = b.xMax * k, y0 = b.yMin * k, y1 = b.yMax * k;
    const ex = lx < x0 ? x0 - lx : (lx > x1 ? lx - x1 : 0);
    const ey = ly < y0 ? y0 - ly : (ly > y1 ? ly - y1 : 0);
    return Math.hypot(ex, ey);
}

// ===== ユーティリティ =====
function isMobile() { return /Android|iPhone|iPad|iPod|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent) || ('ontouchstart' in window); }
// iPhone・iPad か。iPadOS の Safari は Mac と名乗る（UA に iPad が無い）ので、Mac でタッチ点が2つ以上なら iPad とみる。
// ua を渡したときは、その文字列だけで決める（テスト用）
function isAppleTouchDevice(ua) {
    const nav = (typeof navigator !== 'undefined' && navigator) || {};
    const s = ua === undefined ? (nav.userAgent || '') : String(ua);
    if(/iPhone|iPad|iPod/.test(s)) return true;
    return ua === undefined && /Macintosh/.test(s) && (nav.maxTouchPoints || 0) > 1;
}
// ファイルを選ぶ欄の種類の指定（accept）。iPhone・iPad は、.dxf・.dwg・.sim・.sdr のように端末が知らない拡張子を指定すると、
// 「ファイル」でそのファイルが灰色になって選べないので、指定しない（選んだあとに拡張子で振り分け、合わなければ知らせる）
function fileAcceptFor(accept) { return isAppleTouchDevice() ? '' : accept; }
function addCommandLog(t) { const d=document.createElement('div'); d.textContent=(typeof cadMaskSecrets === 'function') ? cadMaskSecrets(t) : t; /* キーに見える文字は隠す（cad-errors.js） */ commandLog.appendChild(d); commandLog.scrollTop=commandLog.scrollHeight; }
function setPrompt(t) { document.getElementById('command-prompt').textContent=t; updateCommandPill(); if(typeof guideNotify === 'function') guideNotify('mode'); }
// ===== あとから足した機能の受け口（v5.64） =====
// 測点と離れ・引出線・ストレッチ・プロパティコピーなどが、点の入力・コマンド・☑確定・重ね表示・片付けを受け取る。
// def: { point(mode, wcs, fromMouse), command(cmd), confirm(), overlay(), reset(前の段階), cancelled(前の段階), drawingReset(), base(mode) }
//   point・command・confirm は、処理したら true を返す（ほかの処理に渡さない）
const CMD_EXT = [];
function cmdExtRegister(def) { CMD_EXT.push(def); }
function cmdExtCall(name, a, b, c) { for(const d of CMD_EXT) { if(typeof d[name] === 'function' && d[name](a, b, c)) return true; } return false; }
function cmdExtEach(name, a) { CMD_EXT.forEach((d) => { if(typeof d[name] === 'function') d[name](a); }); }
function cmdExtFirst(name, a) { for(const d of CMD_EXT) { if(typeof d[name] === 'function') { const r = d[name](a); if(r) return r; } } return null; }
function resetCommand() {
    const wasAreaPts = !!cmdState && cmdState.mode === 'WAITING_DIMCOGO_AREA';
    const _extPrev = cmdState ? cmdState.mode : 'IDLE';
    cmdState=_makeCmdState();
    cmdExtEach('reset', _extPrev);
    // 求積の点を順番に指定している途中で段階を離れた（❌終了・右クリック・ほかのコマンド）: その場で、そこまでの点で締める（cad-cogo-ui.js。v5.62。
    // あとで締めると、そのあいだに選んだ区画・ほかの機能の点の指定と取り違える）
    if(wasAreaPts && typeof _cogoAreaPtsLeft === 'function') _cogoAreaPtsLeft();
    if(typeof snapToolsReset === 'function') snapToolsReset(); // 次の1点だけの指定・2点の中点を解除
    if(typeof guideNotify === 'function') guideNotify('reset');  // 操作ガイド: コマンドの区切り
    setPrompt('コマンド:'); activeCommandName=''; setActiveTool(null);
    
    // 画層管理・ブロック管理のフローティングパネルは閉じずに内容だけ更新する
    const panel = document.getElementById('property-panel');
    const title = document.getElementById('property-panel-title');
    const titleText = title ? title.textContent : '';
    if (panel && panel.style.display === 'flex' && (titleText === '画層一括管理' || titleText === 'ブロック管理')) {
        if (titleText === '画層一括管理' && typeof window.updateLayerManagerContent === 'function') window.updateLayerManagerContent();
        if (titleText === 'ブロック管理' && typeof window.updateBlockManagerContent === 'function') window.updateBlockManagerContent();
    } else {
        hidePropertyPanel();
    }

    // 寸法・非表示アクションバーを確実に隠す＆ボタン状態を復元
    const actionbar = document.getElementById('fs-dim-actionbar');
    if(actionbar) {
        const plineClose = document.getElementById('pline-close-btn'); if (plineClose) plineClose.style.display = 'none';
        const lineUndo = document.getElementById('line-undo-btn'); if (lineUndo) lineUndo.style.display = 'none';
        actionbar.style.display = 'none';
        fitPanelAboveActionbar(); // バーが消えたら、パネルの高さの制限も外す（v5.58）
        const confirmBtn = actionbar.querySelector('button[onclick="dimConfirmPoint()"]');
        if (confirmBtn) { confirmBtn.style.display = ''; confirmBtn.textContent = '☑️ 確定'; } // タッチ非表示では「☑️ 確定（数）」にしている
        const cancelBtn = document.getElementById('dim-cancel-btn');
        if (cancelBtn) { cancelBtn.textContent = '❌ 終了'; cancelBtn.style.background = 'transparent'; cancelBtn.style.color = '#ff6b6b'; cancelBtn.style.padding = ''; cancelBtn.style.borderRadius = ''; }
        const writeBtn = document.getElementById('dim-meas-write'); if (writeBtn) writeBtn.style.display = 'none';
        const measBaseBtn = document.getElementById('dim-meas-base'); if (measBaseBtn) measBaseBtn.style.display = 'none';
    }
    if(typeof updateSelectionBar === 'function') updateSelectionBar();
    render();
}
// IDLE でタップして選んだ1図形（ハイライト）を、編集コマンドの対象（選択）として採用する。
// （以前はボタンから編集コマンドを出すとハイライトが先に消され、1つだけ選んだ図形は
//   選択アクションバーの「削除・移動・複写・回転」で引き継がれず、もう一度タップが必要だった）
// ※ IDLE 中のハイライトはタップ選択でのみ付く（選択待ちモード中のマウス通過では付かない）
function _adoptIdleHighlight() {
    if(cmdState.mode === 'IDLE' && cmdState.highlightIdx >= 0 && !(cmdState.selectedIndices && cmdState.selectedIndices.length)) {
        cmdState.selectedIndices = [cmdState.highlightIdx];
    }
}
const _SELECTION_EDIT_COMMANDS = ['E', 'ERASE', 'M', 'MOVE', 'CO', 'COPY', 'RO', 'ROTATE', 'MI', 'MIRROR', 'SC', 'SCALE', 'AR', 'ARRAY', 'J', 'JOIN', 'HALIGN', 'ALIGN', 'AL', 'MA', 'MATCHPROP', 'SELECTSIMILAR', 'SIMILAR', 'QSELECT', 'CHPROP', 'CH', 'PR', 'PROPERTIES', 'ISOLATE', 'ISOLATEOBJECTS'];
function issueCommand(cmd) {
    if(_SELECTION_EDIT_COMMANDS.includes(String(cmd).toUpperCase())) _adoptIdleHighlight();
    cmdState.highlightIdx=-1; addCommandLog(`コマンド: ${cmd}`); processCommand(cmd);
}
function setActiveTool(name) { document.querySelectorAll('.tool-btn').forEach(b=>b.classList.remove('active')); if(name){document.querySelectorAll('.tool-cmd').forEach(el=>{if(el.textContent===name)el.parentElement.classList.add('active');});} updateCommandPill(); }

// === 新UI: ツールバー展開 / コマンドピル ===
// 左ツールバーを 44pxレール ⇔ 148pxオーバーレイ で切り替える
// コマンドラインを 32pxピル ⇔ 展開（ログ+入力）で切り替える
function toggleCommandLine() {
    const area = document.getElementById('command-line-area');
    if (!area) return;
    area.classList.toggle('collapsed');
    fitPanelAboveActionbarSoon(); // 下のバーが欄の上へ動く（index.html）ので、開いているパネルがバーに隠れないように（v5.58.4）
}
// ピルに現在のコマンド名・プロンプト文を反映する（setPrompt / setActiveTool から呼ばれる）
function updateCommandPill() {
    const nameEl = document.getElementById('cmd-pill-name');
    if (!nameEl) return;
    const pEl = document.getElementById('cmd-pill-prompt');
    const promptEl = document.getElementById('command-prompt');
    const promptText = promptEl ? promptEl.textContent : '';
    const active = (typeof activeCommandName !== 'undefined') && activeCommandName && activeCommandName.length;
    nameEl.textContent = active ? activeCommandName : 'READY';
    if (pEl) pEl.textContent = (promptText && promptText !== 'コマンド:') ? promptText : 'コマンド入力';
    if (typeof favUpdateActive === 'function') favUpdateActive(); // お気に入りのバー: 使っているコマンドのボタンを光らせる
    if (typeof layoutTabsUpdate === 'function') layoutTabsUpdate(); // モデル｜レイアウトのタブ（コマンドの途中は隠す。cad-layout.js）
}

// ===== プロパティパネル制御 =====
function hidePropertyPanel() {
    const p = document.getElementById('property-panel');
    if(p && typeof motionExit === 'function') motionExit(p); // UIの動き（試用）: 形の写しが縮みながら消える（パネルはすぐ閉じる）
    if(p) p.style.display = 'none';
    if(typeof favUpdateActive === 'function') favUpdateActive(); // お気に入りのバー: パネルのボタンの光り方
}
function showPropertyPanel(title, htmlContent) {
    const p = document.getElementById('property-panel');
    if(!p) return;
    if(typeof layoutBeforePanel === 'function') layoutBeforePanel(title); // レイアウトを見ていたら、モデルを使うパネルはモデルに戻ってから開く（cad-layout.js）
    const t = document.getElementById('property-panel-title');
    const opening = p.style.display !== 'flex';
    // ▁ たたむ・□ 画面いっぱいは、同じパネルの描き直し（タブの切り替えなど）では続ける。別のパネルにしたら元に戻す。
    // たたんだパネルは、閉じたあとに開き直したときも広げて出す（開いたのに中身が見えないことがないように）
    if(t.textContent !== title) p.classList.remove('win-min', 'win-max');
    else if(opening) p.classList.remove('win-min');
    _ppSyncButtons(p);
    t.textContent = title;
    document.getElementById('property-panel-content').innerHTML = htmlContent;
    if(typeof guideUpdatePanelHelp === 'function') guideUpdatePanelHelp(title); // 見出しの「？」（その画面の使い方）
    p.style.display = 'flex';
    applyPanelPosition(p); // 前に動かした位置を覚えている場合はそこに出す
    if(opening && typeof motionEnter === 'function') motionEnter(p); // UIの動き（試用）: 少し下から上がりながら出る（描き直しでは動かさない）
    if(typeof favUpdateActive === 'function') favUpdateActive(); // お気に入りのバー: パネルのボタンの光り方
    fitPanelAboveActionbarSoon();
}
// パネルの高さの上限（max-height）を決める所は、ここ1か所（v5.58.2。以前は別窓（cad-subview.js）も書いていて、
// 一度ヘルマート変換の別窓を使うと、下のバーに合わせた高さを消してしまっていた）。
//  ・コマンドの下のバー（☑確定・終了など）が出ていて、パネルと横に重なるとき: バーの上で終わらせる
//    （パネルの下の方のボタンがバーに隠れて押せないことがないように。パネルの中はスクロールできる。v5.58）
//  ・スマホの幅で別窓（変換の図など）が出ているとき: 別窓の見出しを隠さないよう、別窓の上で終わらせる
// 画面いっぱい（□）・たたんだ（▁）ときはしない
const _panelFitSubviews = []; // 出ているかもしれない別窓（cad-subview.js が入れる）
// 下のバーが、右下の「⌨ コマンド」（たたんだコマンド欄）・「?」のボタンに重なるときは、その上に出す（v5.58.4）。
// スマホの幅で、ボタンが4つ（ポリラインの ☑確定・⭘閉じる・↶ 1つ戻す・❌終了）になると「⌨ コマンド」を覆い、押すと ❌終了 に当たっていた。
// 重ならない幅（3つまで・広い画面）では何も変えない。コマンド欄を開いているときは CSS が欄の上に出す（index.html）
function _actionbarAvoidButtons(bar) {
    if(!bar) return;
    const before = bar.classList.contains('ab-up') ? bar.style.getPropertyValue('--ab-lift') : '';
    const done = () => { // 位置が変わったら、点の横の ☑確定 も置き直す（cad-line.js）
        const now = bar.classList.contains('ab-up') ? bar.style.getPropertyValue('--ab-lift') : '';
        if(now !== before && typeof lineFloatUpdate === 'function') lineFloatUpdate();
    };
    bar.classList.remove('ab-up');
    const area = document.getElementById('command-line-area');
    if(!area || !area.classList.contains('collapsed') || document.body.classList.contains('fullscreen-mode')) return done();
    const bs = getComputedStyle(bar);
    if(bs.display === 'none' || bs.visibility === 'hidden') return done();
    const b = bar.getBoundingClientRect();
    if(!(b.width > 0 && b.height > 0)) return done();
    let top = null; // バーの下の端を合わせる高さ（重なる部品の上の端）
    for(const el of [area, document.getElementById('guide-help-btn')]) { // 下にある順
        if(!el) continue;
        const r = el.getBoundingClientRect();
        if(!(r.width > 0 && r.height > 0)) continue;
        const bottom = top === null ? b.bottom : top - 8, t0 = bottom - b.height;
        if(b.right > r.left - 4 && b.left < r.right + 4 && bottom > r.top - 4 && t0 < r.bottom + 4) top = r.top;
    }
    if(top === null) return done();
    bar.style.setProperty('--ab-lift', Math.round(window.innerHeight - top + 8) + 'px');
    bar.classList.add('ab-up');
    done();
}
// たたんで画面の下に寄せた別窓（スマホの幅）が、点の指定の帯に重なるなら、帯のすぐ上へよける。
// 帯にボタンが増えて2段になったとき（張り合わせの ↶ 1つ戻す・特大のボタン）に、別窓の見出しが ☑確定 を隠さないように（v5.59.3）
function _subviewsAvoidBar(bar) {
    if(!bar) return;
    const bs = getComputedStyle(bar);
    if(bs.display === 'none' || bs.visibility === 'hidden') return;
    const br = bar.getBoundingClientRect();
    if(!(br.height > 0)) return;
    for(const el of _panelFitSubviews) {
        if(!el || !el.isConnected || el.style.display === 'none' || !el.classList.contains('collapsed') || el.dataset.dockFrom === undefined) continue;
        const b = el.getBoundingClientRect();
        if(b.height > 0 && b.left < br.right && b.right > br.left && b.bottom > br.top - 4 && b.top < br.bottom) el.style.top = Math.max(60, Math.round(br.top - b.height - 6)) + 'px';
    }
}
function fitPanelAboveActionbar() {
    const p = document.getElementById('property-panel'), bar = document.getElementById('fs-dim-actionbar');
    _actionbarAvoidButtons(bar);
    _subviewsAvoidBar(bar);
    if(!p) return;
    // 一度外してから測り直すと、パネルの中のスクロールが先頭に戻るので、決まった高さを直接入れる（同じなら触らない）。
    // max-height なので、もともと短いパネルには何も起きない
    let limit = Infinity;
    if(p.style.display === 'flex' && !p.classList.contains('win-max') && !p.classList.contains('win-min')) {
        const pr = p.getBoundingClientRect();
        if(bar) {
            const bs = getComputedStyle(bar);
            if(bs.display !== 'none' && bs.visibility !== 'hidden') {
                const br = bar.getBoundingClientRect();
                const overlapX = br.left < pr.right && br.right > pr.left; // 横に離れていれば（パネルを動かした）制限しない
                if(br.height > 0 && overlapX && br.top > pr.top + 120) limit = Math.min(limit, br.top - pr.top - 16); // 出す場所が無いほど狭いときは何もしない
            }
        }
        if(window.innerWidth < 700) {
            for(const el of _panelFitSubviews) {
                if(!el || !el.isConnected || el.style.display === 'none') continue;
                const b = el.getBoundingClientRect();
                if(b.height > 0 && pr.top < b.top - 120) limit = Math.min(limit, b.top - pr.top - 6);
            }
        }
    }
    const want = isFinite(limit) ? Math.floor(limit) + 'px' : '';
    if(p.style.maxHeight !== want) p.style.maxHeight = want;
}
// パネルが出る動き（少し下から上がる）の途中で測ると、終わったあとにバーへ少し重なるので、動きのあとにもう一度測る
function fitPanelAboveActionbarSoon() { fitPanelAboveActionbar(); setTimeout(fitPanelAboveActionbar, 420); }
window.addEventListener('resize', () => fitPanelAboveActionbar());

// ===== パネルの ▁ たたむ・□ 画面いっぱい =====
// ▁: 見出しだけにする（図面を広く見たいとき）。もう一度押すと広げる。
// □: 上のバーと下のステータスバーのあいだいっぱいに広げる（表・一覧を大きく見たいとき）。❐ で元の大きさ・位置に戻す。
// 見た目は index.html の .win-min・.win-max（元の位置・大きさのインラインの指定は、そのまま残す）。✕ で閉じると元に戻す
function setPropertyPanelMinimized(on) {
    const p = document.getElementById('property-panel');
    if(!p) return;
    _ppChangeSize(p, () => {
        p.classList.toggle('win-min', !!on);
        _ppSyncButtons(p);
        if(!on) applyPanelPosition(p); // 見出しだけで画面の下のほうへ動かしていたら、広げた分がはみ出さない位置へ
    });
}
function setPropertyPanelMaximized(on) {
    const p = document.getElementById('property-panel');
    if(!p) return;
    _ppChangeSize(p, () => {
        p.classList.remove('win-min'); // たたんでいたら広げる
        p.classList.toggle('win-max', !!on);
        if(on) document.querySelectorAll('.subview').forEach((s) => { s.style.zIndex = ''; }); // 別窓より前に出す（パネルを触ったときと同じ）
        _ppSyncButtons(p);
        if(!on) applyPanelPosition(p); // 元の位置へ（広げているあいだに画面の大きさが変わっていたら、はみ出さない位置に）
    });
}
// 大きさを変える（UIの動き（試用）が入なら、前の形から新しい形へつながって変わる動きを付ける）
function _ppChangeSize(p, change) {
    if(typeof motionMorph === 'function') motionMorph(p, change); else change();
}
window.togglePropertyPanelMin = function() {
    const p = document.getElementById('property-panel');
    if(p) setPropertyPanelMinimized(!p.classList.contains('win-min'));
};
window.togglePropertyPanelMax = function() {
    const p = document.getElementById('property-panel');
    if(p) setPropertyPanelMaximized(!p.classList.contains('win-max'));
};
// ✕: 閉じて、たたむ・画面いっぱいも元に戻す（次に開くときは、ふつうの大きさ）
function closePropertyPanel() {
    const p = document.getElementById('property-panel');
    hidePropertyPanel(); // 先に閉じる（UIの動き（試用）で、閉じる前の形のまま消えるように）
    if(p) { p.classList.remove('win-min', 'win-max'); _ppSyncButtons(p); }
}
function _ppSyncButtons(p) {
    winSyncButtons(document.getElementById('property-panel-min'), document.getElementById('property-panel-max'), p.classList.contains('win-min'), p.classList.contains('win-max'));
}
// 見出しの ▁・□ ボタンの説明（押すと何をするか）を、いまの状態に合わせる（パネル・別窓）。□ と ❐ の絵は CSS の .win-max で切り替える
function winSyncButtons(foldBtn, maxBtn, folded, maxed) {
    if(foldBtn) { foldBtn.title = folded ? '広げる' : 'たたむ（見出しだけにする）'; foldBtn.setAttribute('aria-pressed', String(!!folded)); }
    if(maxBtn) { maxBtn.title = maxed ? '元の大きさに戻す' : '画面いっぱいに広げる'; maxBtn.setAttribute('aria-pressed', String(!!maxed)); }
}
// 見出しの □ の絵（index.html の SVG の部品。窓が .win-max のときは ❐ を出す）。別窓の見出しで使う
const WIN_MAX_ICONS = '<svg class="win-ico win-ico-max" aria-hidden="true"><use href="#ico-win-max"></use></svg>' +
    '<svg class="win-ico win-ico-restore" aria-hidden="true"><use href="#ico-win-restore"></use></svg>';
// 画面いっぱいに広げて出しているか（たたんでいるあいだは、元の位置・大きさの見出しだけなので含めない）
function winMaxShown(el) {
    return !!el && el.classList.contains('win-max') && !el.classList.contains('win-min') && !el.classList.contains('collapsed');
}
// パネルが図面を隠しているか（スマホの幅、または □ で画面いっぱいに広げているとき）。
// 図面で点を指定するあいだ・図面に置いた表を見せるときは、パネルを隠す（指定が終わるとまた出す）
function panelCoversDrawing() {
    return window.innerWidth < 700 || winMaxShown(document.getElementById('property-panel'));
}

// ===== フローティングパネルの移動 =====
// パネルが図面の見たい場所を隠すことがあるため、見出し部分をつまんで動かせるようにする。
// ・パネル全体が必ず画面の中に収まるように位置を制限する（画面外に出て見失わない）
// ・置いた場所は次に開いたときも覚えている（端末に保存。保存できない環境でも動く）
// ・画面の回転やサイズ変更のときは、はみ出した分だけ画面内に戻す
const PANEL_POS_KEY = 'cad_panel_pos';
// 覚えている位置（パネルごとに別の名前で覚えられる: panel.dataset.posKey。無ければ設定などのパネルと共通）
function _panelSavedPos(key) {
    try { const v = JSON.parse(localStorage.getItem(key || PANEL_POS_KEY) || 'null'); return (v && isFinite(v.left) && isFinite(v.top)) ? v : null; } catch { return null; }
}
// 指定した位置をパネルが画面内に収まる範囲へ丸める
function _panelClampPos(panel, left, top) {
    const w = panel.offsetWidth || 320, h = panel.offsetHeight || 100;
    const maxL = Math.max(0, window.innerWidth - w), maxT = Math.max(0, window.innerHeight - h);
    return { left: Math.min(Math.max(0, left), maxL), top: Math.min(Math.max(0, top), maxT) };
}
function _panelApplyPos(panel, left, top) {
    const p = _panelClampPos(panel, left, top);
    panel.style.left = p.left + 'px';
    panel.style.top = p.top + 'px';
    panel.style.right = 'auto';
    panel.style.transform = 'none';   // 既定の「中央寄せ(translateX(-50%))」を解除する
    panel.style.animation = 'none';   // 表示アニメーションも中央寄せを使うため切る
    panel.dataset.moved = '1';
    return p;
}
// 動かしたパネルを、いまの画面サイズに合わせて置き直す（表示時・画面サイズ変更時）。
// 画面いっぱいのあいだは何もしない（元の位置は ❐ で戻すときのために、そのまま残す）
function applyPanelPosition(panel) {
    if(!panel || winMaxShown(panel)) return;
    const pos = (panel.dataset.moved === '1') ? { left: parseFloat(panel.style.left) || 0, top: parseFloat(panel.style.top) || 0 } : _panelSavedPos(panel.dataset.posKey);
    if(!pos) return;
    _panelApplyPos(panel, pos.left, pos.top);
}
// パネルを画面中央の初期位置へ戻す
function resetPanelPosition(panel) {
    if(!panel) return;
    panel.style.left = ''; panel.style.top = ''; panel.style.right = ''; panel.style.transform = ''; panel.style.animation = '';
    delete panel.dataset.moved;
    try { localStorage.removeItem(panel.dataset.posKey || PANEL_POS_KEY); } catch { /* 保存できなくても続行 */ }
}
// handle をつまんで panel を動かせるようにする（マウス・指・ペン共通）。posKey を渡すと、そのパネルだけの位置として覚える
function makePanelDraggable(panel, handle, posKey) {
    if(!panel || !handle || handle.dataset.dragReady === '1') return;
    handle.dataset.dragReady = '1';
    if(posKey) panel.dataset.posKey = posKey;
    let drag = null;
    handle.addEventListener('pointerdown', (e) => {
        if(e.button !== undefined && e.button !== 0) return;
        if(e.target.closest('button, input, select, textarea, a')) return; // 閉じるボタンなどの操作を邪魔しない
        if(winMaxShown(panel)) return; // 画面いっぱいのあいだは動かさない（❐ で元の大きさ・位置に戻す）
        const r = panel.getBoundingClientRect();
        drag = { id: e.pointerId, dx: e.clientX - r.left, dy: e.clientY - r.top, moved: false };
        _panelApplyPos(panel, r.left, r.top); // つまんだ瞬間の見た目の位置をそのまま引き継ぐ
        try { handle.setPointerCapture(e.pointerId); } catch { /* 取得できなくても続行 */ }
        e.preventDefault();
    });
    handle.addEventListener('pointermove', (e) => {
        if(!drag || e.pointerId !== drag.id) return;
        drag.moved = true;
        _panelApplyPos(panel, e.clientX - drag.dx, e.clientY - drag.dy);
        e.preventDefault();
    });
    const end = (e) => {
        if(!drag || e.pointerId !== drag.id) return;
        if(drag.moved) {
            const pos = _panelClampPos(panel, parseFloat(panel.style.left) || 0, parseFloat(panel.style.top) || 0);
            try { localStorage.setItem(panel.dataset.posKey || PANEL_POS_KEY, JSON.stringify(pos)); } catch { /* 保存できなくても続行 */ }
        }
        try { handle.releasePointerCapture(drag.id); } catch { /* 解放できなくても続行 */ }
        const moved = drag.moved;
        drag = null;
        if(moved && panel.id === 'property-panel') fitPanelAboveActionbar(); // 動かした先で、下のバーとの重なりを測り直す
    };
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    // 見出しのダブルタップで元の位置（画面中央）に戻す
    handle.addEventListener('dblclick', (e) => {
        if(e.target.closest('button') || winMaxShown(panel)) return;
        resetPanelPosition(panel);
        showToast('パネルの位置を戻しました');
    });
}
window.makePanelDraggable = makePanelDraggable;
window.resetPanelPosition = resetPanelPosition;

// アクションバー表示制御ヘルパー
function showActionbarControls(options = {}) {
    const ab = document.getElementById('fs-dim-actionbar');
    if(!ab) return;
    ab.style.display = 'flex';
    const confirmBtn = ab.querySelector('button[onclick="dimConfirmPoint()"]');
    const modeToggle = document.getElementById('dim-mode-toggle');
    const dirToggle = document.getElementById('dim-dir-toggle');
    if(confirmBtn) confirmBtn.style.display = options.hideConfirm ? 'none' : '';
    if(modeToggle) modeToggle.style.display = options.showMode ? '' : 'none';
    if(dirToggle) dirToggle.style.display = options.showDir ? '' : 'none';
    // 基点測定・ポリライン・線分のボタンは他のコマンドでは出さない
    const plineClose = document.getElementById('pline-close-btn'); if(plineClose) plineClose.style.display = 'none';
    const lineUndo = document.getElementById('line-undo-btn'); if(lineUndo) lineUndo.style.display = 'none';
    const writeBtn = document.getElementById('dim-meas-write'); if(writeBtn) writeBtn.style.display = 'none';
    const measBaseBtn = document.getElementById('dim-meas-base'); if(measBaseBtn) measBaseBtn.style.display = 'none';
    fitPanelAboveActionbarSoon(); // 開いているパネルがバーに隠れないように（v5.58）
}

// テキスト用パネル開始関数
function startTextPlacement() {
    const txtInput = document.getElementById('prop-text-val');
    const hInput = document.getElementById('prop-text-h');
    const contInput = document.getElementById('prop-text-cont');
    
    if(!txtInput.value) { fieldError(txtInput, '文字を入れてください'); return; }
    fieldOk(txtInput);
    // 高さ: 空欄なら 20。読めない・0 以下なら欄に理由を出す（以前は黙って 20 にした）
    const hv = hInput ? fieldNum(hInput, { gt: 0, allowEmpty: true, what: '高さ' }) : null;
    if(hv === undefined) return;
    
    cmdState.textStr = txtInput.value;
    cmdState.textHeight = (hv > 0) ? fromDisplayUnit(hv, 'len') : 20; // 入力は表示の単位
    cmdState.isContinuous = contInput ? contInput.checked : true;
    cmdState.previewWcs = { x: mouse.wcsX || 0, y: mouse.wcsY || 0 };
    
    cmdState.mode = 'WAITING_TEXT_PLACE';
    setPrompt('文字の配置点をタップ → 「確定」で配置');
    addCommandLog('-> 配置点をタップし、画面下の「確定」を押してください');
    hidePropertyPanel();
    showActionbarControls({ showMode: false });
    
    // カーソルにプレビューを出したいので再描画
    render();
}

let activeCommandName = '';

// トグルコマンド: 同じコマンドを再押しでキャンセル（エスケープ動作）
function toggleCommand(cmd) {
    if(cmdState.mode === 'WAITING_PLINE_NEXT' && activeCommandName === cmd && cmdState.points.length >= 2) { finishPline(false); return; }
    if(cmdState.mode !== 'IDLE' && activeCommandName === cmd) {
        addCommandLog('* キャンセル *');
        resetCommand();
        return;
    }
    activeCommandName = cmd;
    issueCommand(cmd);
}

// 図面を閉じる（全オブジェクト削除 + 新規作成）
function closeDrawing() {
    if(entities.length === 0 && !(typeof layoutsExist === 'function' && layoutsExist())) { addCommandLog('図面は空です'); return; } // レイアウトだけの図面も閉じられる
    // 以前は確認なしで全部消していた（アプリを閉じると ↩ でも戻せない）
    const unsaved = (typeof _hasUnsavedProjectChanges === 'function') && _hasUnsavedProjectChanges();
    const msg = unsaved
        ? '保存していない変更があります。\n図面を閉じると、図形がすべて消えます（↩ で戻せるのは、アプリを閉じるまでです）。\n\n閉じますか？'
        : '図面を閉じます（図形がすべて消えます）。よろしいですか？';
    cadConfirm({ title: '図面を閉じる', message: msg, ok: '閉じる', danger: unsaved }, (ok) => {
        if(!ok) { addCommandLog('-> 図面を閉じるのをやめました'); return; }
        _closeDrawingNow();
    });
}
function _closeDrawingNow() {
    saveUndo();
    resetForNewDrawing();
    entities.length = 0;
    if(typeof layoutsClear === 'function') layoutsClear(); // レイアウトも閉じる（↩ で戻せる）
    layers.splice(0, layers.length, {name:'0', color:'#00ffff', visible:true});
    currentLayerIndex = 0;
    initLayers();
    if(typeof window.updateLayerPanel === 'function') window.updateLayerPanel();
    if(typeof window.setCurrentProjectName === 'function') window.setCurrentProjectName(null);
    if(typeof outputNameSet === 'function') outputNameSet(''); // 出力名も外す（cad-outname.js）
    if(typeof _pings !== 'undefined') _pings = []; // ピンの知らせの波も消す（cad-ping.js）
    resetCommand();
    setDrawingName('新規図面');
    resetUCS();
    addCommandLog('-> 図面を閉じました（全オブジェクト削除）');
    render();
}

// 別の図面に入れ替わるとき（開く・置き換える・閉じる）の片付け。前の図面の点・図形の番号を覚えている機能を、まとめて元に戻す（v5.63.1）。
// 図形の番号（ID）は図面ごとに 1 から付くので、残すと、開いた図面の関係ない図形を指してしまう
// （前の図面で選んだまま開くと別の図形が選ばれている・座標一覧の行を消すと別の図形が消える・杭打ちの「済」が別の図形に付く・求積が前の区画のまま など）。
// 途中のコマンド・選択・求積・点の欄・張り合わせ・杭打ちの順番・相対入力の基準を捨て、前の図面の中身を出しているパネルを閉じる
const DRAWING_FREE_PANELS = ['画層一括管理', 'ブロック管理', 'オプション', '⭐ お気に入り', '❓ ヘルプ・操作ガイド', '📱 このアプリを渡す', '📡 TS連携']; // 開いたままでよいパネル（図面によらない・自分で描き直す）
function resetForNewDrawing() {
    if(cmdState.mode !== 'IDLE') resetCommand();
    else { cmdState = _makeCmdState(); if(typeof snapToolsReset === 'function') snapToolsReset(); if(typeof updateSelectionBar === 'function') updateSelectionBar(); }
    if(typeof alignReset === 'function') alignReset();               // 張り合わせ（cad-align.js）
    if(typeof cogoDrawingReset === 'function') cogoDrawingReset();   // 測量計算の点の欄・求積の対象（cad-cogo-ui.js）
    if(typeof stakeDrawingReset === 'function') stakeDrawingReset(); // 杭打ちの順番（cad-stake.js）
    if(typeof snapSetLastInput === 'function') snapSetLastInput(null); // 相対入力（@）の基準（cad-snap.js）
    if(typeof _pings !== 'undefined') _pings = [];                   // ピンの知らせの波（cad-ping.js）
    cmdExtEach('drawingReset');                                      // 測点と離れの中心線・比べの表など（v5.64〜）
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    if(p && p.style.display === 'flex' && t && !DRAWING_FREE_PANELS.includes(t.textContent)) hidePropertyPanel();
}

// 図面名の表示更新
function setDrawingName(name) {
    // 別の図面になったら、前の図面の「色をまとめて変える」の選び（cad-panels.js）と座標読取の拡大の中心は使わない（v5.52）
    if(typeof lmBulkReset === 'function') lmBulkReset();
    if(typeof alignReset === 'function') alignReset(); // 張り合わせの途中もやめる（動かす図形は前の図面のもの。cad-align.js）
    if(typeof window.updateBlockManagerContent === 'function') setTimeout(() => window.updateBlockManagerContent(), 0); // 開いたままのブロック管理も、開いた図面のものに
    if(typeof typeViewSync === 'function') setTimeout(() => typeViewSync(true), 0); // 開いた図面が種類で絞ってあれば、上のバーの 👁 に印（図形を入れ終えてから。cad-typeview.js）
    window._fsZoomAnchor = null;
    if(typeof dropboxDrawingChanged === 'function') dropboxDrawingChanged(name); // Dropbox の保存先（開いた図面のフォルダ）を覚えるか（cad-dropbox.js）
    window._drawingName = name || ''; // 新UIでは表示欄が無いため、エクスポート名などに使う
    const el = document.getElementById('drawing-name');
    if(el) { el.textContent = name; el.title = name; }
}


// ===== 初期化 =====
function resizeCanvas() {
    const w = container.clientWidth || window.innerWidth || 800;
    const h = container.clientHeight || window.innerHeight || 600;
    if(canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
    }
    if(view.x === 0 && view.y === 0 && w > 0 && h > 0) {
        view.x = w / 2;
        view.y = h / 2;
    }
    render();
}

function init() {
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    // フローティングパネルは見出しをつまんで移動できる
    makePanelDraggable(document.getElementById('property-panel'), document.getElementById('property-panel-header'));
    window.addEventListener('resize', () => applyPanelPosition(document.getElementById('property-panel')));
    if(view.x === 0 && view.y === 0) {
        view.x = (canvas.width || window.innerWidth) / 2;
        view.y = (canvas.height || window.innerHeight) / 2;
    }
    initLayers();
    setupEventListeners();
    render();
}
// 上のバーの作図画層: 欄に収まらない画層名は、頭と後ろを残して真ん中を「…」にして見せる（v5.63.2）。
// 頭から切ると、外部参照の画層（「図面名$0$画層名」）がどれも同じに見える。一覧を開くあいだ（open）は元の名前に戻す。
// 見せ方だけを変える（option の label 属性）。画層名そのもの（textContent・value）は変えない
function midEllipsis(text, fits) {
    if(fits(text)) return text;
    const cs = Array.from(text);
    for(let n = cs.length - 1; n >= 2; n--) { // 残す字数を減らしていく。後ろを多めに（頭 1：後ろ 2）
        const h = Math.max(1, Math.round(n / 3)), t = cs.slice(0, h).join('') + '…' + cs.slice(cs.length - (n - h)).join('');
        if(fits(t)) return t;
    }
    return cs[0] + '…';
}
function layerSelectLabel(open) {
    const s = document.getElementById('layer-select');
    if(!s) return;
    Array.from(s.options).forEach((o) => o.removeAttribute('label'));
    const o = s.options[s.selectedIndex];
    if(o) s.title = '作図画層: ' + o.textContent;
    if(open || !o || !s.clientWidth) return; // 隠れているとき・幅の無い環境では、そのまま
    let ctx = null;
    try { ctx = (layerSelectLabel.cv || (layerSelectLabel.cv = document.createElement('canvas'))).getContext('2d'); } catch { ctx = null; }
    if(!ctx) return;
    const st = getComputedStyle(s);
    ctx.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`;
    const room = s.clientWidth - (parseFloat(st.paddingLeft) || 0) - (parseFloat(st.paddingRight) || 0) - 20; // 20: ▼ の分
    const t = midEllipsis(o.textContent, (x) => ctx.measureText(x).width <= room);
    if(t !== o.textContent) o.setAttribute('label', t);
}
window.addEventListener('resize', () => layerSelectLabel());
function initLayers() {
    const s = document.getElementById('layer-select'); 
    const fsS = document.getElementById('fs-layer-select');
    if(s) s.innerHTML='';
    if(fsS) fsS.innerHTML='';
    
    layers.forEach((l,i) => {
        if(s) { const o = document.createElement('option'); o.value=i; o.textContent=l.name; s.appendChild(o); }
        if(fsS) { const o2 = document.createElement('option'); o2.value=i; o2.textContent=l.name; fsS.appendChild(o2); }
    });

    // 現在の画層を選択状態に反映
    if(!layers[currentLayerIndex]) currentLayerIndex = 0;
    if(s) s.value = currentLayerIndex;
    if(fsS) fsS.value = currentLayerIndex;

    updateLayerColorDisplay();
    layerSelectLabel();
    if(s) { s.onpointerdown = s.onkeydown = () => layerSelectLabel(true); s.onblur = () => layerSelectLabel(); }

    // onchange代入にすることで、initLayersが複数回呼ばれてもリスナーが多重登録されない
    const handleChange = (e) => { window.changeCurrentLayer(e.target.value); layerSelectLabel(); };
    if(s) s.onchange = handleChange;
    if(fsS) fsS.onchange = handleChange;
}
window.changeCurrentLayer = function(val) {
    const idx = parseInt(val);
    if(isNaN(idx)) return;
    currentLayerIndex = idx;
    updateLayerColorDisplay();
    const s = document.getElementById('layer-select');
    if(s && s.value != val) s.value = val;
    layerSelectLabel();
    const fsS = document.getElementById('fs-layer-select');
    if(fsS && fsS.value != val) fsS.value = val;
    
    // 画層管理フローティングパネルの内容を更新
    if (typeof window.updateLayerManagerContent === 'function') {
        window.updateLayerManagerContent();
    }
    
    commandInput.focus();
};
function updateLayerColorDisplay() { document.getElementById('current-layer-color').style.backgroundColor=layers[currentLayerIndex].color; }


// ===== Undo/Redo =====
// 画層の表示/非表示・色などもUndo対象にするため、entitiesとlayersをセットで記録する
// ===== 元に戻す（Undo）の履歴 =====
// 以前は編集のたびに全図形を丸ごと複製していたため、3万図形の図面では20回の編集で約200MBを使い、
// 50回分の履歴でスマホのブラウザが落ちる恐れがあった。
// 今は図形を1つずつ文字列（JSON）にして保存し、前の履歴から変わっていない図形は同じ文字列を共有する。
// → メモリは「図面1枚分 ＋ 変更した図形の分」だけで済む。
// ↩ の記録の通し番号。記録の数は 50 で頭打ちになるので、「そのあとに別の操作をしたか」は数ではなく、いちばん新しい記録の番号で見る（v5.63.1）
let _undoNo = 0;
function undoMark() { const t = undoStack[undoStack.length - 1]; return (t && t.no) || 0; }
let _undoStrCache = null; // Map<図形ID, 文字列>: 直近の履歴（重複排除の比較用）

// 履歴に残す文字列。bbox（外形）と _hits（寸法の画面上の当たり判定）は描画時に作り直す派生データなので含めない
function _serializeEntity(e) {
    const bb = e.bbox, hh = e._hits;
    if(bb === undefined && hh === undefined) return JSON.stringify(e);
    if(bb !== undefined) e.bbox = undefined; // JSON.stringify は値が undefined のキーを出力しない
    if(hh !== undefined) e._hits = undefined;
    try { return JSON.stringify(e); }
    finally { if(bb !== undefined) e.bbox = bb; if(hh !== undefined) e._hits = hh; }
}
function _undoSnapshot() {
    ensureEntityIds();
    const n = entities.length;
    const ids = new Array(n), strs = new Array(n);
    const prev = _undoStrCache;
    const next = new Map();
    for(let i = 0; i < n; i++) {
        const e = entities[i];
        let s = _serializeEntity(e);
        const old = prev ? prev.get(e.id) : undefined;
        if(old === s) s = old; // 内容が同じなら前の履歴の文字列を共有（新しい文字列はすぐ捨てられる）
        ids[i] = e.id; strs[i] = s; next.set(e.id, s);
    }
    _undoStrCache = next;
    // レイアウト（cad-layout.js）は取り込みのたびに作り直し、中を書き換えないので、同じ配列を指すだけでよい
    // SIMA の変換の張り合わせ点（図面側の座標を「図面を SIMA に合わせる」で動かすので、↩・やり直しで一緒に戻す。cad-helmert-rev.js）
    const hp = (typeof _helm !== 'undefined' && _helm.src && _helm.pairs.length) ? { src: _helm.src.name, pairs: JSON.stringify(_helm.pairs) } : undefined;
    // 現在の画層の名前（画層の並びが変わる ↩ のときだけ使う。v5.58.3）
    const cur = layers[currentLayerIndex] ? layers[currentLayerIndex].name : undefined;
    return { v: 2, ids, strs, layers: JSON.stringify(layers), lay: (typeof cadLayouts !== 'undefined') ? cadLayouts : undefined, helm: hp, cur, no: ++_undoNo };
}
function _applyUndoSnapshot(s) {
    if(Array.isArray(s)) { entities = s; } // 旧形式（entities配列のみ）との互換
    else if(s.v === 2) {
        // 直前に _undoSnapshot() した「今の状態」と同じ内容の図形は、オブジェクトをそのまま使う（外形の再計算も不要）
        const curStr = _undoStrCache || new Map();
        const curObj = new Map();
        for(const e of entities) if(e && !curObj.has(e.id)) curObj.set(e.id, e);
        const next = new Array(s.ids.length);
        const cache = new Map();
        for(let i = 0; i < s.ids.length; i++) {
            const id = s.ids[i], str = s.strs[i];
            const keep = curObj.get(id);
            next[i] = (keep && curStr.get(id) === str) ? keep : JSON.parse(str);
            cache.set(id, str);
        }
        entities = next;
        const namesBefore = layers.map(l => l.name).join('\n');
        layers = JSON.parse(s.layers);
        // 画層の並びが変わるとき（ファイルの置き換え・画層の追加や削除を戻す）は、そのときの現在の画層に戻す（v5.58.3）。
        // 以前は番号のままで、置き換えを ↩ で戻すと現在の画層が 0 になり、次に描く線が画層 0 に入っていた。
        // 並びが同じ（ふつうの作図の ↩）なら、選んでいる画層は変えない
        if(typeof s.cur === 'string' && layers.map(l => l.name).join('\n') !== namesBefore) {
            const ci = layers.findIndex(l => l.name === s.cur);
            if(ci >= 0) currentLayerIndex = ci;
        }
        _undoStrCache = cache;
        if(s.lay !== undefined && typeof layoutsRestoreRef === 'function') layoutsRestoreRef(s.lay);
        if(s.helm && typeof _helm !== 'undefined' && _helm.src && _helm.src.name === s.helm.src) { // 同じ SIMA を開いているときだけ
            try { _helm.pairs = JSON.parse(s.helm.pairs); if(typeof _helmSolveNow === 'function') _helmSolveNow(); } catch { /* 戻せなくてもよい */ }
        }
    }
    else { entities = s.entities; layers = s.layers; }
    // 選択はIDで保持しているため、戻した後も同じ図形を指す（存在しなくなった図形は自動で外れる）
    _idIndexCache = null;
    ensureEntityIds();
    // 画層UIを同期
    initLayers();
    if(typeof window.updateLayerPanel === 'function') window.updateLayerPanel();
    updatePropertiesPanel();
    if(typeof window.updateCoordListContent === 'function' && document.getElementById('coord-list-rows')) window.updateCoordListContent(); // 開いている座標一覧も
}
function saveUndo() {
    if(typeof typeViewSyncSoon === 'function') typeViewSyncSoon(); // このあとの操作で「種類で絞る」の様子が変わるかもしれない: 終わってから、👁 の印を合わせる（cad-typeview.js）
    ensureEntityIds(); // 履歴にもIDを残し、元に戻した後も選択が同じ図形を指すようにする
    _bumpGeomEpoch();
    undoStack.push(_undoSnapshot());
    if(undoStack.length>50) undoStack.shift();
    redoStack=[];
    // 自動保存トリガー
    if(typeof scheduleAutoSave === 'function') scheduleAutoSave();
}
function undo() { if(typeof layoutActive === 'function' && layoutActive()) layoutShowModel(); if(typeof guideNotify === 'function') guideNotify('undo'); if(!undoStack.length){notify('元に戻す操作がありません', 1800);return;} _bumpGeomEpoch(); const now = _undoSnapshot(); now.of = undoMark(); redoStack.push(now); _applyUndoSnapshot(undoStack.pop()); render(); addCommandLog('-> 元に戻す'); if(typeof scheduleAutoSave === 'function') scheduleAutoSave(); if(typeof alignAfterUndo === 'function') alignAfterUndo(); if(typeof typeViewSync === 'function') typeViewSync(true); }
function redo() { if(typeof layoutActive === 'function' && layoutActive()) layoutShowModel(); if(!redoStack.length){notify('やり直す操作がありません', 1800);return;} _bumpGeomEpoch(); const next = redoStack.pop(), now = _undoSnapshot(); if(next.of) now.no = next.of; /* 戻す前と同じ記録になる */ undoStack.push(now); _applyUndoSnapshot(next); render(); addCommandLog('-> やり直し'); if(typeof scheduleAutoSave === 'function') scheduleAutoSave(); if(typeof alignAfterUndo === 'function') alignAfterUndo(); if(typeof typeViewSync === 'function') typeViewSync(true); }
