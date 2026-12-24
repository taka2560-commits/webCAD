// cad-quickprops.js - 選んだ図形の内容のカード（AutoCAD の「クイックプロパティ」。v5.68）
// 何もしていないときに図形を選ぶと、種類・画層・色・線種と、長さ・方向角・面積・半径などを小さなカードに出す。
// 数を直すときは「📋 直す」で、プロパティ欄（これまでの 📋）を開く。
// オプション「選んだときの内容」で出さないようにできる。コマンド LIST（LI）はプロパティ欄を開く。

const QP_DIM_LABELS = { LINEAR: '平行寸法', ALIGNED: '整列寸法', RADIUS: '半径寸法', DIAMETER: '直径寸法', ANGULAR: '角度寸法', ORDINATE: '座標寸法' };
function entityTypeLabel(e) {
    if(!e) return '';
    if(e.type === 'DIMENSION') return QP_DIM_LABELS[e.subType] || '寸法';
    if(e.type === 'PLINE') return e.lotName ? '区画' : (e.closed ? 'ポリライン（閉じた形）' : 'ポリライン');
    return SELECT_TYPE_LABELS[e.type] || String(e.type || '');
}

// ===================== 数（計算） =====================
// 長さ（図面の単位）。長さのない図形は null。
// 方針: 端点の差で計算する（公共座標でも桁が落ちない）。閉じたポリラインは閉じる辺も足す
function entityLength(e) {
    if(!e) return null;
    if(e.type === 'LINE') return Math.hypot(e.x2 - e.x1, e.y2 - e.y1);
    if(e.type === 'PLINE') {
        const P = e.points || [];
        let s = 0;
        for(let i = 1; i < P.length; i++) s += Math.hypot(P[i].x - P[i - 1].x, P[i].y - P[i - 1].y);
        if(e.closed && P.length > 2) s += Math.hypot(P[0].x - P[P.length - 1].x, P[0].y - P[P.length - 1].y);
        return s;
    }
    if(e.type === 'RECTANG') return 2 * (Math.abs(e.x2 - e.x1) + Math.abs(e.y2 - e.y1));
    if(e.type === 'CIRCLE') return 2 * Math.PI * e.radius;
    if(e.type === 'ARC') return arcSpan(e) * e.radius;
    return null;
}
// 円弧の中心角（ラジアン。0 より大きく 2π 以下）
function arcSpan(e) {
    const d = e.counterclockwise !== false ? e.endAngle - e.startAngle : e.startAngle - e.endAngle, T = Math.PI * 2;
    if(d >= T - 1e-9) return T;
    const m = d % T;
    return m < 0 ? m + T : m;
}
// 面積（図面の単位の2乗）。閉じた形でなければ null
function entityAreaRaw(e) {
    if(!e) return null;
    if(e.type === 'PLINE') return e.closed && (e.points || []).length >= 3 ? polygonArea(e.points) : null;
    if(e.type === 'RECTANG') return Math.abs(e.x2 - e.x1) * Math.abs(e.y2 - e.y1);
    if(e.type === 'CIRCLE') return Math.PI * e.radius * e.radius;
    if(e.type === 'ELLIPSE') return Math.PI * e.rx * e.ry;
    return null;
}
// 始点 → 終点の方向角（度。真北＝図面の上が 0°、右回り。測量計算の逆計算と同じ計算）。長さ 0 なら null
function lineAzimuth(e) {
    if(!(Math.hypot(e.x2 - e.x1, e.y2 - e.y1) > 0)) return null;
    return cogoInverse({ X: e.y1, Y: e.x1 }, { X: e.y2, Y: e.x2 }).az;
}

