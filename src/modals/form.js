import * as obsidian from 'obsidian';

// Base dos formulários do plugin: campos declarados em fields(), validação em build().
export class FormModal extends obsidian.Modal {
  constructor(app, plugin, title, values) {
    super(app);
    this.plugin = plugin;
    this.title = title;
    this.v = values;
    this.modalEl.addClass('fin-modal');
  }

  accounts() { return this.plugin.store.accounts.filter((a) => a.active).map((a) => a.name); }

  text(el, name, key, opts = {}) {
    const s = new obsidian.Setting(el).setName(name);
    if (opts.desc) s.setDesc(opts.desc);
    s.addText((t) => {
      if (opts.type) t.inputEl.type = opts.type;
      if (opts.decimal) t.inputEl.inputMode = 'decimal';
      if (opts.placeholder) t.setPlaceholder(opts.placeholder);
      t.setValue(this.v[key] == null ? '' : String(this.v[key])).onChange((x) => { this.v[key] = x; this.changed(); });
      if (opts.list) {
        const id = 'fin-list-' + key;
        const dl = el.createEl('datalist', { attr: { id } });
        for (const c of opts.list) dl.createEl('option', { value: c });
        t.inputEl.setAttr('list', id);
      }
      if (opts.focus) window.setTimeout(() => t.inputEl.focus(), 50);
    });
    return s;
  }

  select(el, name, key, options, rerender) {
    const opts = Array.isArray(options) ? Object.fromEntries(options.map((a) => [a, a])) : options;
    if (!(this.v[key] in opts)) this.v[key] = Object.keys(opts)[0];
    return new obsidian.Setting(el).setName(name).addDropdown((d) => d.addOptions(opts).setValue(this.v[key]).onChange((x) => { this.v[key] = x; if (rerender) this.onOpen(); else this.changed(); }));
  }

  onOpen() {
    const el = this.contentEl;
    el.empty();
    this.titleEl.setText(this.title);
    if (this.needsAccount && !this.accounts().length) { el.createEl('p', { text: 'Cadastre uma conta primeiro.' }); return; }
    this.fields(el);
    this.previewEl = el.createDiv({ cls: 'fin-preview' });
    this.changed();
    new obsidian.Setting(el)
      .addButton((b) => b.setButtonText(this.okText || 'Salvar').setCta().onClick(() => this.submit()))
      .addButton((b) => b.setButtonText('Cancelar').onClick(() => this.close()));
  }

  changed() {
    if (!this.previewEl || !this.preview) return;
    this.previewEl.empty();
    try { this.preview(this.previewEl); } catch (e) { this.previewEl.setText(e.message); }
  }

  async submit() {
    if (this.busy) return;
    this.busy = true;
    try {
      const msg = await this.save();
      if (msg) new obsidian.Notice(msg);
      this.close();
    } catch (e) {
      new obsidian.Notice(e.message);
    } finally { this.busy = false; }
  }

  onClose() { this.contentEl.empty(); }
}
