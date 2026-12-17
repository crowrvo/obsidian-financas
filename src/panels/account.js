import * as obsidian from 'obsidian';
import { fmtMoney, safeColor } from 'obsidian-kit';
import { ACCOUNT_TYPES } from '../constants.js';
import { addMonths, deltaFor, monthOf } from '../domain/ledger.js';
import { planStatus } from '../domain/plans.js';

const TYPE_ICON = { corrente: 'landmark', digital: 'smartphone', poupanca: 'piggy-bank', cartao: 'credit-card', investimento: 'trending-up', dinheiro: 'banknote' };
const WD = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];
const MO = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const MONTHS = ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'];

function dayLabel(date, today) {
  if (date === today) return 'Hoje';
  if (date === window.moment(today).subtract(1, 'day').format('YYYY-MM-DD')) return 'Ontem';
  const d = new Date(date + 'T12:00:00');
  const wd = WD[d.getDay()];
  return wd[0].toUpperCase() + wd.slice(1) + ', ' + d.getDate() + ' de ' + MO[d.getMonth()];
}

// Bloco ```fin-conta``` na nota da conta: cartão com saldo, ações, resumo do mês e extrato por dia.
export class AccountPanel extends obsidian.MarkdownRenderChild {
  constructor(el, plugin, sourcePath) {
    super(el);
    this.plugin = plugin;
    this.sourcePath = sourcePath;
    this.ym = window.moment().format('YYYY-MM');
  }

  onload() {
    this.plugin.panels.add(this);
    this.render();
  }

  onunload() { this.plugin.panels.delete(this); }

  money(c, signed) {
    if (this.plugin.settings.hideValues) return 'R$ •••••';
    const s = fmtMoney(c, this.plugin.settings.currency);
    return signed && c > 0 ? '+' + s : s;
  }

  render() {
    const { store } = this.plugin;
    const el = this.containerEl;
    el.empty();
    el.addClass('fin-account');
    const acc = store.accounts.find((a) => a.file.path === this.sourcePath);
    if (!acc) { el.createEl('p', { cls: 'fin-muted', text: 'Esta nota não está em ' + store.paths.accounts + '.' }); return; }

    const today = window.moment().format('YYYY-MM-DD');
    const mine = store.entries.filter((e) => e.account === acc.name || e.to === acc.name);
    let balance = acc.initial;
    let future = 0;
    for (const e of mine) { if (e.date <= today) balance += deltaFor(e, acc.name); else future += deltaFor(e, acc.name); }
    const isCard = acc.type === 'cartao';

    this.hero(el, acc, balance, future, isCard, mine, today);
    this.actions(el, acc, isCard);
    this.statement(el, acc, mine, today);
    this.plans(el, acc, today);
  }

