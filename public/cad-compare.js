// ===== Web CAD 設計と実測の比べ =====
// cad-compare.js - 「⚖ 設計と実測」パネル（v5.64）。設計の点と実測の点を点名で対応させ、ずれ（ΔX・ΔY・距離・ΔH）を表にする。
//   設計・実測のそれぞれを、図面の測点か、ファイル（SIMA、または「点名,X,Y,Z」の CSV）から選ぶ。
//   ずれは 実測 − 設計。数は mm（0.1mm まで）。距離が許容差を超えた点に ✕ を付け、図面の上にも赤い輪で出す。
//   表は CSV・PDF に出せる。差を図面に書くのは cad-compare-put.js（書くまで図面は変えない）。
// 計算の値は測量座標（X が北・Y が東、m）。図面が mm でも m で比べる。

const COMPARE_TITLE = '⚖ 設計と実測';
const COMPARE_ROW_MAX = 20000; // これより多い点は読まない
const _cmp = {
    src: { d: 'drawing', m: 'file' },  // 'drawing'（図面の測点）| 'file'
    file: { d: null, m: null },        // { name, points: [{ num, name, X, Y, z }], kind, skipped }
    tol: '20', sort: 'order',
    res: null, focus: -1,
};

// ===== 計算 =====
// ファイルの文字 → 点。SIMA か、「点名,X,Y[,Z]」「番号,点名,X,Y[,Z]」の CSV（タブ区切りも）
// 並びの決め方は、座標CSV の取り込み（cad-csv-import.js の _csvRolesOfRow）と同じ:
//   見出しの行（点番号・点名・X・Y・標高）があれば、その並び。なければ、数だけの行は 3列=点名,X,Y／4列=点名,X,Y,Z／5列以上=番号,点名,X,Y,Z
function compareParsePoints(text) {
    const src = String(text === undefined || text === null ? '' : text);
    const num = (s) => (s !== undefined && /^[-+]?(\d+\.?\d*|\.\d+)$/.test(String(s).trim())) ? Number(s) : null;
    // SIMA と見るのは、SIMA の行（A00・Z00・G00・A99）があるか、A01 の行が「A01,番号（数）,点名,X（数）,Y（数）」の形のとき。
    // 「A01」という点名の CSV（A01,100,200,5）を SIMA と取りちがえない
    const simaLine = /^\s*(A00|Z00|G00|A99)\s*,/im.test(src) || src.split(/\r\n|\r|\n/).some((l) => {
        const f = l.split(',').map((s) => s.trim());
        return /^A01$/i.test(f[0]) && num(f[1]) !== null && num(f[3]) !== null && num(f[4]) !== null;
    });
    if(simaLine) { const s = parseSima(src); return { points: s.points, kind: 'sima', skipped: s.skipped }; }
    const points = [];
    let skipped = 0, roles = null, first = true;
    src.split(/\r\n|\r|\n/).forEach((raw) => {
        const line = raw.replace(/^\uFEFF/, '').trim();
        if(!line) return;
        const f = line.split(/[,\t]/).map((s) => s.trim().replace(/^"(.*)"$/, '$1'));
        if(first) { // 見出しの行: X・Y と、点名か点番号の列が分かるときだけ使う（点としては数えない）
            first = false;
            const r = (typeof _csvRoleOfName === 'function') ? f.map((s) => _csvRoleOfName(s)) : [];
            if(r.includes('X') && r.includes('Y') && (r.includes('name') || r.includes('num'))) { roles = r; return; }
        }
        let p = null;
        if(roles) {
            const at = (k) => { const i = roles.indexOf(k); return i >= 0 ? f[i] : undefined; };
            const nm = at('name') || '', no = at('num') || '';
            if((nm !== '' || no !== '') && num(at('X')) !== null && num(at('Y')) !== null) p = { num: no, name: nm || no, X: num(at('X')), Y: num(at('Y')), z: num(at('Z')) };
        }
        if(!p) {
            const filled = f.filter((s) => s !== '');
            if(filled.length >= 5 && filled.slice(0, 5).every((s) => num(s) !== null)) p = { num: filled[0], name: filled[1], X: num(filled[2]), Y: num(filled[3]), z: num(filled[4]) }; // 数だけ5列: 番号,点名,X,Y,Z
            else if(f.length >= 3 && f[0] !== '' && num(f[1]) !== null && num(f[2]) !== null) p = { num: '', name: f[0], X: num(f[1]), Y: num(f[2]), z: num(f[3]) };
            else if(f.length >= 4 && (f[0] !== '' || f[1] !== '') && num(f[2]) !== null && num(f[3]) !== null) p = { num: f[0], name: f[1] || f[0], X: num(f[2]), Y: num(f[3]), z: num(f[4]) };
        }
        if(p) points.push(p); else skipped++;
    });
    return { points, kind: 'csv', skipped };
}
// 0.1mm までに丸めた mm（m → mm）
function compareMm(v) { return Math.round(v * 1e4) / 10; }
// 点名で対応させる。design・meas: [{ name, num, X, Y, z }]（m）。tolMm: 許容差（mm。0・なしなら判定しない）
// 戻り値 { rows: [{ name, d, m, dX, dY, dS, dH, over }], onlyDesign, onlyMeas, dupDesign, dupMeas, stats: { n, over, max, maxName, mean, rms, maxH, maxHName } }
// ずれは 実測 − 設計（m）。同じ名前が2つ以上あるときは、初めのものを使う（dup に数える）
function compareMatch(design, meas, tolMm) {
    const keyOf = (p) => { const n = String(p.name === undefined || p.name === null ? '' : p.name).trim(); return n !== '' ? n : (String(p.num || '').trim() !== '' ? '#' + String(p.num).trim() : ''); };
    const norm = (k) => cogoHalfWidth(k).toLowerCase();
    const exact = new Map(), loose = new Map();
    let dupMeas = 0;
    (meas || []).forEach((p, i) => { const k = keyOf(p); if(k === '') return; if(exact.has(k)) { dupMeas++; return; } exact.set(k, i); if(!loose.has(norm(k))) loose.set(norm(k), []); loose.get(norm(k)).push(i); });
    const used = new Set(), seen = new Set(), rows = [], onlyDesign = [];
    let dupDesign = 0;
    const tol = tolMm > 0 ? tolMm : 0;
    // 名前がぴったり同じ組を先に全部決めてから、全角・半角／大文字・小文字ちがいの組を決める
    // （「a1」と「A1」が両方あるとき、先に出た「a1」が実測の「A1」を取ってしまわないように）
    const list = [];
    (design || []).forEach((d) => {
        const k = keyOf(d);
        if(k === '') return;
        if(seen.has(k)) { dupDesign++; return; }
        seen.add(k);
        const it = { d, k, j: undefined };
        if(exact.has(k)) { it.j = exact.get(k); used.add(it.j); }
        list.push(it);
    });
    list.forEach((it) => {
        if(it.j !== undefined) return;
        const l = (loose.get(norm(it.k)) || []).find((i) => !used.has(i));
        if(l !== undefined) { it.j = l; used.add(l); }
    });
    list.forEach(({ d, k, j }) => {
        if(j === undefined) { onlyDesign.push(k); return; }
        const m = meas[j], dX = m.X - d.X, dY = m.Y - d.Y, dS = Math.hypot(dX, dY);
        const hz = (v) => (typeof v === 'number' && isFinite(v));
        rows.push({ name: k, d: { X: d.X, Y: d.Y, z: hz(d.z) ? d.z : null }, m: { X: m.X, Y: m.Y, z: hz(m.z) ? m.z : null }, dX, dY, dS,
            dH: (hz(d.z) && hz(m.z)) ? m.z - d.z : null, over: tol > 0 && compareMm(dS) > tol });
    });
    const onlyMeas = [];
    (meas || []).forEach((p, i) => { const k = keyOf(p); if(k !== '' && exact.get(k) === i && !used.has(i)) onlyMeas.push(k); });
    const st = { n: rows.length, over: 0, max: 0, maxName: '', mean: 0, rms: 0, maxH: null, maxHName: '' };
    let sum = 0, sq = 0;
    rows.forEach((r) => {
        if(r.over) st.over++;
        if(r.dS > st.max || st.maxName === '') { st.max = r.dS; st.maxName = r.name; }
        sum += r.dS; sq += r.dS * r.dS;
        if(r.dH !== null && (st.maxH === null || Math.abs(r.dH) > Math.abs(st.maxH))) { st.maxH = r.dH; st.maxHName = r.name; }
    });
    if(rows.length) { st.mean = sum / rows.length; st.rms = Math.sqrt(sq / rows.length); }
    return { rows, onlyDesign, onlyMeas, dupDesign, dupMeas, stats: st };
}
// 座標（m）。小数3桁（4桁目があるデータは4桁まで）
function _cmpCoord(v) { const s = cogoFix(v, 4); return s.endsWith('0') ? s.slice(0, -1) : s; }
function _cmpSigned(mm) { const t = cogoFix(mm, 1); return (mm > 0 && Number(t) !== 0 ? '+' : '') + t; }
// 表の CSV（座標は m・ずれは mm）
function compareCsv(res, meta) {
    const q = (s) => { const t = String(s === undefined || s === null ? '' : s); return /[",\r\n]/.test(t) ? '"' + t.replace(/"/g, '""') + '"' : t; };
    const m = meta || {}, st = res.stats, L = [];
    L.push(['設計と実測の比べ', m.title || ''].map(q).join(','));
    L.push(['設計', m.design || '', '実測', m.meas || '', '許容差(mm)', m.tol > 0 ? m.tol : 'なし'].map(q).join(','));
    L.push(['対応した点', st.n, '許容差を超えた点', m.tol > 0 ? st.over : '', '最大(mm)', st.n ? cogoFix(compareMm(st.max), 1) : '', '平均(mm)', st.n ? cogoFix(compareMm(st.mean), 1) : '', 'RMS(mm)', st.n ? cogoFix(compareMm(st.rms), 1) : ''].map(q).join(','));
    L.push(['点名', '設計X', '設計Y', '設計H', '実測X', '実測Y', '実測H', 'ΔX(mm)', 'ΔY(mm)', '距離(mm)', 'ΔH(mm)', '判定'].join(','));
    const z = (v) => (v === null ? '' : _cmpCoord(v));
    res.rows.forEach((r) => L.push([r.name, _cmpCoord(r.d.X), _cmpCoord(r.d.Y), z(r.d.z), _cmpCoord(r.m.X), _cmpCoord(r.m.Y), z(r.m.z),
        cogoFix(compareMm(r.dX), 1), cogoFix(compareMm(r.dY), 1), cogoFix(compareMm(r.dS), 1), r.dH === null ? '' : cogoFix(compareMm(r.dH), 1), m.tol > 0 ? (r.over ? 'NG' : 'OK') : ''].map(q).join(',')));
    if(res.onlyDesign.length) L.push(['設計だけ（実測に無い）'].concat(res.onlyDesign).map(q).join(','));
    if(res.onlyMeas.length) L.push(['実測だけ（設計に無い）'].concat(res.onlyMeas).map(q).join(','));
    return L.join('\r\n') + '\r\n';
}

// ===== パネル =====
function _cmpPanelShown() {
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    return !!(p && p.style.display === 'flex' && t && t.textContent === COMPARE_TITLE);
}
function _cmpDrawingPoints() { return collectSurveyPoints().map((p) => { const s = wcsToSurvey(p.x, p.y); return { name: p.name || '', num: p.num || '', X: s.X, Y: s.Y, z: p.z }; }); }
function _cmpPoints(side) { return _cmp.src[side] === 'drawing' ? _cmpDrawingPoints() : (_cmp.file[side] ? _cmp.file[side].points : null); }
function _cmpSrcLabel(side) { return _cmp.src[side] === 'drawing' ? '図面の測点' : (_cmp.file[side] ? _cmp.file[side].name : ''); }
function _cmpTol() { const t = String(_cmp.tol || '').trim(); return t === '' ? 0 : cogoParseNum(t); }
function _cmpSideHtml(side, label) {
    const f = _cmp.file[side], isFile = _cmp.src[side] === 'file';
    const info = isFile
        ? (f ? `${escapeHtml(f.name)}（${f.points.length}点${f.skipped ? `・読めない行 ${f.skipped}` : ''}）` : '<span style="color:#ffcc00;">まだ開いていません</span>')
        : `図面の測点（${collectSurveyPoints().length}点）`;
    return `<div class="prop-row cogo-row"><div class="prop-label cogo-label">${label}</div>${_cogoSeg(_cmp.src[side], [['drawing', '図面の測点'], ['file', 'ファイル']], side === 'd' ? 'compareSetDesignSrc' : 'compareSetMeasSrc')}</div>
        <div class="cogo-note cmp-src" title="${isFile && f ? escapeHtml(f.name) : ''}">${info}</div>
        ${isFile ? `<div class="cogo-btns"><button class="prop-btn${f ? ' btn-sub' : ''}" onclick="compareOpenFile('${side}')">📁 ${label}のファイルを開く</button></div>` : ''}`;
}
window.showComparePanel = function() { _cmpRender(); render(); };
function _cmpRender() {
    const body = _cmpSideHtml('d', '設計') + _cmpSideHtml('m', '実測')
        + `<div class="prop-row cogo-row"><div class="prop-label cogo-label">許容差(mm)</div>
            <input id="cmp-tol" class="prop-val" type="text" inputmode="decimal" data-num="positive" autocomplete="off" placeholder="なし" value="${escapeHtml(_cmp.tol)}" oninput="compareSetTol(this.value)" style="min-width:0;"></div>
        <div id="cmp-result" class="cogo-result"></div>`;
    showPropertyPanel(COMPARE_TITLE, body);
    _cmpUpdate();
}
window.compareSetDesignSrc = function(s) { _cmp.src.d = s === 'file' ? 'file' : 'drawing'; _cmp.focus = -1; _cmpRender(); render(); };
window.compareSetMeasSrc = function(s) { _cmp.src.m = s === 'file' ? 'file' : 'drawing'; _cmp.focus = -1; _cmpRender(); render(); };
window.compareSetTol = function(v) { _cmp.tol = v; _cmpUpdate(); renderOverlay(); };
window.compareSetSort = function(s) { _cmp.sort = s === 'big' ? 'big' : 'order'; _cmp.focus = -1; _cmpUpdate(); renderOverlay(); };
// ファイルの中身を入れる（テストからも使う）。読めた点の数を返す
function compareLoadText(side, name, text) {
    const r = compareParsePoints(text);
    if(r.points.length > COMPARE_ROW_MAX) { showToast(`点が多すぎます（${r.points.length}点。${COMPARE_ROW_MAX}点まで）`, 4000); return 0; }
    if(!r.points.length) { showToast('点が読めませんでした（SIMA、または「点名,X,Y,Z」の CSV を開いてください）', 4500); return 0; }
    _cmp.file[side] = { name: String(name || 'ファイル'), points: r.points, kind: r.kind, skipped: r.skipped };
    _cmp.src[side] = 'file'; _cmp.focus = -1;
    addCommandLog(`-> [設計と実測] ${side === 'd' ? '設計' : '実測'}: ${name}（${r.points.length}点）`);
    if(_cmpPanelShown()) _cmpRender();
    render();
    return r.points.length;
}
window.compareOpenFile = function(side) {
    const inp = document.createElement('input');
    inp.type = 'file'; inp.accept = fileAcceptFor('.sim,.SIM,.txt,.csv,.CSV');
    inp.onchange = () => {
        const f = inp.files && inp.files[0];
        if(!f) return;
        _readTextFile(f).then((r) => compareLoadText(side, f.name, r.text)).catch((e) => showToast('ファイルを読み込めませんでした: ' + (e && e.message ? e.message : e), 4000));
    };
    inp.click();
};
// いまの設定で比べる。{ err } か { res, tol }
function _cmpCompute() {
    if(_cmp.src.d === 'drawing' && _cmp.src.m === 'drawing') return { err: '設計と実測の両方が「図面の測点」です。どちらかをファイルにしてください。' };
    const d = _cmpPoints('d'), m = _cmpPoints('m');
    if(!d) return { hint: '設計のファイル（SIMA・CSV）を開いてください。' };
    if(!m) return { hint: '実測のファイル（SIMA・CSV）を開いてください。' };
    if(!d.length) return { err: _cmp.src.d === 'drawing' ? '図面に測点がありません。' : '設計のファイルに点がありません。' };
    if(!m.length) return { err: _cmp.src.m === 'drawing' ? '図面に測点がありません。' : '実測のファイルに点がありません。' };
    const tol = _cmpTol();
    if(!(tol >= 0)) return { err: '許容差は、0 以上の数（mm）で入れてください（空欄なら判定しません）。' };
    return { res: compareMatch(d, m, tol), tol };
}
function _cmpSortedRows(res) { return _cmp.sort === 'big' ? res.rows.slice().sort((a, b) => b.dS - a.dS) : res.rows; }
function _cmpNameList(list) { const n = 12; return list.slice(0, n).map(escapeHtml).join('、') + (list.length > n ? ` ほか${list.length - n}点` : ''); }
function _cmpUpdate() {
    const box = document.getElementById('cmp-result'); if(!box) return;
    const c = _cmpCompute();
    _cmp.res = c.res || null;
    if(c.err || c.hint) { box.innerHTML = `<div class="cogo-note"${c.err ? ' style="color:#ffcc00;"' : ''}>${c.err || c.hint}</div>`; return; }
    const res = c.res, st = res.stats, mm = (v) => cogoFix(compareMm(v), 1);
    let html = '';
    if(!st.n) html += '<div class="cogo-note" style="color:#ffcc00;">同じ点名の点がありません。設計と実測で、点名をそろえてください。</div>';
    else {
        const kv = [['対応した点', `${st.n} 点`]];
        if(c.tol > 0) kv.push(['許容差を超えた点', st.over ? `✕ ${st.over} 点` : '○ なし', st.over ? 'cmp-ng' : 'cmp-ok']);
        kv.push(['最大', `${mm(st.max)} mm（${escapeHtml(st.maxName)}）`, 'cogo-big'], ['平均', `${mm(st.mean)} mm`], ['RMS', `${mm(st.rms)} mm`]);
        if(st.maxH !== null) kv.push(['高さの最大', `${_cmpSigned(compareMm(st.maxH))} mm（${escapeHtml(st.maxHName)}）`]);
        html += _cogoKv(kv);
        const rows = _cmpSortedRows(res), hasH = st.maxH !== null, cap = 1500;
        html += _cogoSeg(_cmp.sort, [['order', '設計の並び'], ['big', '差の大きい順']], 'compareSetSort');
        html += `<div class="cmp-wrap" tabindex="0"><table class="cmp-table"><thead><tr><th></th><th class="cmp-name">点名</th><th>ΔX</th><th>ΔY</th><th>距離</th>${hasH ? '<th>ΔH</th>' : ''}</tr></thead><tbody>`
            + rows.slice(0, cap).map((r, i) => `<tr class="${r.over ? 'cmp-over' : ''}${i === _cmp.focus ? ' cmp-focus' : ''}" onclick="compareZoom(${i})" title="${escapeHtml(r.name)}">
                <td>${c.tol > 0 ? (r.over ? '✕' : '○') : ''}</td><td class="cmp-name">${escapeHtml(r.name)}</td><td>${_cmpSigned(compareMm(r.dX))}</td><td>${_cmpSigned(compareMm(r.dY))}</td><td><b>${mm(r.dS)}</b></td>${hasH ? `<td>${r.dH === null ? '' : _cmpSigned(compareMm(r.dH))}</td>` : ''}</tr>`).join('')
            + '</tbody></table></div>'
            + `<div class="cogo-note">ずれは 実測 − 設計（mm）。ΔX は北へ＋・ΔY は東へ＋。行をタップすると、その点を図面の中央に出します。${rows.length > cap ? `表は初めの ${cap} 点まで（CSV・PDF には全部出ます）。` : ''}</div>`;
    }
    if(res.onlyDesign.length) html += `<div class="cogo-note">設計だけ（実測に無い） ${res.onlyDesign.length}点: ${_cmpNameList(res.onlyDesign)}</div>`;
    if(res.onlyMeas.length) html += `<div class="cogo-note">実測だけ（設計に無い） ${res.onlyMeas.length}点: ${_cmpNameList(res.onlyMeas)}</div>`;
    if(res.dupDesign || res.dupMeas) html += `<div class="cogo-note" style="color:#ffcc00;">⚠ 同じ点名が重なっています（設計 ${res.dupDesign}・実測 ${res.dupMeas}）。初めの点で比べました。</div>`;
    if(st.n) html += '<div class="cogo-btns"><button class="prop-btn" onclick="compareExportCsv()">📄 CSV で出す</button><button class="prop-btn" onclick="compareExportPdf()">📄 PDF で出す</button></div>' + comparePutHtml(c.tol);
    box.innerHTML = html;
    comparePutRefresh();
}
// 表の行をタップ: その点（設計の位置）を画面の中央に
window.compareZoom = function(i) {
    if(!_cmp.res) return;
    const r = _cmpSortedRows(_cmp.res)[i];
    if(!r) return;
    _cmp.focus = i;
    const w = surveyToWcs(r.d.X, r.d.Y), target = Math.min(canvas.width, canvas.height) / (40 * surveyUnitFactor());
    if(view.scale < target) view.scale = target;
    const s = wcsToScreen(w.x, w.y);
    view.x += canvas.width / 2 - s.x; view.y += canvas.height / 2 - s.y;
    document.querySelectorAll('#cmp-result .cmp-table tbody tr').forEach((tr, k) => tr.classList.toggle('cmp-focus', k === i));
    render();
};

// ===== 書き出し =====
function _cmpMeta(c) { return { title: (window._drawingName || '').replace(/\.[^.]+$/, ''), design: _cmpSrcLabel('d'), meas: _cmpSrcLabel('m'), tol: c.tol }; }
window.compareExportCsv = function() {
    const c = _cmpCompute();
    if(!c.res || !c.res.stats.n) return;
    Promise.resolve(downloadBlob(new Blob(['\uFEFF' + compareCsv(c.res, _cmpMeta(c))], { type: 'text/csv' }), `${_baseName()}_設計と実測.csv`))
        .then((n) => { if(n !== null) addCommandLog(`-> 設計と実測の表を CSV に出しました（${c.res.stats.n}点）`); });
};
// PDF（A4 縦。1ページ 46 行）の描画命令を作る。戻り値 { pages: [{ W, H, content }] }
function comparePdfDoc(res, meta, dateText) {
    const k = PT_PER_MM, W = 210, H = 297, mg = 12, rowH = 5, perPage = 46, st = res.stats, m = meta || {};
    const hasTol = m.tol > 0, mm = (v) => cogoFix(compareMm(v), 1);
    const cols = [['判定', 10, 'c'], ['点名', 34, 'l'], ['設計 X', 25, 'r'], ['設計 Y', 25, 'r'], ['実測 X', 25, 'r'], ['実測 Y', 25, 'r'], ['ΔX', 10.5, 'r'], ['ΔY', 10.5, 'r'], ['距離', 10.5, 'r'], ['ΔH', 10.5, 'r']];
    const txt = (out, s, x, y, size, align, maxW) => { // x, y は mm（y は下から）。maxW を超える文字は小さくする
        let fs = size; const str = String(s);
        if(!str.length) return;
        if(maxW) while(fs > 1.4 && pdfTextWidth(str, fs) > maxW) fs -= 0.1;
        const w = pdfTextWidth(str, fs), ox = align === 'r' ? -w : align === 'c' ? -w / 2 : 0;
        out.push(`BT /F1 ${pdfNum(fs * k)} Tf 1 0 0 1 ${pdfNum((x + ox) * k)} ${pdfNum(y * k)} Tm <${pdfHexText(str)}> Tj ET`);
    };
    const line = (out, x1, y1, x2, y2) => out.push(`${pdfNum(x1 * k)} ${pdfNum(y1 * k)} m ${pdfNum(x2 * k)} ${pdfNum(y2 * k)} l S`);
    const nPages = Math.max(1, Math.ceil(res.rows.length / perPage)), pages = [];
    for(let pg = 0; pg < nPages; pg++) {
        const out = ['0 0 0 RG 0 0 0 rg', `${pdfNum(0.2 * k)} w`];
        let y = H - mg - 5;
        txt(out, '設計と実測の比べ', mg, y, 5, 'l');
        txt(out, `${m.title ? m.title + '\u3000' : ''}${dateText || ''}\u3000${pg + 1} / ${nPages}`, W - mg, y, 2.8, 'r');
        y -= 6;
        txt(out, `設計: ${m.design || ''}\u3000\u3000実測: ${m.meas || ''}\u3000\u3000許容差: ${hasTol ? m.tol + ' mm' : 'なし'}`, mg, y, 2.8, 'l', W - mg * 2);
        y -= 4.5;
        txt(out, `対応した点 ${st.n}${hasTol ? `\u3000超えた点 ${st.over}` : ''}\u3000最大 ${mm(st.max)} mm（${st.maxName}）\u3000平均 ${mm(st.mean)} mm\u3000RMS ${mm(st.rms)} mm\u3000※ずれは 実測 − 設計（mm）・座標は m`, mg, y, 2.6, 'l', W - mg * 2);
        y -= 3;
        const top = y, rows = res.rows.slice(pg * perPage, (pg + 1) * perPage);
        const tw = cols.reduce((s, c) => s + c[1], 0);
        let x = mg;
        out.push(`0.9 0.9 0.9 rg ${pdfNum(mg * k)} ${pdfNum((top - rowH) * k)} ${pdfNum(tw * k)} ${pdfNum(rowH * k)} re f 0 0 0 rg`);
        cols.forEach((c) => { txt(out, c[0], x + c[1] / 2, top - rowH + 1.5, 2.6, 'c'); x += c[1]; });
        rows.forEach((r, i) => {
            const yb = top - rowH * (i + 2);
            if(r.over) out.push(`0.85 0.85 0.85 rg ${pdfNum(mg * k)} ${pdfNum(yb * k)} ${pdfNum(tw * k)} ${pdfNum(rowH * k)} re f 0 0 0 rg`);
            const vals = [hasTol ? (r.over ? '×' : '○') : '', r.name, _cmpCoord(r.d.X), _cmpCoord(r.d.Y), _cmpCoord(r.m.X), _cmpCoord(r.m.Y),
                _cmpSigned(compareMm(r.dX)), _cmpSigned(compareMm(r.dY)), mm(r.dS), r.dH === null ? '' : _cmpSigned(compareMm(r.dH))];
            let cx = mg;
            cols.forEach((c, j) => { const pad = 1; txt(out, vals[j], c[2] === 'r' ? cx + c[1] - pad : c[2] === 'c' ? cx + c[1] / 2 : cx + pad, yb + 1.5, 2.6, c[2], c[1] - pad * 2); cx += c[1]; });
        });
        const bottom = top - rowH * (rows.length + 1);
        for(let i = 0; i <= rows.length + 1; i++) line(out, mg, top - rowH * i, mg + tw, top - rowH * i);
        x = mg; line(out, x, top, x, bottom);
        cols.forEach((c) => { x += c[1]; line(out, x, top, x, bottom); });
        if(pg === nPages - 1) {
            let yy = bottom - 5;
            const tail = (label, list) => { if(!list.length) return; const n = 30; txt(out, `${label} ${list.length}点: ${list.slice(0, n).join('、')}${list.length > n ? ' ほか' : ''}`, mg, yy, 2.5, 'l', W - mg * 2); yy -= 4; };
            if(yy > mg) { tail('設計だけ（実測に無い）', res.onlyDesign); if(yy > mg) tail('実測だけ（設計に無い）', res.onlyMeas); }
        }
        pages.push({ W: W * k, H: H * k, content: out.join('\n') + '\n' });
    }
    return { pages };
}
window.compareExportPdf = async function() {
    const c = _cmpCompute();
    if(!c.res || !c.res.stats.n) return;
    const d = new Date(), date = `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()}`;
    const u8 = await pdfBuild(comparePdfDoc(c.res, _cmpMeta(c), date), { title: '設計と実測の比べ' }, true);
    const n = await downloadBlob(new Blob([u8], { type: 'application/pdf' }), `${_baseName()}_設計と実測.pdf`);
    if(n !== null) addCommandLog(`-> 設計と実測の表を PDF に出しました（${c.res.stats.n}点）`);
};

// ===== 重ね表示（設計の点に輪。許容差を超えた点は赤・点名とずれ） =====
function drawCompareOverlay() {
    if(!_cmpPanelShown() || !_cmp.res) return;
    const rows = _cmpSortedRows(_cmp.res);
    if(!rows.length || rows.length > 5000) return;
    const tol = _cmpTol() > 0, draft = drawComparePutPreview();
    ctx.save();
    ctx.setLineDash([]); ctx.lineWidth = 2; ctx.font = 'bold 12px sans-serif'; ctx.textAlign = 'left'; ctx.textBaseline = 'bottom';
    rows.forEach((r, i) => {
        const w = surveyToWcs(r.d.X, r.d.Y), s = wcsToScreen(w.x, w.y), focus = i === _cmp.focus;
        if(s.x < -20 || s.y < -20 || s.x > canvas.width + 20 || s.y > canvas.height + 20) return;
        const col = r.over ? '#ff5a5a' : (tol ? '#00ff88' : '#00ffff');
        ctx.strokeStyle = col; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(s.x, s.y, focus ? 11 : (r.over ? 8 : 5), 0, Math.PI * 2); ctx.stroke();
        if((r.over || focus) && !draft) ctx.fillText(`${r.over ? '✕ ' : ''}${r.name} ${cogoFix(compareMm(r.dS), 1)}mm`, s.x + 12, s.y - 6);
    });
    ctx.restore();
}

// ===== コマンド・受け口 =====
cmdExtRegister({
    command(cmd) { if(cmd === 'COMPARE' || cmd === 'CMP' || cmd === 'HIKAKU') { window.showComparePanel(); return true; } return false; },
    overlay() { drawCompareOverlay(); },
    drawingReset() { _cmp.focus = -1; _cmp.res = null; _cmpPut.open = false; _cmpPut.ents = null; _cmpPut.h = ''; _cmpPut.name = null; if(_cmpPanelShown()) _cmpRender(); }, // 開いたファイルは残す（図面を替えて、同じ実測と比べられるように）
});
