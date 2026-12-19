import type { Metadata } from 'next';
import { FormulaireConnexion } from '@/components/connexion/FormulaireConnexion';

export const metadata: Metadata = {
  title: 'Connexion au bureau — Ko Liggey',
  robots: { index: false, follow: false },
};

/** Informations, sans caractère d’erreur. Une Map : une valeur inconnue dans l’adresse n’affiche rien. */
const INFORMATIONS = new Map<string, string>([
  ['deconnecte', 'La déconnexion est effectuée.'],
  ['deconnecte-partout', 'Tous les appareils de ce compte sont déconnectés.'],
]);

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ message?: string }>;
}) {
  const { message } = await searchParams;
  const information = message ? INFORMATIONS.get(message) : undefined;

  return (
    <div className="container connexion">
      <h1>Espace du bureau</h1>
      <p>Réservé aux personnes du bureau. Il n’y a pas de création de compte public.</p>
      <FormulaireConnexion information={information} />
    </div>
  );
}