  hero(el, acc, balance, future, isCard, mine, today) {
    const hero = el.createDiv({ cls: 'fin-hero is-' + acc.type });
    const color = safeColor(acc.color);
    if (color) hero.style.setProperty('--fin-hero', color);
    const top = hero.createDiv({ cls: 'fin-hero-top' });
    const id = top.createDiv({ cls: 'fin-hero-id' });
    obsidian.setIcon(id.createSpan({ cls: 'fin-hero-icon' }), TYPE_ICON[acc.type] || 'wallet');
    const names = id.createDiv();
    names.createDiv({ cls: 'fin-hero-bank', text: acc.bank || ACCOUNT_TYPES[acc.type] || acc.type });
    names.createDiv({ cls: 'fin-hero-name', text: acc.name });
    const edit = top.createEl('button', { cls: 'fin-hero-eye', attr: { 'aria-label': 'Editar conta' } });
    obsidian.setIcon(edit, 'pencil');
    edit.addEventListener('click', () => this.plugin.openAccountEdit(acc));
    const eye = top.createEl('button', { cls: 'fin-hero-eye', attr: { 'aria-label': 'Mostrar/ocultar valores' } });
    obsidian.setIcon(eye, this.plugin.settings.hideValues ? 'eye-off' : 'eye');
    eye.addEventListener('click', async () => { this.plugin.settings.hideValues = !this.plugin.settings.hideValues; await this.plugin.saveSettings(); });

    if (isCard) {
      const bill = -mine.filter((e) => monthOf(e.date) === monthOf(today)).reduce((s, e) => s + deltaFor(e, acc.name), 0);
      hero.createDiv({ cls: 'fin-hero-label', text: 'Fatura de ' + MONTHS[Number(today.slice(5, 7)) - 1].toLowerCase() });
      hero.createDiv({ cls: 'fin-hero-balance', text: this.money(Math.max(0, bill)) });
      if (acc.limit) {
        const used = Math.max(0, -(balance + future));
        const bar = hero.createDiv({ cls: 'fin-hero-bar' }).createDiv({ cls: 'fin-hero-bar-fill' });
        bar.style.width = Math.min(100, Math.round((used / acc.limit) * 100)) + '%';
        hero.createDiv({ cls: 'fin-hero-sub', text: 'Limite disponível ' + this.money(Math.max(0, acc.limit - used)) + ' de ' + this.money(acc.limit) });
      } else hero.createDiv({ cls: 'fin-hero-sub', text: 'Defina "limite" no frontmatter para ver o disponível.' });
    } else {
      hero.createDiv({ cls: 'fin-hero-label', text: 'Saldo disponível' });
      hero.createDiv({ cls: 'fin-hero-balance' + (balance < 0 ? ' is-neg' : ''), text: this.money(balance) });
      if (future) hero.createDiv({ cls: 'fin-hero-sub', text: 'Previsto com lançamentos futuros: ' + this.money(balance + future) });
    }
  }

  actions(el, acc, isCard) {
    const row = el.createDiv({ cls: 'fin-actions-round' });
    const p = this.plugin;
    const act = (icon, label, fn) => {
      const b = row.createEl('button', { cls: 'fin-round' });
      obsidian.setIcon(b.createSpan({ cls: 'fin-round-icon' }), icon);
      b.createSpan({ cls: 'fin-round-label', text: label });
      b.addEventListener('click', fn);
    };
    if (isCard) {
      act('shopping-cart', 'Compra', () => p.openEntry({ kind: 'despesa', account: acc.name }));
      act('credit-card', 'Parcelar', () => p.openPurchase({ account: acc.name }));
      act('receipt', 'Pagar fatura', () => p.openEntry({ kind: 'transferencia', account: (p.store.accounts.find((a) => a.active && a.type !== 'cartao') || {}).name, to: acc.name, desc: 'Pagamento da fatura' }));
      act('rotate-ccw', 'Estorno', () => p.openEntry({ kind: 'receita', account: acc.name, desc: 'Estorno' }));
    } else {
      act('arrow-down-left', 'Receber', () => p.openEntry({ kind: 'receita', account: acc.name }));
      act('arrow-up-right', 'Pagar', () => p.openEntry({ kind: 'despesa', account: acc.name }));
      act('arrow-left-right', 'Transferir', () => p.openEntry({ kind: 'transferencia', account: acc.name }));
      act('credit-card', 'Parcelar', () => p.openPurchase({ account: acc.name }));
      act('landmark', 'Empréstimo', () => p.openLoan({ account: acc.name }));
    }
    act('file-down', 'Importar', () => p.openImport(acc.name));
  }

