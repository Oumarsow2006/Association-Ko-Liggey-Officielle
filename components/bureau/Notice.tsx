const TEXTES: Record<string, string> = {
  cree: 'Enregistré.',
  enregistre: 'Modifications enregistrées.',
  supprime: 'Supprimé.',
  supprime_fichiers_restants:
    'La publication est supprimée, mais certains fichiers de photos n’ont pas pu être effacés du stockage. Signalez-le à l’équipe technique.',
  supprimee: 'Formation supprimée, avec ses champs et ses demandes d’inscription.',
  confirmation: 'Cochez la case pour confirmer la suppression.',
  categorie: 'Choisissez une catégorie dans la liste.',
  date_actualite: 'Indiquez une date réelle pour l’actualité, au format jour, mois, année.',
  categorie_precision:
    'Précisez le type de réalisation, en 80 caractères au plus, pour la catégorie « Autre réalisation ».',
  photos_ajoutees: 'Photos ajoutées.',
  photos_non_ajoutees: 'Aucune photo n’a été ajoutée : l’envoi a échoué. Réessayez avec les mêmes fichiers.',
  photo_supprimee: 'Photo retirée.',
  photo_supprimee_fichier_restant:
    'La photo n’apparaît plus sur le site, mais son fichier n’a pas pu être effacé du stockage. Signalez-le à l’équipe technique.',
  description_enregistree: 'Description de la photo enregistrée.',
  photo_aucune: 'Choisissez au moins une photo.',
  photo_trop_nombreuses: 'Quatre photos au plus par envoi.',
  photo_limite: 'Une publication accepte huit photos au plus. Retirez-en avant d’en ajouter.',
  photo_taille: 'Chaque photo doit faire 5 Mo au plus.',
  photo_format: 'Formats acceptés : JPEG, PNG ou WebP.',
  photo_alt: 'Le texte alternatif d’une photo fait 300 caractères au plus.',
  photo_legende: 'La légende d’une photo fait 200 caractères au plus.',
  demandes_modifiees:
    'Des demandes d’inscription sont arrivées depuis l’affichage de la page. Rien n’a été supprimé : vérifiez la liste, puis recommencez.',
  titre: 'Le titre est obligatoire.',
  capacite: 'La capacité doit être un nombre entier positif, ou vide pour des places illimitées.',
  date: 'La date limite doit être une date réelle.',
  choix: 'Un champ « Choix » ou « Cases à cocher » doit avoir au moins une option. Ajoutez-la dans la liste des options.',
  options:
    'Les options d’un champ « Choix » ou « Cases à cocher » doivent être différentes les unes des autres, et faire 200 caractères au plus.',
  libelle: 'Chaque champ doit avoir un libellé, de 200 caractères au plus.',
  aide: 'Le texte d’aide d’un champ fait 500 caractères au plus.',
  champs_defaut: 'Le prénom, le nom et le courriel doivent rester dans le formulaire, une seule fois chacun.',
  migration:
    'La migration 0010 de la base n’est pas encore appliquée : la liste des champs ne peut pas être enregistrée. Rien n’a été modifié.',
  lien_youtube:
    'Le lien YouTube n’est pas reconnu. Collez le lien complet, commençant par https://, sous une des formes indiquées sous le champ. Rien n’a été modifié.',
  migration_youtube:
    'La migration 0012 de la base n’est pas encore appliquée : le lien YouTube ne peut pas être enregistré. Rien n’a été modifié.',
  lien_video:
    'Le lien vidéo n’est pas accepté. Collez le lien complet d’une publication vidéo, commençant par https://, sans lien YouTube (ils sont réservés aux formations). Rien n’a été modifié.',
  migration_video:
    'La migration 0013 de la base n’est pas encore appliquée : le lien vidéo ne peut pas être enregistré. Rien n’a été modifié.',
  photo_accueil_enregistree: 'Photo d’accueil enregistrée. Elle remplace l’ancienne sur la page d’accueil.',
  photo_accueil_echec:
    'La photo d’accueil n’a pas été enregistrée : l’ancienne photo reste affichée. Réessayez avec le même fichier.',
  migration_accueil:
    'La migration 0014 de la base n’est pas encore appliquée : la photo d’accueil ne peut pas être enregistrée. Rien n’a été modifié.',
  accueil_alt: 'Décrivez la photo d’accueil : le texte alternatif est obligatoire.',
  refuse: 'Demande refusée. Ses données personnelles ont été supprimées.',
  retenue: 'Demande retenue.',
  attente: 'Formation pleine : la demande est mise en liste d’attente.',
  acceptee: 'Demande d’adhésion acceptée.',
  introuvable: 'Cet élément est introuvable : il a peut-être été supprimé entre-temps.',
  erreur: 'Une erreur est survenue. Réessayez.',
};

const ERREURS = [
  'titre',
  'capacite',
  'date',
  'choix',
  'options',
  'libelle',
  'aide',
  'champs_defaut',
  'migration',
  'lien_youtube',
  'migration_youtube',
  'lien_video',
  'migration_video',
  'photo_accueil_echec',
  'migration_accueil',
  'accueil_alt',
  'introuvable',
  'erreur',
  'confirmation',
  'demandes_modifiees',
  'categorie',
  'categorie_precision',
  'date_actualite',
  'photo_aucune',
  'photo_trop_nombreuses',
  'photo_limite',
  'photo_taille',
  'photo_format',
  'photo_alt',
  'photo_legende',
  'photos_non_ajoutees',
  'photo_supprimee_fichier_restant',
  'supprime_fichiers_restants',
];

/** Confirmation ou erreur après une action, transmise par le paramètre `message` de l'URL. */
export function Notice({ message }: { message?: string }) {
  const text = message ? TEXTES[message] : undefined;
  if (!text || !message) return null;
  if (ERREURS.includes(message)) {
    return (
      <p role="alert" className="form-alert">
        {text}
      </p>
    );
  }
  return (
    <p role="status" className="form-status">
      {text}
    </p>
  );
}
