import * as obsidian from 'obsidian';

export class FinSettingTab extends obsidian.PluginSettingTab {
  constructor(app, plugin) {
    super(app, plugin);
    this.plugin = plugin;
  }

  display() {
    const el = this.containerEl;
    const p = this.plugin;
    el.empty();
    new obsidian.Setting(el).setName('Pasta raiz').setDesc('Contas, lançamentos mensais, orçamento e recorrentes ficam aqui.')
      .addText((t) => t.setValue(p.settings.root).onChange(async (v) => { p.settings.root = v.trim() || 'Financas'; await p.saveSettings(); }));
    new obsidian.Setting(el).setName('Moeda').setDesc('Código ISO (BRL, USD...).')
      .addText((t) => t.setValue(p.settings.currency).onChange(async (v) => { p.settings.currency = (v.trim() || 'BRL').toUpperCase(); await p.saveSettings(); }));
    new obsidian.Setting(el).setName('Abrir ao iniciar')
      .addToggle((t) => t.setValue(p.settings.openOnStart).onChange(async (v) => { p.settings.openOnStart = v; await p.saveSettings(); }));
  }
}
