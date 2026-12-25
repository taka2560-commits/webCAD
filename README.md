# Antigravity Web CAD

**現在のバージョン: v5.74（2026年12月25日リリース）**

[![CI](https://github.com/taka2560-commits/webCAD/actions/workflows/ci.yml/badge.svg)](https://github.com/taka2560-commits/webCAD/actions/workflows/ci.yml)

スマートフォン・タブレット・PC のブラウザで使える、測量・建設現場向けの 2D CAD です。
インストールなしで、DWG・DXF・JWW・SIMA などの図面を開いて、確認・作図・計測・測量計算・書き出しができます。ホーム画面に追加すればアプリとして使え、一度開いた端末なら電波の無い現場でも動きます。

**[https://antigravity-web-cad.vercel.app](https://antigravity-web-cad.vercel.app)**

- 人に渡すとき: アプリの ☰ メニュー →「📱 このアプリを渡す」の QR コードを、相手のスマホのカメラで読み取ってもらいます。
- 使い方の説明: **[WebCAD操作マニュアル.md](WebCAD操作マニュアル.md)**（アプリの中では右下の ？ のヘルプと練習ツアー）
- 版ごとの変更: **[更新履歴.md](更新履歴.md)**

## ✨ 主な特徴

### 📂 図面を開く（上のバーの 📁 開く）
- **DWG**（R2004〜R2018 など。読込エンジン libredwg-web（WebAssembly）を同梱）・**DXF**（文字コード UTF-8・Shift-JIS を自動で判定）・**JWW**（Jw_cad の図面をそのまま。v5.34）・**SIMA**（.sim）・**座標CSV**（プレビューを見ながら列を選ぶ。v5.32）・**SDR**（ソキアの SDR33・SDR2x）・**図面一式**（.webcad。v5.30）。
- 今の図面があるときは「置き換える／今の図面に追加」を選べます。読めなかったときは元の図面に戻ります。ファイルの単位（m・mm）に「図面の1単位」を合わせます。
- 取り込む図形: 線・円・円弧・楕円・ポリライン・スプライン・文字（MTEXT の書式・%%c などの記号も）・寸法・ブロック（属性つき）・塗りつぶし（初めは非表示）・引出線・SOLID。線種・線の太さも取り込みます（v5.27）。取り込めなかった図形は、種類と数を知らせます（v5.26）。
- **レイアウト（ペーパー空間）は別の画面に**（v5.38）: 図枠・表題欄・ビューポートはモデルに混ぜず、画面の下の「モデル｜レイアウト名」のタブで見ます。ビューポートにはモデルが縮尺・回転のとおりに写り、カーソルを置くとモデルの座標が出ます（レイアウトは見るだけ）。

### 📤 書き出す・渡す
- **DXF（AutoCAD 向け）**: 測点は属性つきブロック（点番号・点名・標高）、複数行の文字は MTEXT、寸法は DIMENSION（v5.28）。**DXF（Jw_cad 向け）**: R12・Shift-JIS・mm（v5.29）。
- **SIMA・座標CSV・SDR33**: 書き出す前に、表・ファイルの中身・気づいたこと（点番号の振り直し・Shift-JIS で表せない文字など）を確かめる画面が出ます（v5.37）。
- **図面一式（.webcad）**: 図面・測点・写真・下絵・系番号を1つのファイルにして、別の端末へそのまま渡します（v5.30）。
- **縮尺印刷・PDF**（A4〜A1・1/100〜1/5000、図枠・表題欄・方位記号つきのベクター PDF）・**画面の画像（PNG）**・**写真台帳 PDF**。
- **レイアウトの PDF**（v5.64）: DWG・DXF のレイアウト（図枠・表題欄・ビューポート）を、用紙のとおりに PDF にします（そのままの大きさ・A4〜A1 に合わせる、カラー／白黒）。レイアウトを見ているときに 🖨 印刷・PDF。
- スマホでは書き出したあとに「📤 送る」（LINE・メール・「ファイル」へ。v5.31）。図面一式は LINE でも送れる PDF の形で送り、受け取った PDF は 📁開く でそのまま開けます（v5.39.1）。Android で共有メニューに渡せない DXF・SIMA・SDR は、LINE の側から選ぶ手順を出します（v5.39.2）。**このアプリ自体は QR コードで渡せます**（v5.39）。

### ✏️ 描く・直す
- 線分・ポリライン・長方形・円・円弧・楕円・文字・塗りつぶし・点（座標一覧に入る）。
- 移動・複写・回転・削除・オフセット・トリム・延長・鏡像・尺度変更・張り合わせ（別窓で選んだ点と図面の点の組で、回転・移動・縮尺。ヘルマート変換）・配列・分割・等分・結合・角の処理（フィレット・面取り）、グリップで点を動かす。
- **引出線・ストレッチ・プロパティコピー**（v5.64）: 矢印と文字の引出線（LEADER）、囲んだ点だけ動かして伸ばすストレッチ（STRETCH）、画層・色・線種・線の太さ・文字の高さを写すプロパティコピー（MATCHPROP）。
- **円弧の取り込み**（v5.69）: DXF・DWG のポリラインに入った円弧と、塗りつぶしの境界の円弧を、もとの形とのずれが 1mm ほどに収まる細かさの折れ線にする（半径の大きい道路の曲線も直線にならない）
- **選んだ図形の内容**（v5.68）: 図形を選ぶと、種類・画層・色・線種と、長さ・方向角・面積・半径などを小さなカードに出す（いくつも選ぶと、数と長さの合計）。「📋 直す」でプロパティ欄へ。
- **一括変更**（v5.65）: 選んだ図形や、それに似た図形ぜんぶの 色・画層・線種・線の太さ・文字の高さ・円の半径・点のサイズ・塗りの透過度 をまとめて変える（CHPROP）。隠す・「これだけ表示」（ISOLATE）も。
- **まとめて選ぶ・文字を探す**（v5.64）: 類似選択（同じ種類・同じ画層）、クイック選択（種類・画層・色・文字で絞る）、文字の検索・置換（点名も。見つけた文字の場所へ動く）。
- **UCS の登録・管理**（v5.42）: UCS を決めたら「＋ 登録」、今の UCS の名前を下の欄・全画面に表示、UCS 管理（切り替え・名前・上書き・消す）、数値・点・線で UCS を作る。全画面の道具箱からも登録できます。
- **出力名**（v5.41）: 書き出すときに名前の欄が出て、その回だけ名前を変えられます。☰「🏷 出力名」で図面ごとの名前のもとも決めておけます（オプションで聞かないこともできます）。
- **円の描き方**（v5.40）: 固定半径・中心と半径に加えて、3点（円周の3点を通る）・2点（直径）・接線・接線・半径（2つの線・円に接する）。作図設定・下のバーの 🔄、コマンド欄の 3P・2P・TTR で選びます。
- **線分のタッチ**（v5.35）: 指を離した所は仮の点（緑の輪）になり、☑確定 で線を引きます。画面に触れてしまっても線は引かれません（オプションで「離したらすぐ」にもできます）。↶ 1つ戻す（U）で最後の線を消せます。
- **文字の大きさをまとめて変える**（v5.36）: 選んだ文字・画層・すべてを、種類（点名・寸法の値など）と今の高さで絞り、高さの指定か倍率で変えます。
- 線種（破線・一点鎖線など）と線の太さ（画層・図形ごと）。ブロック・グループ（1回のタップでまとめて選ぶ・分解）。画層一括管理（うっすら表示・タッチで非表示・画層の色）。
- スナップ（端点・点・中点・中心・交点・垂線・近接点・接線・四半円点・挿入点・延長・図心・等分点）、次の1点だけのスナップ、2点の中点、相対入力、ORTHO、UCS。

### 📏 測る・寸法
- 平行・整列・半径・直径・角度・座標寸法、連続寸法（直列・並列）。
- **基点測定**: 基点からの X 距離・Y 距離・直線距離を出したまま確認し、📐 記入で寸法にします。
- 座標は測量の並び（X＝北・Y＝東）。表示の単位（m・mm）と角度の表示（度・度分秒）を選べます。

### 📍 測量
- **座標一覧**: 測点の検索・タップでその点へ・🗑 で消す、SIMA の読み込み、点名の大きさ（自動・指定）。大きな字で、タブレットや画面いっぱいでは列をそろえた表になります（v5.38.2）。
- **測点と離れ**（v5.64）: 中心線（線分・ポリライン）に沿った測点（No.＋追加距離）と左右の離れ。点 → 測点、測点 → 点、No.杭・幅杭の一括作成。
- **設計と実測の比べ**（v5.64）: 点名で突き合わせて、ΔX・ΔY・ずれ・高さの差と、許容差の判定。CSV・PDF で出せます。差の数と矢印を、図面に書くこともできます（v5.74）。
- **測量計算**: 求積（座標法・地積。坪・ha も）・逆計算・点の追加・交点、**SIMA の座標変換（ヘルマート変換）**と精度。
- **杭打ちナビ**（現在地 GNSS から・器械点から）、**TS 連携**（ソキア。SDR ファイル、PC・Android の Chrome では USB・Bluetooth の通信で SDR33・SIMA を送受信）、**現在地**（スマホの GNSS を平面直角座標に）、**現場写真・メモ**（図面にピンと写真。写真台帳 PDF）。

### 🗺 地図・下絵（☰ メニュー →「🗺 地図・下絵」）
- 国土地理院の地図（標準・淡色・**写真**）を図面の下に重ねます（図面の座標を平面直角座標とし、系番号から緯度経度に直します。一度見た範囲は端末に保存）。
- 下絵（地積測量図・公図のスキャン・写真・PDF）を2点で合わせます。ワールドファイル（.jgw・.tfw など）があれば自動で合わせます（v5.33）。

### 📱 現場で使いやすく
- スマホ向けの操作: 2本指で移動・拡大、1本指でなぞるとルーペ、寸法・円・文字・線分は ☑確定 で決めます。押し間違いを戻せる「↩ 元に戻す」つきのお知らせ。
- 屋外モード（太い線・縁取りの文字）、ボタンの大きさ（小〜特大）、デザイン色、⭐ お気に入りのボタン、パネルの ▁ たたむ・□ 画面いっぱい、UIの動き（試用）。
- ヘルプ（❓。ひらがなでも探せる・分類・手順）、練習ツアー、コマンドの手順カード、パネルの見出しの ？。
- PWA: ホーム画面に追加、開くと自動で最新版、オフライン（DWG の読込エンジンと地図は端末に保存できる）、自動保存（変更の15秒後〜60秒・アプリを裏に回したとき）、保存一覧。

---

## 📱 基本操作

### スマートフォン・タブレット
* **画面を動かす**: 2本指でスライド。**拡大・縮小**: 2本指でつまむ・広げる。上のバーの「🔍 全体」で図面全体。
* **図形を選ぶ**: 図形をタップ（ブロックはまとめて選びます）。選ぶと画面の下にバー（移動・複写・回転・鏡像・尺度・配列・結合・削除・隠す・🔠 文字・グループ化／分解）。
* **点を指定する**: タップするか、1本指でなぞるとルーペが出て点に吸い付きます（緑の印）。指を離した所が点になります（線分・寸法・円・文字は、指を離したあと ☑確定）。
* **範囲で選ぶ**: 下の「範囲」を ON にして、1本指でなぞります（左 → 右は窓選択、右 → 左は交差選択）。
* **文字・寸法を消す**: 長押し（0.6秒）。まちがえたら「↩ 元に戻す」。
* コマンドの途中は、画面の下に ☑確定・↶ 1つ戻す・❌ 終了 などのバーが出ます。

### PC
* **画面を動かす**: マウスの中ボタンを押したままドラッグ。**拡大・縮小**: ホイール。
* **図形を選ぶ**: クリック（続けて足せます。Shift＋クリックで外す・Esc でやめる）。**範囲で選ぶ**: 何もない所から2回クリック、またはドラッグ（左 → 右は窓選択、右 → 左は交差選択）。
* **AutoCAD 風の操作**（v5.71。マウスのある PC だけ）: Enter・スペースで決定／直前のコマンド、Delete で削除、Ctrl+A・C・X・V・S・O・P・F、向き＋長さだけの入力、`@長さ<角度`、文字のダブルクリックで書き直し、中ボタンのダブルクリックで全体、Z で窓ズーム、ファイルを図面に落として開く。オプションの「PC の操作」で今までの操作に戻せます。
* **点を指定する**: クリック（スナップの点に吸い付きます）。Esc でコマンドをやめます。Ctrl+Z・Ctrl+Y で戻す・やり直し。
* **右クリックメニュー**（v5.64。マウスのある PC だけ）: 何もしていないときは 直前のコマンドの繰り返し・元に戻す・全体表示など、図形を選んでいるときは 移動・複写・削除など、コマンドの途中は 終える・1点戻す・キャンセル・スナップ（次の1点だけ）。Shift＋右クリックはスナップだけ。メニューを出したまま、移動 M・複写 Y・回転 O・尺度変更 L・削除 E などのキーでも選べます（v5.71。日本語版 AutoCAD と同じ字）。オプションの「右クリック（PC）」で、今までどおり（右クリックですぐ終える）にもできます。
* **コマンド欄**（右下の「コマンド」）: コマンド名、座標「X,Y」（X＝北・Y＝東）、相対座標「@X,Y」、数（半径・距離など）を打てます。

### 画面の部品
* **上のバー**: 📁 開く・💾 保存・↩ ↪・画層の選択・👁 画層一括管理・🧩 ブロック管理・🔍 全体・🎯 座標読取（全画面で座標を読む）・📋 プロパティ・☰ メニュー（図面と保存・測量・座標系・表示と設定。画面に収まらないときはスクロール）。
* **左のツールバー**: 描く・直す・寸法・測定（上下にスクロール）。
* **下**: 状態バー（WCS／UCS、モデル／レイアウト名、範囲・ORTHO・OSNAP、座標）、モデル｜レイアウトのタブ（レイアウトのある図面）、右下の ？（ヘルプ）とコマンド。
* **右の浮かぶバー**: ⭐ お気に入りに登録したボタン。

---

## 🛠 コマンド一覧

コマンド欄に打つか、左のツールバー・☰ メニューから始めます。アプリの中では、❓ ヘルプの「コマンド一覧」でも見られます。

### 描く

| コマンド | 別名 | 内容 |
| :--- | :--- | :--- |
| **LINE** | `L` | 線分 |
| **PLINE** | `PL` | ポリライン |
| **RECTANG** | `REC` | 長方形 |
| **CIRCLE** | `C` | 円（3P・2P・TTR） |
| **ARC** | `A` | 円弧 |
| **ELLIPSE** | `EL` | 楕円 |
| **TEXT** | `T` | 文字 |
| **HATCH** | `H` | 塗りつぶし |
| **POINT** | `PO` | 点（座標一覧に入る） |
| **LEADER** | `LE` | 引出線（矢印の先 → 文字の位置） |

### 直す

| コマンド | 別名 | 内容 |
| :--- | :--- | :--- |
| **MOVE** | `M` | 移動 |
| **COPY** | `CO` | 複写 |
| **ROTATE** | `RO` | 回転 |
| **ERASE** | `E` | 削除 |
| **OFFSET** | `O` | オフセット |
| **TRIM** | `TR` | トリム（線分・ポリライン・長方形・円・円弧を、交わる所の間だけ消す） |
| **EXTEND** | `EX` | 延長（線分・円弧・ポリラインの端を、次にぶつかる線まで伸ばす） |
| **MIRROR** | `MI` | 鏡像 |
| **SCALE** | `SC` | 尺度変更 |
| **HALIGN** | `AL`・`ALIGN` | 張り合わせ（図面の中の図形を、別窓で選んだ点と図面の点の組で、回転・移動・縮尺して合わせる） |
| **ARRAY** | `AR` | 配列 |
| **BREAK** | `BR` | 分割（点で） |
| **DIVIDE** | `DIV` | 等分 |
| **JOIN** | `J` | 結合 |
| **FILLET** | `F` | 角を丸める・角を出す |
| **CHAMFER** | `CHA` | 面取り（隅切り） |
| **GROUP** | `G` | グループ化 |
| **UNGROUP** | `X` | 分解（EXPLODE） |
| **STRETCH** | `S` | ストレッチ（囲んだ範囲の中の点だけ動かす） |
| **MATCHPROP** | `MA` | プロパティコピー（画層・色・線種・線の太さ・文字の高さを写す） |
| **LIST** | `LI` | 選んだ図形のプロパティ欄を開く |
| **CHPROP** | `CH`・`PR` | 一括変更（選んだ図形・似た図形の色・画層・線種・表示などをまとめて） |
| **ISOLATE** / **UNISOLATE** | - | 選んだ図形だけ表示・戻す |
| **SELECTSIMILAR** | `SS` | 類似選択（同じ種類・同じ画層をすべて選ぶ） |
| **QSELECT** | `QS` | クイック選択（種類・画層・色・文字で絞って選ぶ） |
| **FIND** | — | 文字の検索・置換 |
| **TEXTSIZE** | — | 文字の大きさ（まとめて） |
| **UNDO** | `U` | 元に戻す |
| **REDO** | — | やり直し |
| **CANCEL** | — | コマンドをやめる |

### 測る・寸法

| コマンド | 別名 | 内容 |
| :--- | :--- | :--- |
| **DIMLINEAR** | `DLI` | 平行寸法 |
| **DIMALIGNED** | `DAL` | 整列寸法 |
| **DIMRADIUS** | `DRA` | 半径寸法 |
| **DIMDIAMETER** | `DDI` | 直径寸法 |
| **DIMANGULAR** | `DAN` | 角度寸法 |
| **DIMORDINATE** | `DOR` | 座標寸法 |
| **DIMCONT** | — | 連続寸法 |
| **MEASURE** | `MEA` | 基点測定（DIST・DI） |

### 測量

| コマンド | 別名 | 内容 |
| :--- | :--- | :--- |
| **COORDS** | `ZAHYO` | 座標一覧（POINTS） |
| **COGO** | `CALC` | 測量計算 |
| **AREA** | `AA` | 求積（KYUSEKI） |
| **AREAPT** | `AP` | 求積: 区画の角を順番に指定して求める |
| **INV** | — | 逆計算（INVERSE） |
| **PTADD** | `RADIATE` | 点の追加 |
| **INTERS** | `KOUTEN` | 交点 |
| **HELMERT** | `HENKAN` | SIMA の変換 |
| **TS** | `SOKKIA` | TS連携（TSLINK） |
| **SDROUT** | — | SDR33出力 |
| **STAKE** | `KUI` | 杭打ち（SETOUT） |
| **STATION** | `STA` | 測点と離れ（中心線に沿った No. と左右の離れ） |
| **COMPARE** | `CMP` | 設計と実測の比べ |
| **PHOTO** | `MEMO` | 写真・メモ（PIN） |
| **GNSS** | `GPS` | 現在地 |
| **GNSSZONE** | — | 系番号の選択 |
| **SIMAOUT** | — | SIMA出力 |
| **CSVOUT** | — | 座標CSV出力 |

### 図面・表示

| コマンド | 別名 | 内容 |
| :--- | :--- | :--- |
| **OPEN** | — | 開く（IMPORT） |
| **SAVE** | — | 保存 |
| **PROJECTS** | — | 保存一覧（RESTORE） |
| **WEBCADOUT** | `PACK` | 図面一式の書き出し（.webcad） |
| **EXPORTDXF** | `SAVEAS` | DXF出力 |
| **DXFJW** | — | DXF出力（Jw_cad 向け） |
| **PRINT** | `PDF` | 印刷・PDF（PLOT） |
| **PNGOUT** | `PNG` | 画面の画像（PNG） |
| **OUTNAME** | — | 出力名（書き出すファイルの名前） |
| **MAP** | `SHITAE` | 地図・下絵（UNDERLAY） |
| **LOUPE** | `LP` | ルーペの入／切（下のバーの 🔍 と同じ） |
| **LAYOUT** | — | レイアウトを見る（次のレイアウトへ） |
| **MODEL** | — | モデルに戻る |
| **ZOOM** | `ZE` | 全体表示 |
| **UCS** | — | UCS（原点） |
| **UCS2P** | `2P` | UCS（2点） |
| **WCS** | — | UCSを戻す |
| **UCSMAN** | `UC` | UCS 管理（登録・切り替え・数値・点・線） |
| **UCSSAVE** | — | 今の UCS を登録 |
| **BLOCKS** | — | ブロック管理 |
| **LAYOFF** | — | タッチで画層を非表示 |
| **SHOWALL** | — | 隠した図形を再表示 |
| **FAV** | `OKINI` | お気に入りの登録 |
| **QR** | `SHAREAPP` | このアプリを渡す（QR コード） |
| **UNIT** | `LENUNIT` | 長さの単位を m ⇔ mm に切り替え |
| **CUNIT** | `COORDUNIT` | 座標の単位を m ⇔ mm に切り替え |
| **OUTDOOR** | `SUN` | 屋外モードの入・切 |
| **MOTION** | `UIMOTION` | UIの動き（試用）の入・切 |
| **ERRORS** | `ERRLOG` | エラーログ |

---

## 🔒 キー・token を守る仕組み（v5.56）

Claude の API キー・Dropbox の token は、使う人の端末のブラウザの中にだけ置き、次の仕組みで漏れにくくしています。

* **よそのスクリプトを読まない**: アプリの中で動くのは、このアプリのスクリプトだけです（以前の Dropbox の Chooser のスクリプトもやめ、Dropbox の一覧はアプリが自分で出します）。公開のサーバー（vercel.json）の Content-Security-Policy で、よその場所のスクリプトを止めています。
* **通信先を絞る（CSP）**: アプリが通信できる先を、自分・api.anthropic.com・Dropbox の API・国土地理院の地図に限っています。よそのページへの埋め込み・プラグイン・よそへのフォーム送信も止めています。ただし、CSP は通信先を限る仕組みで、ページの移動や、許した先（Dropbox など）への送信までは止められません。いちばん大事なのは、取り込んだファイルの文字などから悪いスクリプトを動かされない（XSS を起こさない）ことで、図面・座標・ファイル名などを画面に出すときは、いつも文字として出しています。
* **DWG の読込エンジン**: 埋め込んだ WASM を data: の URL から読み、中で Function を使うため、CSP で `data:`（通信）と `'unsafe-eval'` を許しています（よその場所は許していません）。
* **キーは保存・書き出しに入れない**: 自動保存・保存一覧・図面一式（.webcad・PDF）・DXF などには入りません（自動テストで確かめています）。
* **画面・記録に出さない**: キーの欄は伏せ字で、入れたあとは欄を空にします。コマンド欄・知らせ・エラーの記録（コピーして人に送るもの）では、キー・token に見える文字を「（隠しました）」に置き換えます。
* **端末に覚えない選択**: Claude のキーは「この端末に覚えない」にすると、アプリを閉じると消えます。
* **Dropbox の許可の取り消し**: 「接続を切る」・アプリキーを変えたときは、Dropbox 側の許可も取り消します。
* **Service Worker は API の通信に触らない**: Claude・Dropbox との通信は保存も中継もしません。
* **ソースにキーを書かない**: 秘密の文字の検査（scripts/quality/secrets.mjs。npm run check と CI で、ビルドの後に走ります）が、ソース・説明書き・設定・CI・ビルド（dist）に API キー・token・秘密の鍵に見える文字が無いかを調べ、あれば止めます。
* **画面のチェック（G2）**: 手元の preview にも同じヘッダーを付け、毎回「CSP のヘッダーが付いている」「CSP に止められた所が無い」「Claude の SDK・PDF の表示・DWG の読込エンジンが CSP の下でも動く」を確かめます。
* **料金の上限**: 漏れたときの被害を小さくするため、Claude Console で月の上限（Spend limit）を決めておくことを勧めています（docs/座標表の読み取りの準備.md）。

## 🧑‍💻 開発者向け

```bash
npm install          # 依存ライブラリ（dxf-parser / dxf-writer / libredwg-web / pdfjs-dist / qrcode-generator / vite など）
npm run dev          # 開発サーバー（Service Worker は登録されず、常に最新のコードで動作）
npm run build        # 本番ビルド（dist/）
npm run preview      # 本番ビルドの確認（Service Worker・オフライン動作の検証はこちらで）
npm test             # 自動テスト（1241件。アプリを jsdom 上で実際に動かして確認）
npm run lint         # 構文・未定義変数のチェック
npm run check        # lint → テスト（計算ゲートを含む）→ 品質のチェック G1 → ビルド → 画面のチェック G2（CI と同じ内容。docs/品質管理ゲート.md）
```

* **自動テスト**: `tests/*.test.cjs` は Node.js 標準の `node:test` で動きます。`tests/helpers/load-app.cjs` が index.html と `public/cad-*.js` をブラウザと同じ順序で jsdom 上に読み込むので、テストからアプリの関数・変数をそのまま呼べます（IndexedDB は fake-indexeddb で再現）。不具合を直すときは、先にそれを再現するテストを追加してください。
* **CI**: GitHub にプッシュすると `.github/workflows/ci.yml` が `npm run lint`・`npm test`・`npm run build` を実行します。
* **描画と変更の合図**: 図形や表示位置・選択が変わったら `render()`、カーソル・スナップ記号・ルーペなど重ね表示だけが変わるときは `renderOverlay()` を呼びます（重い図面では前回の画面を再利用します）。図形の座標を変えたら `delete e.bbox` と `_bumpGeomEpoch()` を行ってください（空間索引・描画キャッシュの作り直しの合図。編集前の `saveUndo()` でも進みます）。
* **図形の固有ID**: 各図形は `e.id`（数値）を持ちます。選択状態（`cmdState.selectedIndices` / `highlightIdx` など）は内部ではIDで保持し、読み出すとその時点の配列番号を返します。図形を複製するときは `id` を消してから追加してください（重複しても `ensureEntityIds()` が後ろ側に新しいIDを付けます）。

* **構成**: `index.html` と `public/cad-*.js`（通常のスクリプト）が本体です。外部ライブラリは `src/vendor.js` から Vite で同梱し、`window.DxfParser` / `window.Drawing` / `window.qrcode` / `window.loadLibreDwg()` / `window.loadPdfJs()` として公開しています（DWG の読込エンジンと pdf.js は、使うときに初めて読み込みます）。

  スクリプトは **すべて同じスコープ** に読み込まれるため、ファイルをまたいで関数・変数をそのまま呼び合います。**読み込み順（index.html の並び）と、名前が重ならないこと** が動作の前提です（`tests/structure.test.cjs` で自動確認）。

  | ファイル | 役割 |
  |---|---|
  | `cad-errors.js` | 未捕捉エラーの記録・通知（最初に読み込む） |
  | `cad-theme.js` | デザイン色（標準と暗い8種）。head で読み、`<html>` に CSS の変数を書く（起動のときから色がちらつかない） |
  | `cad-text-parse.js` | DXF文字列のデコード・MTEXT書式の除去 |
  | `cad-dimension.js` | 寸法（6種類）の作成・描画・編集、基点測定の表示 |
  | `cad-io.js` | DXF/DWG の読み込み・書き出し、ファイル選択 |
  | `cad-import-target.js` | 開くときの「置き換える／今の図面に追加」、読めなかったら元の図面に戻す、ファイルの単位（INSUNITS）、レイアウトの図形の見分け |
  | `cad-import-shapes.js` | DXF・DWG 共通の取り込み（塗りつぶしの境界と模様・引出線・マルチ引出線・SOLID・読めない図形の数） |
  | `cad-dwg.js` | DWG の読み込み（libredwg-web の結果 → アプリの図形。ブロック・寸法・レイアウト） |
  | `cad-jww.js` | JWW（Jw_cad の図面）の読み込み（Jw_cad の作者の形式の説明 jwdatafmt.txt と MFC の CArchive の決まり） |
  | `cad-ltype.js` | 線種と線の太さ（取り込み・画面の描画・印刷・DXF の書き出し） |
  | `cad-dxf-out.js` | DXF（AutoCAD 向け）の書き出しの補い（MTEXT・寸法 DIMENSION・属性つきの測点ブロック・塗りつぶし・線種） |
  | `cad-dxf-r12.js` | DXF（Jw_cad 向け）の書き出し（R12・Shift-JIS・mm。寸法・塗りつぶしは線とソリッドに） |
  | `cad-core.js` | 図形・画層・表示位置などの状態、図形の固有ID、グループ、共通UI、初期化、元に戻す/やり直し |
  | `cad-notify.js` | お知らせ（トースト）、「↩ 元に戻す」つきのお知らせ（スナックバー）、処理中の表示（busyStart・busyEnd） |
  | `cad-dialog.js` | 確認・入力・選ぶ画面（cadConfirm・cadPrompt・cadChoose。ブラウザの confirm・prompt の代わり） |
  | `cad-form.js` | 入力欄（数の読み取り fieldNum・欄の下のまちがい fieldError・点名の候補・検索の ×）、バーの続きの印（scrollCue） |
  | `cad-prefs.js` | 表示・操作の設定（ルーペ・座標の文字と桁・寸法の文字・吸着範囲）。`displayPref(名前)` で値を取り出す |
  | `cad-view.js` | 画面座標とWCS/UCSの変換、UCSの設定・保存、画面の向き合わせとズーム |
  | `cad-geom.js` | 数学・交点計算、タップ判定、外形と空間索引 |
  | `cad-snap.js` | オブジェクトスナップ（点の収集・選択・記号）、次の1点だけの指定、候補の切り替え、2点の中点、相対入力 |
  | `cad-render.js` | 描画の呼び出し管理、描画キャッシュ、ルーペ、図形・軸・補助表示の描画 |
  | `cad-command.js` | 点入力の補正と各コマンドの処理、オフセット・回転、コマンド解釈 |
  | `cad-trim.js` | トリム（図形を始点からの長さで表し、交わる所の間だけを抜く）・延長 |
  | `cad-line.js` | 線分の点の入れ方（タッチは仮の点と ☑確定、↶ 1つ戻す、長さ0の線を作らない） |
  | `cad-circle.js` | 円の描き方（3点・2点（直径）・接線・接線・半径。仮の円と ☑確定、コマンド欄の 3P・2P・TTR） |
  | `cad-ucs.js` | UCS の登録・管理（決めたら「＋ 登録」、今の UCS の名前、UCS 管理、数値・点・線で作る） |
  | `cad-input.js` | マウス・タッチ・キーボードのイベント、パン/ピンチ/範囲選択 |
  | `cad-panels.js` | ブロック管理、画層の一括管理、プロパティパネル、選択アクションバー |
  | `cad-survey.js` | 測量（SIMA・座標CSV、座標一覧、現在地GNSS） |
  | `cad-csv-import.js` | 座標CSV の取り込み（列の割り当てをプレビューで選ぶ・区切り・見出しの行・X と Y の入れ替え） |
  | `cad-cogo.js` | 測量計算の計算部分（座標求積・地積の端数・逆計算・放射・交点、求積表の CSV・図面の表、測点の追加） |
  | `cad-cogo-ui.js` | 測量計算のパネル（🧮）、図面での点の指定（`WAITING_DIMCOGO_PT`・区画のタップ）、重ね表示 |
  | `cad-point.js` | 点のコマンド（POINT）: タップした所に測点を置き、座標一覧に入れる |
  | `cad-textsize.js` | 文字の大きさをまとめて変える、座標一覧の点名の大きさ（自動・指定） |
  | `cad-export-preview.js` | SIMA・座標CSV・SDR33 を書き出す前の確認（表・ファイルの中身・気づいたこと・ファイルの名前） |
  | `cad-outname.js` | 出力名（図面ごとの書き出しの名前のもと・書き出すときの名前の欄） |
  | `cad-layout.js` | DWG・DXF のレイアウト（ペーパー空間）を別の画面で見る（タブ・ビューポートの写し方・保存） |
  | `cad-sdr.js` | ソキア SDR 形式（SDR33・SDR2x）の読み込み（観測 → 座標）と SDR33 の書き出し、通信の枠（STX・ETX・チェックサム） |
  | `cad-ts.js` | TS連携のパネル（📡）、Web Serial（USB・Bluetooth）での受信・送信、取り込み前の点の重ね表示 |
  | `cad-stake.js` | 杭打ちナビ（📍）: 杭の順番・済み、現在地（GNSS・コンパス）からの案内、器械点からの夾角・杭打ち表。点の欄は `cad-cogo-ui.js` の仕組み（`cogoRegisterPickOwner`）を使う |
  | `cad-print.js` | 縮尺印刷・PDF（🖨）: 用紙と縮尺、図面 → 用紙の描画命令（図枠・表題欄・方位記号・縮尺バー）、PDF の書き出し（外部ライブラリなし）、用紙の枠の重ね表示 |
  | `cad-station.js` | 測点と離れ（🛣）: 中心線に沿った長さと離れの計算（`stationProject`・`stationPoint`）、「No.3+12.345」の読み書き、No.杭の一括作成、パネル |
  | `cad-compare.js` | 設計と実測の比べ（⚖）: 点名で対応（`compareMatch`）、差・判定・まとめ、CSV・PDF |
  | `cad-compare-put.js` | 設計と実測の差を図面に書く（矢印・ΔX・ΔY・距離・ΔH・凡例） |
  | `cad-layout-print.js` | レイアウトの PDF: ビューポートごとの描き方（`layoutPrintJob`）を作り、`cad-print.js` の `printCompose` で PDF にする |
  | `cad-underlay.js` | 背景地図（地理院タイル。平面直角座標 → 緯度経度 → タイル、タイルごとのアフィン変換）と下絵の画像（2点で合わせる・端末に保存）。図形の下に描く |
  | `cad-photo.js` | 現場写真・メモ（📷）: ピン（図形 `PIN`）・メモ・写真（IndexedDB に JPEG）・ピンのタップ・写真台帳 PDF |
  | `cad-editgeom.js` | 編集の形の計算（相似変換で鏡像・尺度変更・配列、1点で分ける・等分、結合、フィレット・面取り）。画面・入力に関係しない |
  | `cad-edit.js` | 作図・編集のコマンドの流れ（鏡像・尺度変更・配列・分割・結合・角の処理）: 対象の選び方・設定パネル・途中の表示 |
  | `cad-modify.js` | 引出線（LEADER）・ストレッチ（STRETCH）・プロパティコピー（MATCHPROP）。点の入力・コマンドは `cad-core.js` の受け口（`cmdExtRegister`）で受ける |
  | `cad-select.js` | 類似選択・クイック選択・文字の検索と置換（FIND） |
  | `cad-bulk.js` | 一括変更（CHPROP）: 似た図形の集め方・性質をまとめて変える窓・これだけ表示（`hiddenBy: 'iso'`） |
  | `cad-quickprops.js` | 選んだ図形の内容のカード（長さ・面積・方向角の計算と、出す・しまう・置く場所）。プロパティ欄の計算値も同じ関数 |
  | `cad-ctxmenu.js` | PC の右クリックメニュー（今の様子に合った中身 `ctxMenuItems`・最近のコマンド・項目のキー・オプション「右クリック（PC）」） |
  | `cad-pc.js` | PC の操作を AutoCAD に寄せる（窓選択・図形を選んでから進むコマンド・Enter／スペース・長さと角度の入力・コピーと貼り付け・文字の書き直し）。スマホ・タブレットでは何もしない |
  | `cad-grip.js` | 点を動かす（グリップ）: 選んだ図形のつかめる点の表示・つかむ（押して動かす／タップ）・動かした形 |
  | `cad-subview.js` | 別窓（小さな図面の窓）の部品: 見出しで動かす・大きさを変える・たたむ、中の図面の移動・拡大縮小・タップ、四角・なぞって囲む。スマホではプロパティパネルの高さを別窓の上までにする |
  | `cad-helmert.js` | 測量計算の「変換」タブ（ヘルマート変換）: 張り合わせ点の組から回転・移動（・縮尺）と精度を求め、範囲の点・区画を新しい画層へ。変換後の SIMA・結果の CSV・表。点の欄は `cogoRegisterPickOwner` を使う |
  | `cad-fav.js` | お気に入りのボタン: 登録できるコマンドの一覧（`FAV_CATALOG`）、浮かぶバー（動かす・たたむ・向き・名前）、登録の画面、ボタンの長押しで登録、使っているボタンを光らせる |
  | `cad-motion.js` | UIの動き（試用）: 押す・出る・切り替わる・吸い付くの短い動き（body.motion-ui） |
  | `cad-storage.js` | 図面の保存・読込（IndexedDB）、自動保存 |
  | `cad-webcad.js` | 図面一式（.webcad）の書き出しと開く（gzip、受け取ったファイルの中身の確かめ） |
  | `cad-share.js` | 書き出したファイルをスマホの共有メニューで送る（📤 送る）、画面の画像（PNG） |
  | `cad-launch.js` | ほかのアプリから開く（PC はファイルの関連付けの launchQueue、Android は共有で届いたファイルを sw.js のキャッシュから取り出す） |
  | `cad-snapsheet.js` | スナップのシート（OSNAP・▼ の長押し・上へなぞる → 指を滑らせて離すと入／切して閉じる。バネの動き） |
  | `cad-ping.js` | ピンの知らせ（ポンと立つ・円の波・現在地からの距離） |
  | `cad-helmert-rev.js` | SIMA の変換の逆（張り合わせ点から図面 → SIMA の変換を求め、図面の図形を SIMA の座標へ動かす） |
  | `cad-align.js` | 図形の張り合わせ（HALIGN）: 動かす図形を別窓に出し、別窓で選んだ点 → 図面の点 の組から求めた回転・移動（・縮尺）で動かす。計算は `cad-helmert.js` の helmSolve、選び方は `cad-edit.js`、点の指定は SIMA の変換と同じ（別窓 `cad-subview.js`・測量計算の点の指定） |
  | `cad-typeview.js` | 種類で絞る（画層管理のパネル。線だけ・円だけ・文字だけ…と、見たい種類の図形だけを表示する。図形ごとの非表示 hidden に hiddenBy 'type' を付ける）。v5.60 |
  | `cad-qr.js` | このアプリを渡す QR コード（qrcode-generator。リンクは今の場所、手元の開発用なら公開の場所） |
  | `cad-ai-read.js` | 座標表の読み取り（Claude Opus 5.5。写真・PDF → 点番号・点名・X・Y・標高 → 確かめる表 → 座標一覧。API キーは使う人がそれぞれ端末に入れる。SDK は src/vendor.js の loadClaudeSdk） |
  | `cad-dropbox.js` | Dropbox から開く（アプリの中の一覧。files/list_folder・files/download）・Dropbox に保存（files/upload）。OAuth 2 PKCE でつなぐ。保存先は開いたファイルのフォルダ。Dropbox のスクリプトは読まない（v5.56） |
  | `cad-guide.js` | 操作ガイドのしくみ（ツアーの進め方・指し示し・元の図面に戻す、手順カード、つまずいたときの一言）。他のファイルは `guideNotify('出来事')` で知らせるだけ |
  | `cad-guide-tours.js` | 機能の練習ツアー（測量計算・SIMA の変換・杭打ち・点を動かす・写真・印刷）の手順。機能の状態は `onStart` で控えて `onEnd` で戻す |
  | `cad-guide-help.js` | ヘルプ（❓）の中身と表示: 分類ごとの説明（何ができる・場所・手順・コツ）、探す（ひらがなの読み・コマンド）、開く・やってみる、コマンド一覧、パネルの見出しの ？ |
  | `cad-boot.js` | 起動処理とキー割り当て（**一番最後に読み込む**） |
  | `sw.js` | Service Worker（オフライン・新しい版の案内）。`npm run build` のとき、ビルドID とプリキャッシュの一覧が書き込まれる |

  `eslint.config.mjs` は `public/*.js` のトップレベル宣言を自動で集めて `globals` にします。ファイルを増やしても登録の追加は不要で、どこにも無い名前（打ち間違い）は今までどおり `no-undef` で見つかります。
* **キャッシュの版管理は自動**: `vite.config.js` のプラグインがビルド時に、`cad-*.js` へ内容ハッシュ（`?v=`）を付け、`dist/sw.js` にビルドIDとプリキャッシュ一覧を書き込みます。**`CACHE_NAME` を手で上げる必要はありません。**
* **エラー記録**: `public/cad-errors.js` が最初に読み込まれ、未捕捉のエラーを画面通知・端末内に記録します。任意の箇所から `window.cadErrors.record(種別, メッセージ, 詳細)` で記録できます。

## 📅 更新履歴

詳しくは **[更新履歴.md](更新履歴.md)** を参照してください。

* **2026-10-13: バージョン5.49（SIMA の変換の逆）** 🔁
  * cad-helmert-rev.js（新）: helmReverseSolve（組の src と dst を入れ替えて helmSolve）、helmReverseXform（測量の座標の相似変換を、重心 o と2つの向きの写りから editXform に）、helmReverse（cadChoose で選んだ図形／すべて）、helmReverseApply（editTransformEntity・↩ 1回・張り合わせ点の図面側も動かして _helmSolveNow）。tests/helmert-rev.test.cjs。

* **2026-10-13: バージョン5.48（張り合わせ点もピンと ☑確定）** 🧮
  * cad-ping.js に drawPinMark（しずく形・番号）と pingAt の色。drawHelmOverlay は張り合わせ点を drawPinMark（pingPinScale('helm:' + si)）、_helmAfterPick で pingAt(…, 'helm:' + si, 緑)。点の横の ☑確定 は WAITING_DIMCOGO_PT でも出る（v5.46 の dimTapped）。

* **2026-10-13: バージョン5.47（ピンの知らせ・ピンの表示の入／切）** 📍
  * cad-ping.js（新）: pingAt・pingPin（photoAddPin・photoEdit(id, true) から）、pingPinScale（drawPhotoPins がピンを outBack で拡大）、drawPingOverlay（波 0.03・0.31・0.98・1.26 秒、1 秒で 5→45px、outCubic。_gnss.fix があれば距離）。cad-photo.js に photoPinsShow・photoPinsToggle（PINS・お気に入り PINS）。tests/ping.test.cjs。

* **2026-10-13: バージョン5.46（スナップのシート・点の横の ☑確定 を寸法・円にも）** 🧲
  * cad-snapsheet.js（新）: snapSheetOpen・snapSheetClose・snapSheetPick、ボタンの pointerdown → 長押し 280ms か上へ 14px で開く → pointermove で elementFromPoint の種類を光らせる → pointerup で入／切して 220ms 後に閉じる（そのあとの click は使わない）。開く動きは snapSheetSpring(t, 260, 20)（body.motion-ui のとき）。
  * cad-line.js の _floatAnchor: 線分の仮の点、円の仮の円（cmdState.circleTouch）、WAITING_DIM の点（touchend で cmdState.dimTapped、点が入ったら外す）。押すと dimConfirmPoint。tests/snapsheet.test.cjs。

* **2026-10-13: バージョン5.45（線分の ☑確定 を点の横にも）** ✅
  * cad-line.js: lineFloatUpdate（#line-float-confirm。drawLineCandidate と _lineBar から）、lineFloatPos（点から 64px、中央寄り・端なら反対側）、出てから 250ms は押せない、touchState.down の間は .lf-dim。オプション confirmPos（both / bar）。CSS の .lf-pop（body.motion-ui のときのポップスケール）・.lf-move。

* **2026-10-12: バージョン5.44（ほかのアプリから開く）** 📲
  * manifest.json に file_handlers（.dwg・.dxf・.jww・.sim・.sdr・.webcad・.csv）・launch_handler（focus-existing）・share_target（POST /share-target、multipart の file）。sw.js は共有の POST を webcad-shared キャッシュに置いて ./?shared=1 へ 303（activate で消さない）。cad-launch.js（新）が launchQueue と ?shared=1 を受けて openIncomingFile（cad-io.js の 📁開く の振り分けを関数にした）。tests/launch.test.cjs（sw.js は vm で動かす）。

* **2026-10-11: バージョン5.43（保存一覧から図面一式で送る）** 📤
  * 保存一覧の行に .project-send-btn（📤）。shareProjectFromList は loadProjectFromList(name, { send: true })（開けたら true。開いていて変更が無ければ聞かない）のあと exportWebcadFile。tests/project-share.test.cjs。

* **2026-10-09: バージョン5.42（UCS の登録・管理）** 🎯
  * cad-ucs.js（新）: ucsCurrentName（保存の ucsName）、ucsStatusUpdate（#ucs-label・全画面の #fs-hud-ucs・UCS読込の欄）、ucsRegister・ucsOfferRegister（原点移動・2点の確定のあとのスナップバー）、showUcsManager（UCSMAN・UC。ucsUse・ucsRename・ucsOverwrite・ucsDeleteAt）、ucsApplyForm（数値）、ucsStartMatch・ucsStartLine（WAITING_UCS_MATCH・WAITING_UCS_LINE。線は circleTanShape）、ucsEntry（以前の originX・originY の形も読む）。setUCS(x, y, 角度, 名前)。
  * 図面一式の sanitizeWebcadProject は登録した UCS を { name, x, y, angle } で返す（以前は originX・originY にしていて、アプリの x・y が消えていた）。deleteUCS は WCS に戻さない。全画面の道具箱は「＋ 登録・🗂 管理・🗑」。tests/ucs.test.cjs。

* **2026-10-09: バージョン5.41（出力名を付ける）** 🏷
  * cad-outname.js（新）: _outputName（図面ごと。_buildSaveData・applyProjectData・sanitizeWebcadProject・getProjectState に入れ、_closeDrawingNow・_clearForReplace で外す）、outputBase（exportFileName・_baseName・図面一式の名前のもと）、askOutputName（cadPrompt。オプション outName が no・自動テストの __cadNoOutNamePrompt なら聞かずに名前をそのまま返す）、outNameClean・outNameFinal、showOutputNamePanel（☰「🏷 出力名」・OUTNAME）。
  * downloadBlob は async（保存の前に askOutputName。戻り値は保存した名前、やめたら null。opt.named なら聞かない）。呼ぶ側は Promise.resolve(…).then か await で、やめたら知らせを出さない。書き出す前の確認は #xp-name（exportPreviewName）で決めて write(名前) に渡す。tests/outname.test.cjs。

* **2026-10-09: バージョン5.40（円の描き方を増やす）** ◯
  * cad-circle.js（新）: CIRCLE_MODES（auto・manual・3p・2p・ttr。lastParams.circleMode）、circleBeginMode（cad-command.js の CIRCLE・作図設定・🔄 から）、circleFrom3（1点目からの差で計算）・circleFrom2・circleTanShape（線・円・円弧・ポリラインと長方形はタップの近くの辺）・circleTanTanRadius（r ずらした直線と R±r の円の交点 → 接する所がタップに近いもの）、circleHandlePoint・circleConfirm・circleCommandInput（3P・2P・TTR・T・CEN、TTR の半径）・drawCirclePreview（drawRubberBand の中）、circleChooseMode（cadChoose）。getBaseWcs に 3点・2点。作図設定は .circle-modes。tests/circle.test.cjs。

* **2026-10-09: バージョン5.39.3（エラー・不具合の点検）** 🔍
  * 線分: lineUndoStep が snapSetLastInput（「@」の基準）も戻す、lineSnapChanged（⇄・次の1点だけで仮の点を置き直す）、lineBeforeOtherCommand（processCommand で線分の下のバーを片付け、線分のままなら出し直す）。文字の大きさ: 選んだ文字を ID で（_tszKeepSel・_tszSelIdx）、画層の初め、textSizeLayer で種類の絞りを外す、textSizeSetHeights は高さが決まるときだけ saveUndo。
  * 図面一式: _wcExporting、.webcad を先に保存（downloadBlob の share が false なら「📤 送る」を出さない）してから PDF、shareFile は NotAllowedError で送るファイルも保存、名前は (_図面一式)?.(webcad|pdf) を外す、zoomExtents(true) は知らせない。commaFixed、変換後の SIMA の区画名、hideSnack で onclick を外す。
  * レイアウト: layoutModelViewForSave（_buildSaveData）、applyProjectData の初めに layoutShowModel(true)、layoutsExist（取り込み・閉じる・図面一式・自動保存の復元）、layoutShow で使えないパネルを閉じる、ulSetImage・openPdfFile はモデルで、refreshCoordDisplay はレイアウトなら layoutShowCoords、drawAllDimensions(opt)（hideLayers・plain）、ツアーで layoutTabsUpdate、body.has-space-tabs でツールバーの下を上げる。
  * テスト: line-touch・textsize・webcad-file・export-preview・layout（2件）に足した。

* **2026-10-09: バージョン5.39.2（Android で送れない種類は手順を出す）** 📤
  * Chromium の共有は拡張子と MIME の両方が許可の一覧に無いと「Permission denied」（navigator.canShare は種類を見ない）。cad-share.js に SHARE_OK_EXT・SHARE_OK_MIME・shareTypeOk（iPhone・iPad は種類を見ない）・showShareSteps（cadAlert で LINE の ＋ →「ファイル」の手順）。offerShare は渡せない種類なら「📤 送り方」、shareFile は NotAllowedError で同じ手順。cad-dialog.js に cadAlert（ボタン1つ）。tests/share-png.test.cjs。

* **2026-10-09: バージョン5.39.1（図面一式を LINE で送る）** 📤
  * exportWebcadFile は .webcad を保存し、スマホ・タブレットの「📤 送る」には webcadPdf の PDF（A4 の表紙＋EmbeddedFile。目印 /WebCADPack 1）を渡す（downloadBlob の3つ目の引数 share → offerShare の opt.saved・note）。PDF は送るボタンを出す前に作る（共有メニューは押したその場でないと断られるため）。pdfBuild（cad-print.js）に添付ファイル（attachments → カタログの /Names /EmbeddedFiles）、cad-share.js に captureCleanImage（表紙の絵）。📁開く・保存一覧は .pdf も受け、openPdfFile が図面一式なら loadWebcadFile、そうでなければ下絵にするか聞く。tests/webcad-file.test.cjs。

* **2026-10-09: バージョン5.39（このアプリを QR コードで渡す）** 📱
  * cad-qr.js（新）: shareAppUrl（今の場所。localhost・私設の IP・file: は公開の https://antigravity-web-cad.vercel.app/）・qrSvg（qrcode-generator の isDark を SVG の四角に。余白 4 マス・誤り訂正 M）・showShareAppPanel・shareAppLink（navigator.share）・copyAppLink。依存に qrcode-generator 2.0.4（MIT・依存なし。src/vendor.js で window.qrcode）。tests/qr.test.cjs。

* **2026-10-09: バージョン5.38.3（☰ メニューのスクロール）** 📜
  * #top-menu-modal に max-height（100dvh − 上のバー − 余白）と overflow-y: auto。続きの印は scrollCue（cad-form.js）の more-up / more-down（toggleTopMenu と scroll で付け直す）。tests/polish.test.cjs。

* **2026-10-09: バージョン5.38.2（座標一覧を大きく見やすく）** 📍
  * 座標一覧の行を .coord-row の grid（番号・点名・.cr-xyz（X・Y・H）・🗑）にし、@container coordlist（幅 560px 以上）で列をそろえた表と見出し .coord-head。.coord-list は画面いっぱいで flex 1 1 0・min-height 45vh（以前は max-height 48vh のまま、ほかの欄に押されて縮んでいた）。見出しの単位は測量の座標の m に直した。

* **2026-10-09: バージョン5.38.1（レイアウト・書き出す前の確認の見落とし）** 🔧
  * layoutTabsUpdate は選んだときのバー（#sel-actionbar）が出ている間タブを隠す（updateSelectionBar から呼ぶ）。startGuideTour はモデルに戻り、練習の間は layoutsClear（控えの _undoSnapshot の lay で戻る）。zoomToEntities はモデルに戻ってから。GUIDE_PANEL_HELP の「📄 書き出す前の確認」の戻るは _xpRender。

* **2026-10-09: バージョン5.38（レイアウトを別の画面で見る）** 📄
  * cad-layout.js（新）: cadLayouts（[{ name, order, sheet, ents, vps }]）。dxfLayoutObjectsFromText（OBJECTS の LAYOUT: AcDbLayout の 1・71・10/20・11/21・330・331）・dxfViewportFromTags（VIEWPORT）・dxfLayoutsFromImport（今のレイアウトは ENTITIES の 67=1、ほかは *Paper_SpaceN のブロック）・dwgLayoutViewport（読込エンジンの LAYOUT と BLOCK_RECORD）・makeImportedLayout（用紙は LIMMIN/LIMMAX、小さければ広がり。枠・切った・真上でないビューポートを除く）。ビューポートは 用紙 = 中心 + k・R(t)・(モデル − c)、c = 注視点 + R(−t)・表示の中心（ezdxf の get_transformation_matrix と同じ）。
  * 描画は drawLayoutSheet（drawEntities に list・plain・cull・hideLayers を足した）。layoutShow / layoutShowModel（表示の位置はモデル・レイアウトごと）、layoutBeforeCommand・layoutBeforePanel（モデルに戻る）、タブ #space-tabs、body.layout-mode。保存（_buildSaveData・applyProjectData）・.webcad（sanitizeLayouts・_wcEntity）・↩ の履歴（_undoSnapshot の lay は同じ配列を指す）。cad-io.js は図形の並びの変換を _dxfConvertList に分けた。tests/layout.test.cjs・import-paper-space.test.cjs。

* **2026-10-09: バージョン5.37（書き出す前の確認）** 📄
  * cad-export-preview.js（新）: showExportPreview（表・ファイルの中身・気づいたこと・📤 書き出す・やめる。開く前のパネルに戻る）・surveyExportNotes・sjisBadChars・sjisRoundTrip。exportSima・exportCoordCsv（_surveyExportPoints が numMode・unnamed、_prepareExport が lotAdded を返す）・exportSdr33・helmExportSima を通す。tests/export-preview.test.cjs。

* **2026-10-09: バージョン5.36（文字の大きさ・点名の大きさ）** 🔠
  * cad-textsize.js（新）: showTextSizePanel（対象・種類・今の高さで絞る、高さの指定・倍率）・textSizeSetHeights（点名は点の右上に置き直す）・ptLabelSetting / ptLabelFixedHeight（cad_pt_label_h。m で覚える）・ptLabelControlHtml（座標一覧・座標CSV の画面）。addSurveyData・cogoAddSurveyPoint が指定の高さを使う。選んだときのバーの #sel-textsize-btn。tests/textsize.test.cjs。

* **2026-10-09: バージョン5.35（線分のタッチの誤爆を防ぐ）** 👆
  * cad-line.js（新）: lineStart・lineTouchCandidate（指を離した所を cmdState.lineCand に）・lineConfirmCandidate（☑確定 → handlePointInput）・lineSetStart・lineAddSegment（長さ0と、タッチの画面で 3px 未満は作らない。引いた線の ID を cmdState.lineIds に）・lineUndoStep（↶ 1つ戻す・U）・drawLineCandidate・lineRubberEnd。オプション lineTouch（confirm / now）。
  * cad-input.js の touchend（線分は仮の点）と touchState.down、cad-command.js（LINE の点・U・dimConfirmPoint）、下のバーの #line-undo-btn。tests/line-touch.test.cjs。

* **2026-10-09: バージョン5.34（JWW の直接取り込み）** 📐
  * cad-jww.js（新）: parseJwwBuffer（jwdatafmt.txt のヘッダーを版の条件どおりに読み、CTypedPtrList と CArchive の WriteObject（0xFFFF＋スキーマ＋名前・0x8000|番号・0x7FFF＋DWORD、番号は クラスと図形で通し）で図形のリストとブロックの定義を読む。CString は 1/2/4 バイトの長さと 0xFF・0xFFFE の UTF-16。ヘッダーがずれたら最初の "CData" の印を探す。ブロックの定義の CTime は 4/8 バイトを並びで見分ける）。
  * convertJwwToApp: 線・円・円弧（開始角＋傾き）・楕円・楕円弧（折れ線）・点・文字（高さ＝図寸×縮尺）・寸法（gid でまとめる）・ソリッド（4点・円のソリッド 101/105/106。makeImportedFill）・ブロック（変換をつないで広げる。鏡映の円弧は向きを逆に）。画層・色（線色・SXF・RGB）・線種。📁開く の .jww は _prepareImportTarget → loadJwwFile。tests/import-jww.test.cjs（テストの中で JWW を組み立てる）。

* **2026-10-08: バージョン5.33（下絵のワールドファイル・PDF のページ）** 🗺
  * cad-underlay.js: ulParseWorldFile（6行の数）・ulWorldKind（平面直角座標・緯度経度・メルカトル）・ulWorldTransform（左上の画素の中心 → 角、縮める前の大きさ ow・oh で四隅を図面に移し T を作る。緯度経度・メルカトルは latLonToJprcs）。ulPickFiles（画像・PDF・ワールドファイルをいっしょに選ぶ。名前の同じ画像）・ulApplyWorldFile・ulPickWorldFile。
  * PDF: ページを画像にする処理を _ulPdfPage に分け、PDF の写し（pdf.js に渡すと使えなくなる）とページ数を下絵に持って保存。ulChangePdfPage（同じ大きさなら T のまま）。tests/underlay-world.test.cjs。

* **2026-10-08: バージョン5.32（座標CSV の列の割り当て）** 📥
  * cad-csv-import.js（新）: loadCoordCsvFile を移し、プロパティパネルに列の割り当て（select）とプレビュー。csvDetectSep（タブ・カンマ・空白）・csvRows・csvGuessMapping（行ごとの並び _csvRolesOfRow の多数決＋見出しの名前 _csvRoleOfName。見出しが無いときは localStorage cad_csv_map の割り当て）・csvPointsByRoles。📁開く の .csv・.txt は、取り込むを押してから _prepareImportTarget。
  * cad-survey.js の parseCoordCsv（行ごとの推し量り）は外した。tests/csv-import.test.cjs、survey.test.cjs の CSV のテストを新しい推し量りに。

* **2026-10-08: バージョン5.31（共有メニューで送る・画面の画像 PNG）** 📤
  * cad-share.js（新）: downloadBlob の最後に offerShare（指で操作する端末＝ (pointer: coarse) か isAppleTouchDevice、かつ navigator.canShare({ files }) のとき、スナックバーに「📤 送る」→ navigator.share。AbortError は黙る）。
  * 画面の画像: exportScreenPng がキャンバスの画素を k 倍（2〜3。1600万画素まで）にして drawCleanFrame(k)（cad-render.js の _drawFrame に _cleanScale: 変換を k にし、背景・下絵・図形・寸法・写真のピンだけ描いて戻る）→ toBlob（呼んだときの画素を写す）→ 大きさ・選択を戻して描き直す。下絵・地図の _ulDrawAffine も k 倍、地図の出典は画像の右上。tests/share-png.test.cjs。テストの jsdom に toBlob の代用品。

* **2026-10-08: バージョン5.30（図面一式のファイル .webcad）** 📦
  * cad-webcad.js（新）: { format: 'webcad', version: 1, project（_buildSaveData の形）, photos（ピンが使う写真。base64）, underlay（今の下絵。base64）, gnssZone } の JSON を CompressionStream で gzip（無ければ JSON のまま。開くときは先頭 1F 8B で見分ける）。☰「📦 図面一式」・保存一覧の「📦 一式を書き出す／📂 一式を開く」・📁開く（.webcad は置き換えだけ）・コマンド WEBCADOUT（PACK）・お気に入り。
  * 開くとき（sanitizeWebcadProject・parseWebcadBytes）: 文字は決まった項目だけ（実物の DWG・DXF とアプリの図形から集めた _WC_STR_KEYS）、数は有限、__proto__ などは捨てる。図形の種類・画層の番号・色（#RRGGBB）・写真の番号（英数字と _-。onclick に入るため）・下絵の合わせ方（数6つ）を確かめる。開いたら名前は付けず（保存一覧の上書きを防ぐ）、全体表示。
  * eslint: ブラウザの TextEncoder・CompressionStream・DecompressionStream・btoa・atob を足した。tests/webcad-file.test.cjs。

* **2026-10-08: バージョン5.29（DXF の書き出し: Jw_cad 向け R12・Shift-JIS・mm）** 📐
  * cad-dxf-r12.js（新）: ☰「DXF（Jw_cad 向け）」・コマンド DXFJW・お気に入り。dxf-writer を使わず R12（AC1009）を直接書く（コードは右詰め3桁・CRLF・ハンドルとサブクラス無し・$DWGCODEPAGE ANSI_932・$INSUNITS 4）。encodeShiftJis で Shift-JIS にする。長さは mm（×1000/surveyUnitFactor）、$LTSCALE も mm。
  * 置き換え: RECTANG・PLINE・ELLIPSE（72角形）→ POLYLINE/VERTEX/SEQEND、複数行の TEXT → 1行ずつ（1.4 倍ずつ下）、寸法 → dimExportPrims の線・円弧・SOLID の矢印・文字、HATCH の塗り → r12FillTrapezoids（偶奇の規則の横帯の台形）、模様 → printHatchLines の線を r12ClipSegment で輪に切る（形の分からない模様は書かない）。測点は POINT（Z は標高の mm）と点名の文字。
  * 文字: ⌀→φ・m²→㎡・㎥→m3・㉑〜㊿→(21)・↔→⇔。画層・線種の名前は DXF に使えない文字と Shift-JIS に無い文字を「_」（_r12CanSjis）。STYLE は txt＋extfont2.shx。
  * dimExportPrims(e, k, cad): DXF（cad）では座標寸法の2段の間を文字の高さの 1.4 倍に（AutoCAD 向けの *D ブロック・以前の形の書き出しも）。印刷は今までどおり。tests/dxf-r12.test.cjs。

* **2026-10-08: バージョン5.28（DXF の書き出し: 測点の属性・標高・複数行の文字・寸法）** 📤
  * cad-dxf-out.js（新）: dxf-writer のブロックは外枠だけなので、中身（dxfOutBlock）を書く。ハンドルは dxf-writer の通し番号から組み立てるときに取って記録し、書き出しで再生する（書き出しの最中に取ると $HANDSEED より後になる）。所有（330）は dxf-writer に合わせる。寸法スタイル STANDARD（ハンドルは 105）と APPID WEBCAD を足す。
  * 測点: ブロック「測点」（POINT と ATTDEF 点番号・点名・標高）の INSERT（Z ＝ 標高 × 図面の倍率）と ATTRIB・SEQEND。点名の文字（ptLabel）は属性にしたので別に書かない。読み直しは surveyPointFromInsert（DXF・DWG）。複数行の文字は MTEXT（\\・{・} を打ち消し、\P）。
  * 寸法: DIMENSION（LINEAR は回転・ALIGNED は平行・RADIUS・DIAMETER・ANGULAR は3点・ORDINATE は X と Y の2段を上書きの文字）と *D ブロック（dimExportPrims）。寸法ごとの上書き（拡張データ ACAD の DSTYLE: DIMTXT・DIMASZ・DIMDEC・DIMZIN・DIMTAD）と、アプリの寸法の JSON（拡張データ WEBCAD。非 ASCII は \uXXXX、250字ずつ）。読み直しで webcadEntityFromXdata。libredwg-web の DXF 読み取りは実物の DXF も読めないので検証に使えず、DWG FastView で目視した。tests/dxf-out.test.cjs。

* **2026-10-08: バージョン5.27（線種・線の太さ）** 〰️
  * cad-ltype.js（新）: 図面の線種表 drawingLineTypes（ファイルの LTYPE。無ければ acadiso.lin と同じ標準の線種。2・X2 も）・線種の尺度 drawingLtscale（LTSCALE。既定は mm 500・m 0.5）・線の太さ（lw 1/100mm。画層の lt・lw に従う）。画面は makeLineStyler（模様 × LTSCALE × 図形の ltScale × 表示の倍率を setLineDash。1周期 4px 未満は実線。太さは mm × 4px、1〜6px）を drawEntities のまとめ描き（色・濃さ・描き方が同じものを1本のパス）に入れた。印刷は printLineStyle（[…] 0 d と w）。
  * 取り込み: DXF は LTYPE 表（dxf-parser）・画層表の 6 と 370 は DXF の文字から（dxfLayerStylesFromText）・図形の 6/370/48・BYBLOCK はブロック参照の値。DWG は LTYPE の pattern・画層の線種は libredwg-web が空にするので dwg_ref_get_object_name で引き直す（readDwgLayerLinetypes）・線の太さは番号（0〜23・29 画層・30 ブロック・31 既定）。書き出しは線種表・画層の 6・図形の 6/370/48・$LTSCALE。保存データに lineTypes・ltscale。コマンド LTSCALE・LWDISPLAY。tests/linetype.test.cjs。

* **2026-10-08: バージョン5.26（DWG・DXF の取りこぼしを減らす: 塗りつぶし・引出線・寸法線）** 📥
  * 手元の実物 31 本で取りこぼしを数えた（DWG は libredwg-web を Node で直接動かす: createByWasmInstance に wasmBinary を渡す）。DXF の HATCH・LEADER・MULTILEADER は dxf-parser 1.1.2 が読まず、知らせずに消えていた。DWG は HATCH・LEADER・POLYLINE3D を除外、SOLID は角が corner1〜4 で届くのに points を見ていたため全滅、寸法は文字だけ、ATTRIB は INSERT の中と図形一覧の両方から取り込んで二重。
  * cad-import-shapes.js（新）: タグを集める dxf-parser のハンドラ（HATCH・LEADER・MULTILEADER・TRACE と、ファイルにある読めない図形）、境界の輪（ふくらみ付き折れ線・線・円弧・楕円弧・スプライン。右回りの辺は角度の符号を変えてたどる。実物 8,830 本の境界でつなぎ目が閉じることを確かめた）、makeImportedHatch（いちばん広い輪を target、ほかを target.holes。模様は pat.lines。定義の無い DWG の ANSI31 などは名前から）、引出線・矢印、hatchExtrasXform（移動・回転・鏡像で穴と模様も写す）、drawHatchPattern・printHatchLines、取り込めなかった図形の日本語名（importSkipText）。
  * cad-dwg.js（新）: cad-io.js から DWG の読み込みを移した（cad-io.js が 1200 行に近いため）。寸法は ent.name の *D ブロックを広げる。塗りつぶしの非表示は hiddenBy: 'fill'（オプション cad_import_hide_fills・初期値 入）。画層管理のボタンを種類別（円弧・塗りつぶし・そのほか）にし、「塗りつぶしを隠す」を足した（矢印は arrow で残す）。tests/import-shapes.test.cjs。

* **2026-10-05: バージョン5.25.5（iPhone・iPad 特有の不具合の修正）** 📱
  * isAppleTouchDevice（cad-core.js）: UA の iPhone・iPad・iPod に加え、Macintosh でタッチ点が2つ以上なら iPad（iPadOS の Safari は Mac と名乗る）。fileAcceptFor: iPhone・iPad では file input の accept を空にする（未知の拡張子 .dxf・.sim などが灰色で選べないため）。開く・座標一覧の SIMA・ヘルマートの SIMA。
  * tsBrowserNote: 今のブラウザを見るときは isAppleTouchDevice でも iPad と判定。cad-boot.js: gesturestart・gesturechange を preventDefault（iOS は user-scalable=no を無視してページ全体を拡大する）。downloadBlob: revokeObjectURL を 60 秒後に（Safari で保存が失敗する）。tests/ios-quirks.test.cjs。

* **2026-10-05: バージョン5.25.4（DWG・DXF はモデル空間だけを取り込む）** 📐
  * libredwg-web は *MODEL_SPACE と *PAPER_SPACE… のブロックレコードの図形をまとめて db.entities に入れるため、レイアウトの図形も取り込んでいた。dwgPaperSpaceTester（cad-import-target.js）で、レイアウトのブロックレコードに属する図形・その INSERT の属性・ownerBlockRecordSoftId がレイアウトのもの・isInPaperSpace を除く。
  * DXF は 67（inPaperSpace）に加え、330（持ち主）が *Paper_Space のブロックレコードの図形と、それを持ち主とする属性を除く（dxfPaperSpaceTester）。除いた数は skipStats（未対応）と分けて paperSkipped に数え、レイアウトだけのファイルは paperOnlyNote で知らせる。tests/import-paper-space.test.cjs。

* **2026-09-30: バージョン5.25.3（寸法値・座標値の総点検）** 📏
  * 寸法値・座標値が出る所を、図面の単位（m・mm）× 表示の単位 × UCS × 画面の回転の組み合わせで、別の式の期待値と約2.3万件突き合わせた（tests/values-audit-*.test.cjs の5ファイル、tests/helpers/values-oracle.cjs）。食い違いは次の4つで、すべて直した。
  * 座標寸法の「文字上書き」が画面に出ていなかった（_drawDimOrdinateCore が textOverride を見ていなかった。DXF・印刷は出ていた）。
  * プロパティの座標・長さが m の図面で小数1桁だった（_propNum を表示の単位で 3 桁・1 桁に。入力欄は step="any"）。
  * 記録の座標は coordPairText（「X 北  Y 東」・表示の単位・ルーペの桁）、原点・移動量は coordLogText・moveLogText・ucsVector（UCS の向き）に統一した（23か所。以前は「(x,y)」＝東・北の並びで記号なし、移動・コピーは WCS の向き）。
  * 取り込んだ寸法の文字を importedDimText（cad-import-target.js）に集めた: 単位の桁（m は 1mm まで・mm は整数）、R・⌀・°、`<>` の置き換え、高さは DIMTXT × DIMSCALE。ファイルの単位（INSUNITS）の処理もここへ移した（cad-io.js が 1200 行を超えるため）。
  * 現在地（GNSS）の図面への置き方（x＝東・y＝北・倍率）を、m・mm の図面と UCS で照合するテストを足した。

* **2026-09-30: バージョン5.25.2（TS につながらないときの案内・ボタンがつぶれる不具合の修正）** 📡
  * つなぎ方の順番を直した: ソキアの機械の Bluetooth は待ち受け（観測の画面の4ページ目のキー）にしたときだけ電源が入るので、「待ち受け → ペアリング → 機械とつなぐ」の順に。CX の Bluetooth 設定（モード・認証・デバイス情報）と音の意味、「つながらないとき」を足した。
  * tsConnect: 止まった段階（選ぶ・開く・切れた）ごとに「確かめること」をパネルに出す（_tsFail・TS_FAIL）。「🔁 同じ機械にもう一度つなぐ」（tsRetry）。読み取りが終わったときも切れたと知らせる（Android は disconnect が来ないことがある）。つなげないブラウザには理由を出す（tsBrowserNote）。
  * .prop-btn の min-height を 大・特大のときだけ決める（html.btn-big）。中で 0px になり、スクロールのある縦並びのパネルで「機械とつなぐ」などが 16px につぶれていた。

* **2026-09-27: バージョン5.25.1（「点」を押してすぐタップしても座標一覧に入る）**
  * 点のコマンドは始めから置く段階（WAITING_POINT_PLACE）。「点 作図設定」の窓が出ていれば、タップで窓の点名・標高を読んで置き、窓を閉じる（_ptReadPanel）。以前は「置き始める」を押す前のタップを何もせず、点が入らなかった。
  * mousedown で押した所が mouse の位置と違えば、位置とスナップを計算し直す（mousemove の無いペン・自動操作で前の位置に置かない）。
* **2026-09-27: バージョン5.25（点がすぐ座標一覧に載る・一覧から点を消す）** 🗑
  * 点のコマンドはタッチでも指を離した所にすぐ置く（v5.23 の「位置を決めて ☑確定」は、確定の前に終了・一覧を開くと点が入らず「座標一覧に載らない」ことがあった）。置く前の印（drawPointPreview）・pointConfirm を外した。
  * 座標一覧の行に 🗑（coordListDeletePoint。点と同じ gid の点名の文字もいっしょに消す・showUndoSnack）。_applyUndoSnapshot で開いている座標一覧も描き直す。

* **2026-09-27: バージョン5.24（座標一覧から SIMA を読み込む）** 📥
  * 座標一覧に「入力」（📥 SIMA を読み込む・⊙ 点を置く）と「出力」。coordListImportSima / coordListLoadSima は _prepareImportTarget（置き換える／追加／やめる。やめたときの onCancel を足した）→ loadSimaFile → 一覧を描き直す。今の図面に追加したときは図面の名前を変えない。

* **2026-09-27: バージョン5.23（点のコマンド・メニューのボタン）** ⊙
  * cad-point.js（新規）: 左のツールバーの ⊙「点」・コマンド POINT / PO。点名・標高を決めて置き始め、マウス・コマンド欄の座標ではその場に、タッチは位置を決めて ☑確定 で置く（cogoAddSurveyPoint。座標一覧に入る）。点名は次の番号（同じ点名は飛ばす）、置くたびに「↩ 元に戻す」。点名が無い図面では、点名の文字の高さを画面に合わせる（cogoAddSurveyPoint の labelH）。
  * 上のバーの「⋯」を「☰ メニュー」に（説明の ⋯ も ☰ に）。

* **2026-09-27: バージョン5.22（仕上げ）** ✨
  * 入・切の設定のチェックボックスをスイッチの見た目に（input.sw・role=switch。つまみは背景の丸で描く）。入・切のボタンに aria-pressed。範囲の言葉を「範囲: ON／OFF」に。
  * ☰ にエラーの数のバッジ（cad-errors.js の updateBadge）。？ に「新」（guideCheckWhatsNew。ビルドが変わったら。ヘルプの上に「新しくなったこと」）。ツアーの「前へ」（guideTourPrev）。Esc で ☰ メニュー・エラーの画面・プロジェクト一覧も閉じる。上・左のバーの続きの印（cad-form.js の scrollCue・mask-image）。
  * ☰ メニューの開く動きを menuIn に（popIn の translateX(-50%) で横に跳ねていた）。toggleToolbar・.cg-btn・#btn-exit-fullscreen・#fs-btn-area-select への参照を片付けた。

* **2026-09-27: バージョン5.21（入力欄）** ✏️
  * cad-form.js（新規）: parseNumInput（全角・範囲）、fieldError・fieldOk・fieldNum（欄の下に理由・aria-invalid・aria-describedby・直し始めたら消す）、点名の候補（pointSuggestHtml・pointSuggestUpdate）、検索の ×（searchClearBtn）。
  * 作図の設定（円・長方形・オフセット・回転・文字）、プロパティ欄（changeEntityPropById に欄を渡す）、相対入力、点の欄（見つからないときは前の点を残して欄の下に理由）で使う。displayUnitTag は図面どおりでも単位を付ける。TS の データ長・パリティ・ストップビットを切り替えボタンに。ファイルを開く accept を読み込める形式にそろえた。

* **2026-09-27: バージョン5.20（処理中・保存・オフラインの表示）** ⏳
  * cad-notify.js に処理中の印（busyStart・busyStep・busyEnd・withBusy。重い処理の前に busyPaint で一度描く）とオフラインの印（netSync・#net-pill）。DXF・DWG・印刷 PDF・写真台帳・写真の追加・TS の接続/送信で出す。
  * 💾 の未保存の印（cad-storage.js の _syncSaveMark。使われていなかった #autosave-status の代わり）。押せないボタンの見た目。DWG の読めなかったもの・写真の追加できなかった枚数をお知らせに。置き換えで開いたファイルに図形・点が無かったときも元の図面に戻す。

* **2026-09-27: バージョン5.19（お知らせと確認画面）** 💬
  * cad-dialog.js: アプリの確認画面（cadConfirm・cadPrompt・cadChoose。Promise と、答えで呼ぶ cb）。ブラウザの confirm・prompt・alert をすべて置き換えた（cad-errors.js のコピーの予備だけ残す）。読み込みは「置き換える／今の図面に追加／やめる」。テストは window.__cadNativeDialogs で今までどおり window.confirm・prompt で答える。
  * cad-notify.js: showToast に種類（success・warn・error）と role、「元に戻す」つきのスナックバー（showUndoSnack。↩ の履歴が進んでいたら戻さない）、コマンド欄が畳まれているときはお知らせにも出す notify。トーストが画面の半分の幅で折り返していたのも直した。
  * キーボードで動かしたときのフォーカスの枠（:focus-visible）。

* **2026-09-27: バージョン5.18.1（見つけた不具合の修正）** 🔧
  * 同じ名前で保存すると上書きしていた（_askProjectName で上書きを聞き、やめたら「名前_2」）。置き換えで開いたファイルが読めないと図面が空になっていた（cad-import-target.js の _restoreAfterFailedImport で元の図面・プロジェクト名に戻す）。
  * プロパティ欄の NaN・0 以下の長さ・範囲外の透明度を受け付けない。コマンド欄の打ち間違いで作図中のコマンドを取り消さず、字を残す（processCommand が false）。全角の数・座標を読む。円の半径 0 以下を受け付けない。
  * 相対入力の符号つきの欄から inputmode="decimal" を外した（iPhone でマイナス）。PDF・写真台帳の二度押しを受け付けない。読めなかった地図のタイルを30秒後・online で読み直す。

* **2026-09-27: バージョン5.18（デザイン色）** 🎨
  * オプションの「デザイン色」: 標準＋暗い配色8つ（UI 配色チートシートの 09・17〜20 と、v5.61 で足した SAFETY ORANGE・GRAPHITE・ROSE SIGNAL）。public/cad-theme.js が BASE・MAIN・ACCENT から CSS の変数を作って `<html>` に書く（head で読み込み、保存した配色を最初の表示の前に付ける）。
  * 地・ボタン・選択の色を変数にした（--float-rgb・--btn-fill・--btn-glass・--hl-rgb・--brand など。標準の値は以前の色と同じ）。役割の色と図面の色は変えない。WCS の表示は --coord-color。
  * オプションで背景色を選ぶと、ほかの切り替えボタンの選択まで外れていたのを直した。

* **2026-09-27: バージョン5.17（画層一括管理: うっすら表示の濃さ・タッチ非表示の確定・画層の色）** 👁
  * うっすら表示の濃さ（ghostLayerAlpha。以前は 0.15 に決まっていた）をスライダーで 5〜70%。図形と寸法に使い、フレームのキャッシュの要約にも入れた。
  * タッチ非表示（LAYOFF）: タップは cmdState.layoffPick に入れる・外すだけ（図面・一覧で赤）。☑確定（dimConfirmPoint）・Enter で layoffConfirm。以前はタップ（なぞって離しただけでも）で即非表示だった。「✖ 非表示終了」の文字色も直した。
  * 一覧の色の欄（type="color"）で changeLayerColorGlobal。上のバーの作図画層の色も合わせる。画面いっぱいでは .lm-list の高さ制限をやめ、.lm-rows をグリッドに。

* **2026-09-27: バージョン5.16（UIの動き・試用）** ✨
  * オプションの「UIの動き（試用）」（初期値は切）で、ボタン・パネル・スナップに短い動き。モーションリファレンスの動きを、時間を半分ほどにして取り入れた（cad-motion.js と CSS の body.motion-ui）。
  * 押したときの沈み込みと波紋、切り替えボタンの印の移動、パネル・別窓の出入りと ▁・□ の形のつながり、スナップの輪、長押しの輪、知らないコマンドの揺れ、保存の ✓、トーストの滑り込み。押した結果は動きを待たずにすぐ変わる。
  * 端末の「動きを減らす」が入のときは動かさない（知らせる）。⭐ お気に入りの「動き」・コマンド MOTION で入・切して見比べられる。

* **2026-09-26: バージョン5.15（パネル・別窓の たたむ・画面いっぱい）** 🪟
  * パネルの見出しに ▁（見出しだけにたたむ）と □（画面いっぱい。❐ で元の大きさ・位置）。別窓にも □（見えていた範囲が大きく見える倍率。❐ で元の見え方）。見た目は .win-min・.win-max（元の位置・大きさのインラインの指定は残す）。
  * 画面いっぱいの別窓で点をタップすると図面でなぞるあいだたたみ、☑確定で戻す。画面いっぱいのパネルは図面の点を指定するあいだ隠す（panelCoversDrawing: スマホの幅と同じ扱い）。
  * 別窓の ⤢ を「全体」に。ヘルプ・ツアーに説明を足した。

* **2026-09-25: バージョン5.14.4（mm の図面の座標値が 0.001mm まで出る不具合の修正）** 🔧
  * 図面の1単位が mm のとき、座標寸法・寸法・記録の「自動」は整数（1mm まで）、ルーペは整数、プロパティ欄は小数1桁に（m の図面は小数3桁までのまま）。
  * DWG・DXF を新しく開いたとき、ファイルの単位（INSUNITS 4＝mm・6＝m）に「図面の1単位」を自動で合わせる（追加のときは知らせるだけ）。以前は DWG の単位を見ていなかった。
  * 図面の1単位を図面と一緒に保存し、開いたときに戻す。

* **2026-09-25: バージョン5.14.3（Tab を押すと画面全体が左にずれる不具合の修正）** 🔧
  * 畳んだパネル（プロパティ・画層）は画面の外へずらしているだけだったため、Tab で中の ✖ に移ると、ブラウザが body を横にスクロールして画面全体がずれたままになっていた。畳んだパネルに inert を付け、Tab で入れないようにした。
  * body・html を overflow: clip にして、画面全体がスクロールしないようにした（clip に未対応の古いブラウザでは、ずれたらすぐ戻す）。閉じた道具箱（座標読取モード）と、消したエラーのお知らせも inert にした。

* **2026-09-25: バージョン5.14.2（DWG を読み込むと四角形の左の辺が消える不具合の修正）** 🔧
  * libredwg-web の LWPOLYLINE の flag は 512 が「閉じている」（1 は法線あり）。1 で判定していたため、閉じた四角形の閉じる辺（最後の点→最初の点）が消え、法線を持つ開いた線が閉じていた。LWPOLYLINE は 512、POLYLINE2D は 1 で判定するようにした。
  * すでに読み込んで保存した図面は、DWG を読み込み直すと直る。

* **2026-09-25: バージョン5.14.1（座標寸法を作図すると図面の線が点線になる不具合の修正）** 🔧
  * 座標寸法の文字を描くところで ctx.save() が2回・restore() が1回だったため、作図中のプレビューの点線が残り、図面の線がすべて点線で描かれていた。数を合わせて直した。
  * 画面を1回描くたびに、点線・移動・透明度を初めに戻す（同じずれが起きても次の画面に残らない）。描画の状態が毎回元へ戻ることを確かめるテストを足した。

* **2026-09-25: バージョン5.14（屋外モード・ボタンの大きさ）** ☀
  * オプションの「屋外モード」: 線を太く・文字を太字で縁取り・背景との明るさの差を広げる・パネルを不透明に。⭐ お気に入りの「屋外」ボタン、コマンド OUTDOOR。
  * オプションの「ボタンの大きさ」（小・中・大・特大）: バーのボタンを大きくし、ほかの部品の位置も合わせる。
  * ヘルプに「現場で使いやすく」と「日なたで見えにくい・手袋で押しにくい」。

* **2026-09-25: バージョン5.13（角度の表示・単位の切り替えボタン）** 📐
  * オプションの「角度の表示」（度 / 度分秒）。角度寸法（DXF・印刷も）・回転・UCS の角度の記録。度分秒のときは回転の角度を「45 30 15」のように入れられる。
  * ⭐ お気に入りに「長さ単位」「座標単位」のボタン（押すたびに m ⇔ mm、ボタンにいまの単位）。コマンド UNIT・CUNIT。
  * ヘルプに「角度の表示（度・度分秒）」の説明。

* **2026-09-25: バージョン5.12（表示の単位 m・mm）** 📏
  * オプションの「表示・操作」に「座標の単位」「長さの単位」（図面どおり / m / mm）を足した。座標と長さは別々に選べる。
  * 表示（座標・寸法・座標寸法・基点測定・プロパティ・コマンドの記録、DXF・印刷の寸法の文字）と、入力（コマンド欄の X,Y・@X,Y、円・長方形・文字・オフセット・配列・角の処理・相対入力・プロパティ欄）を、選んだ単位で換算する。
  * 基点測定で記入した寸法の文字を固定しないようにした（単位・桁を変えると描き直す。以前の版で固定した文字も同じ扱い）。
  * ヘルプに「表示の単位（m・mm）」の説明を足した。

* **2026-09-25: バージョン5.11（お気に入りのボタン）** ⭐
  * よく使うコマンドを登録して、画面の右に浮かぶバーのボタンから始められるようにした（☰ →「⭐ お気に入り」で ☆、または左のツールバー・☰ メニューのボタンを長押し）。登録できるのは、描く・直す・寸法・測量・図面の 61 のコマンド。
  * バーは左のツールバーと同じ形。描く・直す・寸法はもう一度押すとやめ、パネルの機能は開いていれば閉じる。使っているボタンは光る。⠿ で動かす・⭐ でたたむ・＋ で登録の画面（並べ替え・外す・縦／横・名前の有無・出す／隠す）。登録と位置は端末に覚える。
  * 左のツールバーの楕円が、使っているあいだ光らなかったのを直した。

* **2026-09-25: バージョン5.10（ヘルプ・操作ガイドの充実）** ❓
  * ヘルプ（❓）: 🔍 さがす（ひらがなの読み・カタカナ・全角でも。説明とコマンドを絞る）、分類ごとの説明 46件（何ができる・場所・番号つきの手順・💡 コツ）、「開く」でその機能へ、「困ったとき」のよくある質問、すべてのコマンドの一覧。説明の改行が効かず1つの段落につながっていたのを直した。
  * パネルの見出しの ？: 測量計算（タブごと）・TS連携・杭打ち・印刷・地図・下絵・写真・座標一覧・オプション・画層・ブロックから、その画面の説明を開き、「◀ 戻る」で元のパネルへ。
  * 機能の練習ツアー 6種（測量計算・SIMA の変換・杭打ち・点を動かす・写真・メモ・印刷）。ツアーの手順にボタン（練習用の SIMA を読む など）を置けるようにし、パネルの中の部品・別窓の点も指し示せるようにした。終わると機能の状態も元に戻す。
  * 点の指定の手順カードを、機能ごとの言葉に（変換・杭打ち・写真のピン・下絵を2点で合わせる（1/4〜4/4））。

* **2026-09-25: バージョン5.9.1（変換: SIMA の点の表から選ぶ）** 📋
  * 🧮 測量計算の「変換」タブに「📋 SIMA の点を表で選ぶ」: ☑ で取り込む点を1点ずつ選ぶ（四角・なぞって囲んだあとも直せる。点名・点番号で絞り込み、表に出ている点をまとめて選ぶ／外す）、📍 で張り合わせ点にする、行のタップで別窓にその点を示す。
  * スマホでは、たたんだ別窓を画面の下（☑確定 の帯の上）に寄せ、パネル（表）を広く使えるようにした。表を選び直しても、パネルと表のスクロールの位置はそのまま。
* **2026-09-25: バージョン5.9（SIMA の座標変換: ヘルマート変換）** 🧮
  * 🧮 測量計算に「変換」タブ: 読み込んだ SIMA を別窓に出し、別窓の点をタップ → 図面の点を ☑確定 で張り合わせ点に（点名で自動の組も）。「1/1」か「縮尺も求める」を選び、回転・縮尺・移動と精度（σ₀・各標準偏差・較差・点の精度の目安・外挿）を出す。
  * ほかの組と合わない組を、その組を除いて求めた変換と比べて見つける（全部の組の残差と 3σ₀ を比べるだけでは、組が少ないと外れた組自身が σ₀ を大きくして見つからないため）。
  * 別窓で四角・なぞって囲んだ範囲だけを、新しい画層「変換_（名前）」に取り込む（元の点はそのまま）。変換後の SIMA（書き出し・機械へ送る）・結果の CSV・結果の表。TS連携で受信した SIMA からも変換できる。

* **2026-09-25: バージョン5.8（TS連携: SIMA を通信で送受信）** 📡
  * 「📤 SIMA で送る」: 測点を座標の SIMA（Shift-JIS・CR LF）で1行ずつ機械へ（機械は T タイプの「既知点 → 外部入力 → APA-SIMA（座標）」）。範囲選択した測点、無ければすべて。
  * 受信: 機械の「現場データ送信 → APA-SIMA（座標）」を、届くのが止まったところで SIMA として読み（ETX 区切り・CR LF 区切りどちらも、分かれて届いてもつなぐ）、取り込み待ちに（点番号・区画もそのまま）。S タイプの SD（SDR33）とは取り違えない。
  * 「ACK のやり取りをする」（T タイプで ACK モード「標準」）: 受け取った記録ごとに ACK を返し、送る行ごとに ACK を待つ（NAK は送り直し、来なければ知らせる）。書き込みを順番待ちにして、ACK と送信が重なっても抜けないようにした。
  * 日本語版の iM-100 取扱説明書（公開）で、機械が通信・USB メモリーの両方で SIMA（APA-SIMA・TSS）に対応していることを確認。パネル・ヘルプ・マニュアルの機械の操作名を日本語版に合わせた（現場管理 → 現場データ送信、既知点 → 外部入力）。
* **2026-09-25: バージョン5.7.2（TS連携: つなぎ方の手順）** 📖
  * 📡 TS連携パネルに「📖 つなぎ方（ソキア iM-100）」: Bluetooth（通信モード・S タイプ → ペアリング → 待ち受け → つなぐ）とケーブル（DOC210・Y ケーブル）の手順、電波の注意、Android で切れたときのつなぎ直し。ヘルプ・操作マニュアルにも同じ内容。
* **2026-09-25: バージョン5.7.1（TS連携: SIMA のボタン・受信した生データ）** 📡
  * 📡 TS連携のファイル欄から SIMA の読み込み・書き出しをできるようにした（ファイルのやり取りを SIMA で行う現場向け）。
  * 機械から届いたデータを、制御文字も含めてそのまま表示・コピーできる「🔍 受信した生データ」を追加。測るたびの出力（HVD アウト・NEZ アウト）の形式を実機で確かめるため（形式は機械の取扱説明書に無く、別冊のコミュニケーションマニュアルにだけ載っている）。
* **2026-09-25: バージョン5.7（作図・編集の強化）** ✏️
  * 編集コマンドを追加: 鏡像（MI）・尺度変更（SC）・配列（AR）・分割／等分（BR・DIV）・結合（J）・角の処理（F・CHA: フィレット・角を出す・面取り（隅切り））。ツールバーの編集の欄と、選択アクションバー（鏡像・尺度・配列・結合）から使える。
  * 点を動かす（グリップ）: 選んだ図形の端点・頂点・中点・中心などを、押したまま動かす／タップしてから動かす先を指定（スナップ・ルーペ対応、辺に点を足す、寸法の寸法線の位置も）。グリップの上から始めなければ、なぞって座標を読んでも図形は動かない。
* **2026-09-25: バージョン5.6（杭打ちの記録・地図のオフライン保存・PDF の下絵）** 📍🗺
  * 杭打ち: 「✓ 済」で現在地との差（実測 − 計画）・精度・日時を測点に記録（保存・↩ 対応、済みの印も残る）、杭打ち記録 CSV。
  * 背景地図: 見た地図のタイルを Service Worker が保存（最大4000枚）し、電波の無い所でも表示。保存した枚数の確認と削除。
  * 下絵: PDF の1ページを画像にして下絵にできる（pdf.js 4.10 の legacy 版を、使うときだけ読み込む）。
* **2026-09-25: バージョン5.5（現場写真・メモ）** 📷
  * ☰ メニューに「📷 写真・メモ」: 図面にピンを立ててメモと写真を付ける（図面と一緒に保存・↩ 対応・画層で隠せる）、写真台帳 PDF（A4 に3件ずつ）。PDF の作成を複数ページ・JPEG 画像入りに拡張し、印刷の PDF にもピンの番号を入れる。コマンド: PHOTO（MEMO）。
* **2026-09-25: バージョン5.4（背景地図・下絵）** 🗺
  * ☰ メニューに「🗺 地図・下絵」: 国土地理院の地図（標準・淡色・写真）を図面の下に重ねる（系番号を使って平面直角座標 → 緯度経度。平面直角座標の逆換算を追加）、下絵の画像を読み込んで2点で合わせる（端末に保存）。コマンド: MAP。
* **2026-09-25: バージョン5.3（縮尺印刷・PDF）** 🖨
  * ☰ メニューに「🖨 印刷・PDF」: 用紙（A4〜A1・横縦）・縮尺・白黒／カラーを選び、図面に重ねた枠の中を縮尺どおりのベクター PDF に。図枠・表題欄・方位記号・縮尺バーつき。コマンド: PRINT（PDF）。
* **2026-09-25: バージョン5.2（杭打ちナビ）** 📍
  * ☰ メニューに「📍 杭打ち」: 杭を順に選び（範囲選択・◀▶・✓済）、現在地（GNSS）から距離・向き・北へ／東へを案内（🧭 でスマホの向きに合わせる・近づくと振動）、器械点・後視点から夾角・水平距離（杭打ち表を図面に置く・CSV）。コマンド: STAKE（KUI）。
* **2026-09-25: バージョン5.1（トータルステーション連携）** 📡
  * ☰ メニューに「📡 TS連携」: ソキアの SDR 形式（SDR33・SDR2x）のファイルを開く（観測から座標を計算）・SDR33 で書き出す、Web Serial（USB・Bluetooth）で「通信出力」を受信・「通信入力」へ送信。
  * 座標一覧に「SDR33出力」。コマンド: TS・SDROUT。測定のたびに送る HVDOUT の形式は仕様が公開されていないため、今回は対応していません。
* **2026-09-25: バージョン5.0（測量計算）** 🧮
  * ☰ メニューに「🧮 測量計算」: 求積（座標法の求積表・地積の端数・求積表を図面に置く・辺長と面積の記入・CSV）、逆計算（距離・方向角）、点の追加（座標／方向角と距離／後視点と夾角）、交点（2直線／方向角×2／距離×2）。
  * 点は図面でなぞって ☑確定（点名を引き継ぐ）か、点名・点番号・「X,Y」で指定。全角の数字も読める。コマンド: COGO・AREA（AA）・INV。
* **2026-09-24: バージョン4.9.1（不具合の修正）** 🔧
  * **コマンド欄の座標は「X,Y」（X＝北・Y＝東）の順に**（画面の表示・SIMA と同じ。以前は「東,北」の順に読んでいた）。
  * 長押し削除は通常画面で何もしていないときだけ（座標読取モード・コマンド中・2本指の操作中は消えない）。「DWG 出力」をメニューから外した（中身は DXF だったため。DWGOUT は DXF で保存）。図面を閉じる前に確認。
  * DXF 出力: 平行寸法の値（斜めの長さになっていた）・単位（常に mm だった）・塗りつぶし・寸法の矢印を修正。開くときは単位の違いを知らせる。
  * 画面の回転（PLAN）で円弧・楕円・寸法がずれる、3点円弧・DXF の円弧が反対側に描かれる、寸法が整数に丸められる（→ 小数3桁まで。オプションで桁を固定）のを修正。
  * 楕円・塗りつぶし・寸法の選択、スマホでの選びやすさ、回転で寸法・塗りつぶしも回る、ポリラインのオフセット、2本指のあとに点が入る、Esc・Ctrl+Z、文字の高さ・円の半径の初期値、画層名の HTML 差し込み、閉じたあとの自動保存を修正。
* **2026-09-22: バージョン4.9（はじめての方向けの操作ガイド）** 🔰
  * はじめてツアー（12手順）・座標読取モードのツアー（10手順）・ミニツアー5種。練習用の図面で、操作すると次へ進む。元の図面に戻し、練習用の図面は保存しない。
  * 約25コマンドの手順カード、つまずいたときの一言（2本指・☑確定・止まっている・長押し削除）、ヘルプ（❓）。
  * ポリラインをスマホで完了できるように（☑確定・⭘閉じる、途中でやめても残る）。座標読取モードで PC のマウスでもスナップ。
* **2026-09-22: バージョン4.8（スナップの追加と点の指定の補助）** 🎯
  * 挿入点・接線・四半円点・延長・延長交点・垂線(延長)・図心・等分点、楕円の近接点・交点・垂線・接線を追加（設定は端末に保存）。
  * 次の1点だけのスナップ指定、候補の切り替え（Tab・⇄）、2点の中点、相対入力（北・東／距離・方向角、コマンド欄の @x,y）。
  * 交点の計算をカーソル付近の線に絞って高速化（3万図形で約2〜3倍）。
* **2026-09-22: バージョン4.7.1（垂線スナップの修正）** 📐
  * 垂線スナップをポリライン・長方形の辺、寸法（整列・平行・連続）、基点測定、3点円弧、円弧の向こう側に対応。点から線までの垂直な距離を測れるように。
  * 長方形の「中点」が中央に吸着していたのを各辺の中点に修正（中央は「中心」）。始点そのものに垂線が吸着する不具合を修正。
* **2026-09-22: バージョン4.7（表示・操作の設定）** 🔧
  * オプションに「表示・操作」欄: ルーペの大きさ・倍率、座標の文字・桁、寸法の文字、吸着の範囲（初期値は従来どおり）。
  * ルーペの座標はスナップ点を表示。スマホのステータスバーで座標を2段に折り返し、はみ出しを解消。操作ボタンと座標の重なりを解消。
* **2026-09-20: バージョン4.6（ファイル構成の整理）** 🧱
  * 4200行あった `cad-core.js` を役割ごとに7ファイルへ分割（処理内容は変更なし）。
  * eslint の globals をファイルから自動収集するようにし、未使用の警告も実態に合わせて整理。
  * 読み込み順・名前の重複・ファイルの大きさを自動テストで確認するようにしました。
* **2026-09-20: バージョン4.5（基点測定・パネルの移動）** 📐
  * 基点からの X距離・Y距離・直線距離を出したまま確認できる **基点測定**（`MEASURE`）。「記入」で寸法として残せます。
  * フローティングパネルを見出しのドラッグで移動（位置を記憶・ダブルタップで中央に戻る）。
  * 寸法線の位置が0のときに離れて描かれる不具合、タップ時に前のスナップ点が残る不具合を修正。
* **2026-09-12: バージョン4.4（測量機能）** 📍
  * SIMA・座標CSVの読み込み/書き出し（区画対応・Shift-JIS出力）、座標一覧（検索・タップで移動）、属性付きブロックを測点として扱う機能。
  * 現在地（GNSS）を平面直角座標（19系）に換算して表示、現在地に点を追加。区画の面積表示、点の点名・標高の編集。
* **2026-09-11: バージョン4.3（大きな図面の軽量化）** ⚡
  * 「元に戻す」の履歴を図形ごとに記録し、変わらない図形は共有（3万図形・20回の編集で約200MB → 約4MB）。スマホでブラウザが落ちる恐れを解消。
  * 空間索引でタップ判定・スナップを高速化（タップ判定 1.2ms → 0.01ms未満、スナップ 2.1ms → 0.13ms）。
  * 描画の軽量化（同色の線をまとめて描画・小さい図形/文字の簡略表示・ルーペは映る範囲だけ・ピンチ中は直前の画面を拡大縮小・カーソル移動では図形を描き直さない）。
  * 「延長」した線の外形が古いまま残る不具合を修正。
* **2026-09-11: バージョン4.2（品質強化）** 🧪
  * 自動テスト107件と GitHub Actions による自動チェックを導入。
  * テストで見つかった不具合を修正: DXFの円弧が欠片になる、トリムで長方形・ポリラインと交わる線が丸ごと消える、円弧の描かれていない部分でトリム・延長される、選択アクションバーで1つ選んだ図形を操作できない、など。
  * 図形に固有IDを付け、削除・トリム・元に戻す後に選択が別の図形にずれる問題を根本解決。
  * DXF書き出しでポリライン・楕円・文字の揃え・図形ごとの色を保持。
* **2026-09-11: バージョン4.1（基盤強化）** 🛡
  * **完全オフライン対応**: DXF/DWGの読み書きライブラリをアプリに同梱。DWG読込エンジンの取得量を約16MB→約2.3MBに削減し、アプリ更新後も保持。
  * **自動保存の強化**: 変更の15秒後（最長60秒）とアプリを裏に回した瞬間に保存。保存失敗の通知、永続ストレージの要求、復元時の図面名の引き継ぎ。
  * **エラーの見える化**: 想定外のエラーを画面に通知し、端末情報つきのエラーログをコピーできるように（ERRORS コマンド）。
  * キャッシュ版管理の自動化、起動中の更新案内、アイコンの適正化（約5MB→約140KB）。
* **2026-09-11: バージョン4（図面取り込みの精度改善・ブロック管理）** 🧩
  * ブロック基点・入れ子ブロック・属性文字・寸法・円弧付きポリライン・スプライン等の取り込み不具合を修正。
  * ブロック/グループのタップ一括選択、選択アクションバー、ブロック管理パネル（スマホ向け）。
* **2026-07-03: バージョン3 リリース** 🎉
  * **新モバイルUIを正式リリース**（トップバーのカード化・44pxツールレール・コマンドピル・背景色オプション）。
  * **オブジェクトスナップ不具合の修正**: オフセット・移動・コピー・回転で作成/編集した図形にOスナップが効かない問題を根本解決。
  * **テキスト文字化けの解消**: 文字コード自動判定（UTF-8/Shift-JIS）、MTEXT書式除去処理の刷新（回帰テスト31件付き）、`\U+XXXX`・`%%c/%%d/%%p` の変換対応、`\P` 改行の複数行描画。
  * **自動アップデート対応**: Service Workerを刷新し、アプリを開くだけで最新版が反映されるように。libredwg-web(WASM)のキャッシュによりオフラインでのDWG読み込みにも対応。
  * **座標読取モードの改善**: 右下のXYトグルOFFで座標ツールチップを完全非表示に（寸法計測時の視認性向上）。
  * セキュリティ・保守性の改善（プロジェクト一覧の安全な描画方式への変更、リポジトリ構成の整理）。
* **2026-06-29: 新モバイルUIデザインの統合（`new-mobile-ui` ブランチ）**
  * `Web CAD Mobile UI.html` のデザインを既存機能を壊さずにリスキン統合（上部バーのカード化・44pxツールレール＋展開オーバーレイ・32pxコマンドピル・座標読取モードの洗練）。
  * 座標読取ボタンをプロパティの横へ移動。コマンドピル展開後に閉じられない不具合を修正。
  * `CIRCLE`/`RECTANG`/`OFFSET`/`ROTATE` にTEXT設定と同方式のフローティング入力パネルを追加。
  * `⚙ オプション` を新設し、キャンバス背景色（黒/グレー/白）の切り替えに対応（白背景時の色補正付き）。
* **2026-03-21: DWGファイルの正式読み込み対応**
  * WebAssembly技術を用いた `libredwg-web` ライブラリを統合し、AutoCAD DWG (R2004～R2018など) の高精度なパースに対応。
  * `DwgDatabase` への構造変換により、数千にも及ぶ図形を座標ズレなく描画可能に。
* **2026-03-20: UI改善と新機能の実装**
  * DXF図面の色反映と画層(レイヤー)ごとの色対応・表示非表示機能。
  * IDLEモード（待機状態）での図形スナップとプロパティのハイライト表示。
  * スマホ用拡大鏡の視認性向上（四角形ルーペ化）およびステータスバーのレイアウト最適化。
  * キーボードが意図せず表示される問題を防ぐための自動フォーカス解除。
  * `ROTATE` (回転) コマンドの完全実装。
* **2026-03-19: 測量向け設定と読み込み改修**
  * DXF読み込み時のレイアウト（ペーパースペース）の自動除外。
  * 測量（測地座標系）仕様によるX・Y座標の入れ替え表示と寸法描画への適用。
