export const VIEW_TYPE = 'financas-dashboard';

export const ACCOUNT_TYPES = { corrente: 'Conta corrente', digital: 'Conta digital', poupanca: 'Poupança', cartao: 'Cartão de crédito', investimento: 'Investimento', dinheiro: 'Dinheiro' };

export const DEFAULT_SETTINGS = {
  root: 'Financas',
  currency: 'BRL',
  defaultAccount: '',
  openOnStart: false,
  hideValues: false,
};

export function paths(s) {
  const r = s.root.replace(/\/+$/, '');
  return { accounts: r + '/Contas', ledger: r + '/Lancamentos', budget: r + '/Orcamento.md', recurring: r + '/Recorrentes.md' };
}

export const BUDGET_TEMPLATE = '# Orçamento mensal\n\nLimite de gasto por categoria (a categoria é a #tag do lançamento).\n\n- alimentacao: 1.000,00\n- transporte: 400,00\n';
export const RECURRING_TEMPLATE = '# Recorrentes\n\nGerados pelo comando "Gerar lançamentos recorrentes do mês". `até:AAAA-MM` é opcional.\n\n<!-- - dia 5 | -1.200,00 | Aluguel | [[Conta]] | #moradia | até:2027-12 -->\n';
