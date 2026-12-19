'use server';

import { isPastDeadline, todayOnSite } from '@/lib/calendrier';
import { getFormation } from '@/lib/content';
import type { FormState } from '@/lib/form-state';
import { clientIp, readText, readTexts, validateContact } from '@/lib/form-input';
import { retirerDoublons } from '@/lib/champs';
import { validateRegistration } from '@/lib/registration';
import { createAdminClient } from '@/lib/supabase/admin';
import { verifyTurnstile } from '@/lib/turnstile';

/** Enregistre une demande d'inscription à une formation publiée. Ne crée aucun compte. */
export async function submitRegistration(
  formationSlug: string,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const human = await verifyTurnstile(readText(formData, 'cf-turnstile-response'), await clientIp());
  if (!human) return { status: 'error', error: 'captcha' };

  // Lecture sans cache : une formation fermée entre-temps ne doit plus recevoir de demande.
  const found = await getFormation(formationSlug, { fresh: true });
  if (!found.ok) return { status: 'error', error: 'unavailable' };
  if (
    found.data === null ||
    !found.data.formation.publiee ||
    found.data.formation.archivee ||
    isPastDeadline(found.data.formation.date_limite, todayOnSite())
  ) {
    return { status: 'error', error: 'closed' };
  }
  const { formation } = found.data;
  // Les champs affichés sont ceux qui sont validés : même liste, sans les questions qui répètent un champ par défaut.
  const champs = retirerDoublons(found.data.champs);

  const nom = readText(formData, 'nom');
  const courriel = readText(formData, 'courriel');
  const values: Record<string, unknown> = {};
  for (const champ of champs) {
    values[champ.id] = champ.type === 'multi' ? readTexts(formData, champ.id) : readText(formData, champ.id);
  }

  const contactErrors = validateContact(nom, courriel);
  const result = validateRegistration(champs, values);
  const errors = { ...contactErrors, ...(result.ok ? {} : result.errors) };
  if (!result.ok || Object.keys(contactErrors).length > 0) {
    return { status: 'error', errors, values };
  }

  // Nom et courriel ont leurs propres colonnes : les réponses gardent le prénom (clé « prenom ») et les champs personnalisés.
  const reponses = { ...result.data };
  delete reponses.nom;
  delete reponses.courriel;
  const admin = createAdminClient();
  if (!admin) return { status: 'error', error: 'unavailable' };
  const { error } = await admin.from('demandes_formation').insert({
    formation_id: formation.id,
    formulaire_version: formation.formulaire_version,
    reponses,
    nom,
    courriel,
    statut: 'reçue',
  });
  if (error) return { status: 'error', error: 'unavailable' };
  return { status: 'ok' };
}
