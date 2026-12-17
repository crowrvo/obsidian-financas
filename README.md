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
- Barra de cadastros: despesa, receita, transferência, compra parcelada, empréstimo, recorrência, orçamento, conta, importação.
- Compras parceladas (valor total ou valor da parcela) e empréstimos/financiamentos (taxa % a.m. pela tabela Price ou parcela informada). As parcelas são lançamentos normais com `id:plano:<chave>:<i>/<n>`; o painel mostra o que falta pagar, o próximo vencimento e o comprometimento dos próximos 6 meses.
- Importação OFX/CSV de extratos com deduplicação.
- Nota da conta estilo app de banco (bloco ` ```fin-conta``` `): cartão com saldo (ou fatura e limite no cartão de crédito), ações rápidas, extrato do mês por dia com saldo diário e parcelas em aberto. Frontmatter opcional: `banco`, `cor` (hex), `limite`.
- `app.plugins.plugins.financas.api` (`monthSummary(ym)`, `balances()`) para o Central.

## Desenvolvimento
```
npm install
npm run dev
npm run lint && npm run build && npm test
```
Helpers compartilhados: [`obsidian-kit`](https://github.com/crowrvo/obsidian-kit). Release: `git tag <versão> && git push --tags`.
