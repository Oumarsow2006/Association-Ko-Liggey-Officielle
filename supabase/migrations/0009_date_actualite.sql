-- Ko Liggey : date d’actualité (migration 0009).
-- Date modifiable par le bureau, affichée sur le site et utilisée pour trier la rubrique. Elle est distincte de
-- publiee_le, qui reste l’horodatage technique de publication. Migration créée, non appliquée au projet distant.

alter table public.annonces add column date_actualite date;

-- Publications déjà présentes : le jour de publication (en UTC) tient lieu de date d’actualité ; la date de création
-- pour un brouillon. Le fuseau du site n’est pas connu de la base : le formulaire permet de corriger la date.
update public.annonces
  set date_actualite = (coalesce(publiee_le, created_at) at time zone 'UTC')::date;

alter table public.annonces alter column date_actualite set not null;

-- Une nouvelle publication sans date prend le jour du jour ; le formulaire le propose aussi.
alter table public.annonces alter column date_actualite set default ((now() at time zone 'UTC')::date);
