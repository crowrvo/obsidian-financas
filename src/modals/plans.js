import { fmtMoney, parseMoney } from 'obsidian-kit';
import { loanPlan, purchasePlan } from '../domain/plans.js';
import { FormModal } from './form.js';

const today = () => window.moment().format('YYYY-MM-DD');
const nextMonth = () => window.moment().add(1, 'month').format('YYYY-MM-DD');

function count(v) {
  const n = parseInt(v, 10);
  if (!(n >= 1 && n <= 480)) throw new Error('Número de parcelas inválido.');
  return n;
}
function date(v, label) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) throw new Error(label + ': data inválida.');
  return v;
}
function cents(v, label, optional) {
  if (optional && !String(v || '').trim()) return null;
  const c = parseMoney(v);
  if (!c) throw new Error(label + ': valor inválido.');
  return Math.abs(c);
}

function previewList(el, list, cur, extra) {
  const pays = list.filter((e) => e.amount < 0);
  const total = pays.reduce((s, e) => s - e.amount, 0);
  el.createDiv({ text: `${pays.length}x de ${fmtMoney(-pays[pays.length - 1].amount, cur)} · total ${fmtMoney(total, cur)}${extra ? ' · ' + extra(total) : ''}` });
  el.createDiv({ cls: 'fin-muted', text: 'de ' + pays[0].date.split('-').reverse().join('/') + ' a ' + pays[pays.length - 1].date.split('-').reverse().join('/') });
}

export class PurchaseModal extends FormModal {
  constructor(app, plugin, pre = {}) {
    const card = plugin.store.accounts.find((a) => a.active && a.type === 'cartao');
    super(app, plugin, 'Compra parcelada', Object.assign({ desc: '', account: card ? card.name : plugin.settings.defaultAccount, category: '', first: today(), n: '2', mode: 'total', value: '' }, pre));
    this.needsAccount = true;
  }

  fields(el) {
    this.text(el, 'Descrição', 'desc', { focus: true, placeholder: 'Ex.: Geladeira' });
    this.select(el, 'Conta / cartão', 'account', this.accounts());
    this.text(el, 'Categoria', 'category', { list: this.plugin.store.categories() });
    this.text(el, 'Parcelas', 'n', { type: 'number' });
    this.select(el, 'Informar', 'mode', { total: 'Valor total', parcela: 'Valor da parcela' }, true);
    this.text(el, this.v.mode === 'total' ? 'Valor total' : 'Valor da parcela', 'value', { decimal: true, placeholder: '0,00' });
    this.text(el, '1ª parcela', 'first', { type: 'date', desc: 'No cartão, use o vencimento da fatura em que cai a 1ª parcela.' });
  }

  build() {
    const v = this.v;
    const value = cents(v.value, 'Valor');
    return purchasePlan({
      first: date(v.first, '1ª parcela'), n: count(v.n), desc: v.desc.trim() || 'Compra parcelada', account: v.account,
      category: v.category.trim().replace(/^#/, ''), [v.mode === 'total' ? 'total' : 'installment']: value,
    });
  }

  preview(el) { previewList(el, this.build(), this.plugin.settings.currency); }

  async save() {
    const list = this.build();
    await this.plugin.store.addEntries(list);
    return list.length + ' parcelas lançadas.';
  }
}

export class LoanModal extends FormModal {
  constructor(app, plugin, pre = {}) {
    super(app, plugin, 'Empréstimo / financiamento', Object.assign({ desc: '', account: plugin.settings.defaultAccount, category: 'emprestimo', date: today(), first: nextMonth(), n: '12', principal: '', mode: 'taxa', value: '' }, pre));
    this.needsAccount = true;
  }

  fields(el) {
    this.text(el, 'Descrição', 'desc', { focus: true, placeholder: 'Ex.: Empréstimo consignado' });
    this.select(el, 'Conta', 'account', this.accounts());
    this.text(el, 'Valor recebido', 'principal', { decimal: true, desc: 'Entra na conta na data abaixo. Em financiamento sem dinheiro na mão, lance 0 e use a parcela.' });
    this.text(el, 'Data do crédito', 'date', { type: 'date' });
    this.text(el, 'Parcelas', 'n', { type: 'number' });
    this.select(el, 'Calcular por', 'mode', { taxa: 'Taxa de juros (% a.m.)', parcela: 'Valor da parcela' }, true);
    this.text(el, this.v.mode === 'taxa' ? 'Juros % ao mês' : 'Valor da parcela', 'value', { decimal: true, placeholder: this.v.mode === 'taxa' ? '1,99' : '0,00' });
    this.text(el, '1º vencimento', 'first', { type: 'date' });
    this.text(el, 'Categoria', 'category', { list: this.plugin.store.categories() });
  }

  build() {
    const v = this.v;
    const principal = String(v.principal).trim() === '0' ? 0 : cents(v.principal, 'Valor recebido');
    const n = count(v.n);
    let installment;
    let rate = 0;
    if (v.mode === 'taxa') {
      const r = Number(String(v.value || '0').replace(',', '.'));
      if (!(r >= 0 && r < 100)) throw new Error('Taxa inválida.');
      rate = r / 100;
      if (!principal) throw new Error('Com taxa, informe o valor recebido.');
    } else installment = cents(v.value, 'Parcela');
    const list = loanPlan({ date: date(v.date, 'Crédito'), first: date(v.first, '1º vencimento'), n, principal, installment, rate, desc: v.desc.trim() || 'Empréstimo', account: v.account, category: v.category.trim().replace(/^#/, '') });
    return principal ? list : list.slice(1);
  }

  preview(el) {
    const list = this.build();
    const principal = list[0].amount > 0 ? list[0].amount : 0;
    previewList(el, list, this.plugin.settings.currency, principal ? (total) => 'juros ' + fmtMoney(total - principal, this.plugin.settings.currency) : null);
  }

  async save() {
    await this.plugin.store.addEntries(this.build());
    return 'Empréstimo lançado.';
  }
}
