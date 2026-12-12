// 運行状況の中継：JR神戸線（JR西日本 列車走行位置の運行情報）と阪急神戸線（阪急 運行状況ページ）
// ブラウザから直接は取れないため、ここで取得して要点だけ返す。1分間はVercel側でキャッシュする。
const JR_URL = 'https://www.train-guide.westjr.co.jp/api/v3/area_kinki_trafficinfo.json';
const HK_URL = 'https://www.hankyu.co.jp/railinfo/include/page_railinfo.html';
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
    return { ok: true, kobe: jrLine(lines.kobesanyo), kyoto: jrLine(lines.kyoto) };
  } catch (e) { return { ok: false }; }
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
  if (req.query.debug === 'pos' || req.query.debug === 'st') {
    const u = 'https://www.train-guide.westjr.co.jp/api/v3/kobesanyo' + (req.query.debug === 'st' ? '_st' : '') + '.json';
    const r = await fetch(u, { headers: UA }); res.setHeader('Cache-Control','no-store'); res.status(200).send(await r.text()); return;
  }
  const [jr, hk] = await Promise.all([getJR(), getHK()]);
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, max-age=0');
  res.status(200).send(JSON.stringify({ jr, hk, at: new Date().toISOString() }));
};
