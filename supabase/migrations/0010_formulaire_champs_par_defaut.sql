-- Ko Liggey : champs par défaut, textes d’aide et archivage des champs (migration 0010).
-- Migration additive : aucune donnée n’est supprimée ni modifiée. Elle n’est PAS appliquée au projet distant
-- tant que le bureau ne l’a pas décidé. Sans elle, l’application refuse d’enregistrer la liste des champs.

-- Colonnes nouvelles, toutes facultatives : les lignes existantes restent valides.
alter table public.champs_formulaire
  add column cle text,
  add column aide text,
  add column archive_le timestamptz;

alter table public.champs_formulaire
  add constraint champs_formulaire_cle_check check (cle is null or cle in ('prenom', 'nom', 'courriel')),
  add constraint champs_formulaire_aide_check check (aide is null or char_length(aide) <= 500);

-- Un seul champ par défaut de chaque sorte et par formation ; les champs archivés ne comptent pas.
create unique index champs_formulaire_cle_unique
  on public.champs_formulaire (formation_id, cle)
  where cle is not null and archive_le is null;

-- Le public ne lit pas les champs archivés (les anciennes demandes les gardent, côté bureau).
drop policy champs_lecture_publique on public.champs_formulaire;
create policy champs_lecture_publique on public.champs_formulaire
  for select to anon, authenticated
  using (
    archive_le is null
    and exists (
      select 1 from public.formations f
      where f.id = champs_formulaire.formation_id and f.publiee and not f.archivee
    )
  );

-- Même signature que la migration 0004 : la fonction remplace le corps, les droits sont redéclarés plus bas.
-- Changement de comportement : un champ retiré est archivé, et un champ gardé garde son identifiant,
-- donc les réponses déjà reçues restent liées à leur libellé.
create or replace function public.enregistrer_formation(
  p_id uuid,
  p_titre text,
  p_description text,
  p_dates_texte text,
  p_lieu text,
  p_date_debut date,
  p_date_limite date,
  p_gratuite boolean,
  p_prix_texte text,
  p_capacite integer,
  p_publiee boolean,
  p_archivee boolean,
  p_remplacer_champs boolean,
  p_champs jsonb
)
returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_champs jsonb := coalesce(p_champs, '[]'::jsonb);
begin
  update public.formations set
    titre = p_titre,
    description = p_description,
    dates_texte = p_dates_texte,
    lieu = p_lieu,
    date_debut = p_date_debut,
    date_limite = p_date_limite,
    gratuite = p_gratuite,
    prix_texte = p_prix_texte,
    capacite = p_capacite,
    publiee = p_publiee,
    archivee = p_archivee,
    formulaire_version = formulaire_version + case when p_remplacer_champs then 1 else 0 end
  where id = p_id;
  if not found then
    raise exception 'formation introuvable';
  end if;

  if p_remplacer_champs then
    -- Prénom, nom et courriel doivent être présents, une seule fois chacun.
    if (select count(*) from jsonb_array_elements(v_champs) c where c->>'cle' = 'prenom') <> 1
      or (select count(*) from jsonb_array_elements(v_champs) c where c->>'cle' = 'nom') <> 1
      or (select count(*) from jsonb_array_elements(v_champs) c where c->>'cle' = 'courriel') <> 1 then
      raise exception 'champs par défaut manquants';
    end if;

    -- 1. Archiver, sans supprimer, les champs absents de la liste.
    update public.champs_formulaire f set archive_le = now()
    where f.formation_id = p_id
      and f.archive_le is null
      and not exists (
        select 1 from jsonb_array_elements(v_champs) c where lower(c->>'id') = f.id::text
      );

    -- 2. Mettre à jour les champs gardés, sans changer leur identifiant.
    update public.champs_formulaire f set
      libelle = c->>'libelle',
      type = c->>'type',
      obligatoire = (c->>'obligatoire')::boolean,
      options = case when jsonb_typeof(c->'options') = 'array'
                     then array(select jsonb_array_elements_text(c->'options'))
                end,
      aide = nullif(c->>'aide', ''),
      cle = nullif(c->>'cle', ''),
      ordre = (c->>'ordre')::integer
    from jsonb_array_elements(v_champs) as c
    where f.formation_id = p_id
      and f.archive_le is null
      and lower(c->>'id') = f.id::text;

    -- 3. Ajouter les champs nouveaux (sans identifiant, ou dont l’identifiant n’est plus actif).
    insert into public.champs_formulaire (formation_id, libelle, type, obligatoire, options, aide, cle, ordre)
    select p_id,
           c->>'libelle',
           c->>'type',
           (c->>'obligatoire')::boolean,
           case when jsonb_typeof(c->'options') = 'array'
                then array(select jsonb_array_elements_text(c->'options'))
           end,
           nullif(c->>'aide', ''),
           nullif(c->>'cle', ''),
           (c->>'ordre')::integer
    from jsonb_array_elements(v_champs) as c
    where not exists (
      select 1 from public.champs_formulaire f
      where f.formation_id = p_id and f.archive_le is null and lower(c->>'id') = f.id::text
    );
  end if;
end;
$$;

revoke all on function public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb) from public, anon;
grant execute on function public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb) to authenticated, service_role;
