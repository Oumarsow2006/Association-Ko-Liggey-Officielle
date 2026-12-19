-- Migration 0011 : type « multi » (Cases à cocher, plusieurs réponses) pour les questions personnalisées.
-- Additive : elle élargit seulement la liste des types autorisés. Aucune ligne existante ni aucune demande n’est modifiée.
-- À appliquer après la migration 0010. Préparée dans le projet, non appliquée à Supabase.

alter table public.champs_formulaire drop constraint if exists champs_formulaire_type_check;

alter table public.champs_formulaire
  add constraint champs_formulaire_type_check
  check (type in ('text', 'choice', 'multi', 'checkbox', 'date'));
