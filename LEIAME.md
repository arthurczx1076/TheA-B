# The history A&B — Vercel + MongoDB Atlas

Galeria e linha do tempo de memórias (fotos e vídeos), com conta própria, funcionando no celular e no computador.

| Parte | O que faz | Onde fica |
|---|---|---|
| Site | `index.html`, `script.js`, `style.css`, `fonts/`, `images/` | Vercel (arquivos estáticos) |
| API | Pasta `api/`: contas, memórias e entrega de arquivos | Vercel Functions |
| Banco | Contas e textos/datas das memórias | MongoDB Atlas |
| Arquivos | Fotos e vídeos, em armazenamento **privado** | Vercel Blob |

Nenhuma chave do banco vai para o navegador: o site só conversa com a pasta `api/`.

---

## Passo a passo (uns 20 minutos, tudo gratuito)

### 1. MongoDB Atlas
1. Crie uma conta em **mongodb.com/atlas** e um cluster **M0 (Free)**.
   Dica: escolha a região **AWS / N. Virginia (us-east-1)**, a mesma região padrão das funções da Vercel (menos atraso).
2. **Database Access → Add New Database User**: usuário e senha (use só letras e números na senha, para não precisar codificar símbolos). Permissão: *Read and write to any database*.
3. **Network Access → Add IP Address → Allow access from anywhere** (`0.0.0.0/0`). É necessário porque a Vercel não usa um IP fixo; a proteção é o usuário + senha.
4. **Connect → Drivers**: copie a *connection string* e troque `<password>` pela senha. Guarde: ela será o `MONGODB_URI`.

### 2. Vercel
1. Envie estes arquivos para um repositório no GitHub.
2. Na Vercel: **Add New → Project** → importe o repositório.
3. Em *Framework Preset* deixe **Other**. Deixe **Build Command** e **Output Directory** **vazios**. Clique em **Deploy**.

### 3. Blob privado (fotos e vídeos)
1. No projeto: aba **Storage → Create** → **Blob**.
2. Em *Access*, escolha **Private** (importante: nunca use Public aqui).
3. Conecte o Blob ao projeto, em todos os ambientes.
4. Confira em **Settings → Environment Variables** se existe `BLOB_READ_WRITE_TOKEN`. Projetos novos às vezes recebem só `BLOB_STORE_ID`; nesse caso, abra o Blob em **Storage**, copie o valor de `BLOB_READ_WRITE_TOKEN` (começa com `vercel_blob_rw_`) e crie a variável à mão. Sem ela, o envio de fotos e vídeos falha.

### 4. Variáveis de ambiente
**Settings → Environment Variables** — crie:

| Nome | Valor |
|---|---|
| `MONGODB_URI` | a connection string do passo 1 |
| `MONGODB_DB` | `the_history_ab` (opcional) |
| `AUTH_SECRET` | texto aleatório com **40+ caracteres** (use o gerador de senhas do navegador) |

Depois: **Deployments → ⋯ → Redeploy** (as variáveis só valem a partir do próximo deploy).

### 5. Primeiro acesso
Abra o endereço do site → **Primeiro acesso · Criar conta**. Para ver as **mesmas memórias**, A e B devem entrar com a **mesma conta** (mesmo e-mail e senha), no celular e no computador.

Depois de criar as contas, feche o cadastro: variável `ALLOW_SIGNUP` = `false` (e redeploy). Por padrão já existe um limite de `MAX_USERS` = 5 contas.

---

## Segurança
- Senhas guardadas com **scrypt** e sal individual; nunca em texto puro.
- Sessão em cookie **HttpOnly**, `SameSite=Lax` e `Secure`, assinado com `AUTH_SECRET`.
- A API confere a sessão em **toda** operação; cada conta só lê e grava os próprios dados e arquivos.
- Fotos e vídeos ficam em Blob **privado** e só saem por `/api/media`, depois de conferir o dono do arquivo.
- Após 8 senhas erradas, a conta trava por 10 minutos.
- Nunca envie `.env` ou `.env.local` ao GitHub (já estão no `.gitignore`).
- Se uma chave vazar, gere outra no MongoDB Atlas e troque `MONGODB_URI` e `AUTH_SECRET` na Vercel (trocar o `AUTH_SECRET` desconecta todo mundo).

## Limites do plano gratuito (conferidos na documentação em dez/2026)
- **Vercel Blob (Hobby):** 1 GB de armazenamento; 2.000 operações de escrita/listagem e 10.000 de leitura por mês; 10 GB de transferência. O site **não reenvia** o que já está na nuvem e apaga os arquivos que você remove, para economizar.
- **Cada foto ou vídeo: até 50 MB** (`MAX_UPLOAD_MB`).
- **MongoDB Atlas M0:** 512 MB (de sobra para textos e datas).
- O plano Hobby da Vercel é para uso **pessoal e não comercial**.

## Problemas comuns
| Mensagem | O que fazer |
|---|---|
| "Servidor sem configuração: defina MONGODB_URI…" | Faltou a variável na Vercel ou o redeploy depois de criá-la. |
| "O cadastro está fechado" | Chegou ao `MAX_USERS` ou `ALLOW_SIGNUP=false`. Use a conta existente ou aumente o limite. |
| "Erro interno do servidor" ao entrar | Confira o `MONGODB_URI` (senha certa, IP `0.0.0.0/0` liberado). Veja **Logs** no painel da Vercel. |
| "Não foi possível autorizar o envio" ou erro de token | Falta `BLOB_READ_WRITE_TOKEN` (passo 3.4); crie e faça redeploy. |
| Fotos não aparecem | O Blob deve estar **conectado** ao projeto e ser **Private**; faça redeploy. |
| "Sem conexão com a nuvem" ao salvar | O site guarda no aparelho e reenvia sozinho quando a internet voltar. |

## Outros recursos
- **Dados e backup** (barra lateral): baixar/restaurar `.zip` ou gravar numa pasta do computador (Chrome/Edge), como cópia extra.
- **Modo local:** em `config.js`, troque para `cloud: false` para abrir só no navegador (duplo clique ou Live Server), sem contas e sem API.

## Testar no computador (opcional)
Instale o Node, rode `npm install`, crie um arquivo `.env.local` com as variáveis de `.env.example` e rode `npm run dev` (usa `vercel dev`).

## Recuperação de senha por e-mail (Resend)

O login agora mostra **Esqueci minha senha**. O fluxo envia um link individual, válido por 30 minutos e de uso único. Os tokens são armazenados somente como hash na coleção `passwordResetTokens`; a redefinição atualiza apenas `passwordHash` do usuário e não remove memórias, fotos ou vídeos.

Na Vercel, configure:

| Variável | Valor |
|---|---|
| `RESEND_API_KEY` | Chave de API do Resend (`re_...`) |
| `RESEND_FROM_EMAIL` | Remetente de um domínio verificado no Resend, por exemplo `The History A&B <noreply@seudominio.com>` |
| `APP_URL` | (Recomendado) URL pública do site, por exemplo `https://thehistoryab.vercel.app` |

O domínio usado em `RESEND_FROM_EMAIL` precisa estar verificado no Resend. Depois de adicionar ou alterar variáveis, faça um novo **Redeploy** na Vercel. O primeiro pedido de recuperação cria a coleção/índices necessários automaticamente. Não apague a coleção `users`, `memories` nem os arquivos do Blob.
