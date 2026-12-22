export const siteConfig = {
  name: 'Ko Liggey',
  slogan: 'Mon travail, ma dignité',
  /** Texte de présentation tiré du dossier institutionnel : affiché sur l’accueil et la page « L’association ». */
  presentation:
    'Fondée en 2018 à Nouakchott et titulaire d’un récépissé officiel d’enregistrement obtenu le 4 février 2026, l’association Ko Liggey (« Mon travail, ma dignité ») agit pour promouvoir le travail décent, la dignité humaine, la formation, l’insertion professionnelle, l’entrepreneuriat, la solidarité sociale et le développement communautaire. Sa mission est d’accompagner, de former et d’outiller les jeunes, les femmes, les personnes détenues et les communautés locales. En renforçant les compétences, l’autonomie économique et sociale et l’inclusion numérique, Ko Liggey souhaite permettre à chacun de contribuer au développement de sa communauté. Ses actions s’organisent autour de trois axes : l’éducation, la formation et le numérique ; l’insertion, l’autonomisation et l’inclusion ; l’action sociale et le développement communautaire.',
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
