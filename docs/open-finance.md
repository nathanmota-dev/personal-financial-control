# Open Finance via MeuPluggy

A integração conecta bancos pelo MeuPluggy, vincula cada conta remota a uma conta local e importa os lançamentos de contas correntes e poupanças, as compras de cartão e as faturas, com o vínculo dos pagamentos. Também mantém o valor atual das posições de investimento vinculadas, sem reconstruir o histórico de operações.

## Configurar

O passo a passo está em [Conectar seus bancos](../README.md#conectar-seus-bancos-open-finance). Sem `PLUGGY_CLIENT_ID` e `PLUGGY_CLIENT_SECRET`, a aba explica o que falta e o restante do app funciona normalmente.

## Vínculos

- Um cartão só pode ser vinculado a uma conta local de crédito; uma conta bancária, a uma conta corrente ou poupança.
- A data de corte define o primeiro dia considerado nas importações. Defina uma vez e evite alterá-la depois, pois a janela de histórico disponível avança com o tempo.
- Um vínculo desativado é ignorado pela sincronização e pode ser reativado.

## Identidade do titular

Em **Configurações > Open Finance**, informe os nomes completos e o CPF do titular e, se quiser, uma conta em **Outras contas próprias**. Esses dados ficam criptografados e o CPF nunca é devolvido por inteiro à tela.

## Classificação dos lançamentos

Cada lançamento novo recebe uma classificação, nesta ordem:

| Classificação | Regra | Resultado |
|---|---|---|
| Transferência própria | Pagador e recebedor são o titular, primeiro por CPF e depois por nome completo. Sem dados das partes, o nome completo na descrição | Uma transferência, sem receita nem despesa |
| Pagamento de fatura | Débito com `PAGAMENTO` seguido de `FATURA` na descrição | Nenhum lançamento, apenas o registro para o vínculo com a fatura |
| Aporte ou resgate | `operationType` de resgate ou de saldo reservado, ou `APLICACAO` e `RESGATE` na descrição quando o tipo é `OUTROS` ou vazio | Movimento de investimento na categoria padrão, sem reduzir posições |
| Comum | Todos os demais, incluindo rendimentos creditados na conta | Receita ou despesa, conforme `type` |

- Bastar um lado com o titular não prova nada, porque o banco preenche o lado dele em quase todos os lançamentos. Por isso os dois lados precisam corresponder.
- Um nome só corresponde por inteiro: `JOAO SILVA` não reconhece `JOAO SILVA SANTOS`.
- Quando só a outra parte parece ser o titular, o lançamento entra como comum e aparece em **Itens que precisam de atenção**.
- Transferências entre duas contas vinculadas viram um único registro, pareadas por valor e por uma janela de 3 dias, porque um Pix feito no fim de semana ou feriado só é lançado por um dos bancos no dia útil seguinte. Sem o outro lado, usam **Outras contas próprias**. Se o outro lado chegar depois, a transferência é corrigida para a conta real. Sem essa conta configurada, a transferência aguarda em **Itens que precisam de atenção**.
- Transferências e pagamentos de fatura pendentes aguardam a confirmação do banco.
- Uma transferência editada na tela nunca é sobrescrita nem duplicada pela sincronização: só a conta do outro lado é corrigida quando ele chega e você não a mudou. Uma transferência excluída não volta, mesmo que o outro lado chegue depois.

## Categorias aprendidas

A categoria é aprendida com as suas escolhas, sem usar o campo `category` da Pluggy, que é exclusivo do plano Pro.

- Ao mudar a categoria de um lançamento ou compra importados, você escolhe entre **Só este** e **Este e os próximos**. Só a segunda opção grava uma regra para a descrição normalizada e o sentido (receita ou despesa) e aplica a categoria aos registros iguais ainda sem categoria. Pix e TED começam em **Só este**, então nunca viram regra sem uma escolha sua. A mudança e a regra são gravadas juntas.
- A descrição normalizada fica em maiúsculas e sem acentos, parcelas (`PARC 03/05`, `3/5`), datas e números longos. Regras de receita e de despesa não colidem.
- Uma nova sincronização usa a regra ao criar o registro. Uma categoria escolhida por você nunca é sobrescrita, e lançamentos criados manualmente não geram nem recebem regras.
- Lançamentos bancários sem regra ficam sem categoria. Compras no cartão exigem categoria e usam **A classificar**, um grupo variável tratado como sem categoria no aviso do painel, no filtro de lançamentos e nos totais de fixos e variáveis.
- Em **Configurações > Open Finance > Pendências de categoria**, cada descrição pendente aparece uma vez, com ocorrências e total. **Aplicar categoria** vale para todos os registros pendentes iguais, inclusive compras de faturas já pagas, porque somente a categoria muda. A regra só é criada com **Este e os próximos**.
- Em **Configurações > Regras de categoria** você lista, edita e exclui as regras. Editar vale para os próximos registros e para os que ainda estão pendentes; excluir não muda o que já foi categorizado. O sentido de uma regra não muda.
- Uma regra compara de dois jeitos: **Igual**, com a descrição normalizada inteira, ou **Contém**, com um trecho dela. As regras aprendidas são **Igual**. Um texto de **Contém** precisa ter pelo menos 3 letras ou números e não pode ter só palavras genéricas, como "pix" ou "compra".
- Precedência: **Igual** vale antes de **Contém**. Entre as que contêm, vale a de texto mais longo; em caso de empate, a primeira em ordem alfabética.
- Uma regra cuja categoria foi arquivada ou mudou de grupo é ignorada. Enquanto existir uma regra, a categoria não pode ser excluída.

## Nova sincronização

- Datas são convertidas para `America/Sao_Paulo`, e registros anteriores à data de corte são ignorados.
- Um lançamento existente só recebe o que pertence ao banco: status e, enquanto pendente, valor e data. Categoria, notas e descrição nunca são sobrescritas.
- Se a Pluggy recriar um pendente com outro `id`, o lançamento confirmado assume a linha local com mesma conta, tipo e valor, em uma janela de 3 dias.
- Um pendente que some da Pluggy é cancelado e volta se reaparecer.

### Correções do banco em lançamentos confirmados

O app guarda, no histórico de importação, o valor, a data e a conta que o banco informou para cada lançamento. Se o banco mudar o valor ou a data depois, ou deixar de informar o lançamento, a diferença aparece em **Itens que precisam de atenção**. Nada é alterado nem apagado automaticamente, porque você pode ter editado o lançamento.

- A comparação é com o que o banco informou antes, então uma edição sua não aparece como correção do banco.
- O aviso se repete a cada sincronização até o lançamento ficar com o valor e a data do banco, ser excluído ou cancelado, ou o banco voltar atrás.
- Um lançamento só é dado como não informado quando a conta foi lida por inteiro, a conexão está com status `UPDATED` e a data que o banco informou não é anterior à data de corte. Uma correção que leva a data para antes do corte também aparece assim, porque o lançamento sai do período lido.
- Uma transferência entre contas vinculadas gera um único aviso por diferença. A data comparada é a do débito, que é a gravada no app. O aviso acaba quando você deixa a transferência com o valor e a data do banco, quando a exclui ou quando o banco volta atrás.
- As correções ocupam só o espaço que os outros itens deixam na lista de 50. A contagem no resumo é sempre completa.
- Lançamentos importados antes deste controle passam a ser acompanhados na primeira sincronização. Nela, uma diferença só é informada em lançamentos comuns que nunca foram editados; nos demais, não há como separar a correção do banco de uma edição sua.
- Compras no cartão seguem as regras próprias, abaixo.

## Compras no cartão

Um cartão precisa estar vinculado a uma conta local de crédito com dia de fechamento. Caso contrário, o vínculo é ignorado e o motivo aparece nas falhas da sincronização.

| Registro no cartão | Resultado |
|---|---|
| Valor positivo | Compra ou parcela |
| Valor negativo com `PAGAMENTO_FATURA` ou descrição iniciada por `PAGAMENTO` | Nenhuma compra, apenas o registro para o vínculo com a fatura |
| Demais valores negativos | Estorno, que reduz a fatura |

- Compras em moeda estrangeira usam `amountInAccountCurrency`. Sem esse campo, a compra não é importada e aparece em **Itens que precisam de atenção**.
- A Pluggy devolve uma transação por parcela, sem identificador comum. As parcelas são agrupadas por descrição normalizada, valor e número de parcelas, com tolerância de até 1 centavo por parcela restante, porque alguns bancos colocam todo o resto na primeira.
- Cada parcela guarda o valor e o mês de fatura informados pelo banco, inclusive quando é antecipada para uma fatura anterior. Uma parcela já gravada acompanha o banco até a fatura ser paga.
- As compras do cartão são lidas sem filtro de data e selecionadas pelo mês da fatura, para que parcelas de compras feitas antes do corte não se percam.
- O mês da fatura vem da fatura da parcela (mês de `dueDate`). Sem fatura, como em pendentes, vem do dia de fechamento. A primeira fatura é esse mês menos as parcelas anteriores, e duas compras iguais no mesmo mês continuam separadas.
- A compra recebe uma categoria das regras aprendidas ou **A classificar**. Categoria, notas e descrição editadas são mantidas nas próximas sincronizações.
- Com todas as parcelas, o total é a soma delas. Com parte delas, o total é reconstruído pela regra de arredondamento, em que os centavos extras ficam nas primeiras parcelas. Quando as parcelas recebidas não bastam para provar o valor exato, a diferença possível aparece em **Itens que precisam de atenção**.
- A data da compra vem de `purchaseDate` ou da parcela 1. Sem nenhuma delas, usa o fechamento da primeira fatura e registra nas notas que a data é aproximada, até a data real chegar.
- Uma nova entrega da mesma compra atualiza o registro existente. Compra em fatura paga não é alterada e aparece no resumo.
- Compras cujas faturas terminam antes do mês da data de corte são ignoradas. Compras iniciadas antes, com parcelas dentro da janela, são importadas por inteiro.
- Uma compra só com registros pendentes que a Pluggy recria confirmada com outro `id` assume a compra local de mesmo valor e parcelas, em uma janela de 3 dias. Se sumir da Pluggy, é removida e volta se reaparecer.

## Faturas e pagamentos

As faturas são importadas depois das compras, e cada fatura vira uma linha por cartão e mês, o mês de `dueDate`.

- A fatura anterior informa o saldo anterior, e os pagamentos da fatura com data antes de `billClosingDate` entram como pagamentos antes do fechamento.
- O banco lista na fatura o que foi pago além do total dela. Esse excedente é um pagamento antes do fechamento da fatura seguinte.
- A primeira fatura não tem uma anterior para listar o que foi antecipado. Os pagamentos de fatura na conta antes da data de corte contam somente quando explicam toda a diferença.
- Fatura com total zero ou negativo não é importada e aparece em **Itens que precisam de atenção**.
- Fatura paga nunca é reescrita. Se o banco mudar o total ou o vencimento, a diferença é apenas informada.

A conferência de cada fatura usa `total = compras importadas + saldo anterior não pago - pagamentos antes do fechamento`. IOF e encargos já chegam como registros do cartão, por isso `financeCharges` não é somado. O resumo da sincronização mostra cada fatura como **Conferida**, **Com diferença** ou **Pagamento não vinculado**. Faturas anteriores ao mês da data de corte são gravadas, mas não comparadas.

Cada pagamento de fatura na conta corrente é procurado primeiro em `payments` das faturas, com mesmo valor e até 3 dias de distância, e depois em `totalAmount`, com até 15 dias do vencimento.

| Situação | Resultado |
|---|---|
| Na fatura, a partir do fechamento | `settlement`. Quando os pagamentos atingem o total, a fatura fica paga e trava as compras |
| Antes do fechamento | `pre_statement` |
| Além do total da fatura | `pre_statement` da fatura seguinte |
| Sem fatura, com um único cartão vinculado | `unlinked`, informado para revisão |
| Fatura já paga | `unlinked`, informado para revisão |
| Mais de um cartão possível | Nada é registrado, e o caso aparece para revisão até só um corresponder |

- O pagamento é sempre um registro de `credit_card_bill_payments` com uma única transação, e por isso fica fora das despesas.
- Um pagamento já lançado manualmente, com mesma conta, valor e até 3 dias de distância, é reaproveitado.
- Um pagamento listado na fatura sem lançamento em conta vinculada só é informado, sem criar transação. A fatura continua em aberto.
- Enquanto um cartão ou uma conta não puder ser lido, os pagamentos sem correspondência aguardam a próxima sincronização.

- Um pagamento `unlinked` volta a aparecer em **Itens que precisam de atenção** a cada sincronização, por 30 dias.

## Saldo do banco

A cada sincronização, o app guarda o saldo que a Pluggy informa para cada conta corrente ou poupança vinculada (`balance`) e a data da leitura (`updatedAt`), com a criptografia por campo. Cartões ficam de fora.

- **Configurações > Contas** mostra, por conta, o saldo do **App**, o do **Banco**, a **Diferença** e a data da leitura. É só uma conferência: nada é ajustado.
- O saldo do app é calculado na mesma data da leitura, para um lançamento posterior não aparecer como diferença. No dia da leitura, conta o que já estava no app quando ela foi gravada.
- Se o banco não informar o saldo, a última leitura continua valendo. Sem nenhuma leitura, a conta avisa que o banco ainda não informou, em vez de mostrar zero.
- O **Saldo previsto** e o **Saldo Projetado** partem desse saldo e somam o que foi lançado depois da leitura. Contas sem leitura usam o saldo calculado pelos lançamentos.
- A conta de **Outras contas próprias** só recebe transferências e fica fora de todos os totais.

O painel mostra a data dos dados do banco, em destaque quando são mais antigos que ontem, e avisa enquanto a última sincronização tiver itens que precisam de atenção, com um atalho para eles.

## Pagamento das recorrências

Em conta vinculada, o lançamento importado paga a recorrência quando o par é único e está dentro da tolerância: 10% de diferença de valor e 7 dias da data, por padrão. Cada recorrência pode ter a própria tolerância, no formulário dela.

- Uma conta fixa vencida sem pagamento reconhecido aparece como aviso no painel e **não** é descontada do saldo previsto, porque o banco pode levar cerca de dois dias para informar.
- **Marcar como paga** tira a conta da previsão sem criar lançamento, e pode ser desfeito. Quando o lançamento real chega, ele é vinculado à recorrência e toma o lugar da marca.
- Em conta sem vínculo, o app é o próprio extrato: marcar como paga efetiva o lançamento, com a data de hoje se o vencimento ainda não chegou.

## Limite do cartão

A cada sincronização, `creditData.creditLimit` e `creditData.availableCreditLimit` de cada cartão vinculado substituem o limite gravado em `credit_card_limits`, com a data em que a Pluggy atualizou a conta. O valor usado é `limite - disponível`. Em **Cartões**, ele é dividido entre a fatura ainda a pagar (calculada com os registros locais; uma fatura paga antes do vencimento não conta) e o restante, mostrado como comprometido com parcelas de faturas futuras. Cartões sem os dois valores aparecem no resumo como **cartões sem limite informado** e não mostram limite.

## Investimentos

Em **Configurações > Open Finance > Investimentos**, cada posição do banco pode ser vinculada a um ativo existente ou virar um ativo novo. O app sugere o ativo por ticker, nome e instituição, e a escolha é sempre sua. O vínculo guarda somente o `id` da Pluggy, porque `code` e `isin` podem se repetir ou faltar, e não muda em novas sincronizações. **Desvincular** devolve o ativo ao controle manual.

A sincronização atualiza apenas valor e data. Nome, tipo e instituição vêm do banco só na criação do ativo.

| Situação | Resultado |
|---|---|
| Saldo manual (`manual_balance`) ou estimativa (`contract_estimate`) | Recebe `balance`, líquido de taxas e impostos, e a data informada pelo banco |
| Ativo cotado (`market_quote`) | Mantém a cotação, e a diferença para o banco aparece em **Itens que precisam de atenção** |
| Valor menor que o total alocado | Não muda e é informado, sem interromper as demais posições |
| `TOTAL_WITHDRAWAL` | É informado e nunca arquivado automaticamente |
| Sem saldo ou em outra moeda | Não muda e é informado |
| Ativo arquivado | É ignorado |

- Cada atualização grava o snapshot da posição no dia da sincronização. Repetir no mesmo dia substitui o snapshot.
- Esta etapa é a única que altera valores de posição. Aportes e resgates importados da conta corrente não reduzem ativos, então um resgate nunca é descontado duas vezes.
- A atualização mantém a alocação da reserva de emergência acompanhando o valor do ativo.
- Conectores expõem produtos diferentes. Uma conexão sem investimentos, ou com o recurso indisponível, aparece na aba e no resumo, sem contar como falha.

### Reserva com posições vinculadas

Com pelo menos uma posição vinculada, a reserva deixa de ser estimada e passa a ser uma parte das posições:

- Em **Investimentos**, **Definir reserva** grava um único valor. A reserva é esse valor e a carteira é o total das posições ativas menos ele, então as duas sempre somam o total e nunca há como definir mais do que existe.
- Nada é regravado na sincronização. Rendimentos, aportes e resgates mudam o total, e a diferença fica na carteira até você ajustar a reserva.
- Se o total cair abaixo do valor definido, a reserva mostra o total, a carteira fica zerada e a tela pede um ajuste.
- A tela **Reserva** mostra o valor definido, a data informada pelo banco, a rentabilidade real e o rendimento do mês. Não há saldo de referência nem data de conferência.
- A rentabilidade real vem dos snapshots das posições nos últimos 30 dias, do mais antigo ao mais recente, normalizada para 30 dias. Uma posição nova entra pelo primeiro valor, e uma posição que perdeu valor foi resgatada e fica fora do cálculo. Ativos cotados também ficam fora. Até existirem duas sincronizações em dias diferentes, a projeção usa a taxa configurada.
- Na distribuição por classe, a reserva é descontada primeiro da renda fixa, depois de caixa, fundos, outros, imobiliário, ações e cripto.
- Sem posições vinculadas, a reserva continua manual: saldo de referência e taxa ficam em **Configurações > Investimentos**.
## Migração do histórico (cutover)

O cutover troca os dados lançados à mão pelos dados do banco dentro da janela de cada conta. Depois dele, não use `scripts/import-itau-card.ts` nem lançamentos manuais nos períodos sincronizados, porque eles duplicariam o que vem do banco.

A janela de cada conta começa em `cutoff_date`. Lançamentos e transferências entram pela data; faturas e compras entram pelo mês da fatura. Uma conta com mais de um vínculo usa a data mais antiga, e vínculos desativados são ignorados.

### Recorrências

Os modelos ativos das contas vinculadas são **pausados** durante a limpeza. Depois da sincronização, reative os que devem continuar projetados: em conta vinculada, o gerador não cria lançamentos, porque o banco é a fonte do extrato, e o modelo só alimenta o **Saldo Projetado** a partir da data atual.

### O que a limpeza faz

Cada conta roda em uma transação própria, nesta ordem:

| # | Ação | Motivo |
|---|---|---|
| 0 | Pausa os modelos recorrentes | O gerador não recria os meses |
| 1 | Apaga as transações de pagamento de fatura | Remove também os registros de pagamento |
| 2 | Apaga as faturas | Uma fatura paga travaria as compras |
| 3 | Apaga as compras com **qualquer** parcela na janela | A sincronização importa a compra inteira e duplicaria as parcelas |
| 4 | Apaga os demais lançamentos | Reverte resgates e remove o resgate automático junto da despesa |
| 5 | Apaga as transferências | A sincronização as recria |

Registros que já vieram do banco nunca são apagados, porque o histórico de importação impediria que voltassem. Por isso, repetir a limpeza depois de uma sincronização não apaga nada.

O relatório lista o que precisa de revisão: parcelas fora da janela de compras removidas, metas que perdem o lançamento, reversões de resgate, transferências cujo outro lado não está na janela e pagamentos separados da fatura.

### Procedimento

Pare o app durante a limpeza. Os relatórios ficam em `.local/pluggy-cutover/<banco>/`, fora do git. Não publique esses arquivos, pois contêm dados financeiros reais.

1. Crie uma cópia do banco: `turso db create <copia> --from-db <origem>`.
2. Aponte `DATABASE_URL` e `TOKEN` para a cópia, com a mesma `DATA_ENCRYPTION_KEY` e um `TURSO_REPLICA_PATH` novo ou sem réplica.
3. Capture o estado inicial: `npm run pluggy:cutover -- report --label=before`.
4. Revise a simulação, que não grava nada e mostra o banco de destino e as contagens por tabela: `npm run pluggy:cutover`.
5. Aplique, repetindo o nome do banco mostrado: `npm run pluggy:cutover -- --apply --confirm-target=<banco>`.
6. Rode **Sincronizar bancos** no app apontado para a cópia.
7. Capture e compare: `npm run pluggy:cutover -- report --label=after` e `npm run pluggy:cutover -- compare --before=before --after=after`.
8. Confira a comparação e, na cópia, as telas Painel, Lançamentos, Cartão, Relatórios, Saldo Projetado e Investimentos. Uma segunda sincronização não deve criar nada.

A comparação mostra, por conta e mês, os totais antes e depois, cada fatura (calculada a partir das compras importadas e dos pagamentos) contra a do banco e o saldo do app contra o do banco. Se a diferença de saldo vier de dados anteriores à janela, ela propõe um novo saldo inicial, aplicado só depois da sua confirmação:

```bash
npm run pluggy:cutover -- adjust --account-id=<id> --initial-balance-cents=<valor> --apply --confirm-target=<banco>
```

### Produção

1. Só avance depois de aprovar o resultado da cópia.
2. Crie uma cópia nova da produção como ponto de retorno e guarde-a por pelo menos um ciclo completo de fatura.
3. Repita o procedimento acima na produção.

**Reversão:** aponte o app de volta para a cópia.

## Limites

- **Sincronizar bancos** lê o que a Pluggy já coletou. Itens do MeuPluggy rejeitam `PATCH /items/{id}`, então o app não consegue forçar uma nova coleta. A aba mostra quando os dados foram coletados e quando a próxima coleta está prevista.
- `connector.name` é sempre `MeuPluggy` e não identifica o banco; por isso o nome do banco é definido por você.
- A API key dura 2 horas e é renovada automaticamente antes de expirar, somente em memória.
- As transações vêm de `GET /v2/transactions` por cursor, com no máximo 500 registros por página.
- Só uma sincronização roda por processo. A aplicação escuta apenas em loopback, portanto não há webhooks nem sincronização agendada.
- Ao receber `SIGTERM` ou `SIGINT`, o servidor deixa uma sincronização em andamento terminar antes de sair, por até 25 segundos. Se não der tempo, ou se o processo for morto, a execução fica registrada como interrompida e a próxima sincronização completa o que faltou, sem duplicar.
- A sincronização fica indisponível no modo demonstração e enquanto a réplica local estiver somente consulta.

## Segurança

O segredo e a API key são lidos apenas no servidor e nunca aparecem em respostas ou logs. Identificadores remotos, nomes, status e resumos são gravados com a criptografia por campo do app; buscas usam somente as colunas `_hash`.