// ===================== 出す文字 =====================
// 長さ: 寸法と同じ桁（オプション「寸法の桁」）・単位（「長さの単位」）。単位はいつも付ける
// 数でない値（こわれた図形）は QP_BAD にして、その行を出さない
const QP_BAD = '\u0000';
function _qpLen(v) { if(!Number.isFinite(v)) return QP_BAD; const u = displayUnit('len'); return `${formatDimNumber(toDisplayUnit(v, 'len'), u)} ${u}`; }
function _qpArea(v) { if(!Number.isFinite(v)) return QP_BAD; const uf = surveyUnitFactor(); return `${(v / (uf * uf)).toFixed(3)} ㎡`; }
function _qpCoord(x, y) { if(!Number.isFinite(x) || !Number.isFinite(y)) return QP_BAD; const p = wcsToUcs(x, y); return `X ${_propNum(p.y, 'coord')}\u3000Y ${_propNum(p.x, 'coord')}`; }
// 図形の大きさなどの行 [見出し, 値, 説明（任意）]。取り込みで曲線を折れ線に直したもの（apx）は「約」を付ける
function entityFacts(e) {
    // こわれた図形（点の無い寸法など）でも、描画や欄を止めない
    try { return _entityFacts(e).filter((r) => !r[1].includes(QP_BAD)); } catch(err) { console.warn('図形の内容を出せません:', err.message); return []; }
}
function _entityFacts(e) {
    const R = [], len = entityLength(e), area = entityAreaRaw(e);
    const ap = e.apx ? '約 ' : '', apT = e.apx ? '曲線を細かい折れ線に直して取り込んだ図形です。長さ・面積は、もとの曲線と少し違います' : '';
    if(e.type === 'LINE') {
        R.push(['長さ', _qpLen(len)]);
        const az = lineAzimuth(e);
        if(az !== null && isFinite(az)) R.push(['方向角', cogoFmtDms(az), '始点から終点への向き。図面の上（北）が 0°、右回り']);
    } else if(e.type === 'PLINE') {
        if(e.lotName) R.push(['区画名', String(e.lotName)]);
        if(area !== null) R.push(['面積', ap + _qpArea(area), apT]);
        R.push([e.closed ? '周長' : '長さ', ap + _qpLen(len), apT], ['点の数', `${(e.points || []).length}`]);
    } else if(e.type === 'RECTANG') {
        R.push(['横 × 縦', `${_qpLen(Math.abs(e.x2 - e.x1))} × ${_qpLen(Math.abs(e.y2 - e.y1))}`], ['面積', _qpArea(area)], ['周長', _qpLen(len)]);
    } else if(e.type === 'CIRCLE') {
        R.push(['半径', _qpLen(e.radius)], ['直径', _qpLen(e.radius * 2)], ['円周', _qpLen(len)], ['面積', _qpArea(area)]);
    } else if(e.type === 'ARC') {
        R.push(['半径', _qpLen(e.radius)], ['弧の長さ', _qpLen(len)], ['中心角', angleText(arcSpan(e) * 180 / Math.PI) || QP_BAD]);
    } else if(e.type === 'ELLIPSE') {
        R.push(['半径', `${_qpLen(e.rx)} × ${_qpLen(e.ry)}`], ['面積', _qpArea(area)]);
    } else if(e.type === 'TEXT') {
        R.push(['文字', String(e.text === undefined || e.text === null ? '' : e.text)], ['高さ', _qpLen(e.height)]);
        if(e.rotation) R.push(['角度', angleText(e.rotation * 180 / Math.PI)]);
    } else if(e.type === 'POINT') {
        if(e.name) R.push(['点名', String(e.name)]);
        if(e.num) R.push(['点番号', String(e.num)]);
        R.push(['座標', _qpCoord(e.x, e.y)]);
        if(Number.isFinite(e.z)) R.push(['標高', `${e.z.toFixed(3)} m`]);
    } else if(e.type === 'DIMENSION') {
        // 図面に出ている文字（桁・単位・文字上書きも同じ）
        const text = (d) => dimExportPrims(d, 1 / (view.scale || 1)).texts.map((x) => x.s).join('\u3000'), t = text(e);
        // 測定の寸法は、値と同じ文字を持っていても上書きではない（dimLengthText）
        if(t) R.push([e.textOverride && t !== text(Object.assign({}, e, { textOverride: '' })) ? '文字（上書き）' : '値', t]);
    } else if(e.type === 'HATCH') {
        R.push(['塗り方', e.pat ? `模様${e.pat.name ? `（${e.pat.name}）` : ''}` : 'べた塗り'], ['透過度', `${hatchTransp(e)}%`]);
    } else if(e.type === 'PIN') {
        if(e.text) R.push(['メモ', String(e.text)]);
        R.push(['写真', `${(e.photos || []).length}枚`], ['座標', _qpCoord(e.x, e.y)]);
    }
    return R;
}

