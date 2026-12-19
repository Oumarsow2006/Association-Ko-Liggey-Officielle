-- Ko Liggey : trois publications de DÉMONSTRATION, en brouillon (publiee = false).
--
-- Ce fichier n’est pas une migration : rien ne l’applique tout seul. Ne l’exécuter sur le projet distant qu’après
-- accord explicite. Les textes sont fictifs : aucun événement, date, lieu, partenaire, chiffre ni résultat réel.
--
-- Pour publier une démonstration : espace du bureau, « Actualités et réalisations », « Publier » sur la ligne
-- « DÉMO — … », puis vérifier la page d’accueil. Ensuite « Dépublier » ou « Supprimer ».
-- Pour retirer toutes les démonstrations après l’essai (leurs photos éventuelles partent avec elles) :
--   delete from public.annonces where slug like 'demo-%';
--
-- Relancer ce fichier ne crée pas de doublon : « on conflict (slug) do nothing ».

insert into public.annonces (slug, titre, texte, categorie, categorie_precision, publiee) values
  (
    'demo-actualite-accueil',
    'DÉMO — Exemple d’actualité',
    $texte$Ce texte est un exemple. Il sert à vérifier la mise en page d’une actualité, de la page d’accueil jusqu’à la page de détail. Il ne décrit aucun événement réel.

Une actualité présente en général ce qui se passe au sein de l’association : une date à retenir, un lieu, une nouvelle formation ou une information utile aux personnes accompagnées. Ici, toutes ces informations restent fictives. Aucune date, aucun lieu et aucun partenaire n’est annoncé.

Pour vérifier l’affichage, publiez cette actualité depuis l’espace du bureau, regardez la page d’accueil, puis dépubliez-la ou supprimez-la. Le titre qui commence par « DÉMO » permet de la reconnaître.$texte$,
    'annonce',
    null,
    false
  ),
  (
    'demo-activite-realisee',
    'DÉMO — Exemple d’activité réalisée',
    $texte$Cette fiche est un exemple d’activité réalisée. Elle montre comment présenter une activité terminée : ce qui a été fait, avec qui, et ce qu’on en retient.

Dans une vraie fiche, ce paragraphe raconterait le déroulement de l’activité. Ici, aucun chiffre, aucun résultat et aucun lieu ne sont inventés.

Le texte peut compter plusieurs paragraphes. Une ligne vide sépare deux paragraphes, ce qui permet de lire un long récit sans bloc compact. Si des photos sont ajoutées, elles apparaissent sous le texte, chacune avec son texte alternatif.$texte$,
    'activite',
    null,
    false
  ),
  (
    'demo-realisation-autre',
    'DÉMO — Exemple de réalisation',
    $texte$Cette fiche présente une « autre réalisation ». Pour cette catégorie, le formulaire demande de préciser le type de réalisation. La précision saisie remplace « Autre réalisation » sur le site : ici, elle vaut « Démonstration ».

Le texte ne décrit aucun projet réel. Il sert seulement à vérifier que la précision apparaît comme catégorie sur l’accueil, dans la rubrique et sur cette page.

Une fois la vérification faite, cette fiche peut être supprimée depuis l’espace du bureau, sans toucher aux autres publications.$texte$,
    'autre',
    'Démonstration',
    false
  )
on conflict (slug) do nothing;
