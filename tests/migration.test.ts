import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import path from 'node:path';

// Schéma minimal qui imite Supabase : rôles, schéma auth, auth.users et auth.uid().
// Le vrai Supabase reste à vérifier avec `supabase db reset` (voir le journal).
const SUPABASE_STUB = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text unique);
create function auth.uid() returns uuid language sql stable as $$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
create schema storage;
create table storage.buckets (
  id text primary key,
  name text,
  public boolean default false,
  file_size_limit bigint,
  allowed_mime_types text[]
);
create table storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets (id),
  name text,
  owner uuid,
  created_at timestamptz default now()
);
alter table storage.objects enable row level security;
grant usage on schema storage to anon, authenticated, service_role;
grant select, insert, delete on storage.objects to anon, authenticated, service_role;
`;

const MIGRATIONS = [
  path.resolve('supabase/migrations/0001_ko_liggey_v1.sql'),
  path.resolve('supabase/migrations/0002_actions_atomiques.sql'),
  path.resolve('supabase/migrations/0003_invitation_atomique.sql'),
  path.resolve('supabase/migrations/0004_date_debut.sql'),
  path.resolve('supabase/migrations/0005_suppression_formation.sql'),
  path.resolve('supabase/migrations/0006_actualites_photos.sql'),
  path.resolve('supabase/migrations/0007_actualites_accueil.sql'),
  path.resolve('supabase/migrations/0008_photos_facultatives.sql'),
  path.resolve('supabase/migrations/0009_date_actualite.sql'),
  path.resolve('supabase/migrations/0010_formulaire_champs_par_defaut.sql'),
  path.resolve('supabase/migrations/0011_cases_a_cocher.sql'),
  path.resolve('supabase/migrations/0012_lien_youtube.sql'),
  path.resolve('supabase/migrations/0013_lien_video_annonce.sql'),
  path.resolve('supabase/migrations/0014_photo_accueil.sql'),
];

/** Les trois champs par défaut, que la fonction exige à chaque remplacement de la liste. */
const DEFAUTS = [
  { cle: 'prenom', libelle: 'Prénom', type: 'text', obligatoire: true, options: null, aide: null, ordre: 0 },
  { cle: 'nom', libelle: 'Nom', type: 'text', obligatoire: true, options: null, aide: null, ordre: 1 },
  { cle: 'courriel', libelle: 'Courriel', type: 'text', obligatoire: true, options: null, aide: null, ordre: 2 },
];
const MEMBER = '11111111-1111-1111-1111-111111111111';
const OUTSIDER = '22222222-2222-2222-2222-222222222222';

let db: PGlite;

// Chaque test rejoue toutes les migrations sur une base neuve : plus lent que le délai par défaut (10 s)
// quand la suite complète tourne en parallèle.
beforeEach(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUB);
  for (const file of MIGRATIONS) await db.exec(await readFile(file, 'utf8'));
}, 60_000);

afterEach(async () => {
  await db.close();
});

async function asAdmin() {
  await db.exec('RESET ROLE');
}

async function asRole(role: 'anon' | 'authenticated', userId?: string) {
  await db.exec('RESET ROLE');
  if (userId) await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
  await db.exec(`SET ROLE ${role}`);
}

async function seedUsers() {
  await asAdmin();
  await db.exec(`
    insert into auth.users (id, email) values
      ('${MEMBER}', 'membre@example.invalid'),
      ('${OUTSIDER}', 'externe@example.invalid');
    insert into membres_bureau (user_id) values ('${MEMBER}');
  `);
}

async function seedFormation(publiee = true, archivee = false, capacite: number | null = null): Promise<string> {
  await asAdmin();
  const r = await db.query<{ id: string }>(
    'insert into formations (slug, titre, publiee, archivee, capacite) values ($1, $2, $3, $4, $5) returning id',
    [`f-${Math.random().toString(36).slice(2)}`, 'Formation test', publiee, archivee, capacite],
  );
  return r.rows[0].id;
}

async function seedDemande(formationId: string): Promise<string> {
  await asAdmin();
  const r = await db.query<{ id: string }>(
    "insert into demandes_formation (formation_id, nom, courriel, statut) values ($1, 'Test', 't@example.invalid', 'reçue') returning id",
    [formationId],
  );
  return r.rows[0].id;
}

describe('migration 0001 : schéma V1', () => {
  it('crée les neuf tables du schéma public (sept en 0001, annonce_photos en 0006, accueil_photo en 0014)', async () => {
    const r = await db.query<{ n: number }>(
      "select count(*)::int as n from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE'",
    );
    expect(r.rows[0].n).toBe(9);
  });

  it('refuse une capacité négative', async () => {
    await asAdmin();
    await expect(
      db.query("insert into formations (slug, titre, capacite) values ('f-neg', 'Négative', -1)"),
    ).rejects.toThrow(/check constraint/);
  });

  it('refuse deux annonces avec le même slug', async () => {
    await asAdmin();
    await db.exec("insert into annonces (slug, titre) values ('meme', 'Une')");
    await expect(db.exec("insert into annonces (slug, titre) values ('meme', 'Deux')")).rejects.toThrow(/unique|duplicate/);
  });
});

describe('migration 0001 : règles d’accès', () => {
  it('un visiteur ne voit que les annonces publiées', async () => {
    await asAdmin();
    await db.exec(`
      insert into annonces (slug, titre, publiee) values ('a-publique', 'Publique', true), ('a-brouillon', 'Brouillon', false);
    `);
    await asRole('anon');
    const r = await db.query<{ slug: string }>('select slug from annonces order by slug');
    expect(r.rows).toEqual([{ slug: 'a-publique' }]);
  });

  it('un visiteur ne voit pas les formations non publiées ni archivées', async () => {
    await asAdmin();
    await db.exec(`
      insert into formations (slug, titre, publiee, archivee) values
        ('f-publiee', 'Publiée', true, false),
        ('f-brouillon', 'Brouillon', false, false),
        ('f-archivee', 'Archivée', true, true);
    `);
    await asRole('anon');
    const r = await db.query<{ slug: string }>('select slug from formations');
    expect(r.rows).toEqual([{ slug: 'f-publiee' }]);
  });

  it('un visiteur ne lit pas le formulaire d’une formation non publiée', async () => {
    const formationId = await seedFormation(false);
    await asAdmin();
    await db.query(
      "insert into champs_formulaire (formation_id, libelle, type, obligatoire, ordre) values ($1, 'Nom', 'text', true, 1)",
      [formationId],
    );
    await asRole('anon');
    const r = await db.query<{ n: number }>('select count(*)::int as n from champs_formulaire');
    expect(r.rows[0].n).toBe(0);
  });

  it('un visiteur ne peut écrire aucune annonce', async () => {
    await asRole('anon');
    await expect(db.query("insert into annonces (slug, titre) values ('x', 'X')")).rejects.toThrow(/permission denied/);
  });

  it('un visiteur ne lit jamais les demandes de formation', async () => {
    const formationId = await seedFormation();
    await seedDemande(formationId);
    await asRole('anon');
    await expect(db.query('select * from demandes_formation')).rejects.toThrow(/permission denied/);
  });

  it('un membre du bureau lit les demandes, un compte non membre n’en voit aucune', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedDemande(formationId);

    await asRole('authenticated', MEMBER);
    const membre = await db.query<{ n: number }>('select count(*)::int as n from demandes_formation');
    expect(membre.rows[0].n).toBe(1);

    await asRole('authenticated', OUTSIDER);
    const externe = await db.query<{ n: number }>('select count(*)::int as n from demandes_formation');
    expect(externe.rows[0].n).toBe(0);
  });

  it('un membre du bureau supprime une demande refusée ; un visiteur ne le peut pas', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedDemande(formationId);

    await asRole('anon');
    await expect(db.query('delete from demandes_formation')).rejects.toThrow(/permission denied/);

    await asRole('authenticated', MEMBER);
    await db.query('delete from demandes_formation');
    const r = await db.query<{ n: number }>('select count(*)::int as n from demandes_formation');
    expect(r.rows[0].n).toBe(0);
  });

  it('add_board_member est refusé à un visiteur', async () => {
    await seedUsers();
    await asRole('anon');
    await expect(db.query("select add_board_member('externe@example.invalid')")).rejects.toThrow(/permission denied/);
  });

  it('add_board_member ajoute un compte existant comme membre du bureau', async () => {
    await seedUsers();
    await asAdmin();
    await db.query("select add_board_member('externe@example.invalid')");
    const r = await db.query<{ n: number }>('select count(*)::int as n from membres_bureau');
    expect(r.rows[0].n).toBe(2);
  });

  it('add_board_member refuse un courriel sans compte', async () => {
    await seedUsers();
    await asAdmin();
    await expect(db.query("select add_board_member('inconnu@example.invalid')")).rejects.toThrow(/Aucun compte/);
  });
});

// Les tests ci-dessous ne prouvent pas la concurrence réelle (PGlite n'a qu'une connexion) :
// le verrou `for update` de retenir_demande est garanti par Postgres, pas testé ici.
describe('migration 0002 : actions atomiques', () => {
  const CHAMP_NIVEAU = JSON.stringify([
    ...DEFAUTS,
    { libelle: 'Niveau', type: 'choice', obligatoire: true, options: ['Débutant', 'Avancé'], ordre: 3 },
  ]);

  async function seedChampAncien(formationId: string) {
    await asAdmin();
    await db.query(
      "insert into champs_formulaire (formation_id, libelle, type, ordre) values ($1, 'Ancien', 'text', 0)",
      [formationId],
    );
  }

  async function statutDe(demandeId: string): Promise<string> {
    await asAdmin();
    const r = await db.query<{ statut: string }>('select statut from demandes_formation where id = $1', [demandeId]);
    return r.rows[0].statut;
  }

  async function enregistrer(formationId: string, remplacer: boolean, champs: string, dateDebut: string | null = null) {
    return db.query(
      'select enregistrer_formation($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)',
      [formationId, 'Stage modifié', '', '', '', dateDebut, null, true, null, null, true, false, remplacer, champs],
    );
  }

  it('retient une demande tant qu’il reste une place, puis la met en liste d’attente', async () => {
    await seedUsers();
    const formationId = await seedFormation(true, false, 1);
    const premiere = await seedDemande(formationId);
    const seconde = await seedDemande(formationId);

    await asRole('authenticated', MEMBER);
    const a = await db.query<{ statut: string }>('select retenir_demande($1) as statut', [premiere]);
    const b = await db.query<{ statut: string }>('select retenir_demande($1) as statut', [seconde]);
    expect(a.rows[0].statut).toBe('retenue');
    expect(b.rows[0].statut).toBe('liste_attente');
  });

  async function retenir(demande: string): Promise<string | null> {
    const r = await db.query<{ statut: string | null }>('select retenir_demande($1) as statut', [demande]);
    return r.rows[0].statut;
  }

  // Règle de capacité : null = illimité, 0 = aucune place, N = N places.
  it('sans limite de places, toutes les demandes sont retenues', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    const demandes = [await seedDemande(formationId), await seedDemande(formationId), await seedDemande(formationId)];

    await asRole('authenticated', MEMBER);
    const statuts = [];
    for (const d of demandes) statuts.push(await retenir(d));
    expect(statuts).toEqual(['retenue', 'retenue', 'retenue']);
  });

  it('avec deux places, la troisième demande va en liste d’attente', async () => {
    await seedUsers();
    const formationId = await seedFormation(true, false, 2);
    const demandes = [await seedDemande(formationId), await seedDemande(formationId), await seedDemande(formationId)];

    await asRole('authenticated', MEMBER);
    const statuts = [];
    for (const d of demandes) statuts.push(await retenir(d));
    expect(statuts).toEqual(['retenue', 'retenue', 'liste_attente']);
  });

  it('avec une capacité de zéro, chaque demande va en liste d’attente', async () => {
    await seedUsers();
    const formationId = await seedFormation(true, false, 0);
    const demande = await seedDemande(formationId);

    await asRole('authenticated', MEMBER);
    expect(await retenir(demande)).toBe('liste_attente');
  });

  it('retenir deux fois la même demande ne consomme pas une deuxième place', async () => {
    await seedUsers();
    const formationId = await seedFormation(true, false, 1);
    const premiere = await seedDemande(formationId);
    const seconde = await seedDemande(formationId);

    await asRole('authenticated', MEMBER);
    expect(await retenir(premiere)).toBe('retenue');
    expect(await retenir(premiere)).toBe('retenue');
    expect(await retenir(seconde)).toBe('liste_attente');
  });

  it('ne retient rien pour un compte non membre', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    const demande = await seedDemande(formationId);

    await asRole('authenticated', OUTSIDER);
    const r = await db.query<{ statut: string | null }>('select retenir_demande($1) as statut', [demande]);
    expect(r.rows[0].statut).toBeNull();
    expect(await statutDe(demande)).toBe('reçue');
  });

  it('remplace les champs et augmente la version quand la liste change', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedChampAncien(formationId);

    await asRole('authenticated', MEMBER);
    await enregistrer(formationId, true, CHAMP_NIVEAU);

    await asAdmin();
    const champs = await db.query<{ libelle: string; options: string[] | null }>(
      'select libelle, options from champs_formulaire where formation_id = $1 and archive_le is null order by ordre',
      [formationId],
    );
    expect(champs.rows).toEqual([
      { libelle: 'Prénom', options: null },
      { libelle: 'Nom', options: null },
      { libelle: 'Courriel', options: null },
      { libelle: 'Niveau', options: ['Débutant', 'Avancé'] },
    ]);
    const f = await db.query<{ version: number; titre: string }>(
      'select formulaire_version as version, titre from formations where id = $1',
      [formationId],
    );
    expect(f.rows[0]).toEqual({ version: 2, titre: 'Stage modifié' });
  });

  it('ne touche pas aux champs quand la liste est identique', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedChampAncien(formationId);

    await asRole('authenticated', MEMBER);
    await enregistrer(formationId, false, '[]');

    await asAdmin();
    const champs = await db.query<{ libelle: string }>(
      'select libelle from champs_formulaire where formation_id = $1',
      [formationId],
    );
    expect(champs.rows).toEqual([{ libelle: 'Ancien' }]);
    const f = await db.query<{ version: number; titre: string }>(
      'select formulaire_version as version, titre from formations where id = $1',
      [formationId],
    );
    expect(f.rows[0]).toEqual({ version: 1, titre: 'Stage modifié' });
  });

  it('une erreur pendant le remplacement ne supprime jamais les anciens champs', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedChampAncien(formationId);
    const champsInvalides = JSON.stringify([
      ...DEFAUTS,
      { libelle: 'Nouveau', type: 'text', obligatoire: false, options: null, ordre: 3 },
      { libelle: 'Cassé', type: 'inconnu', obligatoire: false, options: null, ordre: 4 },
    ]);

    await asRole('authenticated', MEMBER);
    await expect(enregistrer(formationId, true, champsInvalides)).rejects.toThrow(/check constraint/);

    await asAdmin();
    const champs = await db.query<{ libelle: string }>(
      'select libelle from champs_formulaire where formation_id = $1',
      [formationId],
    );
    expect(champs.rows).toEqual([{ libelle: 'Ancien' }]);
    const f = await db.query<{ version: number; titre: string }>(
      'select formulaire_version as version, titre from formations where id = $1',
      [formationId],
    );
    expect(f.rows[0]).toEqual({ version: 1, titre: 'Formation test' });
  });

  it('un compte non membre ne peut pas enregistrer une formation', async () => {
    await seedUsers();
    const formationId = await seedFormation();

    await asRole('authenticated', OUTSIDER);
    await expect(enregistrer(formationId, true, CHAMP_NIVEAU)).rejects.toThrow(/formation introuvable/);
  });
});

describe('migration 0010 : champs par défaut, aide et archivage', () => {
  /** Enregistre la liste complète : les champs donnés, identifiants compris. */
  async function enregistrerChamps(formationId: string, champs: unknown[]) {
    await asRole('authenticated', MEMBER);
    return db.query(
      'select enregistrer_formation($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)',
      [formationId, 'Stage', '', '', '', null, null, true, null, null, true, false, true, JSON.stringify(champs)],
    );
  }

  /** Les champs actifs, dans l’ordre. */
  async function champsActifs(formationId: string) {
    await asAdmin();
    const r = await db.query<{ id: string; libelle: string; cle: string | null; aide: string | null }>(
      'select id, libelle, cle, aide from champs_formulaire where formation_id = $1 and archive_le is null order by ordre',
      [formationId],
    );
    return r.rows;
  }

  const ville = (ordre: number, extra: Record<string, unknown> = {}) => ({
    libelle: 'Ville',
    type: 'text',
    obligatoire: false,
    options: null,
    aide: null,
    ordre,
    ...extra,
  });

  it('un champ gardé garde son identifiant : la réponse reste liée à son libellé, même après renommage', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerChamps(formationId, [...DEFAUTS, ville(3)]);
    const [, , , villeAvant] = await champsActifs(formationId);

    await enregistrerChamps(formationId, [
      ...DEFAUTS,
      { id: villeAvant.id, libelle: 'Ville de résidence', type: 'text', obligatoire: false, options: null, aide: 'Où vous habitez', ordre: 3 },
    ]);

    const apres = await champsActifs(formationId);
    expect(apres).toHaveLength(4);
    expect(apres[3]).toEqual({ id: villeAvant.id, libelle: 'Ville de résidence', cle: null, aide: 'Où vous habitez' });
  });

  it('un champ retiré est archivé et non supprimé : une demande qui y répondait garde son libellé', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerChamps(formationId, [...DEFAUTS, ville(3)]);
    const [, , , villeId] = (await champsActifs(formationId)).map((c) => c.id);
    const demandeId = await seedDemande(formationId);
    await asAdmin();
    await db.query('update demandes_formation set reponses = jsonb_build_object($2::text, $3::text) where id = $1', [
      demandeId,
      villeId,
      'Lyon',
    ]);

    await enregistrerChamps(formationId, DEFAUTS);

    await asAdmin();
    const archive = await db.query<{ libelle: string; archive: boolean }>(
      'select libelle, archive_le is not null as archive from champs_formulaire where id = $1',
      [villeId],
    );
    expect(archive.rows).toEqual([{ libelle: 'Ville', archive: true }]);
    const lie = await db.query<{ libelle: string }>(
      'select c.libelle from demandes_formation d join champs_formulaire c on c.id::text in (select jsonb_object_keys(d.reponses)) where d.id = $1',
      [demandeId],
    );
    expect(lie.rows).toEqual([{ libelle: 'Ville' }]);
    expect(await champsActifs(formationId)).toHaveLength(3);
  });

  it('un champ archivé peut être ajouté de nouveau, avec le même libellé', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerChamps(formationId, [...DEFAUTS, ville(3)]);
    await enregistrerChamps(formationId, DEFAUTS);
    await enregistrerChamps(formationId, [...DEFAUTS, ville(3)]);
    const actifs = await champsActifs(formationId);
    expect(actifs.map((c) => c.libelle)).toEqual(['Prénom', 'Nom', 'Courriel', 'Ville']);
  });

  it('refuse une liste sans prénom, nom ni courriel, et ne change rien', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerChamps(formationId, [...DEFAUTS, ville(3)]);
    const avant = await champsActifs(formationId);

    await expect(enregistrerChamps(formationId, [ville(0)])).rejects.toThrow(/champs par défaut manquants/);
    expect(await champsActifs(formationId)).toEqual(avant);
  });

  it('refuse deux champs « nom » par défaut', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    const deuxNoms = [...DEFAUTS, { ...DEFAUTS[1], ordre: 3 }];
    await expect(enregistrerChamps(formationId, deuxNoms)).rejects.toThrow(/champs par défaut manquants/);
    expect(await champsActifs(formationId)).toEqual([]);
  });

  it('refuse une clé de champ par défaut inconnue', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await expect(enregistrerChamps(formationId, [...DEFAUTS, ville(3, { cle: 'autre' })])).rejects.toThrow(/check constraint/);
  });

  it('refuse un texte d’aide de plus de 500 caractères', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await expect(enregistrerChamps(formationId, [...DEFAUTS, ville(3, { aide: 'x'.repeat(501) })])).rejects.toThrow(
      /check constraint/,
    );
  });

  it('la base refuse deux prénoms actifs pour une même formation', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerChamps(formationId, DEFAUTS);
    await asAdmin();
    await expect(
      db.query("insert into champs_formulaire (formation_id, libelle, type, ordre, cle) values ($1, 'Prénom bis', 'text', 9, 'prenom')", [
        formationId,
      ]),
    ).rejects.toThrow(/duplicate key|unique/);
  });

  it('le public ne lit pas les champs archivés', async () => {
    await seedUsers();
    const formationId = await seedFormation(true);
    await enregistrerChamps(formationId, [...DEFAUTS, ville(3)]);
    await enregistrerChamps(formationId, DEFAUTS);

    await asRole('anon');
    const r = await db.query<{ libelle: string }>('select libelle from champs_formulaire where formation_id = $1 order by ordre', [
      formationId,
    ]);
    expect(r.rows.map((c) => c.libelle)).toEqual(['Prénom', 'Nom', 'Courriel']);
  });
});

describe('migration 0011 : cases à cocher', () => {
  /** Enregistre la liste complète, comme le fait le bureau. */
  async function enregistrerChamps(formationId: string, champs: unknown[]) {
    await asRole('authenticated', MEMBER);
    return db.query(
      'select enregistrer_formation($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)',
      [formationId, 'Stage', '', '', '', null, null, true, null, null, true, false, true, JSON.stringify(champs)],
    );
  }

  it('enregistre une question à cases à cocher avec ses options, dans l’ordre donné', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerChamps(formationId, [
      ...DEFAUTS,
      { libelle: 'Outils', type: 'multi', obligatoire: false, options: ['Excel', 'Word'], aide: null, ordre: 3 },
    ]);

    await asAdmin();
    const r = await db.query<{ type: string; options: string[] }>(
      "select type, options from champs_formulaire where formation_id = $1 and libelle = 'Outils'",
      [formationId],
    );
    expect(r.rows).toEqual([{ type: 'multi', options: ['Excel', 'Word'] }]);
  });

  it('accepte tous les types, anciens comme nouveau', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await asAdmin();
    for (const type of ['text', 'choice', 'multi', 'checkbox', 'date']) {
      await expect(
        db.query("insert into champs_formulaire (formation_id, libelle, type, ordre) values ($1, 'Test', $2, 0)", [formationId, type]),
      ).resolves.toBeDefined();
    }
  });

  it('refuse un type inconnu', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await asAdmin();
    await expect(
      db.query("insert into champs_formulaire (formation_id, libelle, type, ordre) values ($1, 'Test', 'radio', 0)", [formationId]),
    ).rejects.toThrow(/check constraint/);
  });
});

describe('migration 0004 : date de début', () => {
  it('enregistre la date de début, et une date vide reste vide', async () => {
    await seedUsers();
    const formationId = await seedFormation();

    const enregistrer = (dateDebut: string | null) =>
      db.query(
        'select enregistrer_formation($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb)',
        [formationId, 'Stage', '', '', '', dateDebut, null, true, null, null, true, false, false, '[]'],
      );

    await asRole('authenticated', MEMBER);
    await enregistrer('2027-03-01');
    await asAdmin();
    const avec = await db.query<{ date_debut: string }>('select date_debut::text from formations where id = $1', [formationId]);
    expect(avec.rows[0].date_debut).toBe('2027-03-01');

    await asRole('authenticated', MEMBER);
    await enregistrer(null);
    await asAdmin();
    const sans = await db.query<{ date_debut: string | null }>('select date_debut::text from formations where id = $1', [formationId]);
    expect(sans.rows[0].date_debut).toBeNull();
  });
});

// Deux acceptations simultanées ne se testent pas ici (PGlite n'a qu'une connexion) : la mise à jour
// conditionnelle de l'invitation est verrouillée par Postgres. Les cas séquentiels, eux, sont testés.
describe('migration 0003 : invitation à usage unique', () => {
  const EMPREINTE = 'empreinte-de-test';

  async function seedInvitation(options: { expiresAt?: string; hash?: string } = {}): Promise<string> {
    await asAdmin();
    const r = await db.query<{ id: string }>(
      'insert into invitations_adhesion (courriel, token_hash, expires_at) values ($1, $2, $3) returning id',
      ['zoe@example.invalid', options.hash ?? EMPREINTE, options.expiresAt ?? '2999-01-01T00:00:00Z'],
    );
    return r.rows[0].id;
  }

  async function accepter(nom: string | null, hash = EMPREINTE): Promise<string | null> {
    await asAdmin();
    const r = await db.query<{ id: string | null }>('select accepter_invitation($1, $2, $3) as id', [hash, nom, 'Bonjour']);
    return r.rows[0].id;
  }

  async function estUtilisee(invitation: string): Promise<boolean> {
    await asAdmin();
    const r = await db.query<{ used: boolean }>(
      'select used_at is not null as used from invitations_adhesion where id = $1',
      [invitation],
    );
    return r.rows[0].used;
  }

  it('une invitation valide crée une demande d’origine invitation et se consomme', async () => {
    const invitation = await seedInvitation();
    const demande = await accepter('Zoé');
    expect(demande).not.toBeNull();

    await asAdmin();
    const r = await db.query<{ origine: string; courriel: string; invitation_id: string }>(
      'select origine, courriel, invitation_id from demandes_adhesion where id = $1',
      [demande],
    );
    expect(r.rows).toEqual([{ origine: 'invitation', courriel: 'zoe@example.invalid', invitation_id: invitation }]);
    expect(await estUtilisee(invitation)).toBe(true);
  });

  it('une seconde utilisation ne crée aucune demande', async () => {
    await seedInvitation();
    expect(await accepter('Zoé')).not.toBeNull();
    expect(await accepter('Zoé')).toBeNull();

    await asAdmin();
    const n = await db.query<{ n: number }>('select count(*)::int as n from demandes_adhesion');
    expect(n.rows[0].n).toBe(1);
  });

  it('une erreur à la création de la demande ne consomme pas le lien', async () => {
    const invitation = await seedInvitation();
    await expect(accepter(null)).rejects.toThrow(/not-null|null value/);
    expect(await estUtilisee(invitation)).toBe(false);

    expect(await accepter('Zoé')).not.toBeNull();
  });

  it('un lien expiré ne crée rien et ne se consomme pas', async () => {
    const invitation = await seedInvitation({ expiresAt: '2000-01-01T00:00:00Z' });
    expect(await accepter('Zoé')).toBeNull();
    expect(await estUtilisee(invitation)).toBe(false);
  });

  it('un jeton inconnu ne crée rien', async () => {
    await seedInvitation();
    expect(await accepter('Zoé', 'autre-empreinte')).toBeNull();
  });

  it('un visiteur ne peut pas appeler la fonction', async () => {
    await seedInvitation();
    await asRole('anon');
    await expect(db.query("select accepter_invitation('empreinte-de-test', 'Zoé', '')")).rejects.toThrow(/permission denied/);
  });
});

describe('migration 0005 : suppression de formation', () => {
  async function compter(table: string, formationId: string): Promise<number> {
    await asAdmin();
    const r = await db.query<{ n: number }>(`select count(*)::int as n from ${table} where formation_id = $1`, [formationId]);
    return r.rows[0].n;
  }

  async function formationExiste(formationId: string): Promise<boolean> {
    await asAdmin();
    const r = await db.query<{ n: number }>('select count(*)::int as n from formations where id = $1', [formationId]);
    return r.rows[0].n === 1;
  }

  async function seedChamp(formationId: string) {
    await asAdmin();
    await db.query("insert into champs_formulaire (formation_id, libelle, type, ordre) values ($1, 'Nom', 'text', 0)", [formationId]);
  }

  it('supprime la formation, ses champs et ses demandes quand le nombre annoncé est exact', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedChamp(formationId);
    await seedDemande(formationId);
    await seedDemande(formationId);

    await asRole('authenticated', MEMBER);
    const r = await db.query<{ n: number }>('select supprimer_formation($1, $2) as n', [formationId, 2]);
    expect(r.rows[0].n).toBe(2);

    expect(await formationExiste(formationId)).toBe(false);
    expect(await compter('champs_formulaire', formationId)).toBe(0);
    expect(await compter('demandes_formation', formationId)).toBe(0);
  });

  it('ne supprime rien si une demande est arrivée depuis l’affichage', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await seedDemande(formationId);
    await seedDemande(formationId);

    await asRole('authenticated', MEMBER);
    await expect(db.query('select supprimer_formation($1, $2)', [formationId, 1])).rejects.toThrow(/demandes_modifiees/);

    expect(await formationExiste(formationId)).toBe(true);
    expect(await compter('demandes_formation', formationId)).toBe(2);
  });

  it('un compte non membre ne voit pas la formation et ne la supprime pas', async () => {
    await seedUsers();
    const formationId = await seedFormation();

    await asRole('authenticated', OUTSIDER);
    await expect(db.query('select supprimer_formation($1, $2)', [formationId, 0])).rejects.toThrow(/formation introuvable/);
    expect(await formationExiste(formationId)).toBe(true);
  });

  it('un visiteur ne peut pas appeler la fonction', async () => {
    const formationId = await seedFormation();
    await asRole('anon');
    await expect(db.query('select supprimer_formation($1, $2)', [formationId, 0])).rejects.toThrow(/permission denied/);
  });

  it('supprime une formation sans demande quand le nombre annoncé est zéro', async () => {
    await seedUsers();
    const formationId = await seedFormation();

    await asRole('authenticated', MEMBER);
    await db.query('select supprimer_formation($1, $2)', [formationId, 0]);
    expect(await formationExiste(formationId)).toBe(false);
  });
});

describe('migration 0006 : actualités, catégories et photos', () => {
  const PHOTO_PUBLIEE = 'photo-publiee.jpg';
  const PHOTO_BROUILLON = 'photo-brouillon.jpg';

  /** Crée une publication et renvoie son identifiant. */
  async function seedAnnonce(publiee: boolean, categorie: string | null = null): Promise<string> {
    await asAdmin();
    const r = await db.query<{ id: string }>(
      categorie === null
        ? 'insert into annonces (slug, titre, publiee) values ($1, $2, $3) returning id'
        : 'insert into annonces (slug, titre, publiee, categorie) values ($1, $2, $3, $4) returning id',
      categorie === null
        ? [`a-${Math.random().toString(36).slice(2)}`, 'Publication', publiee]
        : [`a-${Math.random().toString(36).slice(2)}`, 'Publication', publiee, categorie],
    );
    return r.rows[0].id;
  }

  /** Enregistre une photo en base (table) et son fichier dans le bucket (stockage). */
  async function seedPhoto(annonceId: string, nomFichier: string, alt = 'Texte alternatif') {
    const chemin = `${annonceId}/${nomFichier}`;
    await asAdmin();
    await db.query('insert into annonce_photos (annonce_id, chemin, texte_alternatif) values ($1, $2, $3)', [annonceId, chemin, alt]);
    await db.query("insert into storage.objects (bucket_id, name) values ('actualites', $1)", [chemin]);
    return chemin;
  }

  it('la catégorie prend « annonce » par défaut et refuse une valeur inconnue', async () => {
    await asAdmin();
    await db.exec("insert into annonces (slug, titre) values ('c-defaut', 'Défaut')");
    const defaut = await db.query<{ categorie: string }>("select categorie from annonces where slug = 'c-defaut'");
    expect(defaut.rows[0].categorie).toBe('annonce');
    await expect(db.exec("insert into annonces (slug, titre, categorie) values ('c-sport', 'Sport', 'sport')")).rejects.toThrow(
      /check constraint/,
    );
  });

  it('un visiteur ne voit que les photos des publications publiées', async () => {
    const publiee = await seedAnnonce(true);
    const brouillon = await seedAnnonce(false);
    await seedPhoto(publiee, PHOTO_PUBLIEE);
    await seedPhoto(brouillon, PHOTO_BROUILLON);

    await asRole('anon');
    const r = await db.query<{ chemin: string }>('select chemin from annonce_photos');
    expect(r.rows.map((ligne) => ligne.chemin)).toEqual([`${publiee}/${PHOTO_PUBLIEE}`]);
  });

  it('un membre du bureau voit toutes les photos', async () => {
    await seedUsers();
    const publiee = await seedAnnonce(true);
    const brouillon = await seedAnnonce(false);
    await seedPhoto(publiee, PHOTO_PUBLIEE);
    await seedPhoto(brouillon, PHOTO_BROUILLON);

    await asRole('authenticated', MEMBER);
    const r = await db.query<{ n: number }>('select count(*)::int as n from annonce_photos');
    expect(r.rows[0].n).toBe(2);
  });

  it('refuse un texte alternatif vide ou blanc : il est effacé (null) ou absent, jamais vide', async () => {
    const annonce = await seedAnnonce(true);
    await asAdmin();
    await expect(
      db.query('insert into annonce_photos (annonce_id, chemin, texte_alternatif) values ($1, $2, $3)', [annonce, 'x.jpg', '   ']),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query('insert into annonce_photos (annonce_id, chemin, texte_alternatif) values ($1, $2, $3)', [annonce, 'y.jpg', '']),
    ).rejects.toThrow(/check constraint/);
  });

  it('accepte une photo sans texte alternatif ni légende (migration 0008)', async () => {
    const annonce = await seedAnnonce(true);
    await asAdmin();
    await db.query('insert into annonce_photos (annonce_id, chemin) values ($1, $2)', [annonce, 'decor.jpg']);
    const r = await db.query<{ texte_alternatif: string | null; legende: string | null }>(
      "select texte_alternatif, legende from annonce_photos where chemin = 'decor.jpg'",
    );
    expect(r.rows[0]).toEqual({ texte_alternatif: null, legende: null });
  });

  it('accepte une légende de 200 caractères, refuse une légende blanche ou plus longue', async () => {
    const annonce = await seedAnnonce(true);
    await asAdmin();
    await db.query('insert into annonce_photos (annonce_id, chemin, legende) values ($1, $2, $3)', [
      annonce,
      'l200.jpg',
      'l'.repeat(200),
    ]);
    await expect(
      db.query('insert into annonce_photos (annonce_id, chemin, legende) values ($1, $2, $3)', [annonce, 'l201.jpg', 'l'.repeat(201)]),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query('insert into annonce_photos (annonce_id, chemin, legende) values ($1, $2, $3)', [annonce, 'lb.jpg', '  ']),
    ).rejects.toThrow(/check constraint/);
  });

  it('refuse une neuvième photo sur une même publication', async () => {
    const annonce = await seedAnnonce(true);
    for (let i = 1; i <= 8; i++) await seedPhoto(annonce, `p${i}.jpg`);
    await asAdmin();
    await expect(
      db.query('insert into annonce_photos (annonce_id, chemin, texte_alternatif) values ($1, $2, $3)', [annonce, 'p9.jpg', 'Neuf']),
    ).rejects.toThrow(/trop de photos/);
  });

  it('le bucket actualites est privé, limité à 5 Mo et à trois formats d’image', async () => {
    await asAdmin();
    const r = await db.query<{ public: boolean; file_size_limit: string; allowed_mime_types: string[] }>(
      "select public, file_size_limit::text, allowed_mime_types from storage.buckets where id = 'actualites'",
    );
    expect(r.rows[0]).toEqual({
      public: false,
      file_size_limit: '5242880',
      allowed_mime_types: ['image/jpeg', 'image/png', 'image/webp'],
    });
  });

  it('un visiteur ne lit le fichier d’une photo que si sa publication est publiée', async () => {
    const publiee = await seedAnnonce(true);
    const brouillon = await seedAnnonce(false);
    const cheminPublie = await seedPhoto(publiee, PHOTO_PUBLIEE);
    await seedPhoto(brouillon, PHOTO_BROUILLON);

    await asRole('anon');
    const r = await db.query<{ name: string }>('select name from storage.objects');
    expect(r.rows.map((ligne) => ligne.name)).toEqual([cheminPublie]);
  });

  it('un membre du bureau lit tous les fichiers, pour les aperçus', async () => {
    await seedUsers();
    const publiee = await seedAnnonce(true);
    const brouillon = await seedAnnonce(false);
    await seedPhoto(publiee, PHOTO_PUBLIEE);
    await seedPhoto(brouillon, PHOTO_BROUILLON);

    await asRole('authenticated', MEMBER);
    const r = await db.query<{ n: number }>('select count(*)::int as n from storage.objects');
    expect(r.rows[0].n).toBe(2);
  });

  it('un membre ajoute un fichier dans le dossier d’une publication existante', async () => {
    await seedUsers();
    const annonce = await seedAnnonce(false);

    await asRole('authenticated', MEMBER);
    await db.query("insert into storage.objects (bucket_id, name) values ('actualites', $1)", [`${annonce}/nouvelle.png`]);
    await asAdmin();
    const r = await db.query<{ n: number }>('select count(*)::int as n from storage.objects');
    expect(r.rows[0].n).toBe(1);
  });

  it('un membre ne peut pas ajouter un fichier hors de toute publication', async () => {
    await seedUsers();
    await asRole('authenticated', MEMBER);
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('actualites', 'inconnue/nouvelle.png')"),
    ).rejects.toThrow(/row-level security|permission denied/);
  });

  it('un visiteur ne peut pas ajouter de fichier', async () => {
    const annonce = await seedAnnonce(true);
    await asRole('anon');
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('actualites', $1)", [`${annonce}/x.jpg`]),
    ).rejects.toThrow(/row-level security|permission denied/);
  });

  it('un membre retire un fichier ; un compte non membre ne le peut pas', async () => {
    await seedUsers();
    const annonce = await seedAnnonce(true);
    const chemin = await seedPhoto(annonce, PHOTO_PUBLIEE);

    await asRole('authenticated', OUTSIDER);
    await db.query('delete from storage.objects where name = $1', [chemin]);
    await asAdmin();
    const apres = await db.query<{ n: number }>('select count(*)::int as n from storage.objects where name = $1', [chemin]);
    expect(apres.rows[0].n).toBe(1);

    await asRole('authenticated', MEMBER);
    await db.query('delete from storage.objects where name = $1', [chemin]);
    await asAdmin();
    const fin = await db.query<{ n: number }>('select count(*)::int as n from storage.objects where name = $1', [chemin]);
    expect(fin.rows[0].n).toBe(0);
  });
});

describe('migration 0007 : précision de « Autre réalisation » et date de publication', () => {
  it('une publication « Autre réalisation » doit avoir sa précision', async () => {
    await asAdmin();
    await expect(db.exec("insert into annonces (slug, titre, categorie) values ('p-sans', 'Sans', 'autre')")).rejects.toThrow(
      /check constraint/,
    );
  });

  it('une précision n’est acceptée que pour « Autre réalisation »', async () => {
    await asAdmin();
    await expect(
      db.query("insert into annonces (slug, titre, categorie, categorie_precision) values ('p-annonce', 'Annonce', 'annonce', $1)", [
        'Atelier',
      ]),
    ).rejects.toThrow(/check constraint/);
  });

  it('la précision fait de 1 à 80 caractères, espaces exclus', async () => {
    await asAdmin();
    await db.query("insert into annonces (slug, titre, categorie, categorie_precision) values ('p-80', 'Limite', 'autre', $1)", [
      'a'.repeat(80),
    ]);
    await expect(
      db.query("insert into annonces (slug, titre, categorie, categorie_precision) values ('p-81', 'Trop', 'autre', $1)", [
        'a'.repeat(81),
      ]),
    ).rejects.toThrow(/check constraint/);
    await expect(
      db.query("insert into annonces (slug, titre, categorie, categorie_precision) values ('p-blanc', 'Blanc', 'autre', $1)", [
        '   ',
      ]),
    ).rejects.toThrow(/check constraint/);
  });

  it('la date de publication est posée à la publication, gardée à la modification, effacée à la dépublication', async () => {
    await asAdmin();
    await db.exec("insert into annonces (slug, titre, publiee) values ('d-1', 'Titre', false)");
    const lire = () =>
      db.query<{ publiee_le: Date | null }>("select publiee_le from annonces where slug = 'd-1'").then((r) => r.rows[0].publiee_le);

    expect(await lire()).toBeNull();
    await db.exec("update annonces set publiee = true where slug = 'd-1'");
    const publieLe = await lire();
    expect(publieLe).toBeInstanceOf(Date);

    await db.exec("update annonces set titre = 'Autre titre' where slug = 'd-1'");
    expect(await lire()).toEqual(publieLe);

    await db.exec("update annonces set publiee = false where slug = 'd-1'");
    expect(await lire()).toBeNull();
  });

  it('une migration sur des publications déjà présentes : date de publication = création, précision « Autre réalisation »', async () => {
    const avant = new PGlite();
    try {
      await avant.exec(SUPABASE_STUB);
      for (const file of MIGRATIONS.slice(0, 6)) await avant.exec(await readFile(file, 'utf8'));
      await avant.exec(`
        insert into annonces (slug, titre, publiee, categorie, created_at) values
          ('avant-annonce', 'Annonce', true, 'annonce', '2026-01-05T10:00:00Z'),
          ('avant-autre', 'Autre', true, 'autre', '2026-01-06T10:00:00Z'),
          ('avant-brouillon', 'Brouillon', false, 'annonce', '2026-01-07T10:00:00Z');
      `);
      await avant.exec(await readFile(MIGRATIONS[6], 'utf8'));
      const r = await avant.query<{ slug: string; publiee_le: Date | null; categorie_precision: string | null }>(
        'select slug, publiee_le, categorie_precision from annonces order by slug',
      );
      expect(r.rows).toEqual([
        { slug: 'avant-annonce', publiee_le: new Date('2026-01-05T10:00:00Z'), categorie_precision: null },
        { slug: 'avant-autre', publiee_le: new Date('2026-01-06T10:00:00Z'), categorie_precision: 'Autre réalisation' },
        { slug: 'avant-brouillon', publiee_le: null, categorie_precision: null },
      ]);
    } finally {
      await avant.close();
    }
  }, 60_000);
});

describe('migration 0009 : date d’actualité', () => {
  it('la date d’actualité est obligatoire et prend le jour du jour par défaut', async () => {
    await asAdmin();
    await db.exec("insert into annonces (slug, titre) values ('date-defaut', 'Titre')");
    const r = await db.query<{ date_actualite: string; aujourdhui: string }>(
      "select date_actualite::text, (now() at time zone 'UTC')::date::text as aujourdhui from annonces where slug = 'date-defaut'",
    );
    expect(r.rows[0].date_actualite).toBe(r.rows[0].aujourdhui);
    await expect(
      db.exec("insert into annonces (slug, titre, date_actualite) values ('date-nulle', 'Titre', null)"),
    ).rejects.toThrow(/null value|not-null/);
  });

  it('une migration sur des publications déjà présentes : date d’actualité = jour de publication, ou de création pour un brouillon', async () => {
    const avant = new PGlite();
    try {
      await avant.exec(SUPABASE_STUB);
      for (const file of MIGRATIONS.slice(0, 8)) await avant.exec(await readFile(file, 'utf8'));
      await avant.exec(`
        insert into annonces (slug, titre, publiee, categorie, created_at) values
          ('avant-publiee', 'Publiée', true, 'annonce', '2026-01-05T10:00:00Z'),
          ('avant-brouillon', 'Brouillon', false, 'annonce', '2026-01-07T10:00:00Z');
        update annonces set publiee_le = '2026-01-05T23:30:00Z' where slug = 'avant-publiee';
      `);
      await avant.exec(await readFile(MIGRATIONS[8], 'utf8'));
      const r = await avant.query<{ slug: string; date_actualite: string }>(
        'select slug, date_actualite::text from annonces order by slug',
      );
      expect(r.rows).toEqual([
        { slug: 'avant-brouillon', date_actualite: '2026-01-07' },
        { slug: 'avant-publiee', date_actualite: '2026-01-05' },
      ]);
    } finally {
      await avant.close();
    }
  }, 60_000);

  it('modifier la date d’actualité ne change pas l’horodatage de publication', async () => {
    await asAdmin();
    await db.exec(
      "insert into annonces (slug, titre, publiee, date_actualite) values ('date-modifiee', 'Titre', true, '2026-03-01')",
    );
    const avant = await db.query<{ publiee_le: Date }>("select publiee_le from annonces where slug = 'date-modifiee'");
    await db.exec("update annonces set date_actualite = '2026-02-14' where slug = 'date-modifiee'");
    const apres = await db.query<{ date_actualite: string; publiee_le: Date }>(
      "select date_actualite::text, publiee_le from annonces where slug = 'date-modifiee'",
    );
    expect(apres.rows[0].date_actualite).toBe('2026-02-14');
    expect(apres.rows[0].publiee_le).toEqual(avant.rows[0].publiee_le);
  });
});

describe('migration 0012 : lien YouTube des formations', () => {
  const LIEN = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';

  /** Enregistre la formation sans toucher à ses champs, comme le bureau quand la liste ne change pas. */
  async function enregistrerLien(formationId: string, lien: string | null) {
    await asRole('authenticated', MEMBER);
    return db.query(
      'select enregistrer_formation($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14::jsonb, $15)',
      [formationId, 'Stage', '', '', '', null, null, true, null, null, true, false, false, '[]', lien],
    );
  }

  it('ajoute la colonne facultative, vide pour les formations existantes', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await asAdmin();
    const r = await db.query<{ lien_youtube: string | null }>('select lien_youtube from formations where id = $1', [formationId]);
    expect(r.rows).toEqual([{ lien_youtube: null }]);
  });

  it('enregistre le lien, le garde à la modification suivante, et le retire quand le champ est vide', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await enregistrerLien(formationId, LIEN);
    await enregistrerLien(formationId, LIEN);
    await asAdmin();
    const garde = await db.query<{ lien_youtube: string }>('select lien_youtube from formations where id = $1', [formationId]);
    expect(garde.rows[0].lien_youtube).toBe(LIEN);

    await enregistrerLien(formationId, null);
    const retire = await db.query<{ lien_youtube: string | null }>('select lien_youtube from formations where id = $1', [formationId]);
    expect(retire.rows[0].lien_youtube).toBeNull();
  });

  it('refuse un lien qui n’est pas sous forme canonique, par la fonction comme par une écriture directe', async () => {
    await seedUsers();
    const formationId = await seedFormation();
    await expect(enregistrerLien(formationId, 'https://youtu.be/dQw4w9WgXcQ')).rejects.toThrow(/check constraint/);
    await asAdmin();
    await expect(
      db.query("update formations set lien_youtube = 'http://www.youtube.com/watch?v=dQw4w9WgXcQ' where id = $1", [formationId]),
    ).rejects.toThrow(/check constraint/);
  });

  it('le public lit le lien d’une formation publiée, et seul le bureau peut exécuter la fonction', async () => {
    await seedUsers();
    const formationId = await seedFormation(true);
    await enregistrerLien(formationId, LIEN);
    await asRole('anon');
    const public_ = await db.query<{ lien_youtube: string }>('select lien_youtube from formations where id = $1', [formationId]);
    expect(public_.rows).toEqual([{ lien_youtube: LIEN }]);

    await asAdmin();
    const droits = await db.query<{ anon: boolean; authenticated: boolean }>(
      `select has_function_privilege('anon', 'public.enregistrer_formation(uuid,text,text,text,text,date,date,boolean,text,integer,boolean,boolean,boolean,jsonb,text)', 'execute') as anon,
              has_function_privilege('authenticated', 'public.enregistrer_formation(uuid,text,text,text,text,date,date,boolean,text,integer,boolean,boolean,boolean,jsonb,text)', 'execute') as authenticated`,
    );
    expect(droits.rows).toEqual([{ anon: false, authenticated: true }]);
  });
});

describe('migration 0013 : lien vidéo des actualités et réalisations', () => {
  const LIEN = 'https://www.instagram.com/reel/ABC123/';

  /** Publication avec un lien vidéo facultatif. */
  async function seedAnnonceVideo(slug: string, publiee: boolean, lien: string | null = null): Promise<string> {
    await asAdmin();
    const r = await db.query<{ id: string }>(
      'insert into annonces (slug, titre, publiee, categorie, lien_video) values ($1, $2, $3, $4, $5) returning id',
      [slug, 'Réalisation', publiee, 'activite', lien],
    );
    return r.rows[0].id;
  }

  it('ajoute la colonne facultative, vide par défaut', async () => {
    const id = await seedAnnonceVideo('sans-video', true);
    await asAdmin();
    const r = await db.query<{ lien_video: string | null }>('select lien_video from annonces where id = $1', [id]);
    expect(r.rows).toEqual([{ lien_video: null }]);
  });

  it('enregistre le lien, le garde à la modification suivante, et le retire quand le champ est vide', async () => {
    const id = await seedAnnonceVideo('video-1', true);
    await asAdmin();
    await db.query('update annonces set lien_video = $1 where id = $2', [LIEN, id]);
    await db.query('update annonces set titre = $1, lien_video = $2 where id = $3', ['Réalisation modifiée', LIEN, id]);
    const garde = await db.query<{ lien_video: string }>('select lien_video from annonces where id = $1', [id]);
    expect(garde.rows[0].lien_video).toBe(LIEN);

    await db.query('update annonces set lien_video = null where id = $1', [id]);
    const retire = await db.query<{ lien_video: string | null }>('select lien_video from annonces where id = $1', [id]);
    expect(retire.rows[0].lien_video).toBeNull();
  });

  it('refuse un lien YouTube, http, une racine sans chemin ou un espace, et garde l’ancienne valeur', async () => {
    const id = await seedAnnonceVideo('video-2', true, LIEN);
    await asAdmin();
    for (const refuse of [
      'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      'https://youtu.be/dQw4w9WgXcQ',
      'http://www.instagram.com/p/ABC/',
      'https://exemple.org',
      'https://exemple.org/video 1',
    ]) {
      await expect(db.query('update annonces set lien_video = $1 where id = $2', [refuse, id])).rejects.toThrow(
        /check constraint/,
      );
    }
    const r = await db.query<{ lien_video: string }>('select lien_video from annonces where id = $1', [id]);
    expect(r.rows[0].lien_video).toBe(LIEN);
  });

  it('le public lit le lien d’une publication publiée, mais pas celui d’un brouillon', async () => {
    const publiee = await seedAnnonceVideo('video-publiee', true, LIEN);
    await seedAnnonceVideo('video-brouillon', false, LIEN);
    await asRole('anon');
    const lues = await db.query<{ id: string; lien_video: string }>('select id, lien_video from annonces');
    expect(lues.rows).toEqual([{ id: publiee, lien_video: LIEN }]);
  });

  it('une migration sur des publications déjà présentes : rien n’est modifié, le lien reste vide', async () => {
    const avant = new PGlite();
    try {
      await avant.exec(SUPABASE_STUB);
      for (const file of MIGRATIONS.slice(0, 12)) await avant.exec(await readFile(file, 'utf8'));
      await avant.exec(`
        insert into annonces (slug, titre, publiee, categorie, texte) values
          ('avant-0013', 'Publication existante', true, 'annonce', 'Texte conservé');
      `);
      await avant.exec(await readFile(MIGRATIONS[12], 'utf8'));
      const r = await avant.query<{ titre: string; texte: string; lien_video: string | null }>(
        'select titre, texte, lien_video from annonces',
      );
      expect(r.rows).toEqual([{ titre: 'Publication existante', texte: 'Texte conservé', lien_video: null }]);
    } finally {
      await avant.close();
    }
  }, 60_000);
});

describe('migration 0014 : photo d’accueil', () => {
  const ACCUEIL = 'accueil/photo-1.jpg';
  const ANCIENNE = 'accueil/ancienne.jpg';

  it('une seule photo d’accueil, dans le dossier accueil, avec un texte alternatif', async () => {
    await asAdmin();
    await expect(
      db.query("insert into accueil_photo (id, chemin, texte_alternatif) values (2, $1, 'Texte')", [ACCUEIL]),
    ).rejects.toThrow();
    await expect(
      db.query("insert into accueil_photo (chemin, texte_alternatif) values ('accueil/sous/photo.jpg', 'Texte')"),
    ).rejects.toThrow();
    await expect(db.query("insert into accueil_photo (chemin, texte_alternatif) values ($1, '   ')", [ACCUEIL])).rejects.toThrow();
    await db.query("insert into accueil_photo (chemin, texte_alternatif) values ($1, 'Les membres réunis')", [ACCUEIL]);
    const r = await db.query<{ id: number }>('select id from accueil_photo');
    expect(r.rows).toEqual([{ id: 1 }]);
  });

  it('le public lit la photo d’accueil ; seul le bureau la change, une personne extérieure ne change rien', async () => {
    await seedUsers();
    await asAdmin();
    await db.query("insert into accueil_photo (chemin, texte_alternatif) values ($1, 'Les membres réunis')", [ACCUEIL]);

    await asRole('anon');
    expect((await db.query('select chemin from accueil_photo')).rows).toEqual([{ chemin: ACCUEIL }]);
    await expect(
      db.query("insert into accueil_photo (chemin, texte_alternatif) values ('accueil/intrus.jpg', 'Intrus')"),
    ).rejects.toThrow();

    await asRole('authenticated', OUTSIDER);
    expect((await db.query("update accueil_photo set texte_alternatif = 'Modifié'")).affectedRows).toBe(0);

    await asRole('authenticated', MEMBER);
    await db.query(
      `insert into accueil_photo (chemin, texte_alternatif) values ('accueil/nouvelle.jpg', 'Nouvelle photo')
       on conflict (id) do update set chemin = excluded.chemin, texte_alternatif = excluded.texte_alternatif`,
    );
    await asAdmin();
    expect((await db.query('select chemin, texte_alternatif from accueil_photo')).rows).toEqual([
      { chemin: 'accueil/nouvelle.jpg', texte_alternatif: 'Nouvelle photo' },
    ]);
  });

  it('le public ne lit dans le stockage que la photo enregistrée, pas les anciennes', async () => {
    await seedUsers();
    await asAdmin();
    await db.query("insert into accueil_photo (chemin, texte_alternatif) values ($1, 'Les membres réunis')", [ACCUEIL]);
    await db.query("insert into storage.objects (bucket_id, name) values ('actualites', $1), ('actualites', $2)", [
      ACCUEIL,
      ANCIENNE,
    ]);
    await asRole('anon');
    expect((await db.query<{ name: string }>('select name from storage.objects order by name')).rows).toEqual([
      { name: ACCUEIL },
    ]);
  });

  it('le bureau ajoute un fichier seulement directement dans le dossier accueil ; les autres sont refusés', async () => {
    await seedUsers();
    await asRole('authenticated', MEMBER);
    await db.query("insert into storage.objects (bucket_id, name) values ('actualites', 'accueil/nouvelle.png')");
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('actualites', 'accueil/sous/nouvelle.png')"),
    ).rejects.toThrow();
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('actualites', 'autre/nouvelle.png')"),
    ).rejects.toThrow();
    await asRole('authenticated', OUTSIDER);
    await expect(
      db.query("insert into storage.objects (bucket_id, name) values ('actualites', 'accueil/intrus.png')"),
    ).rejects.toThrow();
  });
});