// ===================== カードの中身 =====================
const _qp = { closed: '', key: '', html: '', sig: '', furn: '', many: false, tap: null };
function _qpSelection() {
    const sel = cmdState.selectedIndices || [];
    return (sel.length ? sel : (cmdState.highlightIdx >= 0 ? [cmdState.highlightIdx] : [])).filter((i) => entities[i]);
}
// みんな同じならその値、違えば QP_MIX
const QP_MIX = Symbol('いろいろ');
function _qpSame(list, f) { const v = f(list[0]); return list.every((e) => f(e) === v) ? v : QP_MIX; }
function _qpCommonRows(list) {
    const R = [], many = 'いろいろ';
    const ly = _qpSame(list, (e) => e.layer), own = _qpSame(list, (e) => !!e.color), col = _qpSame(list, (e) => String(getEntityColor(e)).toLowerCase());
    R.push(['画層', ly === QP_MIX ? many : (layers[ly] ? layers[ly].name : 'なし')]);
    R.push(['色', col === QP_MIX ? many : (own === QP_MIX ? '同じ色' : own ? 'この図形だけの色' : '画層の色'), '', col === QP_MIX ? '' : col]);
    if(list.every((e) => ['LINE', 'PLINE', 'RECTANG', 'CIRCLE', 'ARC', 'ELLIPSE'].includes(e.type))) {
        // 図形ごとに、実際に描かれる線（自分の値、無ければ画層の値）を求めてから比べる
        const nm = (k) => ltypeLabel(k).replace(/（[A-Z0-9_ -]+）$/, ''), lay = (e) => layers[e.layer] || {}, ok = (w) => typeof w === 'number' && w >= 0;
        const byLay = (f) => (_qpSame(list, f) === true ? '（画層）' : '');
        const ltOwn = (e) => { const k = _ltKey(e.lt); return k === 'BYBLOCK' ? 'CONTINUOUS' : k && k !== 'BYLAYER' ? k : ''; };
        const lt = _qpSame(list, (e) => ltOwn(e) || _ltKey(lay(e).lt) || 'CONTINUOUS'), lw = _qpSame(list, (e) => (ok(e.lw) ? e.lw : ok(lay(e).lw) ? lay(e).lw : -1));
        R.push(['線種', lt === QP_MIX ? many : nm(lt) + byLay((e) => !ltOwn(e))]);
        // 線の太さは 1/100 mm で持っている。どこにも決まりが無い（標準）ときは出さない
        if(lw !== -1) R.push(['線の太さ', lw === QP_MIX ? many : `${(lw / 100).toFixed(2)} mm${byLay((e) => !ok(e.lw))}`]);
    }
    return R;
}
// 選んだものの見出しと行
function quickPropsData(idx) {
    const list = idx.map((i) => entities[i]);
    if(!list.length) return null;
    const pts = list.filter((e) => e.type === 'POINT');
    // 測点（点と点名の文字のまとまり）は、点の内容を出す
    const e = list.length === 1 ? list[0] : (pts.length === 1 && list.every((x) => x === pts[0] || (x.ptLabel && x.gid && x.gid === pts[0].gid)) ? pts[0] : null);
    if(e) {
        const R = entityFacts(e).concat(_qpCommonRows([e]));
        if(e.gid && list.length === 1) R.push(['ブロック', e.blockName || 'グループ']);
        return { title: entityTypeLabel(e), rows: R };
    }
    const n = new Map();
    list.forEach((x) => { const t = SELECT_TYPE_LABELS[x.type] || x.type; n.set(t, (n.get(t) || 0) + 1); });
    const kinds = [...n].sort((a, b) => b[1] - a[1]).map(([t, k]) => `${t} ${k}`).join('・');
    const gid0 = _qpSame(list, (x) => x.ogid || x.gid || ''), gid = gid0 === QP_MIX ? '' : gid0, R = [['中身', kinds]];
    // まとまりを1つ押したとき: 押した所の図形の内容も出す（ブロックの中の線の長さなどが分かるように）
    const hit = gid && _selTapSerial === _selSerial && idx.includes(cmdState.highlightIdx) ? entities[cmdState.highlightIdx] : null;
    if(hit) R.push(['押した図形', [entityTypeLabel(hit)].concat(entityFacts(hit).slice(0, 2).map((f) => `${f[0]} ${f[1]}`)).join('\u3000')]);
    let sum = 0, cnt = 0, apx = false;
    list.forEach((x) => { const v = entityLength(x); if(v !== null && isFinite(v)) { sum += v; cnt++; if(x.apx) apx = true; } });
    if(cnt) R.push(['長さの合計', `${apx ? '約 ' : ''}${_qpLen(sum)}${cnt < list.length ? `（${cnt}個）` : ''}`, '線・ポリライン・円・円弧・長方形の長さを足したもの（閉じた形は周りの長さ）']);
    const first = list[0], all = gid ? entities.reduce((s, x) => s + ((x.ogid || x.gid) === gid ? 1 : 0), 0) : 0;
    return { title: gid ? `🧩 ${first.ogid ? 'グループ' : (first.blockName || 'グループ')}（${all > list.length ? `${all}個のうち${list.length}` : list.length}個）` : `${list.length}個を選択`, rows: R.concat(_qpCommonRows(list)) };
}
function _qpHtml(d) {
    const row = ([k, v, tip, col]) => `<dt>${escapeHtml(k)}</dt><dd title="${escapeHtml(tip || v)}">${col ? `<i class="qp-sw" style="background:${safeColor(col)}"></i>` : ''}<span>${escapeHtml(v)}</span></dd>`;
    return `<div class="qp-head"><b title="${escapeHtml(d.title)}">${escapeHtml(d.title)}</b>` +
        '<button class="qp-btn" onclick="quickPropsEdit()" title="プロパティ欄を開いて、数や文字を直す">📋 直す</button>' +
        '<button class="qp-btn qp-x" onclick="quickPropsClose()" title="閉じる（ほかの図形を選ぶと、また出ます）" aria-label="閉じる">✕</button></div>' +
        `<dl>${d.rows.map(row).join('')}</dl>`;
}

