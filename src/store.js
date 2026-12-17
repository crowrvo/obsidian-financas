import * as obsidian from 'obsidian';
import { parseMoney, sanitizeName } from 'obsidian-kit';
import { BUDGET_TEMPLATE, RECURRING_TEMPLATE, paths } from './constants.js';
import { formatLine, insertLine, money, monthOf, parseLedger } from './domain/ledger.js';
import { parseBudget } from './domain/reports.js';
import { parseRecurring } from './domain/recurring.js';

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Lê tudo de Financas/ e mantém em memória; as notas são a fonte de verdade.
export class FinStore {
  constructor(plugin) {
    this.plugin = plugin;
    this.app = plugin.app;
    this.entries = [];
    this.accounts = [];
    this.budget = new Map();
    this.recurring = [];
  }

  get paths() { return paths(this.plugin.settings); }

  owns(path) { return path.startsWith(this.plugin.settings.root.replace(/\/+$/, '') + '/'); }

  async load() {
    const p = this.paths;
    const vault = this.app.vault;
    const files = vault.getMarkdownFiles();
    const entries = [];
    for (const f of files.filter((f) => f.path.startsWith(p.ledger + '/'))) entries.push(...parseLedger(await vault.cachedRead(f), f.path));
    entries.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
    this.entries = entries;
    this.accounts = files.filter((f) => f.path.startsWith(p.accounts + '/')).map((f) => {
      const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
      return {
        name: f.basename, file: f, type: fm.tipo || 'corrente', initial: parseMoney(fm.saldo_inicial) || 0, active: fm.ativa !== false,
        bank: fm.banco || '', color: fm.cor || '', limit: parseMoney(fm.limite) || 0,
      };
    }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    for (const a of this.accounts) if (![].concat(((this.app.metadataCache.getFileCache(a.file) || {}).frontmatter || {}).cssclasses || []).includes('fin-conta')) this.ensureClass(a.file, 'fin-conta');
    this.budget = parseBudget(await this.readPath(p.budget), parseMoney);
    this.recurring = parseRecurring(await this.readPath(p.recurring));
  }

  async readPath(path) {
    const f = this.app.vault.getAbstractFileByPath(path);
    return f instanceof obsidian.TFile ? this.app.vault.cachedRead(f) : '';
  }

  categories() {
    const set = new Set([...this.budget.keys()]);
    for (const e of this.entries) if (e.category) set.add(e.category);
    return [...set].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  }

  async ensureFolder(path) {
    const parts = path.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const p = parts.slice(0, i).join('/');
      if (!this.app.vault.getAbstractFileByPath(p)) await this.app.vault.createFolder(p);
    }
  }

  // Agrupa por mês e grava cada nota mensal uma vez.
  async addEntries(list) {
    const byMonth = new Map();
    for (const e of list) {
      const ym = monthOf(e.date);
      if (!byMonth.has(ym)) byMonth.set(ym, []);
      byMonth.get(ym).push(formatLine(e));
    }
    const dir = this.paths.ledger;
    await this.ensureFolder(dir);
    for (const [ym, lines] of byMonth) {
      const path = dir + '/' + ym + '.md';
      let f = this.app.vault.getAbstractFileByPath(path);
      if (!(f instanceof obsidian.TFile)) f = await this.app.vault.create(path, '---\ntype: fin-mes\nmes: ' + ym + '\ncssclasses: [fin-mes]\n---\n\n');
      await this.app.vault.process(f, (c) => lines.reduce((acc, l) => insertLine(acc, l), c));
      await this.ensureClass(f, 'fin-mes');
    }
    await this.load();
  }

  // Notas antigas sem a classe passam a ocultar as propriedades também.
  async ensureClass(f, cls) {
    const fm = (this.app.metadataCache.getFileCache(f) || {}).frontmatter || {};
    const cur = [].concat(fm.cssclasses || []);
    if (cur.includes(cls)) return;
    await this.app.fileManager.processFrontMatter(f, (x) => { x.cssclasses = [...cur, cls]; });
  }

  async createAccount(name, type, initial, extra = {}) {
    const dir = this.paths.accounts;
    await this.ensureFolder(dir);
    const path = dir + '/' + sanitizeName(name) + '.md';
    if (this.app.vault.getAbstractFileByPath(path)) throw new Error('Já existe uma conta com esse nome.');
    const body = ['---', 'type: fin-conta', 'tipo: ' + type, 'saldo_inicial: ' + JSON.stringify((initial / 100).toFixed(2).replace('.', ',')), 'ativa: true', ...(extra.bank ? ['banco: ' + JSON.stringify(extra.bank)] : []), ...(extra.limit ? ['limite: ' + JSON.stringify(money(extra.limit))] : []), 'cssclasses: [fin-conta]', '---', '', '```fin-conta', '```', ''];
    const f = await this.app.vault.create(path, body.join('\n'));
    await this.load();
    return f;
  }

  // Edita a conta existente (frontmatter) e renomeia a nota se o nome mudou (o Obsidian atualiza os [[links]]).
  async updateAccount(acc, name, type, initial, extra = {}) {
    const f = acc.file;
    const clean = sanitizeName(name);
    if (clean !== acc.name) {
      if (this.accounts.some((o) => o.file !== f && o.name.toLowerCase() === clean.toLowerCase())) throw new Error('Já existe uma conta com esse nome.');
      if (this.app.vault.getConfig && this.app.vault.getConfig('alwaysUpdateLinks') === false) new obsidian.Notice('Atualização automática de links desligada: lançamentos que apontam para "' + acc.name + '" podem ficar órfãos.');
      const path = this.paths.accounts + '/' + clean + '.md';
      if (clean.toLowerCase() === acc.name.toLowerCase()) await this.app.fileManager.renameFile(f, this.paths.accounts + '/' + clean + '-tmp-' + Date.now() + '.md');
      await this.app.fileManager.renameFile(f, path);
    }
    await this.app.fileManager.processFrontMatter(f, (x) => {
      x.tipo = type;
      x.saldo_inicial = (initial / 100).toFixed(2).replace('.', ',');
      if (extra.bank) x.banco = extra.bank; else delete x.banco;
      if (type === 'cartao' && extra.limit) x.limite = money(extra.limit); else delete x.limite;
    });
    await this.load();
    return f;
  }

  async ensureNote(path, content) {
    if (this.app.vault.getAbstractFileByPath(path)) return;
    await this.ensureFolder(path.split('/').slice(0, -1).join('/'));
    await this.app.vault.create(path, content);
  }

  async appendLine(path, line) {
    await this.ensureNote(path, path === this.paths.budget ? BUDGET_TEMPLATE : RECURRING_TEMPLATE);
    const f = this.app.vault.getAbstractFileByPath(path);
    await this.app.vault.process(f, (c) => c.replace(/\s*$/, '\n') + line + '\n');
    await this.load();
  }

  // Troca a linha da categoria em Orcamento.md (0 remove).
  async setBudget(category, cents) {
    const path = this.paths.budget;
    await this.ensureNote(path, BUDGET_TEMPLATE);
    const f = this.app.vault.getAbstractFileByPath(path);
    const re = new RegExp('^\\s*[-*]\\s+#?' + escapeRe(category) + '\\s*:.*$', 'm');
    const line = '- ' + category + ': ' + money(cents);
    await this.app.vault.process(f, (c) => {
      if (re.test(c)) return cents ? c.replace(re, line) : c.replace(re, '').replace(/\n{3,}/g, '\n\n');
      return cents ? c.replace(/\s*$/, '\n') + line + '\n' : c;
    });
    await this.load();
  }
}
