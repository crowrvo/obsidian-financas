export const VIEW_TYPE = 'financas-dashboard';

export const ACCOUNT_TYPES = { corrente: 'Conta corrente', poupanca: 'Poupança', cartao: 'Cartão de crédito', investimento: 'Investimento', dinheiro: 'Dinheiro' };

export const DEFAULT_SETTINGS = {
  root: 'Financas',
  currency: 'BRL',
  defaultAccount: '',
  openOnStart: false,
};

export function paths(s) {
  const r = s.root.replace(/\/+$/, '');
  return { accounts: r + '/Contas', ledger: r + '/Lancamentos', budget: r + '/Orcamento.md', recurring: r + '/Recorrentes.md' };
}