// ===================== 出す・しまう =====================
function _qpPanelOpen(id) { const p = document.getElementById(id); return !!p && !p.classList.contains('collapsed'); }
function _qpWanted() {
    return displayPref('quickProps') !== false && cmdState.mode === 'IDLE' && !mouse.isSelecting && !_qpPanelOpen('properties-panel');
}
// 何が変わったら作り直すか（たくさん選んだまま動かす・拡大するときに、描くたびに数え直さないように）。
// 選択の入れ替え・図形・画層・単位と桁・UCS・まわりのバー。色や画層を変えたときは updatePropertiesPanel から force で来る
function _qpSig() {
    return [_selSerial, _selTapSerial, _geomEpoch, displayPrefKey('dimDecimals'), displayPrefKey('angleFormat'), displayUnit('len'), displayUnit('coord'), ucs.originX, ucs.originY, ucs.angle,
        layers.map((l) => `${l.name}/${l.color}/${l.lt || ''}/${l.lw === undefined ? '' : l.lw}`).join('|')].join('~');
}
// 上に出るバー（現在地・圏外の印）。出たり消えたりしたら、カードを置き直す
function _qpFurniture() { return ['gnss-bar', 'net-pill'].map((id) => { const b = document.getElementById(id); return b && b.style.display !== 'none' ? 1 : 0; }).join(''); }
// 選んだ図形を表す文字（✕ で閉じたのと同じ選択か）。並びの違いも区別する
function _qpKey(idx) { let h = 0; idx.forEach((i) => { h = (Math.imul(h, 31) + _idOf(entities[i])) | 0; }); return `${idx.length}:${h}`; }
// force: 色・画層などが変わったかもしれないとき（プロパティ欄を出し直すとき）
function quickPropsUpdate(force) {
    try { _quickPropsUpdate(force); } catch(err) { // カードのために、図面の描画を止めない
        console.warn('選んだ図形のカードを出せません:', err.message);
        const box = document.getElementById('quick-props'); if(box) box.style.display = 'none';
    }
}
function _quickPropsUpdate(force) {
    const box = document.getElementById('quick-props');
    if(!box) return;
    const wanted = _qpWanted(), shown = box.style.display !== 'none', furn = _qpFurniture();
    // いくつも選んでいて何も変わっていなければ、そのまま
    if(!force && wanted && shown && _qp.many && furn === _qp.furn && _qpSig() === _qp.sig) return;
    const all = _qpSelection(), idx = wanted ? all : [];
    if(!all.length) _qp.closed = ''; // 選択を外したら、次に選んだときはまた出す
    const key = idx.length ? _qpKey(idx) : '';
    if(key && _qp.closed && _qp.closed !== key) _qp.closed = '';
    if(!key || _qp.closed) { if(shown) box.style.display = 'none'; return; }
    const html = _qpHtml(quickPropsData(idx));
    if(html !== _qp.html) { box.innerHTML = html; _qp.html = html; }
    const place = !shown || key !== _qp.key || furn !== _qp.furn;
    _qp.sig = _qpSig(); _qp.key = key; _qp.furn = furn; _qp.many = idx.length > 1;
    box.style.display = 'block';
    if(place) _qpPlace(box);
}
// 押した所・開いているパネル・お気に入りのバーに重ならない場所（右上 → 左上 → 左下）に置く
function _qpPlace(box) {
    const r = (id) => { const el = document.getElementById(id), b = el && el.getBoundingClientRect(); return b && b.width > 0 && b.height > 0 ? b : null; };
    const vw = window.innerWidth, vh = window.innerHeight, w = box.offsetWidth, h = box.offsetHeight;
    const top = r('top-bar'), tool = r('toolbar'), bar = r('sel-actionbar') || r('status-bar');
    const y0 = Math.max(top ? top.bottom : 52, ...['gnss-bar', 'net-pill'].map((id) => { const b = r(id); return b ? b.bottom : 0; })) + 8, xL = (tool ? tool.right : 0) + 8, yB = Math.max(y0, (bar ? bar.top : vh) - 8 - h), xR = Math.max(8, vw - w - 10);
    const places = [[xR, y0], [xL, y0], [xL, yB]];
    const tap = _qp.tap, walls = [[r('property-panel'), 5], [_qpPanelOpen('layer-panel') ? r('layer-panel') : null, 5], [r('fav-bar'), 2]].filter((x) => x[0]);
    const cost = ([x, y]) => {
        let c = tap && tap.x > x - 28 && tap.x < x + w + 28 && tap.y > y - 28 && tap.y < y + h + 28 ? 10 : 0;
        walls.forEach(([b, k]) => { if(b.left < x + w && b.right > x && b.top < y + h && b.bottom > y) c += k; });
        return c;
    };
    let best = 0;
    places.forEach((p, i) => { if(cost(p) < cost(places[best])) best = i; });
    box.style.left = `${Math.round(Math.max(8, Math.min(places[best][0], vw - w - 8)))}px`;
    box.style.top = `${Math.round(places[best][1])}px`;
}
window.quickPropsClose = function() { _qp.closed = _qp.key; quickPropsUpdate(true); };
// 「📋 直す」: いつものプロパティ欄を開く（いくつも選んでいるときは、まとめて変える窓）
window.quickPropsEdit = function() {
    if(_qpSelection().length > 1 && typeof window.showBulkPanel === 'function') { window.showBulkPanel(); return; }
    if(!_qpPanelOpen('properties-panel')) window.togglePropertiesPanel();
};
document.addEventListener('pointerdown', (ev) => { if(ev.target && ev.target.id === 'cad-canvas') _qp.tap = { x: ev.clientX, y: ev.clientY }; }, { capture: true, passive: true });
window.addEventListener('resize', () => { const box = document.getElementById('quick-props'); if(box && box.style.display === 'block') _qpPlace(box); });

cmdExtRegister({
    command(cmd) {
        if(cmd !== 'LIST' && cmd !== 'LI') return false;
        if(!_qpSelection().length) addCommandLog('-> 先に図形を選んでください（選ぶと、内容のカードが出ます）');
        if(!_qpPanelOpen('properties-panel')) window.togglePropertiesPanel();
        return true;
    },
    overlay() { quickPropsUpdate(false); },
    drawingReset() { _qp.closed = ''; _qp.sig = ''; _qp.html = ''; },
});
