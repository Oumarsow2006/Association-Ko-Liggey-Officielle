-- Ko Liggey : suppression d'une formation par le bureau (migration 0005).
-- Supprime la formation, ses champs et ses demandes d'inscription dans une seule transaction.
-- Les champs et les demandes partent en cascade (clés étrangères « on delete cascade », migration 0001) :
-- l'interface affiche ce décompte avant la suppression.
-- Le nombre de demandes doit être celui que le bureau a vu : si une demande est arrivée entre-temps,
-- rien n'est supprimé et l'erreur « demandes_modifiees » est renvoyée.
-- La formation est verrouillée : une inscription simultanée attend la fin de la suppression, puis échoue proprement.
-- Droits de l'appelant (security invoker) : la RLS de la migration 0001 s'applique. Un compte non membre ne voit pas la formation.

create or replace function public.supprimer_formation(p_id uuid, p_demandes_attendues integer)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_demandes integer;
begin
  perform 1 from public.formations where id = p_id for update;
  if not found then
    raise exception 'formation introuvable';
  end if;

  select count(*)::integer into v_demandes from public.demandes_formation where formation_id = p_id;
  if v_demandes <> p_demandes_attendues then
    raise exception 'demandes_modifiees';
  end if;

  delete from public.formations where id = p_id;
  return v_demandes;
end;
$$;

revoke all on function public.supprimer_formation(uuid, integer) from public, anon;
grant execute on function public.supprimer_formation(uuid, integer) to authenticated, service_role;
