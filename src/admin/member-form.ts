import { LIMITS, MemberFields } from '../team/team-data';

/** Valeurs saisies, réaffichées telles quelles en cas d'erreur. */
export interface MemberFormValues {
  readonly name: string;
  readonly roles: string;
  readonly biography: string;
  readonly groupId: string;
}

export type MemberFormResult =
  | {
      readonly ok: true;
      readonly fields: MemberFields;
      readonly groupId: string;
    }
  | { readonly ok: false; readonly errors: readonly string[] };

function field(body: unknown, name: string): string {
  const value = (body as Record<string, unknown> | null)?.[name];
  return typeof value === 'string' ? value : '';
}

export function readMemberForm(body: unknown): MemberFormValues {
  return {
    name: field(body, 'name'),
    roles: field(body, 'roles'),
    biography: field(body, 'biography'),
    groupId: field(body, 'groupId'),
  };
}

/** Contrôle et normalise le formulaire d'une vignette. */
export function validateMemberForm(values: MemberFormValues): MemberFormResult {
  const errors: string[] = [];
  const name = values.name.replace(/\s+/g, ' ').trim();
  const roles = values.roles
    .split(/\r?\n/)
    .map((role) => role.replace(/\s+/g, ' ').trim())
    .filter(Boolean);
  const biography = values.biography.replace(/\r\n/g, '\n').trim();

  if (!name) errors.push('Le nom est obligatoire.');
  if (name.length > LIMITS.name) {
    errors.push(`Le nom ne doit pas dépasser ${LIMITS.name} caractères.`);
  }
  if (roles.length > LIMITS.roles) {
    errors.push(`${LIMITS.roles} fonctions au maximum (une par ligne).`);
  }
  if (roles.some((role) => role.length > LIMITS.role)) {
    errors.push(
      `Chaque fonction ne doit pas dépasser ${LIMITS.role} caractères.`,
    );
  }
  if (biography.length > LIMITS.biography) {
    errors.push(
      `Le parcours ne doit pas dépasser ${LIMITS.biography} caractères.`,
    );
  }
  if (!values.groupId) errors.push('Choisissez une section.');

  return errors.length > 0
    ? { ok: false, errors }
    : { ok: true, fields: { name, roles, biography }, groupId: values.groupId };
}
