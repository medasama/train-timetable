// 運行状況の中継：JR神戸線（JR西日本 列車走行位置の運行情報）と阪急神戸線（阪急 運行状況ページ）
// ブラウザから直接は取れないため、ここで取得して要点だけ返す。1分間はVercel側でキャッシュする。
const JR_URL = 'https://www.train-guide.westjr.co.jp/api/v3/area_kinki_trafficinfo.json';
const HK_URL = 'https://www.hankyu.co.jp/railinfo/include/page_railinfo.html';
const POS_URL = 'https://www.train-guide.westjr.co.jp/api/v3/kobesanyo.json';
// 大阪〜三ノ宮の駅コード（さくら夙川を含む）
const SECTION = new Set(['0416','0417','0419','0420','0421','0422','0460','0423','0424','0425','0426','0427','0428','0429','0430']);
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

// 区間内を走る列車の遅れを方向別にまとめる（direction 1＝神戸方面、0＝大阪方面）
async function getPos() {
  try {
    const r = await fetch(POS_URL, { headers: UA });
    if (!r.ok) return null;
    const j = await r.json();
    const out = {};
    for (const [key, dir] of [['kobe', 1], ['osaka', 0]]) {
      const ts = (j.trains || [])
        .filter(t => t.direction === dir && SECTION.has(String(t.pos || '').split('_')[0]))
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
