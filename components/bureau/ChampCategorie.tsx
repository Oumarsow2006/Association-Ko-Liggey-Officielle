'use client';

import { useState } from 'react';
import { CATEGORIES, PRECISION_MAX, libelleCategorie, type Categorie } from '@/lib/actualites';

/**
 * Catégorie d'une publication. Pour « Autre réalisation », un champ de précision obligatoire apparaît. Il n'est rendu
 * que dans ce cas : un champ vide caché ne bloquerait jamais l'envoi des autres catégories. Le serveur vérifie aussi.
 */
export function ChampCategorie({
  categorieInitiale,
  precisionInitiale,
}: {
  categorieInitiale: Categorie;
  precisionInitiale: string | null;
}) {
  const [categorie, setCategorie] = useState<Categorie>(categorieInitiale);

  return (
    <>
      <div className="field">
        <label htmlFor="categorie">Catégorie</label>
        <select
          id="categorie"
          name="categorie"
          value={categorie}
          onChange={(event) => setCategorie(event.target.value as Categorie)}
        >
          {CATEGORIES.map((choix) => (
            <option key={choix} value={choix}>
              {libelleCategorie(choix, null)}
            </option>
          ))}
        </select>
      </div>
      {categorie === 'autre' ? (
        <div className="field">
          <label htmlFor="categorie_precision">Précisez le type de réalisation</label>
          <input
            id="categorie_precision"
            name="categorie_precision"
            type="text"
            required
            maxLength={PRECISION_MAX}
            defaultValue={precisionInitiale ?? ''}
          />
        </div>
      ) : null}
    </>
  );
}
