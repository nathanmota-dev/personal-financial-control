# Estado atual do Personal Financial Control

> Documentação resumida das rotas e funcionalidades disponíveis no app.

## Visão geral

O Personal Financial Control é um app pessoal de controle financeiro que utiliza Next.js, Drizzle, SQLite/Turso, Zod, Tailwind CSS, Shadcn e Recharts.

Atualmente, o app oferece controle de:

- contas financeiras;
- categorias;
- receitas e despesas;
- transferências;
- lançamentos recorrentes;
- orçamento mensal por categoria;
- cartão de crédito, compras, parcelas e faturas;
- saldo projetado;
- investimentos e carteira patrimonial;
- metas financeiras;
- chat lateral com IA (somente leitura), aberto pelo botão flutuante azul no
  canto inferior direito, que responde após login e PIN quando há um provedor
  configurado em Configurações → IA (API key ou servidor Ollama);
- integração local com MCP para consultar referências, administrar lançamentos e
  compras de cartão, categorizá-los e consultar gastos, orçamento e faturas.

O acesso exige login Google com um e-mail autorizado e um PIN de 6 dígitos (veja [Segurança](#segurança)).

Os valores monetários persistidos no banco são criptografados. O app também possui um modo de demonstração em memória, que não altera o banco real.

## Rotas do frontend

### `/`

Página inicial responsável por direcionar o usuário para a área financeira do app.

### `/login` e `/lock`

Login com Google e definição ou digitação do PIN que destrava o app. As demais páginas só abrem com sessão e PIN válidos; sem eles, o app volta para uma dessas telas e retoma o endereço pedido depois. No modo demo não há login nem PIN.

### `/dashboard`

Visão consolidada de uma competência mensal.

Suporta:

- seleção do mês;
- saldo previsto até o fim do mês: saldo atual, mais receitas a receber, menos contas fixas e faturas em aberto, sem a reserva e os investimentos;
- em um mês encerrado, o saldo no último dia; em um mês futuro, a previsão acumulada até o fim dele, por até um ano;
- estimativa dos gastos variáveis, à parte, pela média dos últimos três meses encerrados;
- resultado do mês: receitas, gastos fixos, gastos variáveis, investimentos e sobra;
- contas a pagar, com a opção de marcar como paga e desfazer;
- aviso de contas vencidas sem pagamento reconhecido, que não são descontadas da previsão;
- data dos dados do banco e aviso de itens da sincronização que precisam de atenção;
- evolução financeira dos últimos meses;
- gastos por categoria;
- maiores despesas do mês;
- alerta e atalho para despesas sem categoria.

### `/transactions`

Área de lançamentos e transferências.

Suporta:

- criação, edição e exclusão de lançamentos;
- receitas, despesas, aportes e resgates de investimentos;
- lançamentos pendentes, efetivados ou cancelados;
- competência e data do lançamento;
- associação com conta e categoria;
- despesas sem categoria;
- observações;
- filtros por mês, conta, categoria, status e tipo;
- busca por texto (sem diferenciar acentos nem maiúsculas) e por valor, junto com os filtros e mantida na URL: `45,90` acha esse valor exato e `45` acha de 45,00 a 45,99;
- troca da categoria de vários lançamentos de uma vez (até 200), tudo ou nada;
- estorno: uma receita pode ser marcada como devolução de uma categoria de despesa;
- criação, listagem, edição e exclusão de transferências entre contas;
- tratamento de despesas financiadas por resgate de investimento.

Contas do tipo cartão de crédito não aparecem nessa tela, pois possuem um fluxo próprio.

#### Só este, ou este e os próximos

Trocar a categoria de um registro que veio do banco pergunta se ela vale para **Só este** ou para **Este e os próximos**. Só a segunda opção cria ou atualiza uma regra. Pix e TED começam em **Só este**, porque a mesma pessoa pode pagar por motivos diferentes; o restante começa em **Este e os próximos**. A pergunta também aparece na edição de compras do cartão, na troca em lote e em **Pendências de categoria**.

#### Estornos

- O estorno reduz o gasto da categoria escolhida no mês de competência em que o dinheiro entrou e deixa de contar como receita. O saldo da conta não muda.
- Rendimento continua como receita.
- Quando o estorno é maior que os gastos do mês, a categoria fica com crédito líquido: o total é negativo, e gráficos e percentuais usam só as categorias com gasto positivo.
- O filtro **Despesa** inclui os estornos, **Receita** não, e **Estorno** mostra só eles.
- A sincronização não remove a marca.

#### Fixo ou variável

Uma despesa ligada a uma recorrência, seja gerada, automática ou manual, conta como fixa, inclusive compras no cartão e todas as parcelas delas. Sem recorrência, vale o grupo da categoria. Vínculos dispensados não contam. A regra é a mesma no painel, nos relatórios, nos orçamentos, no chat e no MCP, e vale também para os meses passados.

### `/credit-card`

Área de cartão de crédito organizada por mês da fatura.

Suporta:

- cadastro de cartão nas configurações;
- data de fechamento e vencimento;
- registro de compras à vista ou parceladas;
- cálculo das parcelas e das faturas futuras;
- edição e exclusão de compras;
- ajustes de crédito ou débito;
- gastos por categoria;
- compromissos futuros do cartão;
- comparação entre valor da fatura e disponibilidade mensal;
- registro de pagamento da fatura por uma conta financeira;
- situação de fatura aberta ou paga.
- limite do cartão informado pelo banco pelo Open Finance, dividido entre fatura atual, parcelas futuras (comprometido) e crédito disponível.

### `/budgets`

Orçamento mensal por categoria de despesa.

Suporta:

- um limite por categoria e mês;
- comparação entre o limite e os gastos do mês;
- cópia dos limites do mês anterior, sem substituir os que já existem.

### `/recurring`

Área de lançamentos recorrentes.

Suporta:

- recorrências de receita, despesa e aporte;
- conta, categoria, valor e dia do mês;
- mês inicial e mês final opcional;
- criação, edição, pausa, retomada e encerramento;
- geração dos lançamentos de uma competência;
- proteção contra geração duplicada;
- visualização em calendário mensal;
- resumo de gastos recorrentes por categoria;
- marcação manual de uma despesa como paga, sem lançamento, com a opção de desfazer;
- tolerância de valor e de dias para reconhecer o pagamento, por recorrência.

### `/projected-balance`

Projeção diária do fluxo de caixa.

Suporta:

- períodos predefinidos ou intervalo personalizado;
- filtro por conta;
- reserva mínima configurável na consulta;
- inclusão opcional de cartão, transferências, reserva e investimentos, com os dois últimos desligados por padrão;
- partida do saldo do banco, com a data da leitura, nas contas vinculadas;
- eventos futuros de lançamentos e recorrências;
- visão diária em gráfico, tabela e calendário;
- alertas de saldo abaixo da reserva ou saldo negativo;
- detalhe dos eventos de cada dia;
- simulações temporárias sem persistir novos lançamentos.

### `/net-worth`

Patrimônio líquido no fim de cada mês: contas, mais investimentos, menos faturas em aberto.

- Contas são corrente, poupança e dinheiro, sem **Outras contas próprias**.
- Investimentos usam o histórico de posições. Contas do tipo investimento só contam quando não há posição nem carteira configurada, e a reserva conta uma vez.
- Faturas somam o que não estava pago no dia, inclusive a que está sendo formada, sem as parcelas dos meses seguintes.
- Um mês sem registro de investimento mostra **Sem dados de investimento** e não tem total.

### `/investments`

Visão consolidada da reserva de emergência e da carteira de longo prazo, sem dupla contagem. Sem Open Finance, o saldo projetado por checkpoint, aportes, retiradas e rendimento estimado é a fonte oficial da reserva, configurada em **Configurações > Investimentos**. Com posições vinculadas, a reserva é o valor definido nesta tela sobre o total do banco, e a carteira é o restante.

Suporta:

- divisão do total do banco entre reserva e carteira, com um único valor;
- configuração inicial da carteira;
- patrimônio total, reserva oficial e longo prazo;
- data de referência do saldo;
- taxa mensal esperada;
- projeção da reserva só com a categoria **Reserva de emergência** (ou um apelido como "Reserva"): sem ela, nada é previsto; um aporte mensal salvo no card de projeção substitui as recorrências, e **Usar recorrências** volta ao automático;
- registro de aportes e resgates;
- conciliação do saldo da carteira;
- histórico de contribuições;
- projeção de crescimento dos investimentos.

### `/investments/portfolio`

Carteira exclusivamente de longo prazo. Sem Open Finance, ativos integralmente dedicados à reserva não aparecem aqui; com posições vinculadas, todas aparecem e a reserva é descontada do total.

Suporta:

- cadastro de ativos e posições;
- ticker, instituição, classe e tipo do instrumento;
- ações, FIIs e ETFs com quantidade, preço médio e cotação;
- Tesouro, CDB, LCI e LCA com aplicações, resgates e saldo atual manual;
- finalidades ou “caixinhas” para o patrimônio;
- associação de uma posição a uma ou mais finalidades;
- distribuição da carteira por classe;
- valores alocados, livres e ainda não cadastrados;
- arquivamento de ativos e finalidades;
- atualização automática pela brapi, com cooldown, sucesso parcial e fallback manual;
- histórico diário da posição e da carteira;
- edição e exclusão transacional de operações.

Falhas em um ticker preservam a última cotação e marcam o dado como desatualizado. A atualização automática exige `BRAPI_API_TOKEN`; o intervalo pode ser ajustado por `INVESTMENT_QUOTE_MIN_INTERVAL_MINUTES`.

### `/goals`

Área de metas financeiras.

Suporta:

- criação e edição de metas;
- categorias como moradia, veículo, viagem, educação e emergência;
- valor alvo e data alvo opcional;
- aporte mensal planejado;
- prioridade e cor;
- estados ativa, pausada, concluída e arquivada;
- alocação e liberação manual de recursos;
- contribuições vinculadas a lançamentos financeiros;
- progresso, valor restante e evolução mensal;
- comparação entre recursos alocados e reserva livre.

### `/settings`

Configuração das estruturas básicas do app.

Suporta:

- criação, edição e arquivamento de contas;
- contas corrente, poupança, dinheiro, cartão e investimento;
- saldo inicial;
- conferência do saldo do app com o do banco, por conta vinculada;
- configuração de fechamento e vencimento para cartões;
- criação, edição, arquivamento e exclusão de categorias;
- categorias de receita, despesa fixa, despesa variável e investimento;
- visualização de itens ativos e arquivados.

### `/settings/rules`

Lista, edita e exclui as regras de categoria do Open Finance. A precedência e os limites estão em `open-finance.md`.

### `/settings/history`

Histórico de criações, edições e exclusões de lançamentos, transferências e compras no cartão, com valor anterior, valor novo, data e origem (tela, MCP, Pluggy, importação ou sistema). O conteúdo é gravado criptografado, na mesma transação da mudança. O que a sincronização ou uma importação cria não entra no histórico; o que elas alteram ou excluem, sim.

**Desfazer** funciona para lançamentos e transferências e também fica registrado, então pode ser desfeito. Compras no cartão são só leitura, porque desfazê-las mexeria em parcelas e faturas pagas. O app recusa quando:

- o registro mudou depois, já foi desfeito ou foi substituído;
- a conta, a categoria ou a recorrência não existe mais ou foi arquivada;
- o lançamento é um investimento, tem resgate vinculado ou paga uma fatura.

### Outras telas

- `/predictability`: quanto dá para gastar por dia até o próximo salário;
- `/reports`: relatórios por período, com exportação em CSV (veja [`reports-csv.md`](reports-csv.md));
- `/housing`: contas fixas e lançamentos da casa;
- `/reserve`: reserva de emergência;
- `/calculators`: juros compostos, salário líquido CLT e renda PJ, como simulações que não alteram os registros;
- `/account`: nome exibido no app.

## Rotas da API

As rotas HTTP estão em `app/api`. Parte das operações da interface também utiliza Server Actions e, por isso, nem toda funcionalidade possui um endpoint REST correspondente.

### Contas

| Método | Rota | Função |
| --- | --- | --- |
| `GET` | `/api/accounts` | Lista contas ativas. |
| `POST` | `/api/accounts` | Cria uma conta. |

### Lançamentos

| Método | Rota | Função |
| --- | --- | --- |
| `GET` | `/api/transactions` | Lista lançamentos, com filtro opcional por competência. |
| `POST` | `/api/transactions` | Cria um lançamento. |

### Saldo projetado

| Método | Rota | Função |
| --- | --- | --- |
| `GET` | `/api/projected-balance` | Calcula a projeção usando os filtros enviados pela URL. |

### Importação

| Método | Rota | Função |
| --- | --- | --- |
| `POST` | `/api/import/financial-json` | Importa um JSON agrupado em entradas, gastos fixos, gastos variáveis e investimentos. |

A importação cria a conta e as categorias ausentes quando necessário e evita duplicidades por comparação dos dados do lançamento.

### Cartão de crédito

| Método | Rota | Função |
| --- | --- | --- |
| `GET` | `/api/credit-card/charges` | Lista compras por cartão e/ou mês da fatura. |
| `POST` | `/api/credit-card/charges` | Cria uma compra ou ajuste. |
| `GET` | `/api/credit-card/charges/:id` | Consulta uma compra. |
| `PATCH` | `/api/credit-card/charges/:id` | Atualiza uma compra. |
| `DELETE` | `/api/credit-card/charges/:id` | Exclui uma compra. |
| `GET` | `/api/credit-card/bills` | Lista faturas. |
| `POST` | `/api/credit-card/bills` | Cria ou atualiza os dados de uma fatura. |
| `POST` | `/api/credit-card/bills/:invoiceMonth/payments` | Registra o pagamento de uma fatura. |

### Metas financeiras

| Método | Rota | Função |
| --- | --- | --- |
| `GET` | `/api/goals` | Retorna o painel consolidado de metas. |
| `POST` | `/api/goals` | Cria uma meta. |
| `GET` | `/api/goals/:id` | Retorna os detalhes de uma meta. |
| `PATCH` | `/api/goals/:id` | Atualiza uma meta. |
| `DELETE` | `/api/goals/:id` | Arquiva uma meta. |
| `GET` | `/api/goals/:id/allocations` | Lista as movimentações de alocação da meta. |
| `POST` | `/api/goals/:id/allocations` | Aloca ou libera recursos da meta. |
| `POST` | `/api/goals/:id/contributions` | Registra uma contribuição vinculada a uma conta e categoria. |

### Chat com IA

`POST /api/ai/chat` transmite (streaming) a resposta do modelo configurado em
Configurações → IA, que consulta os dados pelas mesmas ferramentas do MCP, mas
somente as marcadas como leitura (`readOnlyHint`). `GET /api/ai/chat` informa se há
IA configurada e se ela roda na própria máquina. Ambos exigem sessão desbloqueada e ficam indisponíveis no modo demo;
lá o chat abre direto no aviso para configurar um provider de LLM, sem chamar a API.
A conversa existe só na memória do navegador; as perguntas e os dados consultados
são enviados ao provedor escolhido, e um aviso no painel diz isso. Com o Ollama em
um endereço da própria máquina (`localhost`, `127.x.x.x` ou `::1`), o aviso diz que os
dados não saem dela. Outra máquina da rede e os modelos `cloud` do Ollama contam como
externos. As respostas são renderizadas como Markdown
(GFM: negrito, listas, tabelas, código e links) com `react-markdown`, sem HTML cru
nem imagens.

### Sugestão de categorias com IA

Depois de sincronizar o Open Finance, a IA configurada sugere categorias para as
descrições pendentes. Com um provedor externo, o app oculta antes do envio:

- documentos e outros números longos, em qualquer descrição;
- o nome da outra parte em Pix, TED e transferências, que vira `[pessoa]`. Vale também
  para descrições que trazem um CPF ou começam com um primeiro nome comum, porque alguns
  bancos descrevem o Pix só com o nome.

O nome só é mantido quando indica claramente uma empresa: começa com um tipo de
negócio ("Padaria", "Mercado") ou tem `LTDA`, `EIRELI` ou `EPP` antes dos dados do
banco. Na dúvida, é ocultado. Regras suas com nome de pessoa não são enviadas como
exemplo. Um nome incomum, sem CPF e sem nenhuma palavra de transferência, não é
detectado. Com o Ollama na própria máquina, as descrições vão completas. A sugestão
sempre volta para o lançamento original.

### MCP local

O endpoint `POST /api/mcp` disponibiliza um servidor MCP compatível com clientes
como o Codex. Ele aceita somente conexões de loopback e exige o token gerado em
Configurações → MCP, enviado como `Authorization: Bearer`. O app
guarda apenas o hash do token. Sem um token gerado, o endpoint recusa os pedidos.

As ferramentas disponíveis são:

- `list_finance_references`: lista contas e categorias ativas, sem expor saldos;
- `list_transactions` e `get_transaction`: consultam receitas e despesas de
  contas que não são cartão de crédito, com filtros por competência, período,
  texto da descrição e registros sem categoria;
- `create_transaction`, `update_transaction` e `delete_transaction`: administram
  receitas e despesas, com criação idempotente e confirmação literal
  `confirm: true` para exclusões;
- `list_credit_card_charges` e `get_credit_card_charge`: consultam compras e
  ajustes de cartão, com filtros por cartão, fatura, período, texto da descrição e
  compras em "A classificar";
- `create_credit_card_charge`, `update_credit_card_charge` e
  `delete_credit_card_charge`: administram compras, ajustes e parcelas, com
  criação idempotente e confirmação literal para exclusões; trocar só a categoria
  mantém as parcelas e funciona mesmo em fatura paga;
- `list_pending_categories` e `apply_pending_category`: listam os registros
  sincronizados pelo Open Finance que aguardam categoria, agrupados por descrição,
  e categorizam um grupo inteiro de uma vez; a regra para as próximas sincronizações
  só é salva com `categoryScope: "future"`;
- `create_category`: cria uma categoria quando nenhuma existente serve.
- `get_spending_summary`, `get_budget_overview` e `get_credit_card_invoices`:
  consultas somente leitura de gastos por categoria e mês, orçamento do mês e
  totais da fatura, contadas como na tela de relatórios;
- `get_spending_capacity`: saldo projetado até a próxima receita, saldo previsto até o
  fim do mês (o mesmo do painel), orçamento do mês e faturas em aberto, para responder se ainda dá para gastar no mês.

Os comandos usam datas `YYYY-MM-DD`, competências e meses de fatura `YYYY-MM`,
valores inteiros em centavos e UUIDs para contas e categorias. Criações exigem uma
chave de idempotência estável; em importações, cada linha deve ser enviada em uma
chamada separada. O MCP não processa PDFs e não expõe operações para contas,
transferências, investimentos, recorrências, faturas ou pagamentos; de categorias,
permite apenas criar.

A configuração, os contratos completos e o fluxo recomendado de importação estão
em [`docs/mcp.md`](mcp.md).

## Operações disponíveis por Server Actions

Além das APIs, `app/actions/finance.ts` atende as mutações utilizadas diretamente pelas telas.

As ações cobrem:

- contas e categorias;
- lançamentos e transferências;
- compras de cartão;
- recorrências e geração mensal;
- configuração e conciliação de investimentos;
- aportes e resgates;
- ativos da carteira;
- finalidades patrimoniais e suas alocações.

## Modelo financeiro suportado

### Contas

- conta corrente;
- poupança;
- dinheiro;
- cartão de crédito;
- investimento.

### Categorias

- receita;
- despesa fixa;
- despesa variável;
- investimento.

### Lançamentos

- receita;
- despesa;
- aporte de investimento;
- resgate de investimento;
- pendente, efetivado ou cancelado.

### Investimentos

- carteira consolidada;
- posições individuais com valor manual ou cotação de mercado;
- classes de ativo;
- tipos de instrumento;
- finalidades patrimoniais;
- alocações;
- aportes, resgates e reconciliações;
- projeção por taxa mensal esperada.

## Segurança

- Login Google restrito aos e-mails da tabela `authorized_users`, sessão local e PIN. Os detalhes estão em [`sessao-e-pin.md`](sessao-e-pin.md).
- Toda página, arquivo e resposta da API, inclusive as recusas, leva cabeçalhos que impedem abrir o app em um iframe, adivinhar tipos de arquivo e usar câmera, microfone ou localização. A exceção é o redirecionamento automático de um endereço com barra no final, feito pelo Next.js sem conteúdo.
- As páginas usam uma Content-Security-Policy com um código novo a cada resposta: só rodam os scripts do próprio app e os que o login Google carrega. Os estilos embutidos continuam permitidos, porque os gráficos e componentes dependem deles.
- Não há HSTS nem redirecionamento para https, porque o app é servido por http na própria máquina.
- Uma falha inesperada na API devolve um texto fixo. Os detalhes técnicos ficam no log do servidor, sem números nem textos citados.

## Armazenamento e execução

- O banco utiliza o formato SQLite por meio do Drizzle.
- Em uso normal, a aplicação pode acessar um banco remoto no Turso por URL e token.
- O Docker também permite executar o app com um arquivo SQLite persistido em volume local.
- Os valores monetários são armazenados criptografados com uma chave definida no ambiente.
- O modo demo usa dados temporários em memória.

## Limites atuais relevantes

- Não há separação de dados por usuário: todo e-mail autorizado vê e altera os mesmos dados.
- Não há importação visual de OFX ou CSV nem conciliação bancária automática.
- A cotação automática depende de `BRAPI_API_TOKEN`; sem ele, as cotações são informadas à mão.
- Não há cálculo de imposto sobre investimentos nem processamento completo de eventos corporativos. As calculadoras de renda apenas simulam tributos.
- Não há integração direta com corretoras; só posições vinculadas pelo Open Finance são atualizadas pelo banco.
- A integração Open Finance via MeuPluggy conecta bancos, vincula contas e importa os lançamentos de contas correntes e poupanças, separando transferências próprias, pagamentos de fatura e movimentos de investimento, e aprende categorias a partir das suas escolhas. Também importa compras e faturas de cartão e mantém o valor das posições de investimento vinculadas. Consulte `open-finance.md`.
- Não há módulo específico para empréstimos e financiamentos.
