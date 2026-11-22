import {
  backlogCapacitySummary,
  canonicalMetaKey,
  compareByPriorityThenCharge,
  effectiveVisibleMetaKeys,
  EMPTY_FILTERS,
  EMPTY_VALUE,
  extractMetaCatalog,
  filterBacklogProjects,
  groupBacklog1D,
  groupBacklog2D,
  parsePriority,
  previewDropInsertIndex,
  resolveGroupDropPatch,
  sortBacklogProjects,
  TEAM_COMMON,
} from './backlog';
import { Project, stoneKind, stoneSize, Team } from './model';

function project(id: string, extra: Partial<Project> = {}): Project {
  return {
    id,
    teamId: null,
    name: `Projet ${id}`,
    charge: 20,
    weeks: 4,
    persons: 1,
    mode: 'fixed',
    color: 'terracotta',
    start: null,
    row: null,
    ...extra,
  };
}

const TEAMS: Team[] = [
  { id: 't-galets', name: 'Équipe Galets', size: 5 },
  { id: 't-silex', name: 'Équipe Silex', size: 3 },
];

describe('backlog', () => {
  describe('stoneSize & stoneKind', () => {
    it('associe les 4 paliers de charge aux tailles Caillou et T-shirt', () => {
      expect(stoneSize(120)).toMatchObject({ id: 'xl', tshirt: 'XL', label: 'Gros caillou' });
      expect(stoneSize(60)).toMatchObject({ id: 'xl', tshirt: 'XL', label: 'Gros caillou' });
      expect(stoneSize(40)).toMatchObject({ id: 'l', tshirt: 'L', label: 'Caillou' });
      expect(stoneSize(5)).toMatchObject({ id: 'm', tshirt: 'M', label: 'Gravier' });
      expect(stoneSize(3)).toMatchObject({ id: 's', tshirt: 'S', label: 'Sable' });
      expect(stoneKind(60)).toBe('Gros caillou');
    });
  });

  describe('parsePriority', () => {
    it('reconnaît les libellés français, anglais et codes P1–P4 sans casse ni accents', () => {
      expect(parsePriority('Critique')).toBe('critical');
      expect(parsePriority(' P1 ')).toBe('critical');
      expect(parsePriority('HAUTE')).toBe('high');
      expect(parsePriority('Élevée')).toBe('high');
      expect(parsePriority('Moyenne')).toBe('normal');
      expect(parsePriority('P3')).toBe('normal');
      expect(parsePriority('Faible')).toBe('low');
      expect(parsePriority('p4')).toBe('low');
    });

    it('renvoie null pour une valeur vide ou inconnue', () => {
      expect(parsePriority('')).toBeNull();
      expect(parsePriority('À voir')).toBeNull();
    });
  });

  describe('compareByPriorityThenCharge', () => {
    it('trie par priorité décroissante puis par charge décroissante', () => {
      const items = [
        project('a', { charge: 140 }),
        project('b', { priority: 'high', charge: 20 }),
        project('c', { priority: 'high', charge: 45 }),
        project('d', { priority: 'critical', charge: 15 }),
      ];
      expect([...items].sort(compareByPriorityThenCharge).map((p) => p.id)).toEqual(['d', 'c', 'b', 'a']);
    });
  });

  describe('catalogue et normalisation des métadonnées', () => {
    it('regroupe les clés équivalentes (casse/accents) et trie leurs valeurs', () => {
      const items = [
        project('1', { meta: { Domaine: 'Mobile', Statut: 'En cours' } }),
        project('2', { meta: { domaine: 'CRM', Statut: 'À cadrer' } }),
        project('3', { meta: { Domaine: '  ' } }),
      ];
      expect(canonicalMetaKey(items, 'domaine')).toBe('Domaine');
      expect(canonicalMetaKey(items, '  Sponsor ')).toBe('Sponsor');

      const catalog = extractMetaCatalog(items);
      expect(catalog.map((c) => c.key)).toEqual(['Domaine', 'Statut']);
      expect(catalog[0].values).toEqual(['CRM', 'Mobile']);
      expect(catalog[0].count).toBe(2);
    });
  });

  describe('filterBacklogProjects', () => {
    const items = [
      project('1', { name: 'Offre crypto', priority: 'critical', charge: 80, color: 'jade', meta: { Domaine: 'CRM', 'Code Projet': '2026_002' } }),
      project('2', { name: 'Chatbot support', teamId: 't-galets', priority: 'high', charge: 30, color: 'quartz', meta: { Domaine: 'CRM' } }),
      project('3', { name: 'Refonte portail', teamId: 't-galets', start: '2026-11-16', row: 0, priority: 'normal', charge: 120, color: 'terracotta', meta: { Domaine: 'Mobile' } }),
      project('4', { name: 'Export', charge: 4, color: 'ochre' }),
    ];

    it('applique le périmètre (common, waiting, all)', () => {
      expect(filterBacklogProjects(items, TEAMS, { scope: 'common', search: '', filters: EMPTY_FILTERS }).map((p) => p.id)).toEqual(['1', '4']);
      expect(filterBacklogProjects(items, TEAMS, { scope: 'waiting', search: '', filters: EMPTY_FILTERS }).map((p) => p.id)).toEqual(['1', '2', '4']);
      expect(filterBacklogProjects(items, TEAMS, { scope: 'all', search: '', filters: EMPTY_FILTERS }).map((p) => p.id)).toEqual(['1', '2', '3', '4']);
    });

    it('recherche dans le nom et dans les métadonnées sans tenir compte des accents', () => {
      const byMeta = filterBacklogProjects(items, TEAMS, { scope: 'all', search: '2026_002', filters: EMPTY_FILTERS });
      expect(byMeta.map((p) => p.id)).toEqual(['1']);
    });

    it('combine les filtres en ET entre critères et OU au sein d’un critère, y compris Non renseigné', () => {
      const res = filterBacklogProjects(items, TEAMS, {
        scope: 'all',
        search: '',
        filters: {
          ...EMPTY_FILTERS,
          priorities: ['critical', 'high'],
          meta: { Domaine: ['CRM'] },
        },
      });
      expect(res.map((p) => p.id)).toEqual(['1', '2']);

      const missing = filterBacklogProjects(items, TEAMS, {
        scope: 'all',
        search: '',
        filters: { ...EMPTY_FILTERS, meta: { Domaine: [EMPTY_VALUE] } },
      });
      expect(missing.map((p) => p.id)).toEqual(['4']);
    });
  });

  describe('sortBacklogProjects', () => {
    it('trie par critère principal et départage par charge décroissante', () => {
      const items = [
        project('a', { priority: 'high', charge: 20, meta: { Statut: 'B' } }),
        project('b', { priority: 'high', charge: 80, meta: { Statut: 'A' } }),
        project('c', { priority: 'critical', charge: 15 }),
      ];
      expect(sortBacklogProjects(items, { field: 'priority', dir: 'desc' }).map((p) => p.id)).toEqual(['c', 'b', 'a']);
      // Sur une métadonnée, les valeurs absentes restent toujours en fin de liste
      expect(sortBacklogProjects(items, { field: 'meta:Statut', dir: 'asc' }).map((p) => p.id)).toEqual(['b', 'a', 'c']);
    });
  });

  describe('groupBacklog1D & groupBacklog2D', () => {
    const items = [
      project('1', { priority: 'critical', charge: 90, meta: { Domaine: 'CRM' } }),
      project('2', { priority: 'normal', charge: 15, meta: { Domaine: 'Mobile' } }),
      project('3', { charge: 40 }),
    ];

    it('conserve les colonnes vides sur les référentiels connus et ajoute les valeurs temporaires', () => {
      const byPrio = groupBacklog1D(items, TEAMS, 'priority', items);
      expect(byPrio.map((g) => g.value)).toEqual(['critical', 'high', 'normal', 'low', EMPTY_VALUE]);
      expect(byPrio[0]).toMatchObject({ count: 1, charge: 90, droppable: true });
      expect(byPrio[1]).toMatchObject({ count: 0, charge: 0 });

      const bySize = groupBacklog1D(items, TEAMS, 'size', items);
      expect(bySize.map((g) => g.value)).toEqual(['xl', 'l', 'm', 's']);
      expect(bySize.every((g) => g.droppable === false)).toBe(true);

      const byMeta = groupBacklog1D(items, TEAMS, 'meta:Domaine', items, ['Finance']);
      expect(byMeta.map((g) => g.value)).toEqual(['CRM', 'Finance', 'Mobile', EMPTY_VALUE]);
    });

    it('croise colonnes et swimlanes en 2D avec totaux par colonne et par bande', () => {
      const matrix = groupBacklog2D(items, TEAMS, 'priority', 'meta:Domaine', items);
      expect(matrix.columns.map((c) => c.value)).toEqual(['critical', 'high', 'normal', 'low', EMPTY_VALUE]);
      expect(matrix.lanes.map((l) => l.value)).toEqual(['CRM', 'Mobile', EMPTY_VALUE]);
      expect(matrix.lanes[0].cells[0].projects.map((p) => p.id)).toEqual(['1']);
      expect(matrix.columns[0].charge).toBe(90);
    });
  });

  describe('resolveGroupDropPatch', () => {
    it('construit le patch sur 1 ou 2 axes, envoie Équipe au bac et refuse Taille', () => {
      expect(
        resolveGroupDropPatch({
          primary: { criterion: 'priority', value: 'critical' },
          secondary: { criterion: 'meta:Domaine', value: 'CRM' },
        }),
      ).toEqual({ priority: 'critical', metaSet: { Domaine: 'CRM' } });

      expect(
        resolveGroupDropPatch({ primary: { criterion: 'meta:Domaine', value: EMPTY_VALUE } }),
      ).toEqual({ metaRemove: ['Domaine'] });

      expect(resolveGroupDropPatch({ primary: { criterion: 'team', value: 't-galets' } })).toEqual({
        teamId: 't-galets',
      });
      expect(resolveGroupDropPatch({ primary: { criterion: 'team', value: TEAM_COMMON } })).toEqual({
        teamId: null,
      });
      expect(resolveGroupDropPatch({ primary: { criterion: 'size', value: 'xl' } })).toBeNull();
    });

    it('calcule l’index exact d’insertion du fantôme selon le tri actif', () => {
      const cell = [
        project('a', { name: 'Alpha', charge: 120, priority: 'critical' }),
        project('b', { name: 'Beta', charge: 30, priority: 'critical' }),
      ];
      const dragged = project('c', { name: 'Gamma', charge: 80, priority: 'low' });
      const idx = previewDropInsertIndex(
        cell,
        dragged,
        new Set(['c']),
        { priority: 'critical' },
        { field: 'charge', dir: 'desc' },
      );
      expect(idx).toBe(1);
    });
  });

  describe('effectiveVisibleMetaKeys & backlogCapacitySummary', () => {
    it('affiche Statut par défaut s’il existe et masque les clés servant au groupement', () => {
      const items = [project('1', { meta: { Statut: 'En cours', Domaine: 'CRM' } })];
      const catalog = extractMetaCatalog(items);
      expect(effectiveVisibleMetaKeys(null, catalog, ['priority'])).toEqual(['Statut']);
      expect(effectiveVisibleMetaKeys(['Statut', 'Domaine'], catalog, ['meta:Domaine'])).toEqual(['Statut']);
    });

    it('calcule si la charge affichée tiendrait dans la capacité restante', () => {
      const items = [project('1', { charge: 90 }), project('2', { charge: 40 })];
      expect(backlogCapacitySummary(items, 150)).toEqual({ count: 2, charge: 130, remaining: 150, fits: true });
      expect(backlogCapacitySummary(items, 100)).toEqual({ count: 2, charge: 130, remaining: 100, fits: false });
    });
  });
});
