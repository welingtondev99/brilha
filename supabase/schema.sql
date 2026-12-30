-- =====================================================================
-- Brilha — banco de dados dos orçamentos (Supabase / PostgreSQL)
-- Como usar: Supabase > SQL Editor > New query > cole este arquivo > Run.
-- Pode rodar de novo sem medo: tudo é "if not exists" / "create or replace".
-- =====================================================================

-- ---------- Tabela de orçamentos ----------
create table if not exists public.orcamentos (
  id             uuid primary key default gen_random_uuid(),
  -- dono do orçamento: preenchido sozinho com o usuário logado
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  numero         integer not null,
  data           date not null default current_date,
  validade_dias  integer not null default 15 check (validade_dias > 0),
  -- situação do orçamento: em análise (padrão), aprovado, concluído (serviço terminado) ou recusado
  status         text not null default 'analise' check (status in ('analise', 'aprovado', 'concluido', 'recusado')),
  cliente        text not null default '',
  contato        text not null default '',
  local_obra     text not null default '',
  -- itens: lista [{ descricao, qtd, un, valor }] guardada como JSON
  itens          jsonb not null default '[]'::jsonb,
  desconto       numeric(12, 2) not null default 0 check (desconto >= 0),
  total          numeric(12, 2) not null default 0,
  prazo          text not null default '',
  pagamento      text not null default '',
  observacoes    text not null default '',
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  -- cada usuário não repete o número do orçamento
  unique (user_id, numero)
);

create index if not exists orcamentos_user_numero_idx
  on public.orcamentos (user_id, numero desc);

-- ---------- Dados da empresa (1 linha por usuário) ----------
create table if not exists public.empresa (
  user_id        uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  dados          jsonb not null default '{}'::jsonb,
  atualizado_em  timestamptz not null default now()
);

-- ---------- Clientes ----------
create table if not exists public.clientes (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome           text not null check (length(trim(nome)) > 0),
  telefone       text not null default '',
  email          text not null default '',
  cep            text not null default '',
  endereco       text not null default '',
  observacoes    text not null default '',
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);

create index if not exists clientes_user_nome_idx on public.clientes (user_id, nome);

-- (para quem já rodou uma versão anterior deste arquivo)
alter table public.clientes add column if not exists cep text not null default '';
alter table public.orcamentos
  add column if not exists status text not null default 'analise'
  check (status in ('analise', 'aprovado', 'concluido', 'recusado'));
-- Formato do orçamento: título, descrição dos serviços (texto livre) e valores
-- resumidos (mão de obra + materiais = total)
alter table public.orcamentos
  add column if not exists titulo text not null default '' check (length(titulo) <= 150),
  add column if not exists escopo text not null default '' check (length(escopo) <= 10000),
  add column if not exists mao_de_obra numeric(12, 2) not null default 0 check (mao_de_obra >= 0),
  add column if not exists materiais numeric(12, 2) not null default 0 check (materiais >= 0);
-- Imposto em % sobre o total: uso interno (painel e PDF da contabilidade)
alter table public.orcamentos
  add column if not exists imposto numeric(5, 2) not null default 10 check (imposto between 0 and 100);

-- ---------- Histórico de situação dos orçamentos ----------
-- Cada vez que um orçamento é criado ou muda de situação, entra uma linha aqui
-- (feito por um gatilho do próprio banco, então não depende da tela).
create table if not exists public.orcamento_historico (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  orcamento_id  uuid not null references public.orcamentos (id) on delete cascade,
  status        text not null check (status in ('analise', 'aprovado', 'concluido', 'recusado')),
  em            timestamptz not null default now()
);

-- (para quem já rodou uma versão anterior deste arquivo: libera a situação "concluido")
alter table public.orcamentos
  drop constraint if exists orcamentos_status_check,
  add constraint orcamentos_status_check check (status in ('analise', 'aprovado', 'concluido', 'recusado'));
alter table public.orcamento_historico
  drop constraint if exists orcamento_historico_status_check,
  add constraint orcamento_historico_status_check check (status in ('analise', 'aprovado', 'concluido', 'recusado'));

