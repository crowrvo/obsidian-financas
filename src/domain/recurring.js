import { clampDay, parseLine } from './ledger.js';

// Recorrentes.md, mesma sintaxe do lançamento mas com "dia N" no lugar da data e fim opcional:
//   - dia 5 | -1.200,00 | Aluguel | [[Nubank]] | #moradia | até:2027-06
export function parseRecurring(text) {
  const out = [];
  for (const l of String(text || '').split(/\r?\n/)) {
    const m = /^(\s*[-*]\s+)dia\s+(\d{1,2})\s*\|(.*)$/i.exec(l);
    if (!m) continue;
    const e = parseLine(m[1] + '2000-01-01 |' + m[3]);
    if (!e) continue;
    const until = /\|\s*até:(\d{4}-\d{2})/.exec(l);
    out.push({ day: Number(m[2]), until: until ? until[1] : '', tpl: e });
  }
  return out;
}

export function recurringKey(desc, account, ym) { return 'rec:' + ym + ':' + (desc + '@' + account).toLowerCase().replace(/[^a-z0-9@]+/g, '-'); }

// Lançamentos que faltam no mês (o id rec:... evita duplicar ao rodar de novo).
export function dueRecurring(rules, ym, existing) {
  const ids = new Set(existing.map((e) => e.id).filter(Boolean));
  const out = [];
  for (const r of rules) {
    if (r.until && ym > r.until) continue;
    const id = recurringKey(r.tpl.desc, r.tpl.account, ym);
    if (ids.has(id)) continue;
    out.push(Object.assign({}, r.tpl, { date: clampDay(ym, r.day), id }));
  }
  return out;
}
