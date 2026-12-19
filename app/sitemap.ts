import type { MetadataRoute } from 'next';
import { createPublicClient } from '@/lib/supabase/public';

export const dynamic = 'force-dynamic';

const publicPaths = [
  '/',
  '/association',
  '/annonces',
  '/formations',
  '/adherer',
  '/mentions-legales',
  '/confidentialite',
];

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const siteUrl = (
    process.env.NEXT_PUBLIC_SITE_URL || 'https://association-ko-liggey.vercel.app'
  ).replace(/\/+$/, '');
  const urls: MetadataRoute.Sitemap = publicPaths.map((path) => ({ url: `${siteUrl}${path}` }));
  const supabase = createPublicClient();

  if (!supabase) {
    console.error('Sitemap: Supabase public configuration is missing; dynamic pages were omitted.');
    return urls;
  }

  try {
    const [annonces, formations] = await Promise.all([
      supabase.from('annonces').select('slug').eq('publiee', true),
      supabase.from('formations').select('slug').eq('publiee', true).eq('archivee', false),
    ]);

    if (annonces.error) {
      console.error('Sitemap: published announcements could not be loaded.', annonces.error);
    } else {
      urls.push(...(annonces.data ?? []).map(({ slug }) => ({ url: `${siteUrl}/annonces/${slug}` })));
    }

    if (formations.error) {
      console.error('Sitemap: published formations could not be loaded.', formations.error);
    } else {
      urls.push(...(formations.data ?? []).map(({ slug }) => ({ url: `${siteUrl}/formations/${slug}` })));
    }
  } catch (error) {
    console.error('Sitemap: dynamic pages could not be loaded.', error);
  }

  return urls;
}