create index if not exists orcamento_historico_idx on public.orcamento_historico (orcamento_id, em);

create or replace function public.registrar_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.orcamento_historico (user_id, orcamento_id, status)
    values (new.user_id, new.id, new.status);
  elsif new.status is distinct from old.status then
    insert into public.orcamento_historico (user_id, orcamento_id, status)
    values (new.user_id, new.id, new.status);
  end if;
  return new;
end;
$$;

drop trigger if exists orcamentos_historico_status on public.orcamentos;
create trigger orcamentos_historico_status
  after insert or update of status on public.orcamentos
  for each row execute function public.registrar_status();

-- Liga o orçamento ao cliente. Se o cliente for apagado, o orçamento continua
-- existindo (com o nome já copiado nele) e só perde o vínculo.
alter table public.orcamentos
  add column if not exists cliente_id uuid references public.clientes (id) on delete set null;

-- ---------- Solicitações de orçamento (vêm do formulário público do site) ----------
create table if not exists public.solicitacoes (
  id            uuid primary key default gen_random_uuid(),
  criada_em     timestamptz not null default now(),
  nome          text not null default '' check (length(nome) <= 120),
  telefone      text not null default '' check (length(telefone) <= 40),
  tipo          text not null default '' check (length(tipo) <= 40),
  servico       text not null default '' check (length(servico) <= 120),
  regiao        text not null default '' check (length(regiao) <= 120),
  descricao     text not null default '' check (length(descricao) <= 2000),
  -- nova -> em_contato -> orcada (orçamento feito) ou descartada
  status        text not null default 'nova' check (status in ('nova', 'em_contato', 'orcada', 'descartada')),
  orcamento_id  uuid references public.orcamentos (id) on delete set null
);

create index if not exists solicitacoes_criada_idx on public.solicitacoes (criada_em desc);

-- ---------- Atualiza "atualizado_em" automaticamente ----------
create or replace function public.tocar_atualizado_em()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$;

drop trigger if exists orcamentos_atualizado on public.orcamentos;
create trigger orcamentos_atualizado
  before update on public.orcamentos
  for each row execute function public.tocar_atualizado_em();

drop trigger if exists clientes_atualizado on public.clientes;
create trigger clientes_atualizado
  before update on public.clientes
  for each row execute function public.tocar_atualizado_em();

drop trigger if exists empresa_atualizado on public.empresa;
create trigger empresa_atualizado
  before update on public.empresa
  for each row execute function public.tocar_atualizado_em();

-- ---------- Segurança (RLS) ----------
-- Sem isto, qualquer pessoa com a chave "anon" (que fica pública no site)
-- leria tudo. Com RLS ligado, só quem está logado enxerga e altera
-- as linhas que são suas (user_id = o próprio usuário).
alter table public.orcamentos enable row level security;
alter table public.empresa    enable row level security;
alter table public.clientes   enable row level security;
alter table public.orcamento_historico enable row level security;
alter table public.solicitacoes enable row level security;

-- ---------- Administradores ----------
-- Só quem está nesta lista lê e gerencia as solicitações do site. Mesmo que alguém
-- consiga criar uma conta (ex.: o cadastro for ligado por engano), não vê nada.
-- Para incluir alguém:  insert into public.admins (user_id)
--                       select id from auth.users where email = 'email@exemplo.com';
create table if not exists public.admins (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  criado_em  timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;
grant select on public.admins to authenticated;
drop policy if exists "admins: ve a si mesmo" on public.admins;
-- cada um só consegue ver a própria linha (é assim que as regras abaixo checam "sou admin?")
create policy "admins: ve a si mesmo" on public.admins
  for select to authenticated using (user_id = (select auth.uid()));

-- Solicitações: QUALQUER visitante pode ENVIAR uma (formulário do site), mas só entra como "nova",
-- sem vínculo. Ler, mudar e apagar: só administradores.
drop policy if exists "solicitacoes: visitante envia" on public.solicitacoes;
drop policy if exists "solicitacoes: admin le"        on public.solicitacoes;
drop policy if exists "solicitacoes: admin edita"     on public.solicitacoes;
drop policy if exists "solicitacoes: admin apaga"     on public.solicitacoes;

create policy "solicitacoes: visitante envia" on public.solicitacoes
  for insert to anon, authenticated with check (status = 'nova' and orcamento_id is null);
create policy "solicitacoes: admin le" on public.solicitacoes
  for select to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "solicitacoes: admin edita" on public.solicitacoes
  for update to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())))
  with check (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));
