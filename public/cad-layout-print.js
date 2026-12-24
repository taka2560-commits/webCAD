// ===== Web CAD レイアウトの PDF =====
// cad-layout-print.js - 見ているレイアウト（図枠・表題欄・ビューポート）を、用紙の大きさのまま PDF（ベクター）にする（v5.64）。
//   レイアウトを見ているときに 🖨 印刷・PDF（コマンド PRINT・PDF）を開くと、このパネルになる（モデルには戻らない）。
//   用紙の大きさはレイアウトの用紙（図面の値を mm として使う）。「A3・A4 などに合わせる」と、用紙に入るように同じ割合で縮める・広げる。
//   ビューポートは、画面と同じ式（縮尺・中心・回転）でモデルを写し、枠で切り抜く。ビューポートで凍結した画層は描かない。
//   描画命令は cad-print.js の printCompose（レイアウト用の指定）で作る。線の太さ・線種・色（白黒／カラー）はモデルの印刷と同じ。

const LAYOUT_PRINT_TITLE = '🖨 レイアウトの PDF';
const LAYOUT_PRINT_FITS = [['raw', 'そのまま'], ['A4', 'A4'], ['A3', 'A3'], ['A2', 'A2'], ['A1', 'A1']];
const LAYOUT_PRINT_MAX_MM = 5000; // PDF の1ページの上限（14400pt）より少し小さく

