# Trocar a chave de criptografia

A `DATA_ENCRYPTION_KEY` cifra os dados financeiros, gera os índices de busca e assina a sessão. Troque-a se ela
vazar, por exemplo em um `.env` enviado por engano. O comando `npm run db:rotate-key` regrava tudo com a chave nova.

Por padrão ele só lê e mostra o que faria. Para gravar, exige `--apply` e a confirmação do banco.

## Passo a passo

### 1. Atualize e feche o app

Instale a mesma versão do app em todos os computadores, execute `npm run db:migrate` e **feche o app em todos eles**.
Uma versão anterior a este recurso não lê o que a atual grava.

Uma versão hospedada, como na Vercel, conta como mais um computador se usa o mesmo banco, inclusive os ambientes de
preview: atualize-a, não a use durante a troca e altere as chaves também nas variáveis de ambiente dela.

### 2. Faça um backup

Guarde o backup **junto com a chave atual**: sem ela, o backup não abre.

- **Arquivo SQLite:** com o app fechado, copie o arquivo (`cp finance.db finance-antes-da-troca.db`).
- **Turso:** crie uma cópia do banco (`turso db create copia-antes-da-troca --from-db <banco>`).
- **Docker com SQLite:** `docker compose stop app` e depois
  `docker compose cp app:/app/.local/personal-finance.db ./antes-da-troca.db`.

### 3. Gere a chave nova

```bash
openssl rand -base64 32
```

Guarde-a fora do computador, como a anterior.

### 4. Configure as duas chaves

No `.env`, a nova vai em `DATA_ENCRYPTION_KEY` e a atual passa para `DATA_ENCRYPTION_KEY_PREVIOUS`:

```dotenv
DATA_ENCRYPTION_KEY="<chave nova>"
DATA_ENCRYPTION_KEY_PREVIOUS="<chave atual>"
```

A chave anterior serve somente para leitura; toda gravação usa a nova. As chaves são lidas do ambiente e nunca
passadas na linha de comando, para não ficarem no histórico do terminal.

Se usa a [réplica do Turso](turso-replica.md), mude também `TURSO_REPLICA_PATH` para um **caminho novo**, como
`.local/replica/finance-2.db`. Cada réplica pertence a uma chave, e o app recusa a antiga.

### 5. Simule

```bash
npm run db:rotate-key
```

Confira o banco mostrado em `Database target` e a quantidade de valores a regravar. Nada é gravado. Se algum valor não
puder ser lido, o comando informa tabela, coluna e linha, sem mostrar o conteúdo, e termina com erro.

### 6. Aplique

Repita o nome do banco que a simulação mostrou (nome do arquivo ou endereço do Turso):

```bash
npm run db:rotate-key -- --apply --confirm-target=finance.db
```

Antes da primeira gravação, o comando lê o banco inteiro; com qualquer problema, não grava nada. Depois regrava em
lotes, relê tudo **somente com a chave nova** e, no arquivo SQLite, compacta o arquivo para eliminar os valores antigos.
O final esperado é `Checked: every value is readable with the current key alone.`

**Se for interrompido**, execute o mesmo comando de novo com as duas chaves. Cada lote é gravado por inteiro ou não é
gravado, e o que já foi feito é mantido. Enquanto isso, o app funciona com as duas chaves configuradas.

### 7. Confira o app

Ainda com as duas chaves, abra o app, faça login e confira o dashboard e alguns lançamentos.

### 8. Remova a chave anterior

Em **todos os computadores** e na versão hospedada, se houver, use a chave nova, apague a linha `DATA_ENCRYPTION_KEY_PREVIOUS` e reinicie o app.
Confirme:

```bash
npm run db:rotate-key
```

O final esperado é `Every value is readable and already uses the current key.`

### 9. Apague o que ainda usa a chave antiga

A troca não protege cópias antigas: quem tem a chave vazada continua lendo o que foi copiado antes. Quando não precisar
mais voltar atrás, apague os backups e os arquivos da réplica anterior (`finance.db` e os que começam com esse nome). O
histórico de restauração do Turso guarda os valores antigos até o prazo do plano terminar. Se alguém pode ter copiado o
banco junto com a chave, gere também uma chave nova no provedor de IA, um token novo do MCP e um PIN novo.

## Docker

O comando está na imagem. Com o `.env` já alterado:

```bash
docker compose build
docker compose stop app
docker compose run --rm app node rotate-key.mjs
docker compose run --rm app node rotate-key.mjs --apply --confirm-target=personal-finance.db
docker compose up -d
```

## Voltar atrás

- **A qualquer momento, com as duas chaves:** inverta os valores no `.env` (a antiga em `DATA_ENCRYPTION_KEY`, a nova em
  `DATA_ENCRYPTION_KEY_PREVIOUS`) e execute os passos 5 e 6. Funciona também no meio de uma troca interrompida e mantém
  o que foi lançado depois.
- **Pelo backup:** restaure a cópia e volte a `DATA_ENCRYPTION_KEY` para a chave que ela usava, sem a variável anterior.
  O que foi lançado depois do backup se perde.

## O que muda e o que não muda

| Item | Depende da chave? | Na troca |
|---|---|---|
| Dados financeiros e índices de busca | Sim | Regravados |
| Chave do provedor de IA salva no app | Sim | Regravada |
| Sessão e desbloqueio (cookies) | Sim | Deixam de valer assim que a chave nova é configurada: entre com o Google e digite o PIN |
| PIN | Não: usa um sal próprio | Continua o mesmo |
| Token do MCP | Não: é guardado como hash simples | Continua o mesmo |

Os cookies nunca são aceitos com a chave anterior, porque quem tem a chave vazada poderia forjá-los.

## Mensagens de erro

| Mensagem | O que fazer |
|---|---|
| `values cannot be rotated. Nothing was written.` com muitos valores | A `DATA_ENCRYPTION_KEY_PREVIOUS` provavelmente está errada |
| A mesma mensagem com poucos valores | Esses valores já estavam corrompidos antes da troca. Restaure-os de um backup |
| `The search index does not match` | Abra e salve esse registro no app com a chave antiga; isso refaz o índice |
| `are the same key` | As duas variáveis têm o mesmo valor |
| `The database is in use` | Feche o app e outros programas que usam o arquivo |
| `The check after writing failed` | Um app aberto gravou com a chave antiga. Feche-o e repita o passo 6 com as duas chaves |
| `The database schema does not match` | Atualize o app e execute `npm run db:migrate` |
| `This file is a Turso replica` | Use a URL e o token do banco remoto, não o arquivo da réplica |

## Como funciona

Cada valor gravado leva um identificador da chave: `pfc:v2:<chave>:<nonce>:<texto cifrado>:<autenticação>`. O
identificador é derivado da chave em um só sentido e não permite descobri-la. Valores gravados antes deste recurso não
têm o identificador e continuam legíveis sem conversão; a troca o acrescenta.

As colunas vêm do próprio esquema do app: uma tabela nova entra na troca sem alterar o comando. Se o banco tiver dados
cifrados que esta versão não conhece, o comando se recusa a gravar.

Com as duas chaves configuradas, o app busca pelos índices de ambas. Antes de gravar um valor que não pode se repetir,
atualiza o índice antigo do mesmo valor, para que a regra de unicidade continue valendo.