create policy "solicitacoes: admin apaga" on public.solicitacoes
  for delete to authenticated
  using (exists (select 1 from public.admins a where a.user_id = (select auth.uid())));

-- Histórico: o dono lê; o gatilho grava como o próprio usuário. Ninguém edita nem apaga à mão.
drop policy if exists "historico: dono le"   on public.orcamento_historico;
drop policy if exists "historico: dono cria" on public.orcamento_historico;
create policy "historico: dono le" on public.orcamento_historico
  for select to authenticated using (user_id = (select auth.uid()));
create policy "historico: dono cria" on public.orcamento_historico
  for insert to authenticated with check (user_id = (select auth.uid()));

drop policy if exists "clientes: dono le"    on public.clientes;
drop policy if exists "clientes: dono cria"  on public.clientes;
drop policy if exists "clientes: dono edita" on public.clientes;
drop policy if exists "clientes: dono apaga" on public.clientes;

create policy "clientes: dono le" on public.clientes
  for select to authenticated using (user_id = (select auth.uid()));
create policy "clientes: dono cria" on public.clientes
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "clientes: dono edita" on public.clientes
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "clientes: dono apaga" on public.clientes
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "orcamentos: dono le"     on public.orcamentos;
drop policy if exists "orcamentos: dono cria"   on public.orcamentos;
drop policy if exists "orcamentos: dono edita"  on public.orcamentos;
drop policy if exists "orcamentos: dono apaga"  on public.orcamentos;

create policy "orcamentos: dono le" on public.orcamentos
  for select to authenticated using (user_id = (select auth.uid()));
create policy "orcamentos: dono cria" on public.orcamentos
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "orcamentos: dono edita" on public.orcamentos
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "orcamentos: dono apaga" on public.orcamentos
  for delete to authenticated using (user_id = (select auth.uid()));

drop policy if exists "empresa: dono le"    on public.empresa;
drop policy if exists "empresa: dono cria"  on public.empresa;
drop policy if exists "empresa: dono edita" on public.empresa;

create policy "empresa: dono le" on public.empresa
  for select to authenticated using (user_id = (select auth.uid()));
create policy "empresa: dono cria" on public.empresa
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "empresa: dono edita" on public.empresa
  for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Permissões explícitas para quem está logado (funciona mesmo se o projeto foi criado
-- com "Grant API access to new tables automatically" desmarcado). O RLS acima continua
-- decidindo QUAIS linhas cada um vê.
grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on public.orcamentos, public.clientes, public.empresa, public.solicitacoes to authenticated;
grant select, insert on public.orcamento_historico to authenticated;

-- Visitantes sem login não têm acesso a nada destas tabelas.
revoke all on public.orcamentos from anon;
revoke all on public.empresa    from anon;
revoke all on public.clientes   from anon;
revoke all on public.orcamento_historico from anon;

-- O visitante só pode INSERIR solicitações (nada de ler, editar ou apagar).
revoke all on public.solicitacoes from anon;
grant insert on public.solicitacoes to anon;

-- ---------- Limite anti-spam do formulário público ----------
-- No máximo 30 solicitações a cada 10 minutos (somando todos os visitantes).
-- A função fica num schema privado, fora da API: ninguém de fora consegue chamá-la.
create schema if not exists privado;
revoke all on schema privado from public, anon, authenticated;

