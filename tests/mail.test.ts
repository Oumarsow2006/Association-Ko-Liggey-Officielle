import { describe, it, expect } from 'vitest';
import { sendMail } from '@/lib/mail';

describe('sendMail', () => {
  it('n’envoie rien tant que le service n’est pas configuré', async () => {
    await expect(
      sendMail({ to: 'personne@example.invalid', subject: 'Test', text: 'Bonjour' }),
    ).resolves.toEqual({ sent: false, reason: 'not_configured' });
  });
});
