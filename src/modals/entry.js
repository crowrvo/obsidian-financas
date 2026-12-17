import * as obsidian from 'obsidian';
import { parseMoney } from 'obsidian-kit';

const KINDS = { despesa: 'Despesa', receita: 'Receita', transferencia: 'Transferência' };

export class EntryModal extends obsidian.Modal {
  constructor(app, plugin, pre = {}) {
    super(app);
    this.plugin = plugin;
    this.modalEl.addClass('fin-modal');
    const today = window.moment().format('YYYY-MM-DD');
    this.v = Object.assign({ kind: 'despesa', date: today, amount: '', desc: '', account: plugin.settings.defaultAccount, to: '', category: '' }, pre);
  }

  onOpen() {
    const { contentEl: el } = this;
    const store = this.plugin.store;
    const accounts = store.accounts.filter((a) => a.active).map((a) => a.name);
    el.empty();
    this.titleEl.setText('Novo lançamento');
    if (!accounts.length) {
      el.createEl('p', { text: 'Cadastre uma conta primeiro (comando "Finanças: Nova conta").' });
      return;
    }
    if (!accounts.includes(this.v.account)) this.v.account = accounts[0];
    const set = (k) => (x) => { this.v[k] = x; };
    new obsidian.Setting(el).setName('Tipo').addDropdown((d) => d.addOptions(KINDS).setValue(this.v.kind).onChange((x) => { this.v.kind = x; this.onOpen(); }));
    new obsidian.Setting(el).setName('Data').addText((t) => { t.inputEl.type = 'date'; t.setValue(this.v.date).onChange(set('date')); });
    new obsidian.Setting(el).setName('Valor').addText((t) => {
      t.setPlaceholder('0,00').setValue(this.v.amount).onChange(set('amount'));
      t.inputEl.inputMode = 'decimal';
      window.setTimeout(() => t.inputEl.focus(), 50);
    });
    new obsidian.Setting(el).setName('Descrição').addText((t) => t.setValue(this.v.desc).onChange(set('desc')));
    const accOpts = Object.fromEntries(accounts.map((a) => [a, a]));
    new obsidian.Setting(el).setName(this.v.kind === 'transferencia' ? 'De' : 'Conta').addDropdown((d) => d.addOptions(accOpts).setValue(this.v.account).onChange(set('account')));
    if (this.v.kind === 'transferencia') {
      if (!this.v.to || this.v.to === this.v.account) this.v.to = accounts.find((a) => a !== this.v.account) || '';
      new obsidian.Setting(el).setName('Para').addDropdown((d) => d.addOptions(accOpts).setValue(this.v.to).onChange(set('to')));
    } else {
      new obsidian.Setting(el).setName('Categoria').addText((t) => {
        t.setValue(this.v.category).onChange(set('category'));
        const id = 'fin-cats';
        const dl = el.createEl('datalist', { attr: { id } });
        for (const c of store.categories()) dl.createEl('option', { value: c });
        t.inputEl.setAttr('list', id);
      });
    }
    new obsidian.Setting(el)
      .addButton((b) => b.setButtonText('Salvar').setCta().onClick(() => this.submit()))
      .addButton((b) => b.setButtonText('Cancelar').onClick(() => this.close()));
    el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.isComposing && e.target.tagName === 'INPUT') this.submit(); });
  }

  build() {
    const v = this.v;
    const cents = parseMoney(v.amount);
    if (!cents) throw new Error('Informe um valor.');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date)) throw new Error('Data inválida.');
    const abs = Math.abs(cents);
    const category = v.category.trim().replace(/^#/, '');
    if (v.kind === 'transferencia') {
      if (!v.to || v.to === v.account) throw new Error('Escolha contas diferentes.');
      return [{ date: v.date, amount: abs, desc: v.desc || 'Transferência', account: v.account, to: v.to, category: '', id: '' }];
    }
    const desc = v.desc.trim() || (v.kind === 'receita' ? 'Receita' : 'Despesa');
    return [{ date: v.date, amount: v.kind === 'receita' ? abs : -abs, desc, account: v.account, to: '', category, id: '' }];
  }

  async submit() {
    if (this.busy) return;
    let list;
    try { list = this.build(); } catch (e) { new obsidian.Notice(e.message); return; }
    this.busy = true;
    try {
      await this.plugin.store.addEntries(list);
      this.plugin.settings.defaultAccount = this.v.account;
      await this.plugin.saveSettings();
      new obsidian.Notice('Lançamento salvo.');
      this.close();
    } finally { this.busy = false; }
  }

  onClose() { this.contentEl.empty(); }
}

export class AccountModal extends obsidian.Modal {
  constructor(app, plugin, types, acc) {
    super(app);
    this.plugin = plugin;
    this.types = types;
    this.acc = acc || null;
    this.modalEl.addClass('fin-modal');
    const fmt = (c) => (c / 100).toFixed(2).replace('.', ',');
    this.v = acc
      ? { name: acc.name, type: acc.type, initial: fmt(acc.initial), bank: acc.bank, limit: acc.limit ? fmt(acc.limit) : '' }
      : { name: '', type: 'corrente', initial: '0', bank: '', limit: '' };
  }

  onOpen() {
    const el = this.contentEl;
    el.empty();
    this.titleEl.setText(this.acc ? 'Editar conta' : 'Nova conta');
    new obsidian.Setting(el).setName('Nome').addText((t) => { t.setValue(this.v.name).onChange((x) => { this.v.name = x; }); window.setTimeout(() => t.inputEl.focus(), 50); });
    new obsidian.Setting(el).setName('Banco / instituição').addText((t) => t.setValue(this.v.bank).onChange((x) => { this.v.bank = x; }));
    new obsidian.Setting(el).setName('Tipo').addDropdown((d) => d.addOptions(this.types).setValue(this.v.type).onChange((x) => { this.v.type = x; this.onOpen(); }));
    if (this.v.type === 'cartao') new obsidian.Setting(el).setName('Limite').addText((t) => t.setValue(this.v.limit).onChange((x) => { this.v.limit = x; }));
    new obsidian.Setting(el).setName('Saldo inicial').addText((t) => t.setValue(this.v.initial).onChange((x) => { this.v.initial = x; }));
    new obsidian.Setting(el).addButton((b) => b.setButtonText(this.acc ? 'Salvar' : 'Criar').setCta().onClick(() => this.submit()));
  }

  async submit() {
    const name = this.v.name.trim();
    const initial = parseMoney(this.v.initial);
    if (!name) { new obsidian.Notice('Informe o nome.'); return; }
    if (initial == null) { new obsidian.Notice('Saldo inicial inválido.'); return; }
    try {
      const extra = { bank: this.v.bank.trim(), limit: parseMoney(this.v.limit) || 0 };
      if (this.acc) {
        await this.plugin.store.updateAccount(this.acc, name, this.v.type, initial, extra);
        new obsidian.Notice('Conta atualizada.');
        this.close();
        return;
      }
      const f = await this.plugin.store.createAccount(name, this.v.type, initial, extra);
      this.close();
      this.app.workspace.getLeaf(false).openFile(f);
    } catch (e) { new obsidian.Notice(e.message); }
  }

  onClose() { this.contentEl.empty(); }
}
