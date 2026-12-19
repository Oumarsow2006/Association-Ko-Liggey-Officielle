-- Ko Liggey : actions du bureau en une seule transaction (migration 0002).
-- Chaque fonction s'exécute avec les droits de l'appelant : la RLS de la 0001 s'applique.

-- Retient une demande : une place si la formation a encore de la place, sinon la liste d'attente.
-- La ligne de la formation est verrouillée : deux décisions simultanées passent l'une après l'autre.
-- Renvoie le nouveau statut, ou null si la demande n'est pas visible (absente, refusée entre-temps, ou compte non membre).
create or replace function public.retenir_demande(p_demande uuid)
returns text
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_formation uuid;
  v_capacite integer;
  v_retenues integer;
  v_statut text;
begin
  select formation_id into v_formation from public.demandes_formation where id = p_demande;
  if v_formation is null then
    return null;
  end if;

  select capacite into v_capacite from public.formations where id = v_formation for update;

  select count(*) into v_retenues
  from public.demandes_formation
  where formation_id = v_formation and statut = 'retenue' and id <> p_demande;

  v_statut := case when v_capacite is null or v_retenues < v_capacite then 'retenue' else 'liste_attente' end;
  update public.demandes_formation set statut = v_statut where id = p_demande;
  return v_statut;
end;
$$;

-- Enregistre une formation et, si sa liste de champs a changé (p_remplacer_champs), remplace ses champs.
-- Tout se fait dans une seule transaction : si une étape échoue, rien n'est modifié et les anciens champs restent.
-- p_champs : tableau JSON [{libelle, type, obligatoire, options, ordre}].
create or replace function public.enregistrer_formation(
  p_id uuid,
  p_titre text,
  p_description text,
  p_dates_texte text,
  p_lieu text,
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
begin
  update public.formations set
    titre = p_titre,
    description = p_description,
    dates_texte = p_dates_texte,
    lieu = p_lieu,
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
    delete from public.champs_formulaire where formation_id = p_id;
    insert into public.champs_formulaire (formation_id, libelle, type, obligatoire, options, ordre)
    select p_id,
           c->>'libelle',
           c->>'type',
           (c->>'obligatoire')::boolean,
           case when jsonb_typeof(c->'options') = 'array'
                then array(select jsonb_array_elements_text(c->'options'))
           end,
           (c->>'ordre')::integer
    from jsonb_array_elements(p_champs) as c;
  end if;
end;
$$;

revoke all on function public.retenir_demande(uuid) from public, anon;
grant execute on function public.retenir_demande(uuid) to authenticated, service_role;

revoke all on function public.enregistrer_formation(uuid, text, text, text, text, date, boolean, text, integer, boolean, boolean, boolean, jsonb) from public, anon;
grant execute on function public.enregistrer_formation(uuid, text, text, text, text, date, boolean, text, integer, boolean, boolean, boolean, jsonb) to authenticated, service_role;
