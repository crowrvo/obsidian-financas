import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatLine, parseLine, parseLedger, insertLine, deltaFor, addMonths } from '../src/domain/ledger.js';
import { purchasePlan, loanPlan, pricePayment, planStatus, upcomingByMonth } from '../src/domain/plans.js';
import { balances, monthSummary, parseBudget, budgetRows } from '../src/domain/reports.js';
import { parseRecurring, dueRecurring } from '../src/domain/recurring.js';
import { parseOFX } from '../src/import/ofx.js';
import { parseCSV } from '../src/import/csv.js';
import { parseMoney } from 'obsidian-kit';

test('linha ida e volta', () => {
  const e = parseLine('- 2026-12-16 | -1.045,90 | Mercado X | [[Nubank]] | #alimentacao | id:abc');
  assert.deepEqual([e.date, e.amount, e.desc, e.account, e.category, e.id], ['2026-12-16', -104590, 'Mercado X', 'Nubank', 'alimentacao', 'abc']);
  assert.deepEqual(parseLine(formatLine(e)), e);
  const t = parseLine('- 2026-12-01 | 500,00 | Guardar | [[Nubank]] > [[Poupança]]');
  assert.equal(t.to, 'Poupança');
  assert.equal(deltaFor(t, 'Nubank'), -50000);
  assert.equal(deltaFor(t, 'Poupança'), 50000);
  assert.equal(parseLine('texto qualquer'), null);
});

test('insertLine ordena por data', () => {
  let c = '---\nmes: x\n---\n\n';
  c = insertLine(c, '- 2026-12-10 | 1 | b | [[A]]');
  c = insertLine(c, '- 2026-12-05 | 1 | a | [[A]]');
  c = insertLine(c, '- 2026-12-20 | 1 | c | [[A]]');
  assert.deepEqual(parseLedger(c).map((e) => e.desc), ['a', 'b', 'c']);
});

test('compra parcelada', () => {
  const p = purchasePlan({ first: '2026-01-31', total: 10000, n: 3, desc: 'TV', account: 'Cartão', category: 'casa', key: 'tv' });
  assert.deepEqual(p.map((x) => x.date), ['2026-01-31', '2026-02-28', '2026-03-31']);
  assert.equal(p.reduce((s, x) => s + x.amount, 0), -10000);
  assert.deepEqual([p[0].amount, p[2].desc, p[2].id], [-3334, 'TV (3/3)', 'plano:tv:3/3']);
  const fixed = purchasePlan({ first: '2026-01-10', installment: 5000, n: 2, desc: 'X', account: 'A', category: '', key: 'x' });
  assert.deepEqual(fixed.map((x) => x.amount), [-5000, -5000]);
  assert.equal(addMonths('2026-12', 1), '2027-01');
  // ida e volta pelo texto mantém o id
  assert.equal(parseLine(formatLine(p[1])).id, 'plano:tv:2/3');
});

test('empréstimo Price e situação', () => {
  assert.equal(pricePayment(1000000, 0.02, 12), 94560);
  assert.equal(pricePayment(1200, 0, 12), 100);
  const l = loanPlan({ date: '2026-01-05', first: '2026-02-05', n: 3, principal: 300000, rate: 0, desc: 'Emp', account: 'A', category: 'emprestimo', key: 'e' });
  assert.equal(l.length, 4);
  assert.equal(l[0].amount, 300000);
  const st = planStatus(l, '2026-02-10')[0];
  assert.deepEqual([st.loan, st.paid, st.remaining, st.remainingAmount, st.next.date, st.desc], [true, 1, 2, 200000, '2026-03-05', 'Emp']);
  assert.deepEqual([...upcomingByMonth(l, '2026-02', 3).values()], [100000, 100000, 100000]);
});

test('relatórios e orçamento', () => {
  const es = parseLedger(['- 2026-12-01 | 5.000,00 | Salário | [[A]] | #salario', '- 2026-12-02 | -300,00 | Mercado | [[A]] | #alimentacao', '- 2026-12-03 | 1.000,00 | Guardar | [[A]] > [[B]]'].join('\n'));
  const s = monthSummary(es, '2026-12');
  assert.equal(s.income, 500000);
  assert.equal(s.expense, 30000);
  const b = balances([{ name: 'A', initial: 0 }, { name: 'B', initial: 100 }], es);
  assert.equal(b.get('A'), 370000);
  assert.equal(b.get('B'), 100100);
  const budget = parseBudget('- alimentacao: 1.000,00\n- #lazer: 200', parseMoney);
  assert.equal(budgetRows(budget, s)[0].pct, 0.3);
});

test('recorrentes não duplicam', () => {
  const rules = parseRecurring('- dia 31 | -1.200,00 | Aluguel | [[A]] | #moradia\n- dia 5 | -10 | Velho | [[A]] | até:2026-06');
  const due = dueRecurring(rules, '2026-11', []);
  assert.equal(due.length, 1);
  assert.equal(due[0].date, '2026-11-30');
  assert.equal(dueRecurring(rules, '2026-11', due).length, 0);
});

test('OFX e CSV', () => {
  const ofx = 'OFXHEADER:100\n<OFX><BANKTRANLIST><STMTTRN>\n<TRNTYPE>DEBIT\n<DTPOSTED>20261210120000[-3:BRT]\n<TRNAMT>-45.90\n<FITID>123\n<MEMO>PADARIA\n<STMTTRN>\n<DTPOSTED>20261211\n<TRNAMT>100.00\n<FITID>124\n<NAME>PIX\n</BANKTRANLIST></OFX>';
  assert.deepEqual(parseOFX(ofx), [{ date: '2026-12-10', amount: -4590, desc: 'PADARIA', id: '123' }, { date: '2026-12-11', amount: 10000, desc: 'PIX', id: '124' }]);
  const csv = 'Data;Histórico;Valor\n10/12/2026;"Padaria; centro";-45,90\n11/12/2026;PIX;1.000,00';
  assert.deepEqual(parseCSV(csv).map((r) => [r.date, r.amount, r.desc]), [['2026-12-10', -4590, 'Padaria; centro'], ['2026-12-11', 100000, 'PIX']]);
});
