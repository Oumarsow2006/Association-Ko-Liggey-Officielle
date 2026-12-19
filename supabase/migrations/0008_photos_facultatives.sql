-- Ko Liggey : photos facultatives et légende (migration 0008).
-- 1. Le texte alternatif devient facultatif : absent (null) pour une photo purement décorative. Un texte vide
--    ou blanc reste refusé : il faut l'effacer (null), pas l'enregistrer vide.
-- 2. Légende visible facultative, affichée sous la photo.
-- Migration créée, non appliquée au projet distant.

alter table public.annonce_photos alter column texte_alternatif drop not null;

alter table public.annonce_photos drop constraint annonce_photos_texte_alternatif_check;

alter table public.annonce_photos
  add constraint annonce_photos_texte_alternatif_check
  check (texte_alternatif is null or char_length(btrim(texte_alternatif)) between 1 and 300);

alter table public.annonce_photos
  add column legende text
  check (legende is null or char_length(btrim(legende)) between 1 and 200);
