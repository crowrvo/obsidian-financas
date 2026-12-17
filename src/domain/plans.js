import { addMonths, clampDay, monthOf } from './ledger.js';

// Compras parceladas e empréstimos viram lançamentos comuns com id "plano:<chave>:<i>/<n>",
// o que permite acompanhar o que falta pagar sem outro arquivo.
const PLAN_ID = /^plano:([^:]+):(\d+)\/(\d+)$/;

export function planKey(desc, now = Date.now()) {
  const slug = String(desc).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 24);
  return (slug || 'plano') + '-' + now.toString(36);
}

function dueDates(first, n) {
  const day = Number(first.slice(8, 10));
  return Array.from({ length: n }, (_, i) => (i ? clampDay(addMonths(monthOf(first), i), day) : first));
}

// Parcela fixa da tabela Price (juros compostos ao mês, em fração: 0.02 = 2% a.m.).
export function pricePayment(principal, rate, n) {
  if (!rate) return Math.round(principal / n);
  return Math.round((principal * rate) / (1 - Math.pow(1 + rate, -n)));
}

// Compra parcelada. Informe total (divide, sobra de centavos na 1ª) ou parcela (valor fixo, ex.: com juros).
export function purchasePlan({ first, n, total, installment, desc, account, category, key }) {
  const k = key || planKey(desc);
  const base = installment != null ? installment : Math.trunc(total / n);
  const rest = installment != null ? 0 : total - base * n;
  return dueDates(first, n).map((date, i) => ({
    date, amount: -Math.abs(base + (i ? 0 : rest)), desc: `${desc} (${i + 1}/${n})`,
    account, to: '', category, id: `plano:${k}:${i + 1}/${n}`,
  }));
}

// Empréstimo: entrada do valor recebido e n pagamentos (parcela informada ou calculada pela taxa).
export function loanPlan({ date, first, n, principal, installment, rate, desc, account, category, key }) {
  const k = key || planKey(desc);
  const pmt = installment != null ? installment : pricePayment(principal, rate || 0, n);
  return [
    { date, amount: Math.abs(principal), desc: `${desc} (recebido)`, account, to: '', category, id: `plano:${k}:0/${n}` },
    ...dueDates(first, n).map((d, i) => ({ date: d, amount: -Math.abs(pmt), desc: `${desc} (${i + 1}/${n})`, account, to: '', category, id: `plano:${k}:${i + 1}/${n}` })),
  ];
}

// Situação de cada plano: parcelas pagas (data <= hoje), restante e próximo vencimento.
export function planStatus(entries, today) {
  const plans = new Map();
  for (const e of entries) {
    const m = PLAN_ID.exec(e.id || '');
    if (!m) continue;
    const [, key, i, n] = m;
    if (!plans.has(key)) plans.set(key, { key, desc: e.desc.replace(/\s*\((\d+\/\d+|recebido)\)$/, ''), account: e.account, n: Number(n), received: 0, paid: 0, paidAmount: 0, remaining: 0, remainingAmount: 0, next: null });
    const p = plans.get(key);
    if (i === '0') { p.received = e.amount; continue; }
    const v = Math.abs(e.amount);
    if (e.date <= today) { p.paid++; p.paidAmount += v; } else {
      p.remaining++;
      p.remainingAmount += v;
      if (!p.next || e.date < p.next.date) p.next = { date: e.date, amount: v };
    }
  }
  return [...plans.values()].map((p) => Object.assign(p, { loan: p.received > 0, done: p.remaining === 0 }))
    .sort((a, b) => (a.done - b.done) || (a.next && b.next ? (a.next.date < b.next.date ? -1 : 1) : 0));
}

// Total comprometido com parcelas nos próximos meses (para planejar o orçamento).
export function upcomingByMonth(entries, fromYm, months) {
  const out = new Map(Array.from({ length: months }, (_, i) => [addMonths(fromYm, i), 0]));
  for (const e of entries) {
    if (!PLAN_ID.test(e.id || '') || e.amount >= 0) continue;
    const ym = monthOf(e.date);
    if (out.has(ym)) out.set(ym, out.get(ym) - e.amount);
  }
  return out;
}
