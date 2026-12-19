import { EtatVide, MESSAGE_INDISPONIBLE } from '@/components/EtatVide';
import { ListeActualites } from '@/components/ListeActualites';
import { getActualites } from '@/lib/content';

export const dynamic = 'force-dynamic';

export default async function AnnoncesPage() {
  const actualites = await getActualites();
  return (
    <div className="container">
      <h1>Actualités et réalisations</h1>
      {!actualites.ok ? (
        <EtatVide>{MESSAGE_INDISPONIBLE}</EtatVide>
      ) : actualites.data.length === 0 ? (
        <EtatVide>Aucune actualité pour le moment.</EtatVide>
      ) : (
        <ListeActualites actualites={actualites.data} niveauTitre="h2" />
      )}
    </div>
  );
}
