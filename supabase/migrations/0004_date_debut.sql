-- Ko Liggey : date de début des formations (migration 0004).
-- Sert à masquer les formations passées de « Formations à venir ».
-- Date vide = date inconnue : la formation reste affichée comme à venir.
alter table public.formations add column date_debut date;

-- La signature de enregistrer_formation change (p_date_debut) : il faut la supprimer avant de la recréer.
drop function public.enregistrer_formation(uuid, text, text, text, text, date, boolean, text, integer, boolean, boolean, boolean, jsonb);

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

revoke all on function public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb) from public, anon;
grant execute on function public.enregistrer_formation(uuid, text, text, text, text, date, date, boolean, text, integer, boolean, boolean, boolean, jsonb) to authenticated, service_role;
