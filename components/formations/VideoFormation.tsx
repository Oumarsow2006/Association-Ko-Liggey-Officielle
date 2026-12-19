import { idVideoYoutube, urlIntegrationYoutube } from '@/lib/youtube';

/**
 * Vidéo d'une formation. Rien n'est affiché sans lien valide, donc pas de lecteur vide.
 * Pas de lecture automatique : le visiteur lance la vidéo lui-même.
 */
export function VideoFormation({ lien, titre }: { lien: string | null; titre: string }) {
  const id = idVideoYoutube(lien);
  if (id === null) return null;

  return (
    <section className="video-formation" aria-labelledby="video-formation">
      <h2 id="video-formation">Vidéo</h2>
      <div className="video-cadre">
        <iframe
          src={urlIntegrationYoutube(id)}
          title={`Vidéo : ${titre}`}
          loading="lazy"
          allow="encrypted-media; picture-in-picture; web-share"
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
        />
      </div>
      <p>
        <a href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">
          Voir la vidéo sur YouTube (nouvel onglet)
        </a>
      </p>
    </section>
  );
}
