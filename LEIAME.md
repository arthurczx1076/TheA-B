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

## Recuperação de senha por código de e-mail (Brevo)

A recuperação de senha usa a API transacional da Brevo (plano gratuito), sem Resend. Configure na Vercel:

- `BREVO_API_KEY`: chave da API da sua conta Brevo.
- `BREVO_FROM_EMAIL`: endereço remetente validado/autorizado na Brevo.

Crie uma conta gratuita em https://www.brevo.com/ e habilite o envio transacional. O plano gratuito informa limite de até 300 e-mails por dia; a aprovação da conta e a validação do remetente podem ser necessárias. Depois de adicionar as variáveis, faça um novo deploy na Vercel.

O usuário recebe um código de 6 dígitos, válido por 10 minutos e com até 5 tentativas. O código é armazenado somente como hash na coleção `passwordResetCodes`, é de uso único e a redefinição altera apenas a senha do usuário. Memórias e mídias existentes não são apagadas.

---

## Recomeçar do zero (apagar tudo)

1. **Aparelhos:** em cada celular/PC, apague os dados do site (Chrome → Configurações → Privacidade → Dados do site). Senão o navegador pode reenviar memórias antigas para a nuvem.
2. **MongoDB:** apague o projeto/cluster no Atlas e crie um novo (passo 1 acima), com usuário e senha novos. Se só quiser limpar o banco atual, use `npm run reset` (apaga o banco e os arquivos do Blob; precisa do `.env.local`, veja `.env.example`).
3. **Blob:** em Vercel → Storage → Blob, apague os arquivos (ou o próprio Blob) e recrie como **Private**, conectado a todos os ambientes.
4. **Vercel → Settings → Environment Variables:** apague as antigas e crie de novo `MONGODB_URI`, `MONGODB_DB`, `AUTH_SECRET` (novo, 40+ caracteres), `BLOB_READ_WRITE_TOKEN` e, se usar, `BREVO_API_KEY` e `BREVO_FROM_EMAIL`.
5. **Redeploy** e crie a conta em *Primeiro acesso*. Depois defina `ALLOW_SIGNUP=false` e faça outro redeploy.

## Atualizar o GitHub

```bash
git add -A
git commit -m "Limpeza: script de reset, .gitignore e favicon"
git push
```
A Vercel publica sozinha a cada push. Se uma senha ou `.env` chegou a ser enviado ao GitHub, troque a senha no Atlas mesmo assim (ela fica no histórico).

> Não crie a pasta `dados/` no projeto: o site carrega `dados/memorias.json` automaticamente se ela existir.

## Capa com fotos escolhidas

Na galeria, o botão **Editar capa** (canto da capa) abre o seletor: escolha até 6 fotos das memórias e um layout (Mosaico, Polaroids ou Faixa). A escolha fica salva na conta (`/api/cover`), então vale para todos os aparelhos que entram com o mesmo e-mail e senha. Se uma foto escolhida for apagada da memória, ela sai da capa sozinha.

Arquivos de apoio: `polish.css` (visual), `extras.js` (linha do tempo e capa), `api/cover.js`.

## Compartilhar as memórias entre duas contas

Cada pessoa tem o próprio e-mail e senha, mas as duas veem as mesmas memórias, fotos, vídeos e capa:

1. Quem já tem as memórias abre **Compartilhar** (barra lateral) e clica em **Gerar código de convite**.
2. A outra pessoa cria a conta dela (o cadastro precisa estar aberto: `ALLOW_SIGNUP` diferente de `false`), entra e abre **Compartilhar → Tenho um código**.
3. Feito. O código vale 48 horas e só funciona uma vez. Só cabem duas pessoas (depois, pode fechar o cadastro com `ALLOW_SIGNUP=false`).

Para desfazer: quem criou as memórias usa **Parar de compartilhar**; a outra pessoa usa **Sair do compartilhamento** e volta para a conta dela (vazia). Se as duas salvarem ao mesmo tempo, o servidor junta as memórias novas de cada uma em vez de apagar. Arquivo: `api/space.js`.

## Tela de login

Painel de fotos em movimento ao lado do formulário (no celular, vira o topo da tela). As fotos vêm de `images/login/` (versões leves das fotos de exemplo): antes do login só dá para mostrar fotos de exemplo, porque as fotos das memórias são privadas. O link "Esqueci a senha" fica escondido, já que depende do Brevo.

## App instalável (PWA)

O site pode ser instalado como app, sem loja e sem custo:
- **Android / Chrome / Edge (celular e computador):** aparece o aviso "Instale o app A&B" (ou o botão **Instalar app** na barra lateral, no computador). Também dá pelo menu do navegador → "Instalar app".
- **iPhone / iPad:** abra no **Safari**, toque em Compartilhar → **Adicionar à Tela de Início**.

Arquivos: `manifest.webmanifest`, `sw.js` (service worker), `icons/`. O service worker guarda só o visual, as fontes e os ícones, e nunca mexe em `/api/*`. Sem internet, o app abre e mostra as memórias já sincronizadas neste aparelho. Ao publicar uma versão nova, o app atualiza sozinho quando houver internet; se precisar forçar, mude `VERSION` em `sw.js`.
