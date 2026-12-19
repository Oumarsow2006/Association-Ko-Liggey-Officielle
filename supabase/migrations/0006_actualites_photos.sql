-- Ko Liggey : actualités et réalisations (migration 0006).
-- 1. Catégorie de chaque publication (annonce, activité réalisée, formation terminée, autre réalisation).
-- 2. Photos d'une publication : table annonce_photos ; fichiers dans le bucket Storage « actualites » (privé).
-- Lecture publique seulement pour les photos d'une publication publiée. Ajout et suppression réservés au bureau.
-- Migration créée, non appliquée au projet distant.

alter table public.annonces
  add column categorie text not null default 'annonce'
  check (categorie in ('annonce', 'activite', 'formation_terminee', 'autre'));

-- ===== Photos des publications =====

create table public.annonce_photos (
  id uuid primary key default gen_random_uuid(),
  annonce_id uuid not null references public.annonces (id) on delete cascade,
  -- Chemin du fichier dans le bucket « actualites » : <id de la publication>/<nom aléatoire>.<ext>.
  chemin text not null unique,
  texte_alternatif text not null check (char_length(btrim(texte_alternatif)) between 1 and 300),
  -- clock_timestamp : chaque photo a son propre horodatage, même insérées dans la même transaction.
  created_at timestamptz not null default clock_timestamp()
);

create index annonce_photos_annonce_idx on public.annonce_photos (annonce_id, created_at);

-- Limite : 8 photos par publication. La publication est verrouillée avant le comptage,
-- donc deux ajouts simultanés ne peuvent pas dépasser la limite.
create or replace function public.verifier_nombre_photos()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_nombre integer;
begin
  perform 1 from public.annonces where id = new.annonce_id for update;
  select count(*)::integer into v_nombre from public.annonce_photos where annonce_id = new.annonce_id;
  if v_nombre >= 8 then
    raise exception 'trop de photos pour une publication' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger annonce_photos_nombre
  before insert on public.annonce_photos
  for each row execute function public.verifier_nombre_photos();

alter table public.annonce_photos enable row level security;

-- Droits de table : la migration 0001 avait tout révoqué, il faut les accorder pour cette nouvelle table.
grant select on public.annonce_photos to anon, authenticated;
grant insert, update, delete on public.annonce_photos to authenticated;
grant all on public.annonce_photos to service_role;

-- Le public lit les photos des publications publiées ; le bureau fait tout.
create policy annonce_photos_lecture_publique on public.annonce_photos
  for select to anon, authenticated
  using (exists (
    select 1 from public.annonces a
    where a.id = annonce_photos.annonce_id and a.publiee
  ));

create policy annonce_photos_bureau on public.annonce_photos
  for all to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

-- ===== Bucket de stockage =====

-- Privé : aucun fichier n'est lisible par son adresse seule. Les pages publiques créent des URLs signées
-- (validité limitée), et seulement pour une photo de publication publiée (règles ci-dessous).
-- Limites : 5 Mo par fichier ; JPEG, PNG ou WebP seulement (pas de SVG, qui peut contenir du script).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('actualites', 'actualites', false, 5242880, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;

-- Lecture publique : seulement une photo d'une publication publiée.
create policy actualites_lecture_publiee on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'actualites'
    and exists (
      select 1
      from public.annonce_photos p
      join public.annonces a on a.id = p.annonce_id
      where p.chemin = storage.objects.name and a.publiee
    )
  );

-- Le bureau voit tous les fichiers, pour les aperçus avant publication.
create policy actualites_lecture_bureau on storage.objects
  for select to authenticated
  using (bucket_id = 'actualites' and public.est_membre_bureau());

-- Ajout : membre du bureau, et seulement dans le dossier d'une publication existante.
create policy actualites_ajout_bureau on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'actualites'
    and public.est_membre_bureau()
    and exists (select 1 from public.annonces a where a.id::text = split_part(storage.objects.name, '/', 1))
  );

create policy actualites_suppression_bureau on storage.objects
  for delete to authenticated
  using (bucket_id = 'actualites' and public.est_membre_bureau());
