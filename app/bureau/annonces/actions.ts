'use server';

import { randomBytes, randomUUID } from 'node:crypto';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { uniqueSlug } from '@/lib/bureau';
import { parseCategorie, parseDateActualite, precisionPour } from '@/lib/actualites';
import { boardSession } from '@/lib/auth';
import { readText } from '@/lib/form-input';
import { normaliserLienVideo } from '@/lib/lien-video';
import {
  BUCKET_PHOTOS,
  LEGENDE_MAX,
  MAX_PHOTOS_PAR_ENVOI,
  MAX_PHOTOS_PAR_PUBLICATION,
  TAILLE_MAX_PHOTO,
  TEXTE_ALTERNATIF_MAX,
  cheminPhoto,
  detecterTypePhoto,
  texteFacultatif,
  type TypePhoto,
} from '@/lib/photos';

const suffix = () => randomBytes(3).toString('hex');
/** Code PostgreSQL « check_violation » : le déclencheur de la migration 0006 le lève au neuvième rang. */
const CODE_LIMITE_PHOTOS = '23514';

type SessionBureau = Awaited<ReturnType<typeof boardSession>>['supabase'];

/**
 * Les pages publiques d'actualités peuvent garder une réponse en cache : après chaque changement, on rafraîchit
 * l'accueil et toute la rubrique, détail compris, pour qu'un changement se voie tout de suite.
 */
function rafraichirActualites(): void {
  revalidatePath('/annonces', 'layout');
  revalidatePath('/');
}

/** Message d’une écriture refusée : une colonne absente (migration 0013 non appliquée) a son propre message. */
function messageEchec(error: { message: string }): string {
  return error.message.includes('lien_video') ? 'migration_video' : 'erreur';
}

/** Retire des fichiers du stockage, avec un second essai. Renvoie false si certains restent : l'appelant le dit au bureau. */
async function retirerFichiers(supabase: SessionBureau, chemins: string[]): Promise<boolean> {
  if (chemins.length === 0) return true;
  for (let essai = 1; essai <= 2; essai++) {
    const { error } = await supabase.storage.from(BUCKET_PHOTOS).remove(chemins);
    if (!error) return true;
  }
  console.error(`Fichiers de photos non retirés du stockage : ${chemins.length}.`);
  return false;
}

export async function createAnnonce(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const titre = readText(formData, 'titre');
  if (titre === '') redirect('/bureau/annonces?message=titre');
  const categorie = parseCategorie(readText(formData, 'categorie'));
  if (categorie === null) redirect('/bureau/annonces?message=categorie');
  const precision = precisionPour(categorie, readText(formData, 'categorie_precision'));
  if ('erreur' in precision) redirect('/bureau/annonces?message=categorie_precision');
  const dateActualite = parseDateActualite(readText(formData, 'date_actualite'));
  if (dateActualite === null) redirect('/bureau/annonces?message=date_actualite');
  const lienVideo = normaliserLienVideo(readText(formData, 'lien_video'));
  if (!lienVideo.ok) redirect('/bureau/annonces?message=lien_video');

  const { error } = await supabase.from('annonces').insert({
    slug: uniqueSlug(titre, suffix()),
    titre,
    texte: readText(formData, 'texte'),
    categorie,
    categorie_precision: precision.precision,
    date_actualite: dateActualite,
    lien_video: lienVideo.lien,
    publiee: formData.get('publiee') === 'on',
  });
  if (error) redirect(`/bureau/annonces?message=${messageEchec(error)}`);
  rafraichirActualites();
  redirect('/bureau/annonces?message=cree');
}

