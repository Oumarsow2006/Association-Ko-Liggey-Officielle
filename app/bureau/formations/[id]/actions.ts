'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { boardSession } from '@/lib/auth';
import {
  champDepuisLigne,
  champsChanged,
  parseCapacite,
  parseChamps,
  schemaChampsEvolue,
  validerChamps,
} from '@/lib/bureau';
import type { ChampRowDb } from '@/lib/champs';
import { readText } from '@/lib/form-input';
import { isRealDate } from '@/lib/registration';
import { normaliserLienYoutube } from '@/lib/youtube';

/**
 * Enregistre une formation et ses champs, dans une seule transaction (fonction `enregistrer_formation`, migrations 0002, 0004, 0010 et 0012).
 * Si la liste des champs change, la version du formulaire augmente : les demandes gardent la version qu'elles ont vue.
 * Sans la migration 0010, rien n'est enregistré : la liste ne peut pas garder les champs par défaut.
 */
export async function saveFormation(id: string, formData: FormData): Promise<void> {
  const back = `/bureau/formations/${id}`;
  const { supabase } = await boardSession();

  const schema = await schemaChampsEvolue(supabase);
  if (schema === 'absent') redirect(`${back}?message=migration`);
  if (schema === 'erreur') redirect(`${back}?message=erreur`);

  const titre = readText(formData, 'titre');
  if (titre === '') redirect(`${back}?message=titre`);
  const capacite = parseCapacite(readText(formData, 'capacite'));
  if (!capacite.ok) redirect(`${back}?message=capacite`);
  const dateDebut = readText(formData, 'date_debut');
  if (dateDebut !== '' && !isRealDate(dateDebut)) redirect(`${back}?message=date`);
  const dateLimite = readText(formData, 'date_limite');
  if (dateLimite !== '' && !isRealDate(dateLimite)) redirect(`${back}?message=date`);

  const lien = normaliserLienYoutube(readText(formData, 'lien_youtube'));
  if (!lien.ok) redirect(`${back}?message=lien_youtube`);

  const valide = validerChamps(parseChamps(formData));
  if (!valide.ok) redirect(`${back}?message=${valide.raison}`);
  const after = valide.champs;

  // Sans lecture fiable de la liste actuelle, on ne devine pas s'il faut la remplacer.
  const { data: rows, error: readError } = await supabase
    .from('champs_formulaire')
    .select('*')
    .eq('formation_id', id)
    .order('ordre', { ascending: true });
  if (readError) redirect(`${back}?message=erreur`);
  const actifs = ((rows ?? []) as ChampRowDb[]).filter((row) => !row.archive_le);
  const before = actifs.map((row, ordre) => champDepuisLigne(row, ordre));
  const changed = champsChanged(before, after);

  const { error } = await supabase.rpc('enregistrer_formation', {
    p_id: id,
    p_titre: titre,
    p_description: readText(formData, 'description'),
    p_dates_texte: readText(formData, 'dates_texte'),
    p_lieu: readText(formData, 'lieu'),
    p_date_debut: dateDebut === '' ? null : dateDebut,
    p_date_limite: dateLimite === '' ? null : dateLimite,
    p_gratuite: formData.get('gratuite') === 'on',
    p_prix_texte: readText(formData, 'prix_texte') || null,
    p_capacite: capacite.value,
    p_publiee: formData.get('publiee') === 'on',
    p_archivee: formData.get('archivee') === 'on',
    p_remplacer_champs: changed,
    p_champs: after,
    p_lien_youtube: lien.lien,
  });
  // PGRST202 : la fonction à 15 paramètres n’existe pas encore, donc la migration 0012 n’est pas appliquée.
  if (error?.code === 'PGRST202') redirect(`${back}?message=migration_youtube`);
  if (error) redirect(`${back}?message=erreur`);
  redirect(`${back}?message=enregistre`);
}

/**
 * Supprime définitivement une formation, ses champs et ses demandes d'inscription (fonction `supprimer_formation`,
 * migration 0005). Le formulaire envoie le nombre de demandes affiché : la base refuse si ce nombre a changé
 * entre-temps, et rien n'est supprimé. La case de confirmation est vérifiée ici, côté serveur.
 */
export async function supprimerFormation(formationId: string, formData: FormData): Promise<void> {
  const back = `/bureau/formations/${formationId}`;
  const { supabase } = await boardSession();

  if (formData.get('confirmation') !== 'on') redirect(`${back}?message=confirmation`);
  const demandes = readText(formData, 'demandes');
  if (!/^\d+$/.test(demandes)) redirect(`${back}?message=erreur`);

  const { error } = await supabase.rpc('supprimer_formation', {
    p_id: formationId,
    p_demandes_attendues: Number(demandes),
  });
  if (error) {
    if (error.message.includes('demandes_modifiees')) redirect(`${back}?message=demandes_modifiees`);
    if (error.message.includes('formation introuvable')) redirect(`${back}?message=introuvable`);
    redirect(`${back}?message=erreur`);
  }
  // Les listes publiques gardent leurs données 60 secondes (lib/supabase/public.ts) : on les rafraîchit tout de suite.
  revalidatePath('/formations', 'layout');
  revalidatePath('/');
  redirect('/bureau/formations?message=supprimee');
}
