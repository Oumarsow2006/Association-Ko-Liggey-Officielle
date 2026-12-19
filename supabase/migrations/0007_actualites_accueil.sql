-- Ko Liggey : accueil « Actualités et réalisations » (migration 0007).
-- 1. Précision de la catégorie « Autre réalisation » : obligatoire pour cette catégorie, absente pour les autres.
-- 2. Date de publication : posée à chaque passage en publié, effacée à la dépublication. Elle sert à trier la rubrique.
-- Migration créée, non appliquée au projet distant.

alter table public.annonces
  add column categorie_precision text
  check (categorie_precision is null or char_length(btrim(categorie_precision)) between 1 and 80);

-- Publications déjà en « autre » : une précision neutre, pour pouvoir imposer la règle ci-dessous.
update public.annonces set categorie_precision = 'Autre réalisation' where categorie = 'autre';

alter table public.annonces
  add constraint annonces_precision_autre
  check ((categorie = 'autre') = (categorie_precision is not null));

alter table public.annonces add column publiee_le timestamptz;

-- Publications déjà publiées : la date de création tient lieu de date de publication.
update public.annonces set publiee_le = created_at where publiee and publiee_le is null;

create or replace function public.maintenir_date_publication()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.publiee then
    -- Une nouvelle publication, ou un retour en publié, prend la date du moment. Une simple modification la garde.
    if tg_op = 'INSERT' then
      new.publiee_le := now();
    elsif not old.publiee then
      new.publiee_le := now();
    end if;
  else
    new.publiee_le := null;
  end if;
  return new;
end;
$$;

create trigger annonces_date_publication
  before insert or update of publiee on public.annonces
  for each row execute function public.maintenir_date_publication();
