/** Champ facultatif « Lien YouTube » des formations. Utilisé à la création et à la modification. */
export function ChampLienYoutube({ defaut = '' }: { defaut?: string | null }) {
  return (
    <div className="field">
      <label htmlFor="lien_youtube">Lien YouTube (facultatif)</label>
      <input
        id="lien_youtube"
        name="lien_youtube"
        type="text"
        inputMode="url"
        autoComplete="off"
        defaultValue={defaut ?? ''}
        aria-describedby="aide-lien-youtube"
      />
      <p id="aide-lien-youtube">
        Collez le lien complet d’une vidéo YouTube, commençant par https://. Formes acceptées :
        https://www.youtube.com/watch?v=identifiant, https://youtu.be/identifiant ou
        https://www.youtube.com/embed/identifiant. Les listes de lecture, les chaînes et les liens en http:// ne sont pas
        acceptés. Une fois enregistrée, la vidéo s’affiche sur la page de la formation ; le champ vide n’affiche rien.
      </p>
    </div>
  );
}
