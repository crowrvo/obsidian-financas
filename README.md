# Finanças (plugin Obsidian)

Gestor financeiro com os dados no próprio vault, em texto legível.

## Estrutura no vault (`Financas/`, configurável)
| Arquivo | Conteúdo |
|---|---|
| `Contas/<nome>.md` | `type: fin-conta`, `tipo` (corrente, poupanca, cartao, investimento, dinheiro), `saldo_inicial`, `ativa` |
| `Lancamentos/AAAA-MM.md` | uma linha por lançamento |
| `Orcamento.md` | `- categoria: 1.000,00` (limite mensal) |
| `Recorrentes.md` | `- dia 5 \| -1.200,00 \| Aluguel \| [[Conta]] \| #moradia \| até:2027-12` |

Linha de lançamento:
```
- 2026-12-16 | -45,90 | Mercado | [[Nubank]] | #alimentacao
- 2026-12-16 | 500,00 | Reserva | [[Nubank]] > [[Poupança]]      (transferência)
```
Negativo é despesa, positivo é receita. `id:` (opcional) evita duplicar importações e recorrentes.

## Recursos
- Painel: receitas, despesas, resultado e projeção com recorrentes pendentes, patrimônio, saldo por conta, orçamento vs. realizado, despesas por categoria, últimos 6 meses.
- Lançamento rápido com parcelamento, transferências entre contas.
- Importação OFX/CSV de extratos com deduplicação.
- Bloco ` ```fin-conta``` ` na nota da conta: saldo e últimos lançamentos.
- `app.plugins.plugins.financas.api` (`monthSummary(ym)`, `balances()`) para o Central.

## Desenvolvimento
```
npm install
npm run dev
npm run lint && npm run build && npm test
```
Helpers compartilhados: [`obsidian-kit`](https://github.com/crowrvo/obsidian-kit). Release: `git tag <versão> && git push --tags`.
