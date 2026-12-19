import { describe, it, expect, beforeEach, vi } from 'vitest';
import { submitRegistration } from '@/app/formations/[slug]/actions';
import { submitMembershipRequest } from '@/app/adherer/actions';
import { acceptInvitation } from '@/app/adhesion/actions';
import { getFormation } from '@/lib/content';
import { verifyTurnstile } from '@/lib/turnstile';
import { createAdminClient } from '@/lib/supabase/admin';
import { findUsableInvitation } from '@/lib/membership';
import { hashToken } from '@/lib/invitation';

const jar = { get: vi.fn(), delete: vi.fn() };
vi.mock('next/headers', () => ({
  headers: async () => new Headers({ 'x-forwarded-for': '203.0.113.7' }),
  cookies: async () => jar,
}));
vi.mock('@/lib/turnstile', () => ({ verifyTurnstile: vi.fn() }));
vi.mock('@/lib/content', () => ({ getFormation: vi.fn() }));
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }));
vi.mock('@/lib/membership', () => ({ findUsableInvitation: vi.fn() }));

const initial = { status: 'idle' } as const;

function fd(entries: Record<string, string>): FormData {
  const form = new FormData();
  for (const [key, value] of Object.entries(entries)) form.append(key, value);
  return form;
}

let insert: ReturnType<typeof vi.fn>;
let from: ReturnType<typeof vi.fn>;
let rpc: ReturnType<typeof vi.fn>;

beforeEach(() => {
  vi.clearAllMocks();
  insert = vi.fn(async () => ({ error: null }));
  from = vi.fn(() => ({ insert }));
  rpc = vi.fn(async () => ({ data: 'demande-1', error: null }));
  vi.mocked(createAdminClient).mockReturnValue({ from, rpc } as never);
  vi.mocked(verifyTurnstile).mockResolvedValue(true);
  jar.get.mockReturnValue({ value: 'jeton' });
});

const formationPubliee = {
  ok: true as const,
  data: {
    formation: {
      id: 'f1',
      slug: 'stage',
      titre: 'Stage',
      publiee: true,
      archivee: false,
      formulaire_version: 1,
    },
    champs: [{ id: 'c1', label: 'Niveau', type: 'choice' as const, required: true, options: ['Débutant', 'Avancé'] }],
  },
};

