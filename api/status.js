// 運行状況の中継：JR神戸線（JR西日本 列車走行位置の運行情報）と阪急神戸線（阪急 運行状況ページ）
// ブラウザから直接は取れないため、ここで取得して要点だけ返す。1分間はVercel側でキャッシュする。
const JR_URL = 'https://www.train-guide.westjr.co.jp/api/v3/area_kinki_trafficinfo.json';
const HK_URL = 'https://www.hankyu.co.jp/railinfo/include/page_railinfo.html';
const POS_URL = 'https://www.train-guide.westjr.co.jp/api/v3/kobesanyo.json';
// 駅コード（西明石→新大阪の順）
const ORDER = ['0442','0441','0440','0439','0438','0437','0436','0462','0435','0434','0433','0432','0431','0430',
  '0429','0428','0427','0426','0425','0424','0423','0460','0422','0421','0420','0419','0417','0416','0415'];
function range(from, to) {
  const i = ORDER.indexOf(from), j = ORDER.indexOf(to);
  return new Set(ORDER.slice(Math.min(i, j), Math.max(i, j) + 1));
}
// 区間ごとに見る範囲：乗る駅に向かってくる側＋乗っている間に走る区間
// direction 1＝神戸方面（西行き）、0＝大阪方面（東行き）
const LEGS = {
  jr_ash_sno: { dir: 1, st: range('0416', '0430') }, // 芦屋→三ノ宮：大阪〜三ノ宮
  jr_osk_ash: { dir: 1, st: range('0415', '0423') }, // 大阪→芦屋：新大阪〜芦屋
  jr_sno_ash: { dir: 0, st: range('0436', '0423') }, // 三ノ宮→芦屋：須磨〜芦屋
  jr_ash_osk: { dir: 0, st: range('0432', '0416') }, // 芦屋→大阪：神戸〜大阪
};
const UA = { 'User-Agent': 'Mozilla/5.0 (train-timetable personal tool)' };

function jrLine(l) {
  if (!l) return null;
  const sec = l.section && l.section.from ? l.section.from + '〜' + l.section.to : '';
  return { status: l.status || '遅延', section: sec, cause: l.cause || '' };
}

async function getJR() {
  try {
    const r = await fetch(JR_URL, { headers: UA });
    if (!r.ok) return { ok: false };
    const j = await r.json();
    const lines = (j && j.lines) || {};
    return { ok: true, kobe: jrLine(lines.kobesanyo), kyoto: jrLine(lines.kyoto), delay: await getPos() };
  } catch (e) { return { ok: false }; }
}

// 種別名をまとめる（うれしート付き・A新快速なども含める）。特急など芦屋に止まらない列車は除く
function typeName(t) {
  t = String(t || '');
  if (t.includes('特急')) return null;
  if (t.includes('新快')) return '新快速';
  if (t.includes('快速')) return '快速';
  if (t.includes('普通')) return '普通';
  return null;
}
function summarize(ds) {
  const sorted = [...ds].sort((a, b) => a - b);
  return {
    n: ds.length,
    max: ds.length ? sorted[sorted.length - 1] : 0,
    median: ds.length ? sorted[Math.floor(sorted.length / 2)] : 0,
    late5: ds.filter(d => d >= 5).length,
  };
}

// 区間ごとに、範囲内を走る列車の遅れをまとめる
async function getPos() {
  try {
    const r = await fetch(POS_URL, { headers: UA });
    if (!r.ok) return null;
    const j = await r.json();
    const out = {};
    for (const [key, leg] of Object.entries(LEGS)) {
      const ts = (j.trains || [])
        .filter(t => t.direction === leg.dir && leg.st.has(String(t.pos || '').split('_')[0]))
        .filter(t => !(t.dest && t.dest.line === 'takarazuka')) // JR宝塚線直通は除く
        .map(t => ({ ty: typeName(t.displayType), d: Number(t.delayMinutes) || 0 }))
        .filter(t => t.ty);
      out[key] = summarize(ts.map(t => t.d));
      out[key].types = {};
      for (const ty of ['新快速', '快速', '普通']) {
        const ds = ts.filter(t => t.ty === ty).map(t => t.d);
        if (ds.length) out[key].types[ty] = summarize(ds);
      }
    }
    return out;
  } catch (e) { return null; }
}

async function getHK() {
  try {
    const r = await fetch(HK_URL, { headers: UA });
    if (!r.ok) return { ok: false };
    const t = await r.text();
    const m = t.match(/<span>\s*神戸線\s*<\/span>\s*<\/h3>\s*<p[^>]*>([\s\S]*?)<\/p>/);
    if (!m) return { ok: false };
    const status = m[1].replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    if (!status) return { ok: false };
    return { ok: true, status, normal: status.includes('平常') };
  } catch (e) { return { ok: false }; }
}

module.exports = async (req, res) => {
  if (req.query.debug === 'pos') {
    const r = await fetch(POS_URL, { headers: UA }); res.setHeader('Cache-Control','no-store'); res.status(200).send(await r.text()); return;
  }
  const [jr, hk] = await Promise.all([getJR(), getHK()]);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, max-age=0');
  res.status(200).send(JSON.stringify({ jr, hk, at: new Date().toISOString() }));
};
