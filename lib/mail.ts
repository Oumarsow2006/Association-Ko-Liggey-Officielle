export interface MailInput {
  to: string;
  subject: string;
  text: string;
}

export type MailResult = { sent: true } | { sent: false; reason: 'not_configured' };

/**
 * Point unique d'envoi de courriels. Aucun fournisseur n'est encore choisi (décision D6) :
 * tant qu'il ne l'est pas, rien n'est envoyé et le résultat le dit.
 * shortcut: pas de fournisseur branché ; brancher ici quand D6 est tranché.
 */
export async function sendMail(input: MailInput): Promise<MailResult> {
  void input;
  return { sent: false, reason: 'not_configured' };
}
