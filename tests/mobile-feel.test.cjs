'use strict';
// スマホの触り心地（v5.60.2）: index.html の CSS の決まりを見張る。
//   ・:hover は、マウスのある端末だけ（タッチでは、タップしたあとに :hover が残って色が付いたままになる）
//   ・横向きで文字が勝手に大きくならない・ボタンの長押しでメニューを出さない・パネルの大きなボタンも押した瞬間に反応する
// 実際の見え方は実機でないと確かめられないので、ここでは「決まりが外れていないこと」だけを見る。
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const css = [...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join('\n');
const MQ = '@media (hover: hover) and (pointer: fine)';

describe('スマホの触り心地（CSS の決まり）', () => {
    it(':hover の決まりは、どれも「マウスのある端末だけ」の中に書いてある（同じ行に @media）', () => {
        const lines = css.split(/\r?\n/).filter((l) => /:hover[^{}]*\{/.test(l));
        assert.ok(lines.length >= 20, `:hover の決まりが見つからない（${lines.length}）`);
        const bad = lines.filter((l) => !l.includes(MQ)).map((l) => l.trim().slice(0, 80));
        assert.deepEqual(bad, [], 'タッチ端末で色が残る :hover があります。同じ行に ' + MQ + ' を書いてください');
        // @media の外に :hover が残っていない（1行に2つの決まりを書いた場合も）
        lines.forEach((l) => assert.ok(l.indexOf(MQ) < l.indexOf(':hover'), l.trim().slice(0, 80)));
    });

    it('JS が作る部品にも、:hover・onmouseover の色変えを書いていない（書くなら、同じ決まりで）', () => {
        const dir = path.join(ROOT, 'public');
        const bad = [];
        fs.readdirSync(dir).filter((f) => /^cad-.*\.js$/.test(f)).forEach((f) => {
            const src = fs.readFileSync(path.join(dir, f), 'utf8');
            if (/:hover\s*\{/.test(src) || /onmouseover=|onmouseenter=/.test(src)) bad.push(f);
        });
        assert.deepEqual(bad, []);
    });

    it('横向きで文字を勝手に大きくしない。ボタンの長押しでメニューを出さない（入力欄には付けない）。パネルの大きなボタンも押した瞬間に縮む', () => {
        assert.match(css, /html\s*\{[^}]*-webkit-text-size-adjust:\s*100%/);
        const m = /([^{}]*)\{\s*-webkit-touch-callout:\s*none;?\s*\}/.exec(css);
        assert.ok(m, '-webkit-touch-callout の決まり');
        const sels = m[1].split(',').map((s) => s.trim().split('\n').pop().trim());
        assert.ok(sels.includes('button') && sels.includes('a'));
        assert.ok(!sels.some((s) => /^(input|textarea|select)\b/.test(s)), '入力欄には付けない（貼り付けのメニューが要る）');
        assert.match(css, /\.prop-btn:active:not\(:disabled\)\s*\{\s*transform:\s*scale\(0\.97\)/);
    });

    it('前からの土台を外していない: 引っぱって更新を止める・ボタンのタップを遅らせない・図面の指の操作はアプリが受ける', () => {
        assert.match(css, /body,html\s*\{[^}]*overscroll-behavior:\s*none/);
        assert.match(css, /button, input, select,[^{]*\{\s*touch-action:\s*manipulation/);
        assert.match(css, /canvas\s*\{[^}]*touch-action:\s*none/);
    });
});
