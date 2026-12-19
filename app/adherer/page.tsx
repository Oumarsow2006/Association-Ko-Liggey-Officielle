import { MembershipForm } from '@/components/forms/MembershipForm';

export default function AdherPage() {
  return (
    <div className="container">
      <h1>Demande d’adhésion</h1>
      <p>Le bureau examine chaque demande et vous répond. Remplissez le formulaire ci-dessous.</p>
      <MembershipForm />
    </div>
  );
}
