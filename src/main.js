import * as obsidian from 'obsidian';
import { ACCOUNT_TYPES, BUDGET_TEMPLATE, DEFAULT_SETTINGS, RECURRING_TEMPLATE, VIEW_TYPE } from './constants.js';
import { dueRecurring } from './domain/recurring.js';
import { monthSummary, balances } from './domain/reports.js';
import { AccountModal, EntryModal } from './modals/entry.js';
import { ImportModal } from './modals/import.js';
import { LoanModal, PurchaseModal } from './modals/plans.js';
import { BudgetModal, RecurringModal } from './modals/rules.js';
import { AccountPanel } from './panels/account.js';
import { FinSettingTab } from './settings.js';
import { FinStore } from './store.js';
import { FinView } from './views/dashboard.js';


export default class FinancasPlugin extends obsidian.Plugin {
  async onload() {
    this.settings = Object.assign({}, DEFAULT_SETTINGS, await this.loadData());
    this.store = new FinStore(this);
    this.panels = new Set();
    // API lida pelo Central (KPI no dashboard) sem dependência forte entre os plugins.
    this.api = {
      monthSummary: (ym) => monthSummary(this.store.entries, ym),
      balances: () => balances(this.store.accounts, this.store.entries),
    };

    this.registerView(VIEW_TYPE, (leaf) => new FinView(leaf, this));
    this.registerMarkdownCodeBlockProcessor('fin-conta', (src, el, ctx) => ctx.addChild(new AccountPanel(el, this, ctx.sourcePath)));
    this.addRibbonIcon('wallet', 'Abrir Finanças', () => this.activateView());
    this.addCommand({ id: 'open', name: 'Abrir painel', callback: () => this.activateView() });
    this.addCommand({ id: 'new-entry', name: 'Novo lançamento', callback: () => this.openEntry() });
    this.addCommand({ id: 'new-purchase', name: 'Nova compra parcelada', callback: () => this.openPurchase() });
    this.addCommand({ id: 'new-loan', name: 'Novo empréstimo / financiamento', callback: () => this.openLoan() });
    this.addCommand({ id: 'new-recurring', name: 'Nova recorrência', callback: () => this.openRecurring() });
    this.addCommand({ id: 'set-budget', name: 'Definir limite de orçamento', callback: () => this.openBudget() });
    this.addCommand({ id: 'new-account', name: 'Nova conta', callback: () => this.openAccount() });
    this.addCommand({ id: 'import', name: 'Importar extrato (OFX/CSV)', callback: () => this.openImport() });
    this.addCommand({ id: 'recurring', name: 'Gerar lançamentos recorrentes do mês', callback: () => this.generateRecurring(window.moment().format('YYYY-MM')) });
    this.addSettingTab(new FinSettingTab(this.app, this));

    const reload = obsidian.debounce(() => this.reload(), 400, true);
    const touch = (f, old) => { if ((f && this.store.owns(f.path)) || (old && this.store.owns(old))) reload(); };
    for (const ev of ['modify', 'create', 'delete']) this.registerEvent(this.app.vault.on(ev, (f) => touch(f)));
    this.registerEvent(this.app.vault.on('rename', (f, old) => touch(f, old)));
    this.registerEvent(this.app.metadataCache.on('changed', (f) => touch(f)));

    this.app.workspace.onLayoutReady(async () => {
      await this.reload();
      if (this.settings.openOnStart) this.activateView();
    });
  }

  async saveSettings() {
    await this.saveData(this.settings);
    await this.reload();
  }

  async reload() {
    await this.store.load();
    for (const leaf of this.app.workspace.getLeavesOfType(VIEW_TYPE)) if (leaf.view instanceof FinView) leaf.view.render();
    for (const p of this.panels) p.render();
  }

  async activateView() {
    const ws = this.app.workspace;
    let leaf = ws.getLeavesOfType(VIEW_TYPE)[0];
    if (!leaf) {
      leaf = ws.getLeaf(true);
      await leaf.setViewState({ type: VIEW_TYPE, active: true });
    }
    ws.revealLeaf(leaf);
  }

  openEntry(pre) { new EntryModal(this.app, this, pre).open(); }
  openImport(account) { new ImportModal(this.app, this, account).open(); }
  openPurchase(pre) { new PurchaseModal(this.app, this, pre).open(); }
  openLoan(pre) { new LoanModal(this.app, this, pre).open(); }
  openRecurring() { new RecurringModal(this.app, this).open(); }
  openBudget() { new BudgetModal(this.app, this).open(); }

  openAccountEdit(acc) { new AccountModal(this.app, this, ACCOUNT_TYPES, acc).open(); }

  async openAccount() {
    const p = this.store.paths;
    await this.store.ensureNote(p.budget, BUDGET_TEMPLATE);
    await this.store.ensureNote(p.recurring, RECURRING_TEMPLATE);
    new AccountModal(this.app, this, ACCOUNT_TYPES).open();
  }

  async openSource(e) {
    const f = this.app.vault.getAbstractFileByPath(e.source);
    if (!(f instanceof obsidian.TFile)) return;
    const leaf = this.app.workspace.getLeaf(false);
    await leaf.openFile(f, { eState: { line: e.line } });
  }

  async generateRecurring(ym) {
    const list = dueRecurring(this.store.recurring, ym, this.store.entries);
    if (!list.length) { new obsidian.Notice('Nenhum recorrente pendente em ' + ym + '.'); return; }
    await this.store.addEntries(list);
    new obsidian.Notice(list.length + ' recorrente(s) lançado(s) em ' + ym + '.');
  }
}
