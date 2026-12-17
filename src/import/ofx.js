// OFX 1.x (SGML) e 2.x (XML): só o que interessa dos <STMTTRN>.
function tag(block, name) {
  const m = new RegExp('<' + name + '>([^<\\r\\n]*)', 'i').exec(block);
  return m ? m[1].trim() : '';
}

export function parseOFX(text) {
  const out = [];
  const re = /<STMTTRN>([\s\S]*?)(?:<\/STMTTRN>|(?=<STMTTRN>)|<\/BANKTRANLIST>)/gi;
  let m;
  while ((m = re.exec(text))) {
    const b = m[1];
    const d = tag(b, 'DTPOSTED');
    const amt = Number(tag(b, 'TRNAMT').replace(',', '.'));
    if (!/^\d{8}/.test(d) || !Number.isFinite(amt)) continue;
    out.push({
      date: d.slice(0, 4) + '-' + d.slice(4, 6) + '-' + d.slice(6, 8),
      amount: Math.round(amt * 100),
      desc: tag(b, 'MEMO') || tag(b, 'NAME') || 'Lançamento',
      id: tag(b, 'FITID'),
    });
  }
  return out;
}
