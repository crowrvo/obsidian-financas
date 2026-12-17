import { parseMoney } from 'obsidian-kit';

// Uma linha por lançamento, nas notas mensais (Lancamentos/AAAA-MM.md):
//   - 2026-12-16 | -45,90 | Mercado | [[Nubank]] | #alimentacao | id:abc
// Transferência: conta "[[Origem]] > [[Destino]]" e valor positivo (sai da origem, entra no destino).
const LINE_RE = /^\s*[-*]\s+(\d{4}-\d{2}-\d{2})\s*\|(.*)$/;
const LINK_RE = /^\[\[([^\]|#]+)(?:[|#][^\]]*)?\]\]$/;

function linkName(s) {
  const m = LINK_RE.exec(s.trim());
  return m ? m[1].trim() : s.trim();
}

export function parseLine(line) {
  const m = LINE_RE.exec(line);
  if (!m) return null;
  const f = m[2].split('|').map((x) => x.trim());
  const amount = parseMoney(f[0]);
  if (amount == null) return null;
  const e = { date: m[1], amount, desc: f[1] || '', account: '', to: '', category: '', id: '' };
  const acc = f[2] || '';
  const tr = acc.split('>');
  e.account = linkName(tr[0] || '');
  if (tr.length > 1) e.to = linkName(tr[1]);
  for (const x of f.slice(3)) {
    if (x.startsWith('#')) e.category = x.slice(1).trim();
    else if (x.startsWith('id:')) e.id = x.slice(3).trim();
  }
  return e;
}

export function parseLedger(text, source) {
  const out = [];
  text.split(/\r?\n/).forEach((l, i) => {
    const e = parseLine(l);
    if (e) out.push(Object.assign(e, { source, line: i }));
  });
  return out;
}

function money(c) {
  const neg = c < 0;
  const s = (Math.abs(c) / 100).toFixed(2).split('.');
  return (neg ? '-' : '') + s[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ',' + s[1];
}

function clean(s) { return String(s || '').replace(/[|\r\n]/g, ' ').trim(); }

export function formatLine(e) {
  const acc = '[[' + clean(e.account) + ']]' + (e.to ? ' > [[' + clean(e.to) + ']]' : '');
  const parts = [e.date, money(e.amount), clean(e.desc), acc];
  if (e.category) parts.push('#' + clean(e.category).replace(/\s+/g, '-'));
  if (e.id) parts.push('id:' + clean(e.id));
  return '- ' + parts.join(' | ');
}

export function monthOf(date) { return date.slice(0, 7); }

// Efeito do lançamento no saldo de uma conta.
export function deltaFor(e, account) {
  if (e.to) return e.account === account ? -Math.abs(e.amount) : e.to === account ? Math.abs(e.amount) : 0;
  return e.account === account ? e.amount : 0;
}

export function isTransfer(e) { return !!e.to; }

// Insere a linha mantendo a ordem por data dentro da nota do mês.
export function insertLine(content, line) {
  const lines = content ? content.split(/\r?\n/) : [];
  const date = LINE_RE.exec(line)[1];
  let after = -1;
  let first = -1;
  lines.forEach((l, i) => {
    const m = LINE_RE.exec(l);
    if (!m) return;
    if (first < 0) first = i;
    if (m[1] <= date) after = i;
  });
  const at = after >= 0 ? after + 1 : first;
  if (at < 0) {
    while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
    lines.push(line, '');
  } else lines.splice(at, 0, line);
  return lines.join('\n');
}

export function addMonths(ym, n) {
  const [y, m] = ym.split('-').map(Number);
  const t = y * 12 + (m - 1) + n;
  return Math.floor(t / 12) + '-' + String((t % 12) + 1).padStart(2, '0');
}

export function clampDay(ym, day) {
  const [y, m] = ym.split('-').map(Number);
  const last = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return ym + '-' + String(Math.min(day, last)).padStart(2, '0');
}

// Parcelamento: total em centavos dividido em n linhas mensais; a diferença de arredondamento vai na 1ª parcela.
export function installments({ date, total, n, desc, account, category }) {
  const base = Math.trunc(total / n);
  const rest = total - base * n;
  const day = Number(date.slice(8, 10));
  return Array.from({ length: n }, (_, i) => ({
    date: i ? clampDay(addMonths(monthOf(date), i), day) : date,
    amount: base + (i ? 0 : rest),
    desc: `${desc} (${i + 1}/${n})`,
    account, category, to: '', id: '',
  }));
}
