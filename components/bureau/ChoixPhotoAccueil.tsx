'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { TAILLE_MAX_PHOTO } from '@/lib/photos';

const FORMATS = ['image/jpeg', 'image/png', 'image/webp'];

/**
 * Choix de la nouvelle photo d’accueil : aperçu local, annulation sans rien envoyer. Le fichier n’est transmis
 * qu’à l’enregistrement, par le formulaire parent. Le serveur refait la vérification (format réel, taille).
 */
export function ChoixPhotoAccueil() {
  const champ = useRef<HTMLInputElement>(null);
  const [apercu, setApercu] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  // Libère l’aperçu quand il est remplacé, annulé, ou quand la page quitte l’écran.
  useEffect(() => {
    return () => {
      if (apercu) URL.revokeObjectURL(apercu);
    };
  }, [apercu]);

  function choisir(event: ChangeEvent<HTMLInputElement>) {
    const fichier = event.target.files?.[0];
    setMessage(null);
    if (!fichier) {
      setApercu(null);
      return;
    }
    if (!FORMATS.includes(fichier.type) || fichier.size > TAILLE_MAX_PHOTO) {
      event.target.value = '';
      setApercu(null);
      setMessage('Choisissez une photo JPEG, PNG ou WebP de 5 Mo au plus.');
      return;
    }
    setApercu(URL.createObjectURL(fichier));
  }

  function annuler() {
    if (champ.current) champ.current.value = '';
    setApercu(null);
    setMessage('Choix annulé. Rien n’a été modifié.');
  }

  return (
    <div className="field">
      <label htmlFor="photo">Nouvelle photo (obligatoire)</label>
      <input
        ref={champ}
        id="photo"
        name="photo"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        required
        onChange={choisir}
        aria-describedby="aide-photo"
      />
      <p id="aide-photo">JPEG, PNG ou WebP, 5 Mo au plus. Rien n’est modifié sur le site avant l’enregistrement.</p>
      {message ? <p role="status">{message}</p> : null}
      {apercu ? (
        <div className="photo-accueil-apercu">
          <p>Aperçu de la nouvelle photo, tel qu’il sera affiché sur l’accueil après l’enregistrement.</p>
          <div className="apercu apercu--accueil">
            <Image src={apercu} alt="Aperçu de la nouvelle photo d’accueil" fill unoptimized sizes="(max-width: 40rem) 100vw, 26rem" />
          </div>
          <div className="actions">
            <button type="button" className="button-secondary" onClick={annuler}>
              Annuler ce choix
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