// レイアウト → 用紙の大きさと、描く順（ビューポート → 用紙の図形）。fit: 'raw'（用紙のまま）か 'A4'〜'A1'
function layoutPrintJob(L, fit) {
    const s = L && L.sheet;
    if(!s) return null;
    const x0 = Math.min(s.x0, s.x1), y0 = Math.min(s.y0, s.y1), sw = Math.abs(s.x1 - s.x0), sh = Math.abs(s.y1 - s.y0);
    if(!(sw > 0) || !(sh > 0)) return null;
    let W = sw, H = sh, sc = 1, ox = 0, oy = 0;
    const pp = PRINT_PAPERS[fit];
    if(pp) {
        const land = sw >= sh;
        W = land ? pp[0] : pp[1]; H = land ? pp[1] : pp[0];
        sc = Math.min(W / sw, H / sh); ox = (W - sw * sc) / 2; oy = (H - sh * sc) / 2;
    }
    const X = (x) => ox + (x - x0) * sc, Y = (y) => oy + (y - y0) * sc;
    const passes = [];
    L.vps.forEach((vp) => {
        if(!(vp.k > 0) || !vp.c) return;
        const clip = _layoutVpOutline(vp).map((p) => ({ x: X(p.x), y: Y(p.y) }));
        const xs = clip.map((p) => p.x), ys = clip.map((p) => p.y);
        let hide = null;
        if(vp.hide && vp.hide.length) { const set = new Set(vp.hide); hide = new Set(); layers.forEach((l, i) => { if(set.has(l.name)) hide.add(i); }); }
        passes.push({ list: entities, center: { x: vp.c.x, y: vp.c.y }, rot: vp.t || 0, mmU: vp.k * sc, px: X(vp.cx), py: Y(vp.cy), clip,
            box: { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) }, hide });
    });
    passes.push({ list: L.ents, center: { x: x0 + sw / 2, y: y0 + sh / 2 }, rot: 0, mmU: sc, px: W / 2, py: H / 2, clip: null, box: { x: 0, y: 0, w: W, h: H }, hide: null });
    return { W, H, sc, sheetW: sw, sheetH: sh, passes };
}
function _layoutPrintFit() { const f = printOpts().layFit; return LAYOUT_PRINT_FITS.some((x) => x[0] === f) ? f : 'raw'; }
// 用紙の大きさがそのままでは PDF にできない（大きすぎる・小さすぎる）ときは、A3 に合わせる
function _layoutPrintJobNow() {
    const L = layoutCurrent();
    if(!L) return null;
    let fit = _layoutPrintFit(), job = layoutPrintJob(L, fit), forced = false;
    if(job && fit === 'raw' && (job.W > LAYOUT_PRINT_MAX_MM || job.H > LAYOUT_PRINT_MAX_MM || job.W < 20 || job.H < 20)) { fit = 'A3'; job = layoutPrintJob(L, fit); forced = true; }
    return job ? { L, job, fit, forced } : null;
}
function _layoutPrintShown() {
    const p = document.getElementById('property-panel'), t = document.getElementById('property-panel-title');
    return !!(p && p.style.display === 'flex' && t && t.textContent === LAYOUT_PRINT_TITLE);
}
window.showLayoutPrintPanel = function() {
    if(!layoutActive()) { showToast('レイアウトを開いてから使います（画面の下のタブ）', 3000); return; }
    if(!_layoutPrintJobNow()) { showToast('このレイアウトは、用紙の大きさが分からないので PDF にできません', 4000); return; }
    _layoutPrintRender();
    render();
};
// モデルの印刷パネルに出す、レイアウトへの入口
function layoutPrintLinksHtml() {
    if(!layoutsExist()) return '';
    return '<div class="cogo-note" style="margin-top:6px;">図枠つきのレイアウトを、用紙の大きさのまま PDF にできます。</div><div class="cogo-btns">'
        + cadLayouts.slice(0, 8).map((L, i) => `<button class="prop-btn btn-sub" onclick="layoutPrintOpen(${i})" title="${escapeHtml(L.name)}">📐 ${escapeHtml(L.name)} を PDF に</button>`).join('') + '</div>';
}
window.layoutPrintOpen = function(i) { if(!cadLayouts[i]) return; layoutShow(i); window.showLayoutPrintPanel(); };
function _layoutPrintRender() {
    const now = _layoutPrintJobNow();
    if(!now) { hidePropertyPanel(); return; }
    const o = printOpts(), j = now.job, n1 = (v) => String(+v.toFixed(1));
    // 「そのまま」は字が多いので、その分だけ広くする（同じ幅に割ると字が切れる）
    const seg = (cur, list, fn) => `<div class="cogo-seg">${list.map(([v, t]) => `<button class="prop-btn opt-bg-btn ${String(cur) === String(v) ? 'active' : ''}" style="flex:${t.length > 3 ? 2.2 : 1} 1 0;white-space:nowrap;" onclick="${fn}('${v}')">${t}</button>`).join('')}</div>`;
    const row = (label, inner) => `<div class="prop-row cogo-row"><div class="prop-label cogo-label">${label}</div>${inner}</div>`;
    const pct = j.sc === 1 ? '' : `（${j.sc * 100 < 1 ? Number((j.sc * 100).toPrecision(2)) : n1(j.sc * 100)}% に${j.sc < 1 ? '縮めて' : '広げて'}入れます。図面の縮尺は変わります）`;
    const h = `<div class="cogo-note">レイアウト: <b>${escapeHtml(now.L.name)}</b>（用紙 ${n1(j.sheetW)} × ${n1(j.sheetH)}・ビューポート ${j.passes.length - 1}）</div>`
        + row('大きさ', seg(now.fit, LAYOUT_PRINT_FITS, 'layoutPrintSetFit'))
        + `<div class="cogo-note">PDF の用紙: ${n1(j.W)} × ${n1(j.H)} mm${pct}</div>`
        + (now.forced ? '<div class="cogo-note" style="color:#ffcc00;">⚠ この用紙の大きさのままでは PDF にできないので、A3 に合わせます。</div>' : '')
        + row('色', seg(o.color, [['mono', '白黒'], ['color', 'カラー']], 'layoutPrintSetColor'))
        + '<div class="cogo-btns"><button class="prop-btn" onclick="layoutPrintPdf(false)">📄 PDF を保存</button><button class="prop-btn btn-sub" onclick="layoutPrintPdf(true)">🖨 開いて印刷</button></div>'
        + _cogoNote('用紙の図形（図枠・表題欄）と、ビューポートの中のモデルを、画面と同じ重なりで出します。「そのまま」は、レイアウトの用紙の値を mm として使います。<br>印刷するときは「実際のサイズ（100%）」を選びます。');
    showPropertyPanel(LAYOUT_PRINT_TITLE, h);
}
function _layoutPrintSet(key, v) { const o = printOpts(); o[key] = v; _printSaveOpts(o); if(_layoutPrintShown()) _layoutPrintRender(); }
window.layoutPrintSetFit = function(v) { _layoutPrintSet('layFit', v); };
window.layoutPrintSetColor = function(v) { _layoutPrintSet('color', v === 'color' ? 'color' : 'mono'); };
// 見ているレイアウトの描画命令（1ページ）。{ W, H, content, count, name }
function layoutPrintPage() {
    const now = _layoutPrintJobNow();
    if(!now) return null;
    const page = printCompose(printOpts(), { x: 0, y: 0 }, 0, {}, now.job);
    page.name = now.L.name; page.fit = now.fit; page.mmW = now.job.W; page.mmH = now.job.H;
    return page;
}
let _layoutPrintBusy = false;
window.layoutPrintPdf = async function(openIt) {
    if(_layoutPrintBusy) { showToast('PDF を作っています…', 1500); return null; }
    if(!layoutActive()) { showToast('レイアウトを開いてから使います', 2500); return null; }
    _layoutPrintBusy = true;
    busyStart('PDF を作っています…');
    let win = null;
    try {
        win = openIt ? window.open('', '_blank') : null; // 押した操作のうちに窓を開いておく
        await busyPaint();
        const page = layoutPrintPage();
        if(!page) return null;
        const bytes = await pdfBuild(page, { title: page.name }, true);
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const safe = String(page.name).replace(/[\\/:*?"<>|\s]+/g, '_');
        if(win) win.location.href = URL.createObjectURL(blob);
        else if(await downloadBlob(blob, `${_baseName()}_${safe || 'レイアウト'}.pdf`) === null) return bytes;
        addCommandLog(`-> レイアウト「${page.name}」を PDF にしました（${String(+page.mmW.toFixed(1))} × ${String(+page.mmH.toFixed(1))} mm・図形 ${page.count}）`);
        showToast(openIt ? 'PDF を開きました。印刷は「実際のサイズ（100%）」で' : 'レイアウトの PDF を保存しました', 3500);
        return bytes;
    } catch(err) {
        if(win) try { win.close(); } catch { /* 閉じられなくてもよい */ }
        addCommandLog('エラー: PDF を作れませんでした');
        if(window.cadErrors) window.cadErrors.record('print', 'レイアウトの PDF を作れませんでした: ' + ((err && err.message) || err), err && err.stack);
        return null;
    } finally { _layoutPrintBusy = false; busyEnd(); }
};