describe('inscription à une formation', () => {
  it('refuse sans jeton anti-robots valide, sans rien écrire', async () => {
    vi.mocked(verifyTurnstile).mockResolvedValue(false);
    vi.mocked(getFormation).mockResolvedValue(formationPubliee as never);
    const r = await submitRegistration('stage', initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr', c1: 'Débutant' }));
    expect(r).toEqual({ status: 'error', error: 'captcha' });
    expect(insert).not.toHaveBeenCalled();
  });

  it('refuse une formation non publiée ou inconnue', async () => {
    vi.mocked(getFormation).mockResolvedValue({ ok: true, data: null } as never);
    const r = await submitRegistration('stage', initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(r).toEqual({ status: 'error', error: 'closed' });
    expect(insert).not.toHaveBeenCalled();
  });

  it('refuse après la date limite d’inscription', async () => {
    vi.mocked(getFormation).mockResolvedValue({
      ok: true,
      data: {
        formation: { ...formationPubliee.data.formation, date_limite: '2000-01-01' },
        champs: formationPubliee.data.champs,
      },
    } as never);
    const r = await submitRegistration('stage', initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr', c1: 'Débutant' }));
    expect(r).toEqual({ status: 'error', error: 'closed' });
    expect(insert).not.toHaveBeenCalled();
  });

  it('renvoie les erreurs par champ quand la saisie est incomplète', async () => {
    vi.mocked(getFormation).mockResolvedValue(formationPubliee as never);
    const r = await submitRegistration('stage', initial, fd({ nom: '', courriel: 'pas-un-courriel', c1: '' }));
    expect(r.status).toBe('error');
    if (r.status === 'error') {
      expect(r.errors).toHaveProperty('nom');
      expect(r.errors).toHaveProperty('courriel');
      expect(r.errors).toHaveProperty('c1');
    }
    expect(insert).not.toHaveBeenCalled();
  });

  it('enregistre une demande valide avec le statut « reçue »', async () => {
    vi.mocked(getFormation).mockResolvedValue(formationPubliee as never);
    const r = await submitRegistration('stage', initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr', c1: 'Débutant' }));
    expect(r).toEqual({ status: 'ok' });
    expect(from).toHaveBeenCalledWith('demandes_formation');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        formation_id: 'f1',
        formulaire_version: 1,
        reponses: { c1: 'Débutant' },
        nom: 'Zoé',
        courriel: 'zoe@exemple.fr',
        statut: 'reçue',
      }),
    );
  });

  it('enregistre les cases cochées d’une question à cases à cocher, sous forme de liste dans l’ordre des options', async () => {
    vi.mocked(getFormation).mockResolvedValue({
      ok: true,
      data: {
        formation: formationPubliee.data.formation,
        champs: [{ id: 'c2', label: 'Outils', type: 'multi' as const, required: true, options: ['Excel', 'Word', 'Python'] }],
      },
    } as never);
    const saisie = fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' });
    saisie.append('c2', 'Python');
    saisie.append('c2', 'Excel');
    expect(await submitRegistration('stage', initial, saisie)).toEqual({ status: 'ok' });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ reponses: { c2: ['Excel', 'Python'] } }));
  });

  it('une question à cases à cocher obligatoire sans case cochée renvoie son erreur, sans rien enregistrer', async () => {
    vi.mocked(getFormation).mockResolvedValue({
      ok: true,
      data: {
        formation: formationPubliee.data.formation,
        champs: [{ id: 'c2', label: 'Outils', type: 'multi' as const, required: true, options: ['Excel', 'Word'] }],
      },
    } as never);
    const r = await submitRegistration('stage', initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(r.status).toBe('error');
    if (r.status === 'error') expect(r.errors).toHaveProperty('c2');
    expect(insert).not.toHaveBeenCalled();
  });

  it('un champ personnalisé qui répète le nom, obligatoire mais non affiché, ne bloque pas l’envoi', async () => {
    vi.mocked(getFormation).mockResolvedValue({
      ok: true,
      data: {
        formation: formationPubliee.data.formation,
        champs: [{ id: 'c0', label: 'Nom', type: 'text' as const, required: true }, ...formationPubliee.data.champs],
      },
    } as never);
    const r = await submitRegistration('stage', initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr', c1: 'Débutant' }));
    expect(r).toEqual({ status: 'ok' });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ reponses: { c1: 'Débutant' } }));
  });

  const champsParDefaut = [
    { id: 'prenom', cle: 'prenom' as const, label: 'Prénom', type: 'text' as const, required: true },
    { id: 'nom', cle: 'nom' as const, label: 'Nom', type: 'text' as const, required: true },
    { id: 'courriel', cle: 'courriel' as const, label: 'Courriel', type: 'text' as const, required: true },
  ];

  it('range le prénom sous la clé « prenom » ; nom et courriel vont dans leurs colonnes, pas dans les réponses', async () => {
    vi.mocked(getFormation).mockResolvedValue({
      ok: true,
      data: { formation: formationPubliee.data.formation, champs: [...champsParDefaut, ...formationPubliee.data.champs] },
    } as never);
    const r = await submitRegistration(
      'stage',
      initial,
      fd({ prenom: 'Zoé', nom: 'Martin', courriel: 'zoe@exemple.fr', c1: 'Avancé' }),
    );
    expect(r).toEqual({ status: 'ok' });
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ nom: 'Martin', courriel: 'zoe@exemple.fr', reponses: { prenom: 'Zoé', c1: 'Avancé' } }),
    );
  });

  it('un prénom obligatoire laissé vide renvoie son erreur, sans rien enregistrer', async () => {
    vi.mocked(getFormation).mockResolvedValue({
      ok: true,
      data: { formation: formationPubliee.data.formation, champs: [...champsParDefaut] },
    } as never);
    const r = await submitRegistration('stage', initial, fd({ prenom: '', nom: 'Martin', courriel: 'zoe@exemple.fr' }));
    expect(r).toEqual(expect.objectContaining({ status: 'error', errors: { prenom: 'Ce champ est obligatoire.' } }));
    expect(insert).not.toHaveBeenCalled();
  });
});

