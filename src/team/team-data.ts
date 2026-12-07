import { randomUUID } from 'crypto';
import { Image } from '../site/site.types';
import {
  DEFAULT_ROWS,
  TEAM_ROWS,
  TeamData,
  TeamGroup,
  TeamMember,
} from './team.types';

/** Format des vignettes (les photos sont recadrées à l'affichage). */
export const PHOTO_SIZE = { width: 327, height: 271 } as const;

/** Portraits livrés avec le site ou importés depuis l'administration. */
const PHOTO_SRC =
  /^\/(?:public\/images\/team\/[a-z0-9-]+\.jpg|uploads\/team\/[a-f0-9-]{36}\.(?:jpg|png|webp))$/;

export const LIMITS = {
  name: 80,
  role: 80,
  roles: 6,
  biography: 2000,
  groupTitle: 80,
} as const;

export class TeamDataError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TeamDataError';
  }
}

export function photo(src: string): Image {
  if (!PHOTO_SRC.test(src)) {
    throw new TeamDataError(`photo invalide « ${src} »`);
  }
  return { src, ...PHOTO_SIZE };
}

export const newId = (): string => randomUUID();

/* ---------- Lecture du fichier stocké ---------- */

type Json = Record<string, unknown>;

function asObject(value: unknown, path: string): Json {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    throw new TeamDataError(`${path} : objet attendu`);
  }
  return value as Json;
}

function asText(value: unknown, path: string, max: number): string {
  if (typeof value !== 'string' || value.length > max) {
    throw new TeamDataError(`${path} : texte attendu (${max} caractères max.)`);
  }
  return value;
}

function asArray(value: unknown, path: string): unknown[] {
  if (!Array.isArray(value))
    throw new TeamDataError(`${path} : liste attendue`);
  return value;
}

function parseMember(value: unknown, path: string): TeamMember {
  const item = asObject(value, path);
  const photoValue = asObject(item.photo, `${path}.photo`);
  return {
    id: asText(item.id, `${path}.id`, 64),
    name: asText(item.name, `${path}.name`, LIMITS.name),
    photo: photo(asText(photoValue.src, `${path}.photo.src`, 200)),
    biography: asText(item.biography, `${path}.biography`, LIMITS.biography),
    roles: asArray(item.roles, `${path}.roles`).map((role, index) =>
      asText(role, `${path}.roles[${index}]`, LIMITS.role),
    ),
  };
}

/** Disposition valide : 1 à 12 lignes de 1 à 6 vignettes. */
export function checkRows(rows: readonly unknown[]): number[] {
  if (rows.length < 1 || rows.length > TEAM_ROWS.maxRows) {
    throw new TeamDataError(
      `disposition : entre 1 et ${TEAM_ROWS.maxRows} lignes paramétrées`,
    );
  }
  return rows.map((value) => {
    const size = Number(value);
    if (
      !Number.isInteger(size) ||
      size < TEAM_ROWS.minSize ||
      size > TEAM_ROWS.maxSize
    ) {
      throw new TeamDataError(
        `vignettes par ligne : entre ${TEAM_ROWS.minSize} et ${TEAM_ROWS.maxSize}`,
      );
    }
    return size;
  });
}

/** Taille de la ligne n (0 = première) : la dernière valeur se répète. */
export function rowSizeAt(rows: readonly number[], index: number): number {
  return rows[Math.min(index, rows.length - 1)];
}

/**
 * Garde une valeur par ligne affichée (au moins une) : une valeur au-delà
 * des lignes utilisées ne servirait à rien et prêterait à confusion.
 */
export function fitRows(rows: readonly number[], count: number): number[] {
  const used = Math.max(1, splitIntoRows(Array(count).fill(0), rows).length);
  return rows.slice(0, used);
}

/**
 * Ajoute ou retire une vignette à la ligne n (0 = première), y compris une
 * ligne qui reprenait jusque-là la valeur de la précédente.
 */
export function adjustRow(
  rows: readonly number[],
  count: number,
  index: number,
  delta: number,
): number[] {
  const next = [...rows];
  while (next.length <= index) next.push(next[next.length - 1]);
  next[index] = Math.min(
    TEAM_ROWS.maxSize,
    Math.max(TEAM_ROWS.minSize, next[index] + delta),
  );
  return fitRows(next, count);
}

/** Répartit les vignettes en lignes selon la disposition. */
export function splitIntoRows<T>(
  items: readonly T[],
  rows: readonly number[],
): { size: number; items: T[] }[] {
  const result: { size: number; items: T[] }[] = [];
  let start = 0;
  while (start < items.length) {
    const size = rowSizeAt(rows, result.length);
    result.push({ size, items: items.slice(start, start + size) });
    start += size;
  }
  return result;
}

