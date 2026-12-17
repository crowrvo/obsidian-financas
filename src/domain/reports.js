import { deltaFor, isTransfer, monthOf, addMonths } from './ledger.js';

export function balances(accounts, entries, untilDate) {
  const out = new Map(accounts.map((a) => [a.name, a.initial || 0]));
  for (const e of entries) {
    if (untilDate && e.date > untilDate) continue;
    for (const name of [e.account, e.to]) if (name && out.has(name)) out.set(name, out.get(name) + deltaFor(e, name));
  }
  return out;
}

export function monthSummary(entries, ym) {
  let income = 0;
  let expense = 0;
  const byCategory = new Map();
  for (const e of entries) {
    if (isTransfer(e) || monthOf(e.date) !== ym) continue;
    if (e.amount >= 0) income += e.amount;
    else {
      expense += -e.amount;
      const c = e.category || 'sem categoria';
      byCategory.set(c, (byCategory.get(c) || 0) - e.amount);
    }
  }
  return { ym, income, expense, net: income - expense, byCategory };
}

export function history(entries, ym, months) {
  return Array.from({ length: months }, (_, i) => monthSummary(entries, addMonths(ym, i - months + 1)));
}

// Orcamento.md: "- alimentacao: 1.200,00" (limite mensal de gasto por categoria).
export function parseBudget(text, parseMoney) {
  const out = new Map();
  for (const l of String(text || '').split(/\r?\n/)) {
    const m = /^\s*[-*]\s+#?([^:]+):\s*(.+)$/.exec(l);
    if (!m) continue;
    const v = parseMoney(m[2]);
    if (v != null) out.set(m[1].trim(), Math.abs(v));
  }
  return out;
}

export function budgetRows(budget, summary) {
  return [...budget].map(([category, limit]) => {
    const spent = summary.byCategory.get(category) || 0;
    return { category, limit, spent, pct: limit ? spent / limit : 0 };
  }).sort((a, b) => b.pct - a.pct);
}
