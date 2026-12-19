import { MAX_TEXT_LENGTH, type FormField } from '@/lib/registration';

interface TextFieldProps {
  id: string;
  name: string;
  label: string;
  type?: 'text' | 'email' | 'date';
  required?: boolean;
  multiline?: boolean;
  error?: string;
  aide?: string;
  defaultValue?: string;
  autoComplete?: string;
  readOnly?: boolean;
}

/** Texte d’aide d’un champ, relié au champ par aria-describedby. */
export function AideChamp({ id, aide }: { id: string; aide?: string }) {
  return aide ? (
    <p id={`${id}-aide`} className="field-aide">
      {aide}
    </p>
  ) : null;
}

/** Champ texte fixe (prénom, nom, courriel, message) avec son aide et son erreur reliés par aria-describedby. */
export function TextField({
  id,
  name,
  label,
  type = 'text',
  required = false,
  multiline = false,
  error,
  aide,
  defaultValue,
  autoComplete,
  readOnly = false,
}: TextFieldProps) {
  const errorId = `${id}-erreur`;
  const describedBy = [aide ? `${id}-aide` : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  const shared = {
    id,
    name,
    required,
    readOnly,
    defaultValue,
    autoComplete,
    maxLength: MAX_TEXT_LENGTH,
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': describedBy,
  };
  return (
    <div className="field">
      <label htmlFor={id}>
        {label}
        {required ? ' (obligatoire)' : ''}
      </label>
      <AideChamp id={id} aide={aide} />
      {multiline ? <textarea rows={5} {...shared} /> : <input type={type} {...shared} />}
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Un champ personnalisé d’une formation : texte, choix (une réponse), cases à cocher (plusieurs réponses), case unique, date.
 * Ses options sont celles qui ont été enregistrées par le bureau ; une valeur hors de cette liste est refusée.
 */
export function ChampDynamique({
  field,
  error,
  value,
}: {
  field: FormField;
  error?: string;
  value?: unknown;
}) {
  const id = `champ-${field.id}`;
  const errorId = `${id}-erreur`;
  const describedBy = [field.aide ? `${id}-aide` : null, error ? errorId : null].filter(Boolean).join(' ') || undefined;
  const shared = {
    id,
    name: field.id,
    required: field.required,
    'aria-invalid': error ? (true as const) : undefined,
    'aria-describedby': describedBy,
  };
  const errorNode = error ? (
    <p id={errorId} className="field-error">
      {error}
    </p>
  ) : null;
  const text = typeof value === 'string' ? value : '';

  if (field.type === 'checkbox') {
    return (
      <div className="field">
        <label className="checkbox">
          <input type="checkbox" defaultChecked={value === true} {...shared} />
          <span>
            {field.label}
            {field.required ? ' (obligatoire)' : ''}
          </span>
        </label>
        <AideChamp id={id} aide={field.aide} />
        {errorNode}
      </div>
    );
  }

  if (field.type === 'multi') {
    // Pas d’attribut required sur chaque case : il exigerait de tout cocher. Le serveur vérifie qu’une case au moins est cochée.
    const cochees = Array.isArray(value) ? value : [];
    return (
      <fieldset className="champ-multi">
        <legend>
          {field.label}
          {field.required ? ' (obligatoire)' : ''}
        </legend>
        <AideChamp id={id} aide={field.aide} />
        <div className="options-cases">
          {field.options?.map((option, index) => (
            <label key={option} className="checkbox">
              <input
                type="checkbox"
                id={`${id}-${index}`}
                name={field.id}
                value={option}
                defaultChecked={cochees.includes(option)}
                aria-invalid={error ? (true as const) : undefined}
                aria-describedby={describedBy}
              />
              <span>{option}</span>
            </label>
          ))}
        </div>
        {errorNode}
      </fieldset>
    );
  }

  if (field.type === 'choice') {
    return (
      <div className="field">
        <label htmlFor={id}>
          {field.label}
          {field.required ? ' (obligatoire)' : ''}
        </label>
        <AideChamp id={id} aide={field.aide} />
        {/* La clé remonte le menu quand la valeur change : React ne met pas à jour la valeur par défaut d’un menu après un envoi. */}
        <select key={text} defaultValue={text} {...shared}>
          <option value="">Choisir…</option>
          {field.options?.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {errorNode}
      </div>
    );
  }

  return (
    <div className="field">
      <label htmlFor={id}>
        {field.label}
        {field.required ? ' (obligatoire)' : ''}
      </label>
      <AideChamp id={id} aide={field.aide} />
      <input
        type={field.type === 'date' ? 'date' : 'text'}
        defaultValue={text}
        maxLength={field.type === 'date' ? undefined : MAX_TEXT_LENGTH}
        {...shared}
      />
      {errorNode}
    </div>
  );
}

/** Liste de champs personnalisés, dans l’ordre donné. */
export function DynamicFields({
  fields,
  errors = {},
  values = {},
}: {
  fields: FormField[];
  errors?: Record<string, string>;
  values?: Record<string, unknown>;
}) {
  return (
    <>
      {fields.map((field) => (
        <ChampDynamique key={field.id} field={field} error={errors[field.id]} value={values[field.id]} />
      ))}
    </>
  );
}
