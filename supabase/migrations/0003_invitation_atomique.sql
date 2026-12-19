-- Ko Liggey : acceptation d'une invitation en une seule transaction (migration 0003).
-- Le lien est consommé et la demande créée dans la même transaction : si la création échoue, le lien reste utilisable.
-- La mise à jour est conditionnelle (used_at is null) : quand deux envois arrivent ensemble, Postgres verrouille
-- la ligne, et le second ne trouve plus le lien libre.
-- Renvoie l'identifiant de la demande, ou null si le lien est inconnu, déjà utilisé ou expiré.
-- Réservée au serveur (service_role) : le visiteur n'appelle jamais cette fonction directement.

create or replace function public.accepter_invitation(p_token_hash text, p_nom text, p_message text)
returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_invitation_id uuid;
  v_courriel text;
  v_demande uuid;
begin
  update public.invitations_adhesion
  set used_at = now()
  where token_hash = p_token_hash
    and used_at is null
    and expires_at > now()
  returning id, courriel into v_invitation_id, v_courriel;
  if not found then
    return null;
  end if;

  insert into public.demandes_adhesion (nom, courriel, message, statut, origine, invitation_id)
  values (p_nom, v_courriel, p_message, 'reçue', 'invitation', v_invitation_id)
  returning id into v_demande;
  return v_demande;
end;
$$;

revoke all on function public.accepter_invitation(text, text, text) from public, anon, authenticated;
grant execute on function public.accepter_invitation(text, text, text) to service_role;
