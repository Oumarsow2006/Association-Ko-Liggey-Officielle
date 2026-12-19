import { boardSession } from '@/lib/auth';

export const dynamic = 'force-dynamic';

async function count(table: string): Promise<number> {
  const { supabase } = await boardSession();
  const { count: n } = await supabase.from(table).select('id', { count: 'exact', head: true });
  return n ?? 0;
}

export default async function BureauPage() {
  const [annonces, formations, demandesFormation, demandesAdhesion] = await Promise.all([
    count('annonces'),
    count('formations'),
    count('demandes_formation'),
    count('demandes_adhesion'),
  ]);

  return (
    <>
      <h1>Tableau de bord</h1>
      <dl className="details details--chiffres">
        <div>
          <dt>Actualités et réalisations</dt>
          <dd>{annonces}</dd>
        </div>
        <div>
          <dt>Formations</dt>
          <dd>{formations}</dd>
        </div>
        <div>
          <dt>Demandes d’inscription aux formations</dt>
          <dd>{demandesFormation}</dd>
        </div>
        <div>
          <dt>Demandes d’adhésion</dt>
          <dd>{demandesAdhesion}</dd>
        </div>
      </dl>
    </>
  );
}
