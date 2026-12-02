# Migração para MongoDB Atlas + Vercel

O projeto agora usa MongoDB Atlas para contas e dados das memórias, Vercel Functions para a API e Vercel Blob **privado** para fotos e vídeos. Nenhuma chave do banco é enviada ao navegador.

## Configuração

1. Crie um cluster no MongoDB Atlas.
2. Em **Database Access**, crie um usuário de banco com senha forte.
3. Em **Network Access**, permita a conexão da Vercel. Para o primeiro teste, pode usar `0.0.0.0/0`; depois restrinja conforme a política de rede disponível no seu plano.
4. Copie a connection string em **Connect → Drivers** e substitua usuário, senha e nome do cluster.
5. Na Vercel, importe este repositório como projeto.
6. Em **Storage → Create Database → Blob**, crie um armazenamento com acesso **Private** e conecte-o ao projeto.
7. Em **Settings → Environment Variables**, adicione:
   - `MONGODB_URI`: connection string do Atlas.
   - `MONGODB_DB`: `the_history_ab`.
   - `AUTH_SECRET`: chave aleatória com pelo menos 32 caracteres.
   - `BLOB_READ_WRITE_TOKEN`: normalmente adicionada ao conectar o Blob Store.
8. Faça um novo deploy depois de configurar as variáveis.

## Segurança e funcionamento

- Senhas são armazenadas com scrypt e salt individual.
- A sessão usa cookie HttpOnly, SameSite=Lax e Secure em produção.
- A API valida a sessão em cada operação.
- Os arquivos ficam em Blob privado e são entregues por uma função que verifica o usuário e o prefixo do arquivo.
- Cada conta só consegue ler os próprios dados e arquivos.

## Importante

A versão anterior usava Supabase Auth, banco e Storage. A migração do código não importa automaticamente as contas, senhas, memórias ou mídias já existentes no Supabase. Se já existem dados importantes lá, exporte-os e faça a migração antes de desativar o projeto antigo. Os usuários precisarão criar uma nova conta no novo sistema, a menos que seja feita uma migração de identidades compatível.

O upload de arquivos é feito diretamente do navegador para o Blob usando o endpoint de autorização, evitando o limite de corpo de 4,5 MB das Vercel Functions. Crie o Blob Store como **Private**; não use um store público para as fotos e vídeos pessoais.

## Desenvolvimento local

Use `vercel dev` após preencher um arquivo `.env.local` com as mesmas variáveis. Não envie `.env.local` ao GitHub.