describe('demande d’adhésion spontanée', () => {
  it('refuse sans jeton anti-robots valide', async () => {
    vi.mocked(verifyTurnstile).mockResolvedValue(false);
    const r = await submitMembershipRequest(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(r).toEqual({ status: 'error', error: 'captcha' });
    expect(insert).not.toHaveBeenCalled();
  });

  it('enregistre une demande d’origine spontanée', async () => {
    const r = await submitMembershipRequest(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr', message: 'Bonjour' }));
    expect(r).toEqual({ status: 'ok' });
    expect(from).toHaveBeenCalledWith('demandes_adhesion');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({ nom: 'Zoé', courriel: 'zoe@exemple.fr', origine: 'spontanée', statut: 'reçue' }),
    );
  });
});

describe('acceptation d’une invitation', () => {
  it('refuse un lien inconnu, expiré ou déjà utilisé, sans appeler la base', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue(null);
    jar.get.mockReturnValue({ value: 'jeton-faux' });
    const r = await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(r).toEqual({ status: 'error', error: 'invalid_invitation' });
    expect(rpc).not.toHaveBeenCalled();
    expect(jar.delete).not.toHaveBeenCalled();
  });

  it('sans cookie d’invitation, refuse sans chercher ni écrire rien', async () => {
    jar.get.mockReturnValue(undefined);
    const r = await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(r).toEqual({ status: 'error', error: 'invalid_invitation' });
    expect(findUsableInvitation).not.toHaveBeenCalled();
    expect(rpc).not.toHaveBeenCalled();
  });

  it('exige le courriel de l’invitation, sans tenir compte de la casse', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    const r = await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'autre@exemple.fr' }));
    expect(r.status).toBe('error');
    if (r.status === 'error') expect(r.errors).toHaveProperty('courriel');
    expect(rpc).not.toHaveBeenCalled();
  });

  it('refuse si la fonction indique que le lien a déjà été consommé', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    rpc.mockResolvedValue({ data: null, error: null });
    const r = await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'ZOE@exemple.fr' }));
    expect(r).toEqual({ status: 'error', error: 'invalid_invitation' });
  });

  it('une erreur à la création signale « indisponible », pas un lien consommé : le visiteur peut réessayer', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    rpc.mockResolvedValue({ data: null, error: { message: 'panne' } });
    const r = await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(r).toEqual({ status: 'error', error: 'unavailable' });
  });

  it('consomme le lien et crée la demande en un seul appel, avec l’empreinte du jeton', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    const r = await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr', message: 'Bonjour' }));
    expect(r).toEqual({ status: 'ok' });
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc).toHaveBeenCalledWith('accepter_invitation', {
      p_token_hash: hashToken('jeton'),
      p_nom: 'Zoé',
      p_message: 'Bonjour',
    });
    expect(from).not.toHaveBeenCalled();
    // Le cookie n'est pas effacé : son effacement ferait re-rendre la page et perdre le message de succès.
    expect(jar.delete).not.toHaveBeenCalled();
  });

  it('une erreur à la création garde le cookie : le visiteur peut réessayer', async () => {
    vi.mocked(findUsableInvitation).mockResolvedValue({ id: 'i1', courriel: 'zoe@exemple.fr' });
    rpc.mockResolvedValue({ data: null, error: { message: 'panne' } });
    await acceptInvitation(initial, fd({ nom: 'Zoé', courriel: 'zoe@exemple.fr' }));
    expect(jar.delete).not.toHaveBeenCalled();
  });
});
