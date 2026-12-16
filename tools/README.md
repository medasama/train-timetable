# 時刻データの更新手順（ダイヤ改正のとき）

## JR（芦屋・三ノ宮・大阪）
着時刻は計算で出さず、JRおでかけネットの列車ごとのページにある実際の着時刻を使う。
（普通は芦屋で快速・新快速を数分待つことがあり、「着駅の発車時刻−1分」では最大5分ずれるため）

1. JRおでかけネットの駅時刻表を開き、印刷→PDFで保存する。8本必要。
   - 芦屋：神戸・姫路方面／大阪・京都方面（それぞれ平日・土休日）
   - 三ノ宮：大阪方面（平日・土休日）
   - 大阪：神戸方面（平日・土休日）
2. index.html の DATA を、PDFの発車時刻・種別・行先で作り直す（発車時刻の一覧）。
3. 列車ページから着時刻を集める（`pip install pypdf` が必要。1秒に1回程度の間隔で取得する）。
   平日は木曜、土休日は日曜など、改正後の実在の日付を指定する。
   ```
   python3 tools/jr_arrivals.py 芦屋_神戸方面_平日.pdf 芦屋 三ノ宮 YYYYMMDD out/jr_ash_sno_w.json
   python3 tools/jr_arrivals.py 芦屋_神戸方面_土休日.pdf 芦屋 三ノ宮 YYYYMMDD out/jr_ash_sno_h.json
   python3 tools/jr_arrivals.py 芦屋_大阪方面_平日.pdf 芦屋 大阪 YYYYMMDD out/jr_ash_osk_w.json
   python3 tools/jr_arrivals.py 芦屋_大阪方面_土休日.pdf 芦屋 大阪 YYYYMMDD out/jr_ash_osk_h.json
   python3 tools/jr_arrivals.py 三ノ宮_大阪方面_平日.pdf 三ノ宮 芦屋 YYYYMMDD out/jr_sno_ash_w.json
   python3 tools/jr_arrivals.py 三ノ宮_大阪方面_土休日.pdf 三ノ宮 芦屋 YYYYMMDD out/jr_sno_ash_h.json
   python3 tools/jr_arrivals.py 大阪_神戸方面_平日.pdf 大阪 芦屋 YYYYMMDD out/jr_osk_ash_w.json
   python3 tools/jr_arrivals.py 大阪_神戸方面_土休日.pdf 大阪 芦屋 YYYYMMDD out/jr_osk_ash_h.json
   ```
4. `python3 tools/apply_jr_arrivals.py index.html out/` で DATA の着時刻を置き換える。
   「照合できず」が多いときは、日付や駅名の指定を確かめる。
   ※ out/ と cache/ はコミットしない（.gitignore 済み）。

## 阪急（夙川・神戸三宮・大阪梅田）
阪急は列車ごとの時刻ページを公式に出していないため、駅時刻表PDF（画像）を読み取る。
- 神戸三宮→夙川、大阪梅田→夙川：夙川の時刻表と突き合わせて着時刻を出す（照合済み）。
- 夙川→神戸三宮、夙川→大阪梅田：種別ごとの所要時間からの推定（画面では「頃」付き）。
