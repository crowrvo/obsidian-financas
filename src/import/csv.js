import { parseMoney } from 'obsidian-kit';

function splitRow(row, sep) {
  const out = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < row.length; i++) {
    const c = row[i];
    if (q) {
      if (c === '"' && row[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { out.push(cur.trim()); cur = ''; } else cur += c;
  }
  out.push(cur.trim());
  return out;
}

function normDate(s) {
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return m[0];
  m = /^(\d{2})\/(\d{2})\/(\d{4})/.exec(s);
  return m ? m[3] + '-' + m[2] + '-' + m[1] : '';
}

// Detecta separador e colunas pelo cabeçalho (data, valor, descrição/histórico). Formato de extrato dos bancos BR.
export function parseCSV(text) {
  const rows = text.replace(/^﻿/, '').split(/\r?\n/).filter((r) => r.trim());
  if (rows.length < 2) return [];
  const sep = (rows[0].match(/;/g) || []).length >= (rows[0].match(/,/g) || []).length ? ';' : ',';
  const head = splitRow(rows[0], sep).map((h) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''));
  const col = (...names) => head.findIndex((h) => names.some((n) => h.includes(n)));
  const ci = { date: col('data', 'date'), amount: col('valor', 'amount', 'quantia'), desc: col('descri', 'historico', 'lancamento', 'title', 'memo') };
  if (ci.date < 0 || ci.amount < 0) return [];
  const out = [];
  for (const r of rows.slice(1)) {
    const f = splitRow(r, sep);
    const date = normDate(f[ci.date] || '');
    const amount = parseMoney(f[ci.amount]);
    if (!date || amount == null) continue;
    out.push({ date, amount, desc: (ci.desc >= 0 && f[ci.desc]) || 'Lançamento', id: '' });
  }
  return out;
}

// Sem FITID no CSV: id estável a partir do conteúdo, para não importar duas vezes.
export function contentId(e, n) { return 'csv:' + e.date + ':' + e.amount + ':' + e.desc.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 24) + (n ? ':' + n : ''); }
