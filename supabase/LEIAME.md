# Conectar o painel de orçamentos ao Supabase

O código já está pronto. Faltam só estes passos, feitos por você no site do Supabase.

## 1. Criar o projeto
1. Entre em https://supabase.com e crie uma conta (pode usar o Google).
2. **New project** → nome (ex.: `brilha`), crie uma senha forte para o banco (guarde-a) e escolha a região **South America (São Paulo)**.
3. Espere uns minutos até o projeto ficar pronto.

## 2. Criar as tabelas
1. No menu: **SQL Editor** → **New query**.
2. Abra o arquivo `schema.sql` desta pasta, copie tudo, cole lá e clique em **Run**.
3. Deve aparecer "Success". As tabelas `orcamentos`, `clientes`, `orcamento_historico` e `empresa` aparecem em **Table Editor**, com o cadeado de segurança (RLS) ligado.
4. Se você já tinha rodado uma versão antiga do arquivo, rode de novo: ele só acrescenta o que falta (clientes, situação e histórico) e não apaga nada.

## 3. Criar o seu usuário e fechar o cadastro
1. **Authentication → Users → Add user → Create new user**: coloque seu e-mail e uma senha. Marque **Auto Confirm User**.
2. **Authentication → Sign In / Providers** (ou "Settings"): **desligue "Allow new users to sign up"**. Assim ninguém além de você consegue criar conta.
3. No **SQL Editor**, coloque o usuário na lista de administradores (é o que libera ver as solicitações do site):
   `insert into public.admins (user_id) select id from auth.users where email = 'SEU-EMAIL';`

## 4. Pegar as chaves e ligar no site
1. **Project Settings → API**: copie a **Project URL** e a chave **anon / public** (ou "publishable").
   Não use a `service_role`.
2. Na pasta `site`, copie `.env.example` para `.env.local` e preencha os dois valores.
3. Reinicie o servidor (`npx vite --host 127.0.0.1 --port 5173 --strictPort`).
4. Abra http://localhost:5173/admin.html e entre com o e-mail e a senha do passo 3.

Sem o `.env.local`, o painel funciona em "modo local": gera o PDF, mas não guarda nada.

## Ao publicar o site (Vercel)
Cadastre as duas variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` nas configurações do projeto na Vercel.
Em Supabase → Authentication → URL Configuration, coloque o endereço do site em **Site URL**.

## Solicitações do site
O formulário "Solicitar orçamento" do site grava o pedido na tabela `solicitacoes` e, ao mesmo tempo, abre o WhatsApp. Elas aparecem no painel, na aba **Solicitações**.
- O visitante só consegue **enviar** (nunca ler). Quem lê e gerencia é você, logado.
- Nome e telefone com DDD são obrigatórios, conferidos no site e de novo no banco (quem tenta enviar direto, sem o site, também é barrado).
- Anti-spam no banco: no máximo 3 pedidos do mesmo telefone por hora e 30 no total a cada 10 minutos. A data, a situação e o vínculo do pedido são sempre definidos pelo banco, nunca por quem envia.
- Anti-robô no site: campo-isca invisível e tempo mínimo de preenchimento.
- Não existe SQL montado com o texto do visitante: o que ele digita é gravado só como texto (testado com uma tentativa de "drop table").

## Como a segurança funciona
- A chave `anon` aparece no código do site, e isso é normal. Ela sozinha não abre nada.
- As regras (RLS) do `schema.sql` só deixam ler, criar, editar e apagar linhas a quem está logado e é o dono (`user_id`).
- Quem não está logado não vê nenhum orçamento.
- O arquivo `.env.local` fica fora do git (já está no `.gitignore`).

## Painel como aplicativo (PWA)
O painel fica em `admin.html` (o endereço antigo `/#/admin` redireciona para lá).
No celular (Chrome) ou no computador (Chrome/Edge), abra o painel publicado e use **Instalar aplicativo** / **Adicionar à tela inicial**. No iPhone: Safari → Compartilhar → **Adicionar à Tela de Início**.
- O aplicativo guarda só a "casca" (telas, ícones). Orçamentos, clientes e login nunca ficam em cache: precisam de internet.
