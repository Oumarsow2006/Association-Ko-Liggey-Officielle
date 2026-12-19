'use server';

import { randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { boardSession } from '@/lib/auth';
import { readText } from '@/lib/form-input';
import {
  BUCKET_PHOTOS,
  TAILLE_MAX_PHOTO,
  TEXTE_ALTERNATIF_MAX,
  cheminPhotoAccueil,
  detecterTypePhoto,
  texteFacultatif,
} from '@/lib/photos';

const PAGE = '/bureau/personnalisation';

/** Message d’une écriture refusée : une table absente (migration 0014 non appliquée) a son propre message. */
function messageEchec(error: { message: string }): string {
  return error.message.includes('accueil_photo') ? 'migration_accueil' : 'photo_accueil_echec';
}

/**
 * Enregistre la photo d’accueil. Ordre : contrôles, lecture de l’ancienne photo, envoi du nouveau fichier,
 * écriture de la ligne, puis retrait de l’ancien fichier. Si l’écriture échoue, le nouveau fichier est retiré
 * et l’ancienne photo reste en place.
 */
export async function enregistrerPhotoAccueil(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();

  const fichier = formData.get('photo');
  if (!(fichier instanceof File) || fichier.size === 0) redirect(`${PAGE}?message=photo_aucune`);
  if (fichier.size > TAILLE_MAX_PHOTO) redirect(`${PAGE}?message=photo_taille`);
  const type = detecterTypePhoto(new Uint8Array(await fichier.slice(0, 12).arrayBuffer()));
  if (type === null) redirect(`${PAGE}?message=photo_format`);

  const alt = texteFacultatif(readText(formData, 'texte_alternatif'), TEXTE_ALTERNATIF_MAX);
  if (!('valeur' in alt)) redirect(`${PAGE}?message=photo_alt`);
  if (alt.valeur === null) redirect(`${PAGE}?message=accueil_alt`);

  const { data: actuelle, error: lectureError } = await supabase
    .from('accueil_photo')
    .select('chemin')
    .eq('id', 1)
    .maybeSingle();
  if (lectureError) redirect(`${PAGE}?message=${messageEchec(lectureError)}`);

  const chemin = cheminPhotoAccueil(type, randomUUID());
  const { error: envoiError } = await supabase.storage
    .from(BUCKET_PHOTOS)
    .upload(chemin, fichier, { contentType: type, upsert: false });
  if (envoiError) redirect(`${PAGE}?message=photo_accueil_echec`);

  const { error } = await supabase
    .from('accueil_photo')
    .upsert({ id: 1, chemin, texte_alternatif: alt.valeur }, { onConflict: 'id' });
  if (error) {
    // Rien n’a été enregistré : le nouveau fichier est retiré, l’ancienne photo reste en place.
    await supabase.storage.from(BUCKET_PHOTOS).remove([chemin]);
    redirect(`${PAGE}?message=${messageEchec(error)}`);
  }

  // La nouvelle photo est en place. L’ancien fichier n’est plus lisible par le public : on le retire, au mieux.
  if (actuelle && actuelle.chemin !== chemin) await supabase.storage.from(BUCKET_PHOTOS).remove([actuelle.chemin]);
  revalidatePath('/');
  redirect(`${PAGE}?message=photo_accueil_enregistree`);
}
