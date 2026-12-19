'use server';

import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { uniqueSlug } from '@/lib/bureau';
import { boardSession } from '@/lib/auth';
import { readText } from '@/lib/form-input';
import { normaliserLienYoutube } from '@/lib/youtube';

export async function createFormation(formData: FormData): Promise<void> {
  const { supabase } = await boardSession();
  const titre = readText(formData, 'titre');
  if (titre === '') redirect('/bureau/formations?message=titre');
  const lien = normaliserLienYoutube(readText(formData, 'lien_youtube'));
  if (!lien.ok) redirect('/bureau/formations?message=lien_youtube');

  // La colonne lien_youtube n’est envoyée que si un lien est donné : sans lui, la création ne dépend pas de la migration 0012.
  const { data, error } = await supabase
    .from('formations')
    .insert({
      slug: uniqueSlug(titre, randomBytes(3).toString('hex')),
      titre,
      publiee: false,
      ...(lien.lien === null ? {} : { lien_youtube: lien.lien }),
    })
    .select('id')
    .single();
  if (error || !data) {
    // PostgREST ne connaît pas la colonne tant que la migration 0012 n’est pas appliquée.
    if (error?.message.includes('lien_youtube')) redirect('/bureau/formations?message=migration_youtube');
    redirect('/bureau/formations?message=erreur');
  }
  redirect(`/bureau/formations/${(data as { id: string }).id}?message=cree`);
}
