export const siteConfig = {
  name: 'Ko Liggey',
  slogan: 'Mon travail, ma dignité',
  /** Texte de présentation approuvé : affiché à l’identique sur l’accueil et sur la page « L’association ». */
  presentation:
    'Ko Liggey — “Mon travail, ma dignité” — est une association engagée pour la promotion du travail décent et de la dignité humaine. Son action vise à soutenir la formation et l’insertion professionnelle des jeunes et des femmes, à encourager l’entrepreneuriat et à contribuer à la solidarité sociale et au développement communautaire. À travers cet engagement, Ko Liggey veut faire du travail un moyen de développer ses compétences et de construire des perspectives d’avenir.',
  /** Version courte pour le pied de page : phrase d’ouverture du texte approuvé, sans rien ajouter. */
  presentationCourte: 'Association engagée pour la promotion du travail décent et de la dignité humaine.',
} as const;

/**
 * Coordonnées de l’association, affichées dans le pied de page et sur l’accueil. Valeurs de la page de référence de
 * l’association, confirmées par elle. Une valeur vide affiche un repère « à compléter » dans le pied de page : aucun
 * faux lien n’est créé.
 */
export const contact: { courriel: string; telephone: string; adresse: string } = {
  courriel: 'koliggey@gmail.com',
  telephone: '+222 48 55 10 61',
  adresse: 'Samia, El Mina, Nouakchott – Mauritanie',
};

/** Permanence hebdomadaire, affichée sur l’accueil (information de la page de référence, confirmée). */
export const permanence = 'Permanence ouverte : mardi et jeudi, de 9h à 16h.';

/**
 * Réseaux sociaux officiels, affichés dans le pied de page. Un objet par réseau, adresse https complète.
 * Pour compléter ou remplacer un lien, modifiez ici seulement. Liste vide : le pied de page le signale.
 */
export const reseauxSociaux: readonly { nom: string; url: string }[] = [
  // Lien fourni par l’association, à remplacer par l’adresse directe de la page Facebook si elle est confirmée.
  { nom: 'Facebook', url: 'https://www.facebook.com/share/1Ezw55keqw/' },
];

/**
 * Fuseau horaire du site, pour « aujourd’hui » (dates limites d’inscription, formations à venir).
 * Réglage : variable SITE_TIMEZONE, nom IANA (par exemple « Europe/Paris »). Sans valeur, UTC.
 * Une valeur inconnue est signalée dans les journaux et remplacée par UTC.
 */
export function siteTimeZone(): string {
  const configured = process.env.SITE_TIMEZONE?.trim();
  if (!configured) return 'UTC';
  try {
    Intl.DateTimeFormat('en-CA', { timeZone: configured }).format(0);
    return configured;
  } catch {
    console.warn(`SITE_TIMEZONE « ${configured} » n’est pas un fuseau reconnu : UTC est utilisé.`);
    return 'UTC';
  }
}
