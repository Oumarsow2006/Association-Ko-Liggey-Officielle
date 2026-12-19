-- Ko Liggey : photo principale de l’accueil, modifiable depuis le bureau (migration 0014).
-- Additive : une table à une seule ligne, ses règles d’accès, et des règles de stockage pour le dossier « accueil »
-- du bucket « actualites » (privé, créé en 0006). Aucune table ni règle existante n’est modifiée.
-- Migration créée, non appliquée au projet distant. Tant qu’elle ne l’est pas, la page d’accueil garde sa photo d’origine.

-- ===== Photo d’accueil =====

create table public.accueil_photo (
  -- Une seule photo d’accueil : la ligne porte toujours l’identifiant 1. Absente tant que le bureau n’en a pas enregistré.
  id smallint primary key default 1 check (id = 1),
  -- Chemin du fichier dans le bucket « actualites » : accueil/<nom aléatoire>.<ext>.
  chemin text not null check (chemin ~ '^accueil/[^/]+$'),
  -- Obligatoire : la photo d’accueil doit être décrite pour les personnes qui ne la voient pas.
  texte_alternatif text not null check (char_length(btrim(texte_alternatif)) between 1 and 300)
);

alter table public.accueil_photo enable row level security;

-- Droits de table : la migration 0001 avait tout révoqué, il faut les accorder pour cette nouvelle table.
grant select on public.accueil_photo to anon, authenticated;
grant insert, update, delete on public.accueil_photo to authenticated;
grant all on public.accueil_photo to service_role;

-- Le public lit la photo d’accueil ; le bureau seul la modifie.
create policy accueil_photo_lecture_publique on public.accueil_photo
  for select to anon, authenticated
  using (true);

create policy accueil_photo_bureau on public.accueil_photo
  for all to authenticated
  using (public.est_membre_bureau())
  with check (public.est_membre_bureau());

-- ===== Stockage : dossier « accueil » du bucket « actualites » =====

-- Lecture publique : seulement le fichier enregistré comme photo d’accueil. Une ancienne photo n’est plus lisible.
create policy accueil_lecture_publique on storage.objects
  for select to anon, authenticated
  using (
    bucket_id = 'actualites'
    and exists (select 1 from public.accueil_photo p where p.chemin = storage.objects.name)
  );

-- Ajout : membre du bureau, et seulement un fichier directement dans le dossier « accueil ».
-- La lecture par le bureau et la suppression sont déjà couvertes par les règles de la migration 0006.
create policy accueil_ajout_bureau on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'actualites'
    and storage.objects.name ~ '^accueil/[^/]+$'
    and public.est_membre_bureau()
  );
