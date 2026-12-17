import { parseMoney } from 'obsidian-kit';
import { formatLine } from '../domain/ledger.js';
import { FormModal } from './form.js';

export class RecurringModal extends FormModal {
  constructor(app, plugin) {
    super(app, plugin, 'Nova recorrência', { kind: 'despesa', day: '5', amount: '', desc: '', account: plugin.settings.defaultAccount, category: '', until: '' });
    this.needsAccount = true;
  }

  fields(el) {
    this.select(el, 'Tipo', 'kind', { despesa: 'Despesa', receita: 'Receita' });
    this.text(el, 'Descrição', 'desc', { focus: true, placeholder: 'Ex.: Aluguel, Salário' });
    this.text(el, 'Valor', 'amount', { decimal: true });
    this.text(el, 'Dia do mês', 'day', { type: 'number' });
    this.select(el, 'Conta', 'account', this.accounts());
    this.text(el, 'Categoria', 'category', { list: this.plugin.store.categories() });
    this.text(el, 'Até (opcional)', 'until', { type: 'month' });
  }

  async save() {
    const v = this.v;
    const c = parseMoney(v.amount);
    const day = parseInt(v.day, 10);
    if (!c) throw new Error('Informe o valor.');
    if (!(day >= 1 && day <= 31)) throw new Error('Dia inválido.');
    if (!v.desc.trim()) throw new Error('Informe a descrição.');
    const line = formatLine({ date: '2000-01-01', amount: v.kind === 'receita' ? Math.abs(c) : -Math.abs(c), desc: v.desc, account: v.account, category: v.category.trim().replace(/^#/, '') })
      .replace('2000-01-01', 'dia ' + day) + (/^\d{4}-\d{2}$/.test(v.until) ? ' | até:' + v.until : '');
    await this.plugin.store.appendLine(this.plugin.store.paths.recurring, line);
    return 'Recorrência adicionada. Use "Gerar recorrentes" para lançar no mês.';
  }
}

export class BudgetModal extends FormModal {
  constructor(app, plugin) {
    super(app, plugin, 'Limite de orçamento', { category: '', amount: '' });
  }

  fields(el) {
    this.text(el, 'Categoria', 'category', { focus: true, list: this.plugin.store.categories() });
    this.text(el, 'Limite mensal', 'amount', { decimal: true, desc: 'Deixe 0 para remover.' });
  }

  async save() {
    const cat = this.v.category.trim().replace(/^#/, '').replace(/\s+/g, '-');
    const c = parseMoney(this.v.amount);
    if (!cat) throw new Error('Informe a categoria.');
    if (c == null) throw new Error('Valor inválido.');
    await this.plugin.store.setBudget(cat, Math.abs(c));
    return 'Orçamento atualizado.';
  }
}
