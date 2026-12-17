import * as obsidian from 'obsidian';
import { fmtMoney } from 'obsidian-kit';
import { contentId, parseCSV } from '../import/csv.js';
import { parseOFX } from '../import/ofx.js';

export function prepareImport(rows, account, existing, isCsv) {
  const ids = new Set(existing.map((e) => e.id).filter(Boolean));
  const seen = new Map();
  const out = [];
  for (const r of rows) {
    let id = r.id ? 'ofx:' + r.id : '';
    if (!id && isCsv) {
      const base = contentId(r);
      const n = seen.get(base) || 0;
      seen.set(base, n + 1);
      id = contentId(r, n);
    }
    if (id && ids.has(id)) continue;
    out.push({ date: r.date, amount: r.amount, desc: r.desc, account, to: '', category: '', id });
  }
  return out;
}

export class ImportModal extends obsidian.Modal {
  constructor(app, plugin, account) {
    super(app);
    this.plugin = plugin;
    this.account = account;
    this.modalEl.addClass('fin-modal');
    this.rows = null;
  }

  onOpen() {
    const el = this.contentEl;
    const accounts = this.plugin.store.accounts.filter((a) => a.active).map((a) => a.name);
    el.empty();
    this.titleEl.setText('Importar extrato (OFX/CSV)');
    if (!accounts.length) { el.createEl('p', { text: 'Cadastre uma conta primeiro.' }); return; }
    this.account = this.account || accounts[0];
    new obsidian.Setting(el).setName('Conta').addDropdown((d) => d.addOptions(Object.fromEntries(accounts.map((a) => [a, a]))).setValue(this.account).onChange((x) => { this.account = x; this.preview(); }));
    const input = el.createEl('input', { type: 'file', attr: { accept: '.ofx,.csv,.txt' } });
    input.addEventListener('change', async () => {
      const file = input.files && input.files[0];
      if (!file) return;
      const text = await file.text();
      this.isCsv = !/<OFX>|OFXHEADER/i.test(text);
      this.rows = this.isCsv ? parseCSV(text) : parseOFX(text);
      this.preview();
    });
    this.info = el.createDiv({ cls: 'fin-import-info' });
    new obsidian.Setting(el).addButton((b) => { this.btn = b; b.setButtonText('Importar').setCta().setDisabled(true).onClick(() => this.submit()); });
  }

  preview() {
    if (!this.rows || !this.info) return;
    this.list = prepareImport(this.rows, this.account, this.plugin.store.entries, this.isCsv);
    const total = this.list.reduce((s, e) => s + e.amount, 0);
    this.info.setText(`${this.rows.length} no arquivo · ${this.list.length} novos · ${this.rows.length - this.list.length} já importados · saldo dos novos ${fmtMoney(total)}`);
    this.btn.setDisabled(!this.list.length);
  }

  async submit() {
    this.btn.setDisabled(true);
    await this.plugin.store.addEntries(this.list);
    new obsidian.Notice(this.list.length + ' lançamentos importados. Categorize nas notas mensais.');
    this.close();
  }

  onClose() { this.contentEl.empty(); }
}