create or replace function privado.limitar_solicitacoes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  fone text := regexp_replace(coalesce(new.telefone, ''), '\D', '', 'g');
begin
  -- Quem envia pelo site não escolhe data, situação, vínculo nem id:
  -- sem isso, mandar uma data antiga burlaria o limite abaixo.
  new.id := gen_random_uuid();
  new.criada_em := now();
  new.status := 'nova';
  new.orcamento_id := null;

  -- Limpa espaços e caracteres de controle (a descrição mantém as quebras de linha)
  new.nome := btrim(regexp_replace(coalesce(new.nome, ''), '[[:cntrl:]]', '', 'g'));
  new.telefone := btrim(regexp_replace(coalesce(new.telefone, ''), '[[:cntrl:]]', '', 'g'));
  new.tipo := btrim(regexp_replace(coalesce(new.tipo, ''), '[[:cntrl:]]', '', 'g'));
  new.servico := btrim(regexp_replace(coalesce(new.servico, ''), '[[:cntrl:]]', '', 'g'));
  new.regiao := btrim(regexp_replace(coalesce(new.regiao, ''), '[[:cntrl:]]', '', 'g'));
  new.descricao := btrim(regexp_replace(coalesce(new.descricao, ''), '[\x01-\x09\x0b\x0c\x0e-\x1f\x7f]', '', 'g'));

  -- Nome e telefone com DDD são obrigatórios (sem eles não há como retornar o contato)
  if length(new.nome) < 2 then
    raise exception 'Solicitação inválida.' using errcode = 'P0001';
  end if;
  if not (length(fone) in (10, 11) or (length(fone) in (12, 13) and fone like '55%')) then
    raise exception 'Solicitação inválida.' using errcode = 'P0001';
  end if;

  -- Anti-spam: no máximo 3 pedidos do mesmo telefone por hora...
  if (select count(*) from public.solicitacoes
      where criada_em > now() - interval '1 hour'
        and regexp_replace(telefone, '\D', '', 'g') = fone) >= 3 then
    raise exception 'Muitas solicitações em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
  end if;
  -- ...e no máximo 30 no total a cada 10 minutos
  if (select count(*) from public.solicitacoes
      where criada_em > now() - interval '10 minutes') >= 30 then
    raise exception 'Muitas solicitações em pouco tempo. Tente mais tarde.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;
revoke all on function privado.limitar_solicitacoes() from public, anon, authenticated;

drop trigger if exists solicitacoes_limite on public.solicitacoes;
create trigger solicitacoes_limite
  before insert on public.solicitacoes
  for each row execute function privado.limitar_solicitacoes();

-- ---------- Numeração automática dos orçamentos ----------
-- Começa em 1001 e só sobe: um número usado nunca volta, mesmo se o orçamento for excluído.
create table if not exists public.numeracao (
  user_id  uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  ultimo   integer not null default 1000
);
alter table public.numeracao enable row level security;
drop policy if exists "numeracao: dono le" on public.numeracao;
create policy "numeracao: dono le" on public.numeracao
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.numeracao from anon, authenticated;
grant select on public.numeracao to authenticated;

create or replace function privado.numerar_orcamento()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  maior integer;
  n integer;
begin
  if tg_op = 'UPDATE' then
    new.numero := old.numero; -- depois de criado, o número não muda
    return new;
  end if;
  select coalesce(max(numero), 0) into maior from public.orcamentos where user_id = new.user_id;
  insert into public.numeracao as c (user_id, ultimo)
  values (new.user_id, greatest(1000, maior) + 1)
  on conflict (user_id) do update set ultimo = greatest(c.ultimo, maior) + 1
  returning ultimo into n;
  new.numero := n;
  return new;
end;
$$;
revoke all on function privado.numerar_orcamento() from public, anon, authenticated;

drop trigger if exists orcamentos_numerar on public.orcamentos;
create trigger orcamentos_numerar
  before insert or update on public.orcamentos
  for each row execute function privado.numerar_orcamento();

-- A opção "Enable RLS on new tables automatically" do Supabase cria a função rls_auto_enable()
-- com acesso público. Ela só precisa rodar nos bastidores, então ninguém de fora a chama.
do $$
begin
  if exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
             where n.nspname = 'public' and p.proname = 'rls_auto_enable') then
    revoke execute on function public.rls_auto_enable() from public, anon, authenticated;
  end if;
end;
$$;

