import { siteConfig } from '@/lib/site';

/** Axes d’intervention, repris de la page de référence de l’association (informations confirmées). */
const AXES = [
  {
    numero: '01',
    titre: 'Éducation, formation & numérique',
    texte: 'Faciliter l’accès à l’éducation, aux formations de qualité et à l’apprentissage tout au long de la vie.',
    items: [
      'Formation et renforcement des compétences',
      'Accompagnement des étudiants, jeunes diplômés et porteurs de projets',
      'Initiation à l’intelligence artificielle et aux outils numériques',
      'Soutien scolaire, informatique et infographie',
    ],
  },
  {
    numero: '02',
    titre: 'Insertion, autonomisation & inclusion',
    texte: 'Renforcer l’autonomie économique et sociale, l’employabilité et la participation à la vie collective.',
    items: [
      'Insertion socioprofessionnelle et orientation',
      'Leadership et développement personnel',
      'Entrepreneuriat et accompagnement des initiatives',
      'Programmes pour les publics vulnérables, notamment les personnes détenues',
    ],
  },
  {
    numero: '03',
    titre: 'Action sociale & développement communautaire',
    texte: 'Mener des actions de solidarité, de sensibilisation et de développement auprès des communautés.',
    items: [
      'Campagnes de sensibilisation et actions de solidarité',
      'Hygiène et santé publique',
      'Sécurité numérique',
      'Appui aux quartiers et communautés vulnérables',
    ],
  },
];

export default function AssociationPage() {
  return (
    <div className="container">
      <h1>L’association</h1>
      <p className="texte-presentation">{siteConfig.presentation}</p>

      <section aria-labelledby="reperes">
        <h2 id="reperes">Repères</h2>
        <p>
          Fondée à Nouakchott par un groupe de jeunes acteurs engagés, Ko Liggey agit face aux défis de l’insertion
          socioprofessionnelle, du numérique, de l’éducation et du développement communautaire.
        </p>
        <p>
          L’association a obtenu son récépissé officiel d’enregistrement le 4 février 2026 (numéro FA
          010000240402202612309). Elle intervient auprès des jeunes, des femmes, des personnes détenues et des communautés
          locales.
        </p>
      </section>

      <section id="actions" aria-labelledby="actions-titre">
        <h2 id="actions-titre">Nos actions</h2>
        <p>
          Nous ne distribuons pas de solutions toutes faites. Nous construisons des réponses avec les personnes concernées,
          au plus près du terrain.
        </p>
        <ol className="axes">
          {AXES.map((axe) => (
            <li key={axe.numero} className="axe">
              <span className="axe__numero">{axe.numero}</span>
              <h3>{axe.titre}</h3>
              <p>{axe.texte}</p>
              <ul>
                {axe.items.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}
