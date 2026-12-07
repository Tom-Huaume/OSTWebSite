import { TEAM_CONTENT } from './team.content';
import {
  TeamDataError,
  addGroup,
  addMember,
  moveMember,
  parseTeamData,
  photo,
  removeGroup,
  removeMember,
  renameGroup,
  reorderGroup,
  adjustRow,
  fitRows,
  setGroupRows,
  splitIntoRows,
  updateMember,
} from './team-data';
import { TeamData } from './team.types';

const initial: TeamData = TEAM_CONTENT.initialTeam;

/** Copie modifiable du JSON, pour fabriquer des fichiers corrompus. */
interface TeamJson {
  columns?: number;
  groups: {
    rows?: unknown;
    members: { id: string; name: string; photo: { src: string } }[];
  }[];
}
const ids = (data: TeamData, group = 0) =>
  data.groups[group].members.map((member) => member.id);

const newcomer = {
  id: 'nouvelle',
  name: 'Nouvelle Personne',
  roles: ['Projeteuse'],
  biography: '',
  photo: photo('/uploads/team/0f8fad5b-d9cb-469f-a165-70867728950e.jpg'),
};

describe('parseTeamData', () => {
  it('accepte l’équipe initiale', () => {
    expect(parseTeamData(JSON.parse(JSON.stringify(initial)))).toEqual(initial);
  });

  it.each([
    [
      'une photo hors des dossiers prévus',
      (d: TeamJson) => (d.groups[0].members[0].photo.src = '/etc/passwd'),
    ],
    [
      'un identifiant en double',
      (d: TeamJson) => (d.groups[0].members[1].id = d.groups[0].members[0].id),
    ],
    [
      'une ligne de plus de 6 vignettes',
      (d: TeamJson) => (d.groups[0].rows = [1, 9]),
    ],
    ['une disposition vide', (d: TeamJson) => (d.groups[0].rows = [])],
    [
      'un nom trop long',
      (d: TeamJson) => (d.groups[0].members[0].name = 'x'.repeat(81)),
    ],
  ])('refuse %s', (_label, corrupt) => {
    const json = JSON.parse(JSON.stringify(initial)) as TeamJson;
    corrupt(json);
    expect(() => parseTeamData(json)).toThrow(TeamDataError);
  });
});