/** Modifie une publication : titre, texte, catégorie, précision, publication. Les photos se gèrent sur la même page. */
export async function modifierAnnonce(annonceId: string, formData: FormData): Promise<void> {
  const back = `/bureau/annonces/${annonceId}`;
  const { supabase } = await boardSession();
  const titre = readText(formData, 'titre');
  if (titre === '') redirect(`${back}?message=titre`);
  const categorie = parseCategorie(readText(formData, 'categorie'));
  if (categorie === null) redirect(`${back}?message=categorie`);
  const precision = precisionPour(categorie, readText(formData, 'categorie_precision'));
  if ('erreur' in precision) redirect(`${back}?message=categorie_precision`);
  const dateActualite = parseDateActualite(readText(formData, 'date_actualite'));
  if (dateActualite === null) redirect(`${back}?message=date_actualite`);
  // Un lien refusé arrête tout : l'ancien lien reste en place, rien n'est écrit.
  const lienVideo = normaliserLienVideo(readText(formData, 'lien_video'));
  if (!lienVideo.ok) redirect(`${back}?message=lien_video`);

  const { data, error } = await supabase
    .from('annonces')
    .update({
      titre,
      texte: readText(formData, 'texte'),
      categorie,
      categorie_precision: precision.precision,
      date_actualite: dateActualite,
      lien_video: lienVideo.lien,
      publiee: formData.get('publiee') === 'on',
    })
    .eq('id', annonceId)
    .select('id');
  if (error) redirect(`${back}?message=${messageEchec(error)}`);
  if (!data || data.length === 0) redirect('/bureau/annonces?message=introuvable');
  rafraichirActualites();
  redirect(`${back}?message=enregistre`);
}

export async function setPublication(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const { data, error } = await supabase
    .from('annonces')
    .update({ publiee: readText(formData, 'publiee') === 'true' })
    .eq('id', readText(formData, 'id'))
    .select('id');
  if (error) redirect('/bureau/annonces?message=erreur');
  if (!data || data.length === 0) redirect('/bureau/annonces?message=introuvable');
  rafraichirActualites();
  redirect('/bureau/annonces?message=enregistre');
}

/**
 * Supprime une publication et ses photos. Les chemins sont lus avant la suppression : la base supprime les lignes
 * des photos en cascade, mais pas leurs fichiers. Si la lecture échoue, rien n'est supprimé.
 */
export async function supprimerAnnonce(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const id = readText(formData, 'id');

  const { data: photos, error: lectureError } = await supabase.from('annonce_photos').select('chemin').eq('annonce_id', id);
  if (lectureError) redirect('/bureau/annonces?message=erreur');

  const { error } = await supabase.from('annonces').delete().eq('id', id);
  if (error) redirect('/bureau/annonces?message=erreur');
  rafraichirActualites();

  const chemins = ((photos ?? []) as { chemin: string }[]).map((photo) => photo.chemin);
  // La publication est déjà supprimée : un fichier qui reste est invisible du public, mais le bureau doit le savoir.
  if (!(await retirerFichiers(supabase, chemins))) redirect('/bureau/annonces?message=supprime_fichiers_restants');
  redirect('/bureau/annonces?message=supprime');
}

/**
 * Ajoute des photos à une publication (4 au plus par envoi, 8 au total). Tout est contrôlé avant le premier envoi :
 * nombre, taille, format réel (premiers octets, pas le type déclaré), texte alternatif et légende, tous deux
 * facultatifs. Tout ou rien : chaque fichier est envoyé, puis toutes les lignes sont enregistrées en une seule
 * insertion. Un échec à une étape retire les fichiers déjà envoyés, et le message dit qu'aucune photo n'a été ajoutée.
 */
