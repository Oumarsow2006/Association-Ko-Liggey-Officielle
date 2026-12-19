/** Champ facultatif « Lien vers la vidéo » d’une publication. Utilisé à la création et à la modification. */
export function ChampLienVideo({ defaut = '' }: { defaut?: string | null }) {
  return (
    <div className="field">
      <label htmlFor="lien_video">Lien vers la vidéo sur un réseau social (facultatif)</label>
      <input
        id="lien_video"
        name="lien_video"
        type="text"
        inputMode="url"
        autoComplete="off"
        defaultValue={defaut ?? ''}
        aria-describedby="aide-lien-video"
      />
      <p id="aide-lien-video">
        Collez le lien de la publication vidéo elle-même, et non celui du profil, commençant par https://. Instagram,
        Facebook, TikTok, X et LinkedIn sont reconnus ; une autre adresse https est acceptée avec un libellé générique.
        Les liens YouTube ne sont pas acceptés ici : ils ne concernent que les formations. Le champ vide n’affiche aucun
        bouton.
      </p>
    </div>
  );
}