/** Valide le contenu de storage/team.json (identifiants uniques compris). */
export function parseTeamData(json: unknown): TeamData {
  const root = asObject(json, 'équipe');
  // Ancien format : un seul nombre de vignettes par ligne pour toute la page.
  const legacyRows =
    typeof root.columns === 'number' ? [root.columns] : DEFAULT_ROWS;
  const groups = asArray(root.groups, 'groups').map((value, index) => {
    const group = asObject(value, `groups[${index}]`);
    return {
      id: asText(group.id, `groups[${index}].id`, 64),
      title: asText(group.title, `groups[${index}].title`, LIMITS.groupTitle),
      rows: checkRows(
        group.rows === undefined
          ? legacyRows
          : asArray(group.rows, `groups[${index}].rows`),
      ),
      members: asArray(group.members, `groups[${index}].members`).map(
        (member, position) =>
          parseMember(member, `groups[${index}].members[${position}]`),
      ),
    };
  });
  const ids = [
    ...groups.map((group) => group.id),
    ...groups.flatMap((group) => group.members.map((member) => member.id)),
  ];
  if (new Set(ids).size !== ids.length) {
    throw new TeamDataError('identifiants en double');
  }
  return { groups };
}

/* ---------- Modifications (fonctions pures) ---------- */

export interface MemberFields {
  readonly name: string;
  readonly roles: readonly string[];
  readonly biography: string;
}

export function findMember(
  data: TeamData,
  id: string,
): { member: TeamMember; group: TeamGroup } | null {
  for (const group of data.groups) {
    const member = group.members.find((item) => item.id === id);
    if (member) return { member, group };
  }
  return null;
}

function requireGroup(data: TeamData, groupId: string): TeamGroup {
  const group = data.groups.find((item) => item.id === groupId);
  if (!group) throw new TeamDataError('section introuvable');
  return group;
}

function requireMember(data: TeamData, id: string) {
  const found = findMember(data, id);
  if (!found) throw new TeamDataError('vignette introuvable');
  return found;
}

function mapGroups(
  data: TeamData,
  update: (group: TeamGroup) => TeamGroup,
): TeamData {
  return { ...data, groups: data.groups.map(update) };
}

/** Ajoute une vignette en fin de section. */
export function addMember(
  data: TeamData,
  groupId: string,
  member: TeamMember,
): TeamData {
  requireGroup(data, groupId);
  return mapGroups(data, (group) =>
    group.id === groupId
      ? { ...group, members: [...group.members, member] }
      : group,
  );
}

/** Modifie une vignette ; changer de section la place en fin de section. */
export function updateMember(
  data: TeamData,
  id: string,
  fields: MemberFields,
  groupId: string,
  photoSrc: string | null,
): TeamData {
  const { member, group: current } = requireMember(data, id);
  requireGroup(data, groupId);
  const updated: TeamMember = {
    ...member,
    ...fields,
    photo: photoSrc === null ? member.photo : photo(photoSrc),
  };
  if (current.id === groupId) {
    return mapGroups(data, (group) => ({
      ...group,
      members: group.members.map((item) => (item.id === id ? updated : item)),
    }));
  }
  return addMember(removeMember(data, id), groupId, updated);
}

export function removeMember(data: TeamData, id: string): TeamData {
  requireMember(data, id);
  return mapGroups(data, (group) => ({
    ...group,
    members: group.members.filter((member) => member.id !== id),
  }));
}

/** Décale une vignette d'un rang dans sa section (-1 : avant, +1 : après). */
export function moveMember(data: TeamData, id: string, step: -1 | 1): TeamData {
  const { group } = requireMember(data, id);
  const index = group.members.findIndex((member) => member.id === id);
  const target = index + step;
  if (target < 0 || target >= group.members.length) return data;
  const members = [...group.members];
  [members[index], members[target]] = [members[target], members[index]];
  return mapGroups(data, (item) =>
    item.id === group.id ? { ...item, members } : item,
  );
}

/** Nouvel ordre complet d'une section (glisser-déposer). */
export function reorderGroup(
  data: TeamData,
  groupId: string,
  ids: readonly string[],
): TeamData {
  const group = requireGroup(data, groupId);
  const current = group.members.map((member) => member.id);
  const sameSet =
    ids.length === current.length &&
    new Set(ids).size === ids.length &&
    ids.every((id) => current.includes(id));
  if (!sameSet) throw new TeamDataError('ordre incomplet ou périmé');
  const byId = new Map(group.members.map((member) => [member.id, member]));
  return mapGroups(data, (item) =>
    item.id === groupId
      ? { ...item, members: ids.map((id) => byId.get(id) as TeamMember) }
      : item,
  );
}

/** Nouvelle disposition des lignes d'une section. */
export function setGroupRows(
  data: TeamData,
  groupId: string,
  rows: readonly number[],
): TeamData {
  requireGroup(data, groupId);
  const checked = checkRows(rows);
  return mapGroups(data, (group) =>
    group.id === groupId ? { ...group, rows: checked } : group,
  );
}

export function addGroup(data: TeamData, title: string): TeamData {
  return {
    ...data,
    groups: [
      ...data.groups,
      { id: newId(), title, rows: DEFAULT_ROWS, members: [] },
    ],
  };
}

export function renameGroup(
  data: TeamData,
  groupId: string,
  title: string,
): TeamData {
  requireGroup(data, groupId);
  return mapGroups(data, (group) =>
    group.id === groupId ? { ...group, title } : group,
  );
}

/** Supprime une section et ses vignettes (jamais la dernière section). */
export function removeGroup(data: TeamData, groupId: string): TeamData {
  requireGroup(data, groupId);
  if (data.groups.length === 1) {
    throw new TeamDataError('il faut garder au moins une section');
  }
  return { ...data, groups: data.groups.filter((item) => item.id !== groupId) };
}
