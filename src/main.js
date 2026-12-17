import * as obsidian from 'obsidian';
import { ACCOUNT_TYPES, DEFAULT_SETTINGS, VIEW_TYPE } from './constants.js';
import { dueRecurring } from './domain/recurring.js';
import { monthSummary, balances } from './domain/reports.js';
import { AccountModal, EntryModal } from './modals/entry.js';
import { ImportModal } from './modals/import.js';
import { AccountPanel } from './panels/account.js';
import { FinSettingTab } from './settings.js';
import { FinStore } from './store.js';
import { FinView } from './views/dashboard.js';

const BUDGET_TEMPLATE = '# Orçamento mensal\n\nLimite de gasto por categoria (a categoria é a #tag do lançamento).\n\n- alimentacao: 1.000,00\n- transporte: 400,00\n';
const RECURRING_TEMPLATE = '# Recorrentes\n\nGerados pelo comando "Gerar lançamentos recorrentes do mês". `até:AAAA-MM` é opcional.\n\n<!-- - dia 5 | -1.200,00 | Aluguel | [[Conta]] | #moradia | até:2027-12 -->\n';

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
  openImport() { new ImportModal(this.app, this).open(); }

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