  statement(el, acc, mine, today) {
    const box = el.createDiv({ cls: 'fin-statement' });
    const head = box.createDiv({ cls: 'fin-statement-head' });
    const nav = (icon, n) => {
      const b = head.createEl('button', { cls: 'clickable-icon' });
      obsidian.setIcon(b, icon);
      b.addEventListener('click', () => { this.ym = addMonths(this.ym, n); this.render(); });
    };
    nav('chevron-left', -1);
    head.createDiv({ cls: 'fin-statement-title', text: 'Extrato · ' + MONTHS[Number(this.ym.slice(5)) - 1] + ' ' + this.ym.slice(0, 4) });
    nav('chevron-right', 1);

    const month = mine.filter((e) => monthOf(e.date) === this.ym);
    let inc = 0;
    let out = 0;
    for (const e of month) { const d = deltaFor(e, acc.name); if (d > 0) inc += d; else out -= d; }
    const sum = box.createDiv({ cls: 'fin-statement-sum' });
    const chip = (label, v, cls) => { const c = sum.createDiv({ cls: 'fin-sum ' + cls }); c.createDiv({ cls: 'fin-muted', text: label }); c.createDiv({ cls: 'fin-sum-v', text: this.money(v) }); };
    chip('Entradas', inc, 'is-pos');
    chip('Saídas', out, 'is-neg');
    chip('Resultado', inc - out, inc - out >= 0 ? 'is-pos' : 'is-neg');

    if (!month.length) { box.createDiv({ cls: 'fin-empty', text: 'Nenhuma movimentação neste mês.' }); return; }
    // saldo ao fim de cada dia, para mostrar como no extrato do banco
    let run = acc.initial;
    const endOfDay = new Map();
    for (const e of mine) { if (e.date > this.ym + '-31') break; run += deltaFor(e, acc.name); endOfDay.set(e.date, run); }
    const days = [...new Set(month.map((e) => e.date))].sort().reverse();
    for (const day of days) {
      const g = box.createDiv({ cls: 'fin-day' + (day > today ? ' is-future' : '') });
      const dh = g.createDiv({ cls: 'fin-day-head' });
      dh.createSpan({ text: dayLabel(day, today) + (day > today ? ' · previsto' : '') });
      dh.createSpan({ cls: 'fin-muted', text: 'saldo ' + this.money(endOfDay.get(day)) });
      for (const e of month.filter((x) => x.date === day).reverse()) {
        const d = deltaFor(e, acc.name);
        const row = g.createDiv({ cls: 'fin-tx' });
        const ic = row.createDiv({ cls: 'fin-tx-icon ' + (d >= 0 ? 'is-pos' : 'is-neg') });
        obsidian.setIcon(ic, e.to ? 'arrow-left-right' : /^plano:/.test(e.id) ? 'calendar-clock' : d >= 0 ? 'arrow-down-left' : 'arrow-up-right');
        const mid = row.createDiv({ cls: 'fin-tx-mid' });
        mid.createDiv({ cls: 'fin-tx-desc', text: e.desc });
        mid.createDiv({ cls: 'fin-muted', text: e.to ? (d < 0 ? 'para ' + e.to : 'de ' + e.account) : e.category ? '#' + e.category : 'sem categoria' });
        row.createDiv({ cls: 'fin-tx-amount ' + (d >= 0 ? 'is-pos' : ''), text: this.money(d, true) });
        row.addEventListener('click', () => this.plugin.openSource(e));
      }
    }
  }

  plans(el, acc, today) {
    const list = planStatus(this.plugin.store.entries, today).filter((x) => !x.done && x.account === acc.name);
    if (!list.length) return;
    const box = el.createDiv({ cls: 'fin-statement' });
    box.createDiv({ cls: 'fin-statement-title', text: 'Parcelas em aberto' });
    for (const x of list) {
      const row = box.createDiv({ cls: 'fin-tx' });
      obsidian.setIcon(row.createDiv({ cls: 'fin-tx-icon' }), x.loan ? 'landmark' : 'credit-card');
      const mid = row.createDiv({ cls: 'fin-tx-mid' });
      mid.createDiv({ cls: 'fin-tx-desc', text: x.desc });
      mid.createDiv({ cls: 'fin-muted', text: `${x.paid}/${x.n} pagas · próxima ${x.next.date.split('-').reverse().join('/')}` });
      row.createDiv({ cls: 'fin-tx-amount', text: this.money(x.remainingAmount) });
    }
  }
}
