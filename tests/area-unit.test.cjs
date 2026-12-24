'use strict';
// 面積の単位（㎡・坪・ha。cad-cogo.js・cad-cogo-ui.js。v5.64）。
//   坪 = 地積 × 0.3025（0.01坪未満は切り捨て）・ha = 地積 ÷ 10000。値は calc-gate.test.cjs で、別の式と照らしている。
//   ここは、求積のパネルに出ること・「面積を記入」の単位・CSV を確かめる。
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { loadApp } = require('./helpers/load-app.cjs');

describe('面積の単位（坪・ha）', () => {
    let app;
    before(async () => {
        app = await loadApp();
        // 18.18m × 18.18m ＝ 330.5124㎡ → 地積 330.51㎡ ＝ 99.97坪（330.51 × 0.3025 = 99.979275）・0.033051ha
        app.eval(`localStorage.setItem('cad_survey_unit', 'm'); window.innerWidth = 1024;
            entities.push({ type: 'PLINE', layer: 0, color: null, points: [{ x: 0, y: 0 }, { x: 18.18, y: 0 }, { x: 18.18, y: 18.18 }, { x: 0, y: 18.18 }], closed: true });
            ensureEntityIds(); _bumpGeomEpoch(); showCogoPanel('area'); cogoChooseLot(String(entities[0].id));`);
    });
    after(() => app.close());
    const panel = () => app.eval(`document.getElementById('property-panel').textContent.replace(/\\s+/g, ' ')`);

    it('求積の結果に、坪と ha が出る（地積から）', () => {
        const t = panel();
        assert.match(t, /地積（㎡）330\.51/); assert.match(t, /坪99\.97/); assert.match(t, /ha0\.033051/);
        app.eval(`cogoSetLandMode('m')`); // 1㎡未満を切り捨て → 330㎡ ＝ 99.82坪（99.825）
        assert.match(panel(), /坪99\.82/); assert.match(panel(), /ha0\.0330/);
        app.eval(`cogoSetLandMode('cm')`);
    });

    it('「面積を記入」は、選んだ単位（㎡・坪・ha・㎡と坪）で書く。↩ で戻る', () => {
        const write = (u) => { app.eval(`cogoSetAreaUnit('${u}'); cogoWriteArea()`); const t = app.eval(`entities[entities.length - 1].text`); app.eval('undo()'); return t; };
        assert.equal(write('m2'), '330.51㎡'); assert.equal(write('tsubo'), '99.97坪'); assert.equal(write('ha'), '0.033051ha'); assert.equal(write('both'), '330.51㎡（99.97坪）');
        assert.equal(write('xx'), '330.51㎡', '知らない単位は ㎡');
        assert.equal(app.eval('entities.length'), 1);
        assert.equal(app.eval(`document.getElementById('cogo-area-unit').value`), 'm2');
    });

    it('CSV の表の下に、坪と ha が入る', () => {
        const csv = app.eval(`cogoAreaCsv('A', cogoAreaTable(_cogoAreaData().t.rows.map(r => ({ name: r.name, X: r.X, Y: r.Y }))), 'cm')`);
        const L = csv.trim().split('\r\n');
        assert.ok(L.includes(',,,,地積（㎡）,330.51'), csv);
        assert.ok(L.includes(',,,,坪（地積×0.3025）,99.97'), csv);
        assert.ok(L.includes(',,,,ha（地積÷10000）,0.033051'), csv);
        assert.deepEqual(app.errors(), []);
    });
});
