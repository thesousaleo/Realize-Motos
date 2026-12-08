-- Realize Motos — estrutura do banco no Supabase (já aplicada no projeto "Realize Motos")

-- Perfis de acesso dos funcionários
create table public.perfis (
  user_id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  nome text not null default '',
  perfil text check (perfil in ('admin','gerente','vendedor','mecanico')),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.perfis enable row level security;

-- Estado do sistema (documento único com controle de versão otimista)
create table public.estado (
  id int primary key check (id = 1),
  dados jsonb not null default '{}'::jsonb,
  versao bigint not null default 0,
  atualizado_em timestamptz not null default now(),
  atualizado_por uuid references auth.users(id) on delete set null
);
alter table public.estado enable row level security;
insert into public.estado (id) values (1);

-- Perfil do usuário logado (null = sem acesso)
create or replace function public.meu_perfil()
returns text language sql stable security definer set search_path = '' as $$
  select p.perfil from public.perfis p where p.user_id = auth.uid() and p.ativo;
$$;

-- Novo cadastro: o primeiro usuário vira Diretoria (admin); os demais aguardam liberação
create or replace function public.ao_criar_usuario()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(4242);
  insert into public.perfis (user_id, email, nome, perfil)
  values (
    new.id, coalesce(new.email, ''), coalesce(new.raw_user_meta_data->>'nome', ''),
    case when exists (select 1 from public.perfis where perfil = 'admin') then null else 'admin' end
  );
  return new;
end $$;
create trigger ao_criar_usuario after insert on auth.users
  for each row execute function public.ao_criar_usuario();

-- Leitura
create policy "ler proprio perfil ou admin le todos" on public.perfis for select to authenticated
  using (user_id = (select auth.uid()) or (select public.meu_perfil()) = 'admin');
create policy "funcionarios liberados leem o estado" on public.estado for select to authenticated
  using ((select public.meu_perfil()) is not null);

-- Gravação do estado com checagem de versão (evita sobrescrever alterações de colegas)
create or replace function public.salvar_estado(novo jsonb, versao_esperada bigint)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if public.meu_perfil() is null then raise exception 'Sem permissão'; end if;
  update public.estado set dados = novo, versao = versao + 1, atualizado_em = now(), atualizado_por = auth.uid()
   where id = 1 and versao = versao_esperada
   returning versao into v;
  return coalesce(v, -1);
end $$;

-- Administração de usuários (somente Diretoria)
create or replace function public.definir_perfil(alvo uuid, novo_perfil text, novo_ativo boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if public.meu_perfil() is distinct from 'admin' then raise exception 'Apenas a Diretoria pode alterar perfis'; end if;
  if alvo = auth.uid() and (novo_perfil is distinct from 'admin' or not novo_ativo) then
    raise exception 'Você não pode remover o seu próprio acesso de Diretoria';
  end if;
  if novo_perfil is not null and novo_perfil not in ('admin','gerente','vendedor','mecanico') then
    raise exception 'Perfil inválido';
  end if;
  update public.perfis set perfil = novo_perfil, ativo = novo_ativo where user_id = alvo;
end $$;

revoke all on function public.meu_perfil() from public, anon;
revoke all on function public.salvar_estado(jsonb, bigint) from public, anon;
revoke all on function public.definir_perfil(uuid, text, boolean) from public, anon;
revoke all on function public.ao_criar_usuario() from public, anon, authenticated;
grant execute on function public.meu_perfil() to authenticated;
grant execute on function public.salvar_estado(jsonb, bigint) to authenticated;
grant execute on function public.definir_perfil(uuid, text, boolean) to authenticated;
revoke insert, update, delete on public.estado, public.perfis from anon, authenticated;