export async function ajouterPhotos(annonceId: string, formData: FormData): Promise<void> {
  const back = `/bureau/annonces/${annonceId}`;
  const { supabase } = await boardSession();

  const fichiers = formData.getAll('photos').filter((v): v is File => v instanceof File && v.size > 0);
  const textes = formData.getAll('alt').map((v) => (typeof v === 'string' ? v : ''));
  const legendes = formData.getAll('legende').map((v) => (typeof v === 'string' ? v : ''));
  if (fichiers.length === 0) redirect(`${back}?message=photo_aucune`);
  if (fichiers.length > MAX_PHOTOS_PAR_ENVOI) redirect(`${back}?message=photo_trop_nombreuses`);
  if (textes.length !== fichiers.length || legendes.length !== fichiers.length) redirect(`${back}?message=photo_alt`);

  const descriptions: { texte_alternatif: string | null; legende: string | null }[] = [];
  for (let i = 0; i < fichiers.length; i++) {
    const alt = texteFacultatif(textes[i], TEXTE_ALTERNATIF_MAX);
    const legende = texteFacultatif(legendes[i], LEGENDE_MAX);
    if (!('valeur' in alt)) redirect(`${back}?message=photo_alt`);
    if (!('valeur' in legende)) redirect(`${back}?message=photo_legende`);
    descriptions.push({ texte_alternatif: alt.valeur, legende: legende.valeur });
  }
  if (fichiers.some((f) => f.size > TAILLE_MAX_PHOTO)) redirect(`${back}?message=photo_taille`);

  const types: TypePhoto[] = [];
  for (const fichier of fichiers) {
    const type = detecterTypePhoto(new Uint8Array(await fichier.slice(0, 12).arrayBuffer()));
    if (type === null) redirect(`${back}?message=photo_format`);
    types.push(type);
  }

  const { data: existantes, error: lectureError } = await supabase
    .from('annonce_photos')
    .select('id')
    .eq('annonce_id', annonceId);
  if (lectureError) redirect(`${back}?message=erreur`);
  if ((existantes ?? []).length + fichiers.length > MAX_PHOTOS_PAR_PUBLICATION) redirect(`${back}?message=photo_limite`);

  const envoyes: string[] = [];
  for (let i = 0; i < fichiers.length; i++) {
    const chemin = cheminPhoto(annonceId, types[i], randomUUID());
    const { error: envoiError } = await supabase.storage
      .from(BUCKET_PHOTOS)
      .upload(chemin, fichiers[i], { contentType: types[i], upsert: false });
    if (envoiError) {
      await retirerFichiers(supabase, envoyes);
      redirect(`${back}?message=photos_non_ajoutees`);
    }
    envoyes.push(chemin);
  }

  const { error } = await supabase
    .from('annonce_photos')
    .insert(envoyes.map((chemin, i) => ({ annonce_id: annonceId, chemin, ...descriptions[i] })));
  if (error) {
    await retirerFichiers(supabase, envoyes);
    redirect(`${back}?message=${error.code === CODE_LIMITE_PHOTOS ? 'photo_limite' : 'photos_non_ajoutees'}`);
  }
  rafraichirActualites();
  redirect(`${back}?message=photos_ajoutees`);
}

/** Retire une photo : sa ligne d'abord, puis son fichier. Le chemin est relu en base, jamais pris du formulaire. */
export async function supprimerPhoto(formData: FormData): Promise<void> {
  const annonceId = readText(formData, 'annonceId');
  const back = `/bureau/annonces/${annonceId}`;
  const { supabase } = await boardSession();

  const { data, error } = await supabase
    .from('annonce_photos')
    .delete()
    .eq('id', readText(formData, 'id'))
    .eq('annonce_id', annonceId)
    .select('chemin');
  if (error) redirect(`${back}?message=erreur`);
  const lignes = (data ?? []) as { chemin: string }[];
  if (lignes.length === 0) redirect(`${back}?message=introuvable`);
  rafraichirActualites();

  // La ligne est supprimée : la photo n'est plus sur le site, même si son fichier resterait à effacer.
  if (!(await retirerFichiers(supabase, lignes.map((ligne) => ligne.chemin)))) {
    redirect(`${back}?message=photo_supprimee_fichier_restant`);
  }
  redirect(`${back}?message=photo_supprimee`);
}

/** Modifie le texte alternatif et la légende d'une photo, tous deux facultatifs : un champ vide est effacé. */
export async function modifierDescriptionPhoto(formData: FormData): Promise<void> {
  const annonceId = readText(formData, 'annonceId');
  const back = `/bureau/annonces/${annonceId}`;
  const alt = texteFacultatif(readText(formData, 'texte_alternatif'), TEXTE_ALTERNATIF_MAX);
  const legende = texteFacultatif(readText(formData, 'legende'), LEGENDE_MAX);
  if (!('valeur' in alt)) redirect(`${back}?message=photo_alt`);
  if (!('valeur' in legende)) redirect(`${back}?message=photo_legende`);
  const { supabase } = await boardSession();

  const { data, error } = await supabase
    .from('annonce_photos')
    .update({ texte_alternatif: alt.valeur, legende: legende.valeur })
    .eq('id', readText(formData, 'id'))
    .eq('annonce_id', annonceId)
    .select('id');
  if (error) redirect(`${back}?message=erreur`);
  if (!data || data.length === 0) redirect(`${back}?message=introuvable`);
  rafraichirActualites();
  redirect(`${back}?message=description_enregistree`);
}
