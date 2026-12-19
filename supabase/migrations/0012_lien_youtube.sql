-- Ko Liggey : lien YouTube facultatif pour les formations (migration 0012).
-- Migration additive : aucune donnée n’est supprimée ni modifiée. Elle n’est PAS appliquée au projet distant
-- tant que le bureau ne l’a pas décidé. Le code qui lit ou écrit lien_youtube ne doit être mis en ligne
-- qu’après son application : sinon les pages formations ne se chargent pas.

-- Colonne facultative : vide pour les formations existantes, donc rien ne change pour elles.
-- Seule la forme canonique est acceptée (celle que l’application enregistre après vérification).
alter table public.formations
  add column lien_youtube text;

alter table public.formations
  add constraint formations_lien_youtube_check
  check (lien_youtube is null or lien_youtube ~ '^https://www\.youtube\.com/watch\?v=[A-Za-z0-9_-]{11}$');

-- Nouveau paramètre facultatif (défaut null), donc il faut retirer l’ancienne signature à 14 paramètres,
-- sinon les deux signatures se disputeraient les appels. Le corps reprend la migration 0010, plus le lien.
drop function if exists public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb);

create function public.enregistrer_formation(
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
  p_champs jsonb,
  p_lien_youtube text default null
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
    lien_youtube = p_lien_youtube,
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

revoke all on function public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb, text) from public, anon;
grant execute on function public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb, text) to authenticated, service_role;
