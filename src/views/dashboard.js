import * as obsidian from 'obsidian';
import { fmtMoney, groupedBars, hBars } from 'obsidian-kit';
import { VIEW_TYPE, ACCOUNT_TYPES } from '../constants.js';
import { addMonths } from '../domain/ledger.js';
import { balances, budgetRows, history, monthSummary } from '../domain/reports.js';
import { dueRecurring } from '../domain/recurring.js';
import { planStatus, upcomingByMonth } from '../domain/plans.js';

const MONTHS = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const ymLabel = (ym) => MONTHS[Number(ym.slice(5)) - 1] + '/' + ym.slice(2, 4);
const kfmt = (c) => (Math.abs(c) >= 100000 ? Math.round(c / 100000) + 'k' : String(Math.round(c / 100)));

export class FinView extends obsidian.ItemView {
  constructor(leaf, plugin) {
    super(leaf);
    this.plugin = plugin;
    this.ym = window.moment().format('YYYY-MM');
  }

  getViewType() { return VIEW_TYPE; }
  getDisplayText() { return 'Finanças'; }
  getIcon() { return 'wallet'; }

  async onOpen() { this.render(); }

  render() {
    const { store, settings } = this.plugin;
    const cur = settings.currency;
    const el = this.contentEl;
    el.empty();
    el.addClass('fin-view');

    const head = el.createDiv({ cls: 'fin-header' });
    const nav = head.createDiv({ cls: 'fin-nav' });
    const btn = (icon, label, fn, parent = nav) => {
      const b = parent.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': label } });
      obsidian.setIcon(b, icon);
      b.addEventListener('click', fn);
      return b;
    };
    btn('chevron-left', 'Mês anterior', () => { this.ym = addMonths(this.ym, -1); this.render(); });
    nav.createEl('h2', { text: ymLabel(this.ym) });
    btn('chevron-right', 'Próximo mês', () => { this.ym = addMonths(this.ym, 1); this.render(); });

    const bar = el.createDiv({ cls: 'fin-quick' });
    const quick = (icon, label, fn, cta) => {
      const b = bar.createEl('button', { cls: cta ? 'mod-cta' : '' });
      obsidian.setIcon(b.createSpan({ cls: 'fin-quick-icon' }), icon);
      b.createSpan({ text: label });
      b.addEventListener('click', fn);
    };
    const p = this.plugin;
    quick('minus-circle', '+ Despesa', () => p.openEntry({ kind: 'despesa' }), true);
    quick('plus-circle', '+ Receita', () => p.openEntry({ kind: 'receita' }));
    quick('arrow-left-right', '+ Transferência', () => p.openEntry({ kind: 'transferencia' }));
    quick('credit-card', '+ Compra parcelada', () => p.openPurchase());
    quick('landmark', '+ Empréstimo', () => p.openLoan());
    quick('repeat', '+ Recorrência', () => p.openRecurring());
    quick('target', '+ Orçamento', () => p.openBudget());
    quick('wallet', '+ Conta', () => p.openAccount());
    quick('file-down', '+ Importar', () => p.openImport());
    quick('calendar-check', 'Gerar recorrentes', () => p.generateRecurring(this.ym));

    const s = monthSummary(store.entries, this.ym);
    const endOfMonth = this.ym + '-31';
    const bal = balances(store.accounts, store.entries, endOfMonth);
    const worth = [...bal.values()].reduce((a, b) => a + b, 0);
    const pending = dueRecurring(store.recurring, this.ym, store.entries);
    const pendingNet = pending.reduce((a, e) => a + (e.to ? 0 : e.amount), 0);

    const kpis = el.createDiv({ cls: 'fin-kpis' });
    const kpi = (label, value, cls, hint) => {
      const k = kpis.createDiv({ cls: 'fin-kpi ' + (cls || '') });
      k.createDiv({ cls: 'fin-kpi-label', text: label });
      k.createDiv({ cls: 'fin-kpi-value', text: value });
      if (hint) k.createDiv({ cls: 'fin-kpi-hint', text: hint });
    };
    kpi('Receitas', fmtMoney(s.income, cur), 'is-pos');
    kpi('Despesas', fmtMoney(s.expense, cur), 'is-neg');
    kpi('Resultado do mês', fmtMoney(s.net, cur), s.net >= 0 ? 'is-pos' : 'is-neg', pending.length ? `projeção com ${pending.length} recorrente(s) pendente(s): ${fmtMoney(s.net + pendingNet, cur)}` : '');
    kpi('Patrimônio', fmtMoney(worth, cur), '', 'saldo de todas as contas no fim do mês');

    const grid = el.createDiv({ cls: 'fin-grid' });
    const card = (title) => { const c = grid.createDiv({ cls: 'fin-card' }); c.createEl('h3', { text: title }); return c; };

    const acc = card('Contas');
    if (!store.accounts.length) acc.createEl('p', { cls: 'fin-muted', text: 'Nenhuma conta. Use "Nova conta".' });
    for (const a of store.accounts.filter((x) => x.active)) {
      const row = acc.createDiv({ cls: 'fin-row is-link' });
      row.createSpan({ text: a.name });
      row.createSpan({ cls: 'fin-muted', text: ACCOUNT_TYPES[a.type] || a.type });
      const v = bal.get(a.name) || 0;
      row.createSpan({ cls: 'fin-amount ' + (v < 0 ? 'is-neg' : ''), text: fmtMoney(v, cur) });
      const edit = row.createEl('button', { cls: 'clickable-icon', attr: { 'aria-label': 'Editar conta' } });
      obsidian.setIcon(edit, 'pencil');
      edit.addEventListener('click', (ev) => { ev.stopPropagation(); this.plugin.openAccountEdit(a); });
      row.addEventListener('click', () => this.app.workspace.getLeaf(false).openFile(a.file));
    }
    btn('plus', 'Nova conta', () => this.plugin.openAccount(), acc);

    const bud = card('Orçamento');
    const rows = budgetRows(store.budget, s);
    if (!rows.length) bud.createEl('p', { cls: 'fin-muted', text: 'Defina limites em ' + store.paths.budget + ' ("- categoria: valor").' });
    for (const r of rows) {
      const row = bud.createDiv({ cls: 'fin-budget' });
      const top = row.createDiv({ cls: 'fin-row' });
      top.createSpan({ text: r.category });
      top.createSpan({ cls: 'fin-amount', text: fmtMoney(r.spent, cur) + ' / ' + fmtMoney(r.limit, cur) });
      const bar = row.createDiv({ cls: 'fin-bar' }).createDiv({ cls: 'fin-bar-fill' + (r.pct > 1 ? ' is-over' : r.pct > 0.8 ? ' is-warn' : '') });
      bar.style.width = Math.min(100, Math.round(r.pct * 100)) + '%';
    }

    const cats = card('Despesas por categoria');
    const catRows = [...s.byCategory].sort((a, b) => b[1] - a[1]).slice(0, 8).map(([name, v]) => ({ name, n: Math.round(v / 100) }));
    if (catRows.length) hBars(cats, catRows, 'Despesas do mês por categoria');
    else cats.createEl('p', { cls: 'fin-muted', text: 'Sem despesas no mês.' });

    const hist = card('Últimos 6 meses');
    const h = history(store.entries, this.ym, 6);
    groupedBars(hist, h.map((x) => ymLabel(x.ym)), [
      { values: h.map((x) => Math.round(x.income / 100)), cls: 'fin-bar-pos', name: 'receitas', fmt: (v) => kfmt(v * 100) },
      { values: h.map((x) => Math.round(x.expense / 100)), cls: 'fin-bar-neg', name: 'despesas', fmt: (v) => kfmt(v * 100) },
    ], 'Receitas e despesas por mês');

    const today = window.moment().format('YYYY-MM-DD');
    const plans = planStatus(store.entries, today).filter((x) => !x.done);
    const pc = card('Parcelas e empréstimos');
    if (!plans.length) pc.createEl('p', { cls: 'fin-muted', text: 'Nada parcelado em aberto.' });
    for (const x of plans) {
      const row = pc.createDiv({ cls: 'fin-budget' });
      const top = row.createDiv({ cls: 'fin-row' });
      obsidian.setIcon(top.createSpan({ cls: 'fin-muted' }), x.loan ? 'landmark' : 'credit-card');
      top.createSpan({ text: x.desc });
      top.createSpan({ cls: 'fin-amount is-neg', text: fmtMoney(x.remainingAmount, cur) });
      row.createDiv({ cls: 'fin-muted', text: `${x.paid}/${x.n} pagas · próxima ${x.next.date.split('-').reverse().join('/')} (${fmtMoney(x.next.amount, cur)}) · ${x.account}` });
      row.createDiv({ cls: 'fin-bar' }).createDiv({ cls: 'fin-bar-fill' }).style.width = Math.round((x.paid / x.n) * 100) + '%';
    }
    if (plans.length) {
      const up = upcomingByMonth(store.entries, addMonths(this.ym, 1), 6);
      groupedBars(pc, [...up.keys()].map(ymLabel), [{ values: [...up.values()].map((v) => Math.round(v / 100)), cls: 'fin-bar-neg', name: 'parcelas', fmt: (v) => kfmt(v * 100) }], 'Parcelas a pagar nos próximos meses');
    }

    const last = card('Lançamentos do mês');
    const month = store.entries.filter((e) => e.date.startsWith(this.ym)).slice(-15).reverse();
    if (!month.length) last.createEl('p', { cls: 'fin-muted', text: 'Nenhum lançamento.' });
    for (const e of month) {
      const row = last.createDiv({ cls: 'fin-row is-link' });
      row.createSpan({ cls: 'fin-muted', text: e.date.slice(8) + '/' + e.date.slice(5, 7) });
      row.createSpan({ text: e.desc });
      row.createSpan({ cls: 'fin-muted', text: e.to ? e.account + ' → ' + e.to : (e.category ? '#' + e.category : e.account) });
      row.createSpan({ cls: 'fin-amount ' + (e.to ? '' : e.amount < 0 ? 'is-neg' : 'is-pos'), text: fmtMoney(e.amount, cur) });
      row.addEventListener('click', () => this.plugin.openSource(e));
    }
  }
}
