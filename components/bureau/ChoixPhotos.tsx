'use client';

import Image from 'next/image';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { LEGENDE_MAX, MAX_PHOTOS_PAR_ENVOI, TEXTE_ALTERNATIF_MAX } from '@/lib/photos';

interface Choix {
  id: string;
  fichier: File;
  apercu: string;
}

/**
 * Choix des photos avant envoi : aperçus, texte alternatif et légende par photo, retrait avant l'envoi.
 * Le formulaire parent envoie trois champs : `photos` (fichiers, recopiés ici dans un champ caché), `alt` et
 * `legende` (un texte par photo, dans le même ordre). Les deux textes sont facultatifs. La vérification finale
 * est faite par le serveur.
 */
export function ChoixPhotos({ maximum }: { maximum: number }) {
  const [choix, setChoix] = useState<Choix[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const champCache = useRef<HTMLInputElement>(null);
  const suivant = useRef(0);
  const apercus = useRef<string[]>([]);
  const limite = Math.max(0, Math.min(maximum, MAX_PHOTOS_PAR_ENVOI));

  // Le champ caché reçoit exactement les photos retenues, dans l'ordre affiché.
  useEffect(() => {
    apercus.current = choix.map((c) => c.apercu);
    if (!champCache.current) return;
    const transfert = new DataTransfer();
    for (const c of choix) transfert.items.add(c.fichier);
    champCache.current.files = transfert.files;
  }, [choix]);

  // Libère les aperçus quand la page quitte l'écran.
  useEffect(() => {
    return () => {
      for (const url of apercus.current) URL.revokeObjectURL(url);
    };
  }, []);

  function ajouter(event: ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(event.target.files ?? []);
    event.target.value = '';
    const restantes = limite - choix.length;
    if (fichiers.length > restantes) {
      setMessage(
        restantes > 0
          ? `Vous pouvez encore ajouter ${restantes} photo${restantes > 1 ? 's' : ''} dans cet envoi. Les autres n’ont pas été retenues.`
          : 'Cet envoi est complet. Envoyez-le, puis ajoutez les autres photos.',
      );
    } else {
      setMessage(null);
    }
    const retenues = fichiers.slice(0, Math.max(0, restantes)).map((fichier) => {
      suivant.current += 1;
      return { id: `photo-${suivant.current}`, fichier, apercu: URL.createObjectURL(fichier) };
    });
    if (retenues.length > 0) setChoix((precedents) => [...precedents, ...retenues]);
  }

  function retirer(id: string) {
    const cible = choix.find((c) => c.id === id);
    if (cible) URL.revokeObjectURL(cible.apercu);
    setChoix((precedents) => precedents.filter((c) => c.id !== id));
  }

  return (
    <div className="field">
      <input ref={champCache} type="file" name="photos" multiple hidden />
      <label htmlFor="photos-choix">Photos à ajouter</label>
      <input
        id="photos-choix"
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        disabled={choix.length >= limite}
        onChange={ajouter}
        aria-describedby="photos-aide"
      />
      <p id="photos-aide">
        JPEG, PNG ou WebP, 5 Mo au plus par photo, {MAX_PHOTOS_PAR_ENVOI} au plus par envoi. La première photo de la
        publication sert de couverture. Le texte alternatif ({TEXTE_ALTERNATIF_MAX} caractères au plus) décrit la photo
        pour les personnes qui ne la voient pas ; la légende ({LEGENDE_MAX} caractères au plus) s’affiche sous la photo.
        Les deux sont facultatifs.
      </p>
      {message ? (
        <p role="alert" className="form-alert">
          {message}
        </p>
      ) : null}
      {choix.length > 0 ? (
        <ol className="choix-photos">
          {choix.map((c, index) => (
            <li key={c.id} className="choix-photo">
              <div className="apercu">
                <Image src={c.apercu} alt="" fill unoptimized sizes="10rem" />
              </div>
              <div className="field">
                <label htmlFor={`alt-${c.id}`}>Texte alternatif de la photo {index + 1} (facultatif)</label>
                <input
                  id={`alt-${c.id}`}
                  name="alt"
                  type="text"
                  maxLength={TEXTE_ALTERNATIF_MAX}
                  aria-describedby={`nom-${c.id}`}
                />
                <label htmlFor={`legende-${c.id}`}>Légende sous la photo (facultative)</label>
                <input id={`legende-${c.id}`} name="legende" type="text" maxLength={LEGENDE_MAX} />
                <p id={`nom-${c.id}`} className="nom-fichier">
                  {c.fichier.name}
                </p>
              </div>
              <div className="actions">
                <button type="button" className="button-secondary" onClick={() => retirer(c.id)}>
                  Retirer cette photo
                </button>
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      <p>
        {choix.length} photo{choix.length > 1 ? 's' : ''} retenue{choix.length > 1 ? 's' : ''} sur {limite} possible
        {limite > 1 ? 's' : ''} dans cet envoi.
      </p>
    </div>
  );
}
