-- Ko Liggey : schéma V1.
-- Règles : toutes les tables ont la RLS activée ; un visiteur lit seulement le publié ;
-- le bureau (membres_bureau) a les mêmes droits ; les écritures publiques passent par le serveur (service_role).

-- ===== Tables =====

create table public.annonces (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  titre text not null,
  texte text not null default '',
  publiee boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.formations (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  titre text not null,
  description text not null default '',
  dates_texte text not null default '',
  lieu text not null default '',
  date_limite date,
  gratuite boolean not null default true,
  prix_texte text,
  capacite integer check (capacite is null or capacite >= 0),
  publiee boolean not null default false,
  archivee boolean not null default false,
  formulaire_version integer not null default 1,
  created_at timestamptz not null default now()
);

create table public.champs_formulaire (
  id uuid primary key default gen_random_uuid(),
  formation_id uuid not null references public.formations (id) on delete cascade,
  libelle text not null,
  type text not null check (type in ('text', 'choice', 'checkbox', 'date')),
  obligatoire boolean not null default false,
  options text[],
  ordre integer not null default 0
);

create index champs_formulaire_formation_idx on public.champs_formulaire (formation_id, ordre);

create table public.invitations_adhesion (
  id uuid primary key default gen_random_uuid(),
  courriel text not null,
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.demandes_formation (
  id uuid primary key default gen_random_uuid(),
  formation_id uuid not null references public.formations (id) on delete cascade,
  formulaire_version integer not null default 1,
  reponses jsonb not null default '{}'::jsonb,
  nom text not null,
  courriel text not null,
  statut text not null default 'reçue' check (statut in ('reçue', 'retenue', 'liste_attente')),
  created_at timestamptz not null default now()
);

create index demandes_formation_formation_idx on public.demandes_formation (formation_id);

create table public.demandes_adhesion (
  id uuid primary key default gen_random_uuid(),
  nom text not null,
  courriel text not null,
  message text not null default '',
  statut text not null default 'reçue' check (statut in ('reçue', 'acceptée')),
  origine text not null check (origine in ('spontanée', 'invitation')),
  invitation_id uuid references public.invitations_adhesion (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.membres_bureau (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- ===== Fonctions =====

-- Vrai si l'utilisateur connecté figure dans membres_bureau.
create or replace function public.est_membre_bureau()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.membres_bureau where user_id = auth.uid());
$$;

-- Ajoute un compte existant au bureau. Réservé à l'éditeur SQL et au rôle service_role.
create or replace function public.add_board_member(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from auth.users where email = p_email) then
    raise exception 'Aucun compte trouvé pour ce courriel';
  end if;
  insert into public.membres_bureau (user_id)
  select id from auth.users where email = p_email
  on conflict do nothing;
end;
$$;

revoke all on function public.add_board_member(text) from public, anon, authenticated;
grant execute on function public.add_board_member(text) to service_role;

revoke all on function public.est_membre_bureau() from public, anon;
grant execute on function public.est_membre_bureau() to authenticated, service_role;

-- ===== Privilèges de table (minimum nécessaire ; la RLS limite le reste) =====

revoke all on all tables in schema public from anon, authenticated;

grant select on public.annonces, public.formations, public.champs_formulaire to anon, authenticated;
grant insert, update, delete on public.annonces, public.formations, public.champs_formulaire to authenticated;

grant select, update, delete on public.demandes_formation, public.demandes_adhesion to authenticated;
grant select, delete on public.invitations_adhesion to authenticated;
grant select on public.membres_bureau to authenticated;

grant all on all tables in schema public to service_role;

-- ===== Row Level Security =====

alter table public.annonces enable row level security;
alter table public.formations enable row level security;
alter table public.champs_formulaire enable row level security;
alter table public.invitations_adhesion enable row level security;
alter table public.demandes_formation enable row level security;
alter table public.demandes_adhesion enable row level security;
alter table public.membres_bureau enable row level security;

-- Annonces : le public lit les publiées ; le bureau fait tout.
create policy annonces_lecture_publique on public.annonces
  for select to anon, authenticated
  using (publiee);

create policy annonces_bureau on public.annonces
  for all to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

-- Formations : le public lit les publiées non archivées ; le bureau fait tout.
create policy formations_lecture_publique on public.formations
  for select to anon, authenticated
  using (publiee and not archivee);

create policy formations_bureau on public.formations
  for all to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

-- Champs de formulaire : lisibles seulement si la formation est publiée et non archivée.
create policy champs_lecture_publique on public.champs_formulaire
  for select to anon, authenticated
  using (exists (
    select 1 from public.formations f
    where f.id = champs_formulaire.formation_id and f.publiee and not f.archivee
  ));

create policy champs_bureau on public.champs_formulaire
  for all to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

-- Demandes et invitations : aucun accès public. Le bureau lit, modifie et supprime.
-- Pas d'insertion pour les rôles connectés : les demandes sont créées par le serveur (service_role).
create policy demandes_formation_bureau on public.demandes_formation
  for select to authenticated
  using (public.est_membre_bureau());

create policy demandes_formation_modifier on public.demandes_formation
  for update to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

create policy demandes_formation_supprimer on public.demandes_formation
  for delete to authenticated
  using (public.est_membre_bureau());

create policy demandes_adhesion_bureau on public.demandes_adhesion
  for select to authenticated
  using (public.est_membre_bureau());

create policy demandes_adhesion_modifier on public.demandes_adhesion
  for update to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

create policy demandes_adhesion_supprimer on public.demandes_adhesion
  for delete to authenticated
  using (public.est_membre_bureau());

create policy invitations_bureau on public.invitations_adhesion
  for select to authenticated
  using (public.est_membre_bureau());

create policy invitations_supprimer on public.invitations_adhesion
  for delete to authenticated
  using (public.est_membre_bureau());

-- Liste des membres : visible seulement pour le bureau.
create policy membres_bureau_lecture on public.membres_bureau
  for select to authenticated
  using (public.est_membre_bureau());
