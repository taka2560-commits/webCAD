'use strict';
// 一覧の仕上げ（v5.63.2）: 実際にありうる意地悪なデータ（長い画層名・点名・図面名、大きい座標、点が多い）で崩れた所の直し
//   ・知らせ（#cad-snack）は、開いているパネルのボタンに重ならない所に出す
//   ・座標一覧: X・Y・H は同じ幅の欄に右寄せ、長い点名は2行まで。スマホでは一覧を広く
//   ・保存一覧: 名前の下に日付。🗑 は 📤 と同じ大きさ
//   ・上のバーの作図画層: 収まらない名前は、頭と後ろを残して真ん中を「…」に（見せ方だけ）
// 位置・大きさは、本物の Chrome の画面のチェック（scripts/quality/ui-gate.mjs）でも見る
const { describe, it, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadApp } = require('./helpers/load-app.cjs');

describe('一覧の仕上げ（v5.63.2）', () => {
    let app;
    const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
    before(async () => { app = await loadApp(); });
    after(() => app.close());
    beforeEach(() => { app.eval(`hideSnack(); closePropertyPanel(); window.__rect = {};`); });

    describe('知らせの場所', () => {
        // 画面 1366×768・左のツールバー 8〜62。部品の場所は、テストで決めた四角を返す
        const SETUP = `window.innerWidth = 1366; window.innerHeight = 768;
            window.__box = (id, l, t, r, b) => { document.getElementById(id).getBoundingClientRect = () => ({ left: l, top: t, right: r, bottom: b, width: r - l, height: b - t }); };
            showSnack('点「K1」を消しました', { action: { label: '↩ 元に戻す', run() {} } });
            __box('cad-snack', 533, 606, 833, 658); __box('toolbar', 8, 62, 62, 700); __box('top-bar', 8, 8, 1358, 62);
            document.getElementById('property-panel').style.display = 'flex';`;
        const style = () => app.val(`(() => { const s = document.getElementById('cad-snack').style; return [s.left, s.top, s.bottom, s.maxWidth]; })()`);
        it('パネルに重ならなければ、いつもの所（下の真ん中）のまま', () => {
            app.eval(`${SETUP} __box('property-panel', 20, 100, 340, 500); snackPlace();`);
            assert.deepEqual(style(), ['', '', '', '']);
        });
        it('重なるときは、パネルの左か右の広いほうへ（高さは同じ）。右下の ？ のボタンの手前まで', () => {
            app.eval(`${SETUP} __box('property-panel', 522, 115, 844, 758); __box('guide-help-btn', 1316, 628, 1356, 668); snackPlace();`);
            // 右: 852〜1308（？ の手前）= 456、左: 70〜514 = 444 → 右の真ん中
            assert.deepEqual(style(), ['930px', '', '', '300px']);
            app.eval(`__box('property-panel', 700, 115, 1022, 758); snackPlace();`);
            assert.deepEqual(style(), ['231px', '', '', '300px'], '右が狭ければ左（ツールバーの右から）'); // 左: 70〜692 = 622、右: 1030〜1308 = 278（狭すぎる）
            app.eval(`__box('property-panel', 900, 115, 1222, 758); snackPlace();`);
            assert.deepEqual(style(), ['', '', '', ''], 'パネルが離れたら、いつもの所に戻す');
        });
        it('左右に入らないとき（スマホ）は、パネルの上 → 下 → 画面のいちばん上。どこにも入らなければ、いつもの所', () => {
            const phone = `${SETUP} window.innerWidth = 390; window.innerHeight = 844; __box('cad-snack', 44, 690, 347, 742); __box('toolbar', 8, 62, 62, 780); __box('top-bar', 8, 8, 382, 62);`;
            app.eval(`${phone} __box('property-panel', 34, 200, 356, 834); snackPlace();`);
            assert.deepEqual(style(), ['44px', '140px', 'auto', ''], 'パネルの上（上のバーとのあいだ）');
            app.eval(`__box('property-panel', 34, 120, 356, 834); snackPlace();`);
            assert.deepEqual(style(), ['44px', '8px', 'auto', ''], '画面のいちばん上（上のバーとのあいだに入らないとき）');
            app.eval(`__box('property-panel', 34, 127, 356, 600); __box('cad-snack', 44, 560, 347, 742); snackPlace();`);
            assert.deepEqual(style(), ['', '', '', ''], '入る所が無ければ動かさない');
            app.eval(`__box('property-panel', 34, 127, 356, 560); __box('cad-snack', 44, 510, 347, 562); __box('cad-snack', 44, 690, 347, 742); snackPlace();`);
            assert.deepEqual(style(), ['', '', '', ''], 'パネルが短くなって重ならなくなったら、いつもの所に戻す');
        });
        it('閉じたパネルは避けない。知らせを出し直すと、いつもの所から決め直す', () => {
            app.eval(`${SETUP} __box('property-panel', 522, 115, 844, 758); snackPlace(); document.getElementById('property-panel').style.display = 'none'; snackPlace();`);
            assert.deepEqual(style(), ['', '', '', '']);
        });
    });

    describe('上のバーの作図画層', () => {
        it('midEllipsis: 収まればそのまま。収まらなければ、頭と後ろ（後ろを多め）を残して真ん中を「…」に', () => {
            const fit = (n) => `(t) => Array.from(t).length <= ${n}`;
            assert.equal(app.eval(`midEllipsis('測点', ${fit(5)})`), '測点');
            assert.equal(app.eval(`midEllipsis('現況平面図_R6補正$0$A-ANNO-DIMS-寸法文字', ${fit(10)})`), '現況平…S-寸法文字');
            assert.equal(app.eval(`midEllipsis('現況平面図_R6補正$0$B-道路中心線', ${fit(10)})`), '現況平…-道路中心線', '頭が同じ画層を、後ろで見分けられる');
            assert.equal(app.eval(`midEllipsis('𠮷野家の画層ABCDEFG', ${fit(4)})`), '𠮷…FG', '字の途中（サロゲートペア）で切らない');
            assert.equal(app.eval(`midEllipsis('ABCDEF', ${fit(1)})`), 'A…');
        });
        it('見せ方だけを変える: 画層名（一覧の字・値）はそのまま。一覧を開くあいだは元の名前', () => {
            app.eval(`layers.splice(0, layers.length, { name: '現況平面図_R6補正$0$A-ANNO-DIMS-寸法文字', color: '#ffffff', visible: true }, { name: '0', color: '#ff0000', visible: true }); currentLayerIndex = 0; initLayers();
                const s = document.getElementById('layer-select'); Object.defineProperty(s, 'clientWidth', { value: 80, configurable: true });
                layerSelectLabel.cv = { getContext: () => ({ measureText: (t) => ({ width: Array.from(t).length * 10 }) }) };
                layerSelectLabel();`);
            const sel = () => app.val(`(() => { const s = document.getElementById('layer-select'), o = s.options[s.selectedIndex]; return [o.getAttribute('label'), o.textContent, s.title]; })()`);
            assert.deepEqual(sel(), ['現…法文字', '現況平面図_R6補正$0$A-ANNO-DIMS-寸法文字', '作図画層: 現況平面図_R6補正$0$A-ANNO-DIMS-寸法文字']);
            app.eval(`document.getElementById('layer-select').onpointerdown()`);
            assert.equal(sel()[0], null, '一覧を開くときは、元の名前で選べる');
            app.eval(`changeCurrentLayer('1')`);
            assert.deepEqual(sel(), [null, '0', '作図画層: 0'], '短い名前はそのまま');
            app.eval(`changeCurrentLayer('0')`);
            assert.equal(sel()[0], '現…法文字');
            assert.equal(app.val('layers[0].name'), '現況平面図_R6補正$0$A-ANNO-DIMS-寸法文字');
            app.eval(`delete document.getElementById('layer-select').clientWidth; delete layerSelectLabel.cv; layers.splice(0, layers.length, { name: '0', color: '#00ffff', visible: true }); currentLayerIndex = 0; initLayers();`);
        });
        it('広い画面では、欄を広くする', () => {
            assert.match(html, /#layer-select \{ max-width:75px; \}/);
            assert.match(html, /@media \(min-width: 900px\) \{ #layer-select \{ max-width:150px; \} \}/);
            assert.doesNotMatch(html, /id="layer-select" style="max-width/);
        });
    });

    describe('座標一覧・保存一覧', () => {
        it('座標一覧: 点名に、全部の名前を読める title が付く。X・Y・H は同じ幅の欄に右寄せ、長い点名は2行まで', () => {
            app.eval(`entities.length = 0; addSurveyData([{ num: '1', name: 'KBM.No.12+15.500（仮設・再測）', X: -123456.789, Y: 98765.432, z: 1234.567 }], []); ensureEntityIds(); showCoordListPanel();`);
            assert.equal(app.eval(`document.querySelector('.coord-row .cr-name').title`), 'KBM.No.12+15.500（仮設・再測）');
            assert.match(html, /\.coord-row \.cr-xyz \{ grid-area:xyz; display:grid; grid-template-columns:repeat\(auto-fill, minmax\(6\.9em, 1fr\)\);/);
            assert.match(html, /\.coord-row \.cr-xyz > span \{ display:flex; justify-content:space-between;/);
            assert.match(html, /\.coord-row \.cr-name \{[^}]*-webkit-line-clamp:2;[^}]*overflow-wrap:anywhere;/);
            // 広い画面の表（列をそろえた形）は今までどおり1行
            assert.match(html, /\.coord-row \.cr-name \{ display:block; white-space:nowrap; text-overflow:ellipsis; \}/);
            assert.match(html, /\.coord-row \.cr-xyz > span \{ display:block; text-align:right;/);
            app.eval(`closePropertyPanel(); entities.length = 0;`);
        });
        it('スマホでは、点が多いときに一覧を広げる（画面いっぱいのときは、今までどおり残りの高さ全部）', () => {
            assert.match(html, /@media \(max-width: 699px\) \{ #property-panel:not\(\.win-max\) \.coord-list \{ flex-shrink:0; max-height:max\(260px, calc\(85vh - 246px\)\); max-height:max\(260px, calc\(85dvh - 246px\)\); \} \}/);
        });
        it('保存一覧: 名前の下に日付・図形の数。長い名前は2行まで（title で全部読める）。🗑 は 📤 と同じ大きさ', async () => {
            const name = '令和8年度_○○地区_道路改良工事_現況平面図_第3回変更_提出用_最終(修正2)';
            await app.eval(`(async () => { await saveProject(${JSON.stringify(name)}); await showProjectList(); })()`);
            assert.equal(app.eval(`[...document.querySelectorAll('.project-name')].find((e) => e.textContent.startsWith('令和8年度')).title`), name);
            assert.match(html, /\.project-item \{ display:grid; grid-template-columns:minmax\(0,1fr\) auto auto; grid-template-areas:"name send del" "meta send del";/);
            assert.match(html, /\.project-name \{[^}]*-webkit-line-clamp:2;/);
            assert.match(html, /\.project-delete-btn \{ grid-area:del; margin-left:6px; min-width:40px; min-height:34px;/);
            await app.eval(`(async () => { hideProjectList(); })()`);
        });
    });

    it('未捕捉エラーが起きない', () => assert.deepEqual(app.errors(), []));
});
