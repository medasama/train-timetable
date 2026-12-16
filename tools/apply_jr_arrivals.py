#!/usr/bin/env python3
"""jr_arrivals.py で集めた実際の着時刻を index.html の DATA に入れる。

使い方: python3 tools/apply_jr_arrivals.py index.html out/
  out/ に jr_ash_sno_w.json などがあること（区間ID_w/h.json）。
乗る駅の発車時刻が同じ列車を突き合わせ、降りる駅の「着」時刻で a を置き換えて est を 0 にする。
降りる駅に止まらない・データが無い列車は今の値のまま残し、件数を表示する。
"""
import sys, re, json, os

def main(html_path, outdir):
    s = open(html_path, encoding='utf-8').read()
    m = re.search(r'const DATA = (\{.*?\});\n', s)
    D = json.loads(m.group(1))
    for leg in ['jr_ash_sno', 'jr_ash_osk', 'jr_sno_ash', 'jr_osk_ash']:
        for dk in ['w', 'h']:
            p = os.path.join(outdir, f'{leg}_{dk}.json')
            if not os.path.exists(p):
                print(leg, dk, 'ファイルなし'); continue
            arr = {}
            for r in json.load(open(p, encoding='utf-8')):
                f, t = r.get('from'), r.get('to')
                if not f or not t or f.get('発') is None:
                    continue
                a = t.get('着') if t.get('着') is not None else None
                if a is not None:
                    arr.setdefault(f['発'], a)
            same = changed = miss = 0; diffs = []
            for row in D[leg][dk]:
                a = arr.get(row['d'])
                if a is None:
                    miss += 1; continue
                if a == row['a'] and not row.get('est'):
                    same += 1
                else:
                    diffs.append((row['d'], row['ty'], row['a'], a, row.get('est')))
                    row['a'] = a; row['est'] = 0; changed += 1
            print(f'{leg} {dk}: 一致 {same} / 修正 {changed} / 照合できず {miss}')
            for d, ty, old, new, est in diffs:
                if old is None or abs(new - old) >= 2:
                    print('   ', f'{d//60}:{d%60:02d}', ty, '旧', old, '→ 新', new, '(推定)' if est else '')
    new = json.dumps(D, ensure_ascii=False, separators=(',', ':'))
    s = s[:m.start(1)] + new + s[m.end(1):]
    open(html_path, 'w', encoding='utf-8').write(s)

if __name__ == '__main__':
    main(sys.argv[1], sys.argv[2])
