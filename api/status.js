// 運行状況の中継（調査用の一時版）
const SRC = {
  jr: 'https://www.train-guide.westjr.co.jp/api/v3/area_kinki_trafficinfo.json',
  jrm: 'https://www.train-guide.westjr.co.jp/api/v3/area_kinki_master.json',
  hk: 'https://www.hankyu.co.jp/railinfo/include/page_railinfo.html',
  hkh: 'https://www.hankyu.co.jp/railinfo/include/header.html',
};
module.exports = async (req, res) => {
  const k = req.query.raw;
  if (!SRC[k]) { res.status(400).send('raw=jr|jrm|hk'); return; }
  try {
    const r = await fetch(SRC[k], { headers: { 'User-Agent': 'Mozilla/5.0' } });
    const t = await r.text();
    res.setHeader('Content-Type', 'text/plain; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send('status ' + r.status + '\n' + t);
  } catch (e) { res.status(500).send(String(e)); }
};