describe('modifications de l’équipe', () => {
  it('ajoute une vignette en fin de section', () => {
    const data = addMember(initial, 'associes', newcomer);
    expect(ids(data).at(-1)).toBe('nouvelle');
    expect(initial.groups[0].members).toHaveLength(6); // données d’origine intactes
  });

  it('modifie une vignette et garde la photo si aucune nouvelle', () => {
    const data = updateMember(
      initial,
      'hubert-duret',
      { name: 'H. Duret', roles: ['Président'], biography: 'Bio' },
      'associes',
      null,
    );
    const member = data.groups[0].members[1];
    expect(member).toEqual(
      expect.objectContaining({ name: 'H. Duret', roles: ['Président'] }),
    );
    expect(member.photo.src).toBe('/public/images/team/hubert-duret.jpg');
  });

  it('change de section : la vignette passe en fin de la nouvelle section', () => {
    const withGroup = addGroup(initial, 'Ingénieurs');
    const groupId = withGroup.groups[1].id;
    const data = updateMember(
      withGroup,
      'leo-birien',
      { name: 'Léo Birien', roles: [], biography: '' },
      groupId,
      null,
    );
    expect(ids(data)).not.toContain('leo-birien');
    expect(ids(data, 1)).toEqual(['leo-birien']);
  });

  it('déplace d’un rang, sans sortir de la liste', () => {
    expect(ids(moveMember(initial, 'hubert-duret', -1)).slice(0, 2)).toEqual([
      'hubert-duret',
      'jean-francois-leblanc',
    ]);
    expect(moveMember(initial, 'jean-francois-leblanc', -1)).toBe(initial);
    expect(moveMember(initial, 'leo-birien', 1)).toBe(initial);
  });

  it('applique un ordre complet, et refuse un ordre incomplet ou inconnu', () => {
    const order = [...ids(initial)].reverse();
    expect(ids(reorderGroup(initial, 'associes', order))).toEqual(order);
    expect(() => reorderGroup(initial, 'associes', order.slice(1))).toThrow(
      TeamDataError,
    );
    expect(() =>
      reorderGroup(initial, 'associes', [...order.slice(1), 'inconnu']),
    ).toThrow(TeamDataError);
  });

  it('supprime une vignette', () => {
    expect(ids(removeMember(initial, 'hubert-duret'))).not.toContain(
      'hubert-duret',
    );
    expect(() => removeMember(initial, 'inconnu')).toThrow(TeamDataError);
  });

  it('enregistre une disposition ligne par ligne, dans les bornes', () => {
    expect(setGroupRows(initial, 'associes', [1, 2, 3]).groups[0].rows).toEqual(
      [1, 2, 3],
    );
    expect(() => setGroupRows(initial, 'associes', [0])).toThrow(TeamDataError);
    expect(() => setGroupRows(initial, 'associes', [7])).toThrow(TeamDataError);
    expect(() => setGroupRows(initial, 'associes', [2.5])).toThrow(
      TeamDataError,
    );
    expect(() => setGroupRows(initial, 'associes', [])).toThrow(TeamDataError);
    expect(() => setGroupRows(initial, 'associes', Array(13).fill(1))).toThrow(
      TeamDataError,
    );
    expect(() => setGroupRows(initial, 'inconnue', [1])).toThrow(TeamDataError);
  });

  it('répartit les vignettes : la dernière valeur vaut pour les lignes suivantes', () => {
    const rows = splitIntoRows(['a', 'b', 'c', 'd', 'e', 'f', 'g'], [1, 2]);
    expect(rows).toEqual([
      { size: 1, items: ['a'] },
      { size: 2, items: ['b', 'c'] },
      { size: 2, items: ['d', 'e'] },
      { size: 2, items: ['f', 'g'] },
    ]);
    expect(splitIntoRows(['a', 'b'], [3])).toEqual([
      { size: 3, items: ['a', 'b'] },
    ]);
    expect(splitIntoRows([], [3])).toEqual([]);
  });

  it('garde une valeur par ligne affichée', () => {
    expect(fitRows([1, 2, 3, 4, 5], 3)).toEqual([1, 2]);
    expect(fitRows([3], 0)).toEqual([3]);
    expect(fitRows([1, 2], 10)).toEqual([1, 2]);
  });

  it('ajuste une ligne, y compris une ligne qui reprenait la précédente', () => {
    expect(adjustRow([3], 6, 0, -1)).toEqual([2]);
    // 6 vignettes, 1 par ligne : + sur la deuxième → 1, puis 2 par ligne.
    expect(adjustRow([1], 6, 1, 1)).toEqual([1, 2]);
    expect(adjustRow([1], 6, 0, -1)).toEqual([1]);
    expect(adjustRow([6], 6, 0, 1)).toEqual([6]);
  });

  it('reprend l’ancien format (un seul nombre pour toute la page)', () => {
    const json = JSON.parse(JSON.stringify(initial)) as TeamJson;
    json.columns = 4;
    delete json.groups[0].rows;
    expect(parseTeamData(json).groups[0].rows).toEqual([4]);
  });

  it('gère les sections (renommer, supprimer avec ses vignettes)', () => {
    const data = addGroup(initial, 'Projeteurs');
    const groupId = data.groups[1].id;
    expect(renameGroup(data, groupId, 'Dessinateurs').groups[1].title).toBe(
      'Dessinateurs',
    );
    expect(removeGroup(data, groupId).groups).toHaveLength(1);
    // Section non vide : supprimée avec ses vignettes.
    expect(removeGroup(data, 'associes').groups.map((g) => g.title)).toEqual([
      'Projeteurs',
    ]);
    expect(() => removeGroup(removeGroup(data, groupId), 'associes')).toThrow(
      TeamDataError,
    );
  });
});
