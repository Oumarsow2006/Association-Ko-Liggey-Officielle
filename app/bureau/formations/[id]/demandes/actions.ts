'use server';

import { redirect } from 'next/navigation';
import { boardSession } from '@/lib/auth';
import { readText } from '@/lib/form-input';

/**
 * Retient une demande : une place si la formation a encore de la place, sinon la liste d'attente.
 * La décision se prend dans la base (fonction `retenir_demande`, migration 0002) : deux clics simultanés
 * ne peuvent pas dépasser le nombre de places.
 */
export async function retenirDemande(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const back = `/bureau/formations/${readText(formData, 'formationId')}/demandes`;

  const { data, error } = await supabase.rpc('retenir_demande', { p_demande: readText(formData, 'id') });
  if (error) redirect(`${back}?message=erreur`);
  if (data === null) redirect(`${back}?message=introuvable`);
  redirect(`${back}?message=${data === 'retenue' ? 'retenue' : 'attente'}`);
}

export async function mettreEnAttente(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const formationId = readText(formData, 'formationId');
  const back = `/bureau/formations/${formationId}/demandes`;
  const { data, error } = await supabase
    .from('demandes_formation')
    .update({ statut: 'liste_attente' })
    .eq('id', readText(formData, 'id'))
    .select('id');
  if (error) redirect(`${back}?message=erreur`);
  if (!data || data.length === 0) redirect(`${back}?message=introuvable`);
  redirect(`${back}?message=attente`);
}

/** Refuser une demande la supprime, avec ses données personnelles. */
export async function refuserDemande(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const formationId = readText(formData, 'formationId');
  const back = `/bureau/formations/${formationId}/demandes`;
  const { error } = await supabase.from('demandes_formation').delete().eq('id', readText(formData, 'id'));
  if (error) redirect(`${back}?message=erreur`);
  redirect(`${back}?message=refuse`);
}
