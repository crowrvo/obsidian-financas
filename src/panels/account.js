import * as obsidian from 'obsidian';
import { fmtMoney } from 'obsidian-kit';
import { ACCOUNT_TYPES } from '../constants.js';
import { deltaFor } from '../domain/ledger.js';
import { balances } from '../domain/reports.js';

// Bloco ```fin-conta``` na nota da conta: saldo e últimos lançamentos.
export class AccountPanel extends obsidian.MarkdownRenderChild {
  constructor(el, plugin, sourcePath) {
    super(el);
    this.plugin = plugin;
    this.sourcePath = sourcePath;
  }

  onload() {
    this.plugin.panels.add(this);
    this.render();
  }

  onunload() { this.plugin.panels.delete(this); }

  render() {
    const { store, settings } = this.plugin;
    const el = this.containerEl;
    el.empty();
    el.addClass('fin-panel');
    const acc = store.accounts.find((a) => a.file.path === this.sourcePath);
    if (!acc) { el.createEl('p', { cls: 'fin-muted', text: 'Esta nota não está em ' + store.paths.accounts + '.' }); return; }
    const bal = balances([acc], store.entries).get(acc.name) || 0;
    const head = el.createDiv({ cls: 'fin-row' });
    head.createSpan({ cls: 'fin-muted', text: ACCOUNT_TYPES[acc.type] || acc.type });
    head.createSpan({ cls: 'fin-kpi-value ' + (bal < 0 ? 'is-neg' : ''), text: fmtMoney(bal, settings.currency) });
    el.createEl('button', { text: 'Novo lançamento', cls: 'mod-cta' }).addEventListener('click', () => this.plugin.openEntry({ account: acc.name }));
    const list = store.entries.filter((e) => e.account === acc.name || e.to === acc.name).slice(-20).reverse();
    for (const e of list) {
      const row = el.createDiv({ cls: 'fin-row is-link' });
      const d = deltaFor(e, acc.name);
      row.createSpan({ cls: 'fin-muted', text: e.date.split('-').reverse().join('/') });
      row.createSpan({ text: e.desc });
      row.createSpan({ cls: 'fin-amount ' + (d < 0 ? 'is-neg' : 'is-pos'), text: fmtMoney(d, settings.currency) });
      row.addEventListener('click', () => this.plugin.openSource(e));
    }
  }
}
