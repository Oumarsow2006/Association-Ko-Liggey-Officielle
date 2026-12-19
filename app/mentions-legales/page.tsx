import { EtatVide } from '@/components/EtatVide';

export default function MentionsLegalesPage() {
  return (
    <div className="container">
      <h1>Mentions légales</h1>
      <EtatVide>À FOURNIR, à partir des informations officielles de l’association :</EtatVide>
      <ul>
        <li>nom officiel et statut juridique ;</li>
        <li>adresse du siège et coordonnées de contact ;</li>
        <li>personne responsable de la publication ;</li>
        <li>hébergeur du site (choisi au déploiement).</li>
      </ul>
    </div>
  );
}