-- ---------- Obras, diárias, recebimentos e material ----------
-- Obra: valor fechado com o cliente. As diárias e o material descontam dele e os recebimentos
-- mostram quanto já entrou (as contas são feitas na tela).
create table if not exists public.obras (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid() references auth.users (id) on delete cascade,
  nome           text not null check (length(trim(nome)) > 0 and length(nome) <= 150),
  endereco       text not null check (length(trim(endereco)) > 0 and length(endereco) <= 300),
  responsavel    text not null default '' check (length(responsavel) <= 150),
  dono           text not null default '' check (length(dono) <= 150),
  valor          numeric(12, 2) not null default 0 check (valor >= 0),
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now(),
  unique (id, user_id)
);
create index if not exists obras_user_idx on public.obras (user_id, criado_em desc);
-- Previsão de gastos: só para comparar com o que foi gasto de verdade, não entra na sobra.
alter table public.obras
  add column if not exists previsto_diarias numeric(12, 2) not null default 0 check (previsto_diarias >= 0),
  add column if not exists previsto_material numeric(12, 2) not null default 0 check (previsto_material >= 0);

create table if not exists public.obra_diarias (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  obra_id      uuid not null,
  data         date not null default current_date,
  trabalhador  text not null check (length(trim(trabalhador)) > 0 and length(trabalhador) <= 150),
  -- 1 = dia inteiro, 0.5 = meia diária; valor = preço de UMA diária
  quantidade   numeric(5, 2) not null default 1 check (quantidade > 0),
  valor        numeric(12, 2) not null check (valor > 0),
  observacao   text not null default '' check (length(observacao) <= 300),
  criado_em    timestamptz not null default now(),
  -- a diária só pode ser ligada a uma obra do MESMO usuário
  foreign key (obra_id, user_id) references public.obras (id, user_id) on delete cascade
);
create index if not exists obra_diarias_obra_idx on public.obra_diarias (obra_id, user_id);
create index if not exists obra_diarias_user_idx on public.obra_diarias (user_id);

create table if not exists public.obra_recebimentos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  obra_id      uuid not null,
  data         date not null default current_date,
  valor        numeric(12, 2) not null check (valor > 0),
  observacao   text not null default '' check (length(observacao) <= 300),
  criado_em    timestamptz not null default now(),
  foreign key (obra_id, user_id) references public.obras (id, user_id) on delete cascade
);
create index if not exists obra_recebimentos_obra_idx on public.obra_recebimentos (obra_id, user_id);
create index if not exists obra_recebimentos_user_idx on public.obra_recebimentos (user_id);

drop trigger if exists obras_atualizado on public.obras;
create trigger obras_atualizado
  before update on public.obras
  for each row execute function public.tocar_atualizado_em();

alter table public.obras        enable row level security;
alter table public.obra_diarias enable row level security;
alter table public.obra_recebimentos enable row level security;

drop policy if exists "obras: dono" on public.obras;
create policy "obras: dono" on public.obras
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "obra_diarias: dono" on public.obra_diarias;
create policy "obra_diarias: dono" on public.obra_diarias
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
drop policy if exists "obra_recebimentos: dono" on public.obra_recebimentos;
create policy "obra_recebimentos: dono" on public.obra_recebimentos
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.obras, public.obra_diarias, public.obra_recebimentos from anon, authenticated;
grant select, insert, update, delete on public.obras, public.obra_diarias, public.obra_recebimentos to authenticated;

-- Material comprado para a obra ("observacao" = o que foi comprado)
create table if not exists public.obra_materiais (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  obra_id      uuid not null,
  data         date not null default current_date,
  valor        numeric(12, 2) not null check (valor > 0),
  observacao   text not null check (length(trim(observacao)) > 0 and length(observacao) <= 300),
  criado_em    timestamptz not null default now(),
  foreign key (obra_id, user_id) references public.obras (id, user_id) on delete cascade
);
create index if not exists obra_materiais_obra_idx on public.obra_materiais (obra_id, user_id);
create index if not exists obra_materiais_user_idx on public.obra_materiais (user_id);
alter table public.obra_materiais enable row level security;
drop policy if exists "obra_materiais: dono" on public.obra_materiais;
create policy "obra_materiais: dono" on public.obra_materiais
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.obra_materiais from anon, authenticated;
grant select, insert, update, delete on public.obra_materiais to authenticated;
