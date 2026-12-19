'use client';

import { useRef, useState } from 'react';
import { CHAMPS_PAR_DEFAUT, estDoublonStandard, OBLIGATOIRES_FIXES, type ChampConfig } from '@/lib/champs';
import { TYPES_AVEC_OPTIONS, type FieldType } from '@/lib/registration';

type Ligne = ChampConfig & { uid: number };

const TYPES: { value: FieldType; label: string }[] = [
  { value: 'text', label: 'Texte' },
  { value: 'choice', label: 'Choix (une seule réponse)' },
  { value: 'multi', label: 'Cases à cocher (plusieurs réponses)' },
  { value: 'checkbox', label: 'Case unique (oui ou non)' },
  { value: 'date', label: 'Date' },
];

/**
 * Liste des champs d’inscription, éditée par le bureau. Elle démarre sans ligne vide : seuls les champs
 * existants et les trois champs par défaut apparaissent. « Ajouter un champ » en ajoute un par clic.
 * Les noms des champs suivent leur position (`champs[n][…]`), dans l’ordre affiché.
 */
export function EditeurChamps({ initial }: { initial: ChampConfig[] }) {
  const [lignes, setLignes] = useState<Ligne[]>(() => initial.map((champ, uid) => ({ ...champ, uid })));
  const [fraiche, setFraiche] = useState<number | null>(null);
  const suivant = useRef(initial.length);

  const modifier = (uid: number, changement: Partial<ChampConfig>) =>
    setLignes((ls) => ls.map((l) => (l.uid === uid ? { ...l, ...changement } : l)));

  const deplacer = (index: number, delta: -1 | 1) =>
    setLignes((ls) => {
      const cible = index + delta;
      if (cible < 0 || cible >= ls.length) return ls;
      const copie = [...ls];
      [copie[index], copie[cible]] = [copie[cible], copie[index]];
      return copie;
    });

  const retirer = (uid: number) => setLignes((ls) => ls.filter((l) => l.uid !== uid));

  const ajouter = () => {
    const uid = suivant.current++;
    setFraiche(uid);
    setLignes((ls) => [
      ...ls,
      { uid, id: null, cle: null, libelle: '', type: 'text', obligatoire: false, aide: '', options: [] },
    ]);
  };

  const modifierOptions = (uid: number, options: string[]) => modifier(uid, { options });

  return (
    <div className="editeur-champs">
      {lignes.map((ligne, index) => {
        const prefixe = `champs[${index}]`;
        const libelleId = `champ-${ligne.uid}-libelle`;
        const dernier = index === lignes.length - 1;
        const obligatoireFixe = ligne.cle !== null && OBLIGATOIRES_FIXES.has(ligne.cle);
        const defaut = ligne.cle ? CHAMPS_PAR_DEFAUT.find((d) => d.cle === ligne.cle) : undefined;
        const doublon = ligne.cle === null && estDoublonStandard(ligne.libelle);
        const options = ligne.options;

        return (
          <fieldset key={ligne.uid} className="champ-ligne">
            <legend>
              Champ {index + 1}
              {defaut ? ' · champ par défaut' : ''}
            </legend>
            <input type="hidden" name={`${prefixe}[id]`} value={ligne.id ?? ''} />
            <input type="hidden" name={`${prefixe}[cle]`} value={ligne.cle ?? ''} />

            <div className="field">
              <label htmlFor={libelleId}>Libellé</label>
              <input
                id={libelleId}
                name={`${prefixe}[libelle]`}
                type="text"
                required
                maxLength={200}
                value={ligne.libelle}
                autoFocus={ligne.uid === fraiche}
                onChange={(e) => modifier(ligne.uid, { libelle: e.target.value })}
              />
              {doublon ? (
                <p className="field-note">
                  Ce champ répète un champ par défaut : il n’est pas affiché aux participants. Ses réponses déjà reçues restent
                  lisibles.
                </p>
              ) : null}
            </div>

            <div className="field">
              <label htmlFor={`champ-${ligne.uid}-aide`}>Texte d’aide (facultatif)</label>
              <input
                id={`champ-${ligne.uid}-aide`}
                name={`${prefixe}[aide]`}
                type="text"
                maxLength={500}
                value={ligne.aide}
                onChange={(e) => modifier(ligne.uid, { aide: e.target.value })}
              />
            </div>

            {defaut ? (
              <>
                <input type="hidden" name={`${prefixe}[type]`} value="text" />
                <p className="field-note">
                  Type : {ligne.cle === 'courriel' ? 'adresse courriel, vérifiée à l’envoi' : 'texte'}
                </p>
              </>
            ) : (
              <div className="field">
                <label htmlFor={`champ-${ligne.uid}-type`}>Type</label>
                <select
                  id={`champ-${ligne.uid}-type`}
                  name={`${prefixe}[type]`}
                  value={ligne.type}
                  onChange={(e) => modifier(ligne.uid, { type: e.target.value as FieldType })}
                >
                  {TYPES.map((type) => (
                    <option key={type.value} value={type.value}>
                      {type.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {!defaut && TYPES_AVEC_OPTIONS.has(ligne.type) ? (
              <div className="options-champ">
                <p className="champ-titre-options">Options</p>
                {options.length === 0 ? (
                  <p className="field-note">Ajoutez au moins une option : sans option, le champ ne peut pas être enregistré.</p>
                ) : null}
                <ol className="options-liste">
                  {options.map((option, j) => (
                    <li key={j} className="option-ligne">
                      <label htmlFor={`champ-${ligne.uid}-option-${j}`}>Option {j + 1}</label>
                      <input
                        id={`champ-${ligne.uid}-option-${j}`}
                        name={`${prefixe}[options][${j}]`}
                        type="text"
                        maxLength={200}
                        value={option}
                        onChange={(e) => modifierOptions(ligne.uid, options.map((o, k) => (k === j ? e.target.value : o)))}
                      />
                      <div className="option-actions">
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={j === 0}
                          onClick={() => {
                            const copie = [...options];
                            [copie[j - 1], copie[j]] = [copie[j], copie[j - 1]];
                            modifierOptions(ligne.uid, copie);
                          }}
                        >
                          Monter
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          disabled={j === options.length - 1}
                          onClick={() => {
                            const copie = [...options];
                            [copie[j], copie[j + 1]] = [copie[j + 1], copie[j]];
                            modifierOptions(ligne.uid, copie);
                          }}
                        >
                          Descendre
                        </button>
                        <button
                          type="button"
                          className="button-secondary"
                          onClick={() => modifierOptions(ligne.uid, options.filter((_, k) => k !== j))}
                        >
                          Supprimer
                        </button>
                      </div>
                    </li>
                  ))}
                </ol>
                <button type="button" className="button-secondary" onClick={() => modifierOptions(ligne.uid, [...options, ''])}>
                  Ajouter une option
                </button>
              </div>
            ) : null}

            <div className="field">
              <label className="checkbox">
                <input
                  type="checkbox"
                  name={obligatoireFixe ? undefined : `${prefixe}[obligatoire]`}
                  checked={obligatoireFixe ? true : ligne.obligatoire}
                  disabled={obligatoireFixe}
                  onChange={(e) => modifier(ligne.uid, { obligatoire: e.target.checked })}
                />
                <span>{obligatoireFixe ? 'Obligatoire (toujours, pour le nom et le courriel)' : 'Obligatoire'}</span>
              </label>
            </div>

            <div className="champ-actions">
              <button
                type="button"
                className="button-secondary"
                disabled={index === 0}
                onClick={() => deplacer(index, -1)}
              >
                Monter le champ
              </button>
              <button type="button" className="button-secondary" disabled={dernier} onClick={() => deplacer(index, 1)}>
                Descendre le champ
              </button>
              {ligne.cle === null ? (
                <button type="button" className="button-secondary" onClick={() => retirer(ligne.uid)}>
                  Retirer ce champ
                </button>
              ) : null}
            </div>
            {ligne.cle === null && ligne.id !== null ? (
              <p className="field-note">
                Retiré à l’enregistrement : le champ n’est plus affiché, mais ses réponses restent lisibles dans les demandes.
              </p>
            ) : null}
          </fieldset>
        );
      })}

      <div>
        <button type="button" className="button" onClick={ajouter}>
          Ajouter un champ
        </button>
      </div>
    </div>
  );
}
