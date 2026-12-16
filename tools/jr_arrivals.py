#!/usr/bin/env python3
"""JRおでかけネットの列車ごとのページから、乗る駅の発車時刻と降りる駅の到着時刻を集める。

使い方（ダイヤ改正のとき）:
  python3 tools/jr_arrivals.py <駅時刻表PDF> <乗る駅> <降りる駅> <日付YYYYMMDD> <出力.json>
  例: python3 tools/jr_arrivals.py ashiya_kobe_w.pdf 芦屋 三ノ宮 20261217 out/jr_ash_sno_w.json

PDFは JRおでかけネットの「駅時刻表」を印刷→PDF保存したもの（各時刻に列車ページへのリンクが入っている）。
ページは1秒に1回程度の間隔で取得し、取得済みのページは cache/ に保存して再利用する。
"""
import sys, re, json, time, os, html, urllib.request
import pypdf

def train_ids(pdf):
    ids = []
    for p in pypdf.PdfReader(pdf).pages:
        for a in p.get('/Annots') or []:
            A = a.get_object().get('/A')
            if A and '/URI' in A:
                m = re.search(r'train-timetable/(\d+)', A['/URI'])
                if m and m.group(1) not in ids:
                    ids.append(m.group(1))
    return ids

def fetch(tid, date, cache='cache'):
    os.makedirs(cache, exist_ok=True)
    path = os.path.join(cache, f'{tid}_{date}.html')
    if os.path.exists(path):
        return open(path, encoding='utf-8').read()
    url = f'https://timetable.jr-odekake.net/train-timetable/{tid}?date={date}'
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (personal timetable check)'})
    for i in range(3):
        try:
            s = urllib.request.urlopen(req, timeout=30).read().decode('utf-8')
            open(path, 'w', encoding='utf-8').write(s)
            time.sleep(1.0)
            return s
        except Exception as e:
            time.sleep(5)
    return ''

def tokens(s):
    t = re.sub(r'<script.*?</script>|<style.*?</style>', '', s, flags=re.S)
    t = re.sub(r'<[^>]+>', '|', t)
    t = html.unescape(re.sub(r'\s+', ' ', t))
    return [x.strip() for x in t.split('|') if x.strip()]

def tomin(hm):
    h, m = map(int, hm.split(':'))
    return (h + 24 if h < 3 else h) * 60 + m

def parse(s, frm, to):
    tk = tokens(s)
    info = {}
    if '着発時刻' in tk:
        tk = tk[tk.index('駅名'):]
    title = tokens(s)[2] if len(tokens(s)) > 2 else ''
    def times(st):
        # 駅名のあとの「時刻|着」「時刻|発」を、次の駅名（時刻・着・発・レ・直通・のりば番号以外）まで集める
        out = {'着': None, '発': None, 'pass': False}
        try:
            i = tk.index(st)
        except ValueError:
            return None
        j = i + 1
        while j < len(tk):
            x = tk[j]
            if re.fullmatch(r'\d{1,2}:\d{2}', x) and j + 1 < len(tk) and tk[j+1] in ('着', '発'):
                if out[tk[j+1]] is None: out[tk[j+1]] = tomin(x)
                j += 2; continue
            if x in ('レ', '||', '直通', '＝') or re.fullmatch(r'\d{1,2}', x):
                if x == 'レ': out['pass'] = True
                j += 1; continue
            break
        return out
    return {'title': title, 'from': times(frm), 'to': times(to)}

if __name__ == '__main__':
    pdf, frm, to, date, outp = sys.argv[1:6]
    res = []
    ids = train_ids(pdf)
    for n, tid in enumerate(ids):
        s = fetch(tid, date)
        r = parse(s, frm, to) if s else None
        res.append({'id': tid, **(r or {'error': True})})
        if n % 25 == 0:
            print(n, len(ids), tid, r and r.get('from'), r and r.get('to'), flush=True)
    os.makedirs(os.path.dirname(outp) or '.', exist_ok=True)
    json.dump(res, open(outp, 'w', encoding='utf-8'), ensure_ascii=False)
