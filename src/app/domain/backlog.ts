import {
  PRIORITIES,
  Priority,
  PRIORITY_META,
  Project,
  STONE_COLORS,
  STONE_SIZE_META,
  STONE_SIZES,
  StoneColor,
  STONES,
  StoneSize,
  stoneSize,
  Team,
} from './model';
import { headerKey } from './names';

/**
 * Règles métier pures du mode Backlog :
 * - priorité (parsing import, comparaison par défaut Priorité → Charge),
 * - catalogue de métadonnées (clés canoniques et valeurs connues),
 * - filtrage multi-critères (ET entre critères, OU dans un critère) et recherche texte,
 * - tri configurable avec départage déterministe,
 * - groupement 1D (Liste / Colonnes) et 2D (Colonnes × Swimlanes),
 * - résolution d'un glisser-déposer inter-groupes.
 */

export type BacklogScope = 'common' | 'waiting' | 'all';
export type BacklogLayout = 'list' | 'board';
export type GroupCriterion = 'none' | 'priority' | 'size' | 'color' | 'team' | `meta:${string}`;
export type SortField = 'priority' | 'charge' | 'weeks' | 'name' | `meta:${string}`;
export type SortDir = 'asc' | 'desc';

export interface BacklogSort {
  field: SortField;
  dir: SortDir;
}

/** Marqueur interne pour une valeur absente (« Non définie » / « Non renseigné »). */
export const EMPTY_VALUE = '__empty__';
/** Marqueur interne pour le bac commun sur le critère `team`. */
export const TEAM_COMMON = '__common__';

export interface BacklogFilters {
  priorities: readonly (Priority | typeof EMPTY_VALUE)[];
  sizes: readonly StoneSize[];
  colors: readonly StoneColor[];
  teams: readonly string[];
  meta: Readonly<Record<string, readonly string[]>>;
}

export const EMPTY_FILTERS: BacklogFilters = {
  priorities: [],
  sizes: [],
  colors: [],
  teams: [],
  meta: {},
};

export interface BacklogQuery {
  scope: BacklogScope;
  search: string;
  filters: BacklogFilters;
}

export interface MetaFieldInfo {
  /** Graphie canonique affichée (la première rencontrée dans le planning). */
  key: string;
  /** Clé normalisée (sans casse ni accents). */
  normalized: string;
  /** Valeurs distinctes triées en `fr-FR`. */
  values: string[];
  /** Nombre de projets portant cette métadonnée. */
  count: number;
}

export interface GroupBucketMeta {
  value: string;
  label: string;
  sublabel?: string;
  accent?: string;
  droppable: boolean;
}

export interface BacklogGroup extends GroupBucketMeta {
  projects: Project[];
  count: number;
  charge: number;
}

export interface BacklogBoardColumn extends GroupBucketMeta {
  count: number;
  charge: number;
}

export interface BacklogSwimlane {
  value: string;
  label: string;
  sublabel?: string;
  accent?: string;
  count: number;
  charge: number;
  cells: BacklogGroup[];
}

export interface BacklogBoardMatrix {
  columns: BacklogBoardColumn[];
  lanes: BacklogSwimlane[];
}

export interface BacklogDropAxis {
  criterion: GroupCriterion;
  value: string;
}

export interface BacklogDropTarget {
  primary: BacklogDropAxis;
  secondary?: BacklogDropAxis;
}

export interface BacklogDropPatch {
  /** `null` efface la priorité (`Non définie`). */
  priority?: Priority | null;
  color?: StoneColor;
  /** `null` = bac commun, `string` = bac d'attente de l'équipe cible (sans dates). */
  teamId?: string | null;
  metaSet?: Record<string, string>;
  metaRemove?: string[];
}

export interface BacklogCapacitySummary {
  count: number;
  charge: number;
  remaining: number;
  fits: boolean;
}

const PRIORITY_ALIASES: Record<string, Priority> = {
  critique: 'critical',
  critical: 'critical',
  urgente: 'critical',
  urgent: 'critical',
  bloquant: 'critical',
  bloquante: 'critical',
  p1: 'critical',
  '1': 'critical',
  haute: 'high',
  haut: 'high',
  high: 'high',
  elevee: 'high',
  eleve: 'high',
  importante: 'high',
  important: 'high',
  p2: 'high',
  '2': 'high',
  normale: 'normal',
  normal: 'normal',
  moyenne: 'normal',
  moyen: 'normal',
  medium: 'normal',
  standard: 'normal',
  p3: 'normal',
  '3': 'normal',
  basse: 'low',
  bas: 'low',
  faible: 'low',
  low: 'low',
  mineure: 'low',
  mineur: 'low',
  p4: 'low',
  '4': 'low',
};

const COLLATOR = new Intl.Collator('fr-FR', { sensitivity: 'base', numeric: true });

/** Convertit un libellé libre (ex. colonne Excel « Priorité ») vers un niveau de priorité, ou `null`. */
export function parsePriority(raw: string): Priority | null {
  const key = headerKey(raw);
  return key ? (PRIORITY_ALIASES[key] ?? null) : null;
}

/** Rang numérique d'une priorité : 4 (Critique) → 1 (Basse), 0 si non définie. */
export function priorityRank(priority: Priority | undefined): number {
  return priority ? PRIORITY_META[priority].rank : 0;
}

/** Ordre naturel des bacs d'attente : priorité décroissante, puis gros cailloux d'abord. */
export function compareByPriorityThenCharge(a: Project, b: Project): number {
  const prio = priorityRank(b.priority) - priorityRank(a.priority);
  if (prio !== 0) return prio;
  const charge = b.charge - a.charge;
  if (charge !== 0) return charge;
  return COLLATOR.compare(a.name, b.name);
}

/** Clé de métadonnée d'un critère `meta:...`, ou `null` pour un critère natif. */
export function criterionMetaKey(criterion: GroupCriterion | SortField): string | null {
  return criterion.startsWith('meta:') ? criterion.slice(5) : null;
}

export function isCriterionDroppable(criterion: GroupCriterion): boolean {
  return criterion !== 'none' && criterion !== 'size';
}

/**
 * Retourne la graphie canonique d'une clé de métadonnée : réutilise une clé déjà présente
 * dans le planning si son `headerKey` correspond, sinon la clé nettoyée.
 */
export function canonicalMetaKey(projects: readonly Project[], rawKey: string): string {
  const trimmed = rawKey.trim();
  const target = headerKey(trimmed);
  if (!target) return '';
  for (const p of projects) {
    if (!p.meta) continue;
    for (const existing of Object.keys(p.meta)) {
      if (headerKey(existing) === target) return existing;
    }
  }
  return trimmed;
}

/** Lit la valeur d'une métadonnée sur un projet, en tolérant les écarts de casse ou d'accents. */
export function projectMetaValue(project: Project, key: string): string | undefined {
  if (!project.meta) return undefined;
  if (key in project.meta) return project.meta[key];
  const target = headerKey(key);
  for (const [k, v] of Object.entries(project.meta)) {
    if (headerKey(k) === target) return v;
  }
  return undefined;
}

/** Catalogue de toutes les métadonnées présentes dans le planning, avec leurs valeurs distinctes. */
export function extractMetaCatalog(projects: readonly Project[]): MetaFieldInfo[] {
  const byNorm = new Map<string, { key: string; values: Set<string>; count: number }>();
  for (const p of projects) {
    if (!p.meta) continue;
    const seenInProject = new Set<string>();
    for (const [rawKey, rawVal] of Object.entries(p.meta)) {
      const value = rawVal.trim();
      const norm = headerKey(rawKey);
      if (!norm || !value) continue;
      let entry = byNorm.get(norm);
      if (!entry) {
        entry = { key: rawKey.trim(), values: new Set(), count: 0 };
        byNorm.set(norm, entry);
      }
      entry.values.add(value);
      if (!seenInProject.has(norm)) {
        seenInProject.add(norm);
        entry.count++;
      }
    }
  }
  return [...byNorm.entries()]
    .map(([normalized, { key, values, count }]) => ({
      key,
      normalized,
      values: [...values].sort(COLLATOR.compare),
      count,
    }))
    .sort((a, b) => COLLATOR.compare(a.key, b.key));
}

export function hasActiveFilters(search: string, filters: BacklogFilters): boolean {
  if (search.trim().length > 0) return true;
  if (filters.priorities.length > 0) return true;
  if (filters.sizes.length > 0) return true;
  if (filters.colors.length > 0) return true;
  if (filters.teams.length > 0) return true;
  return Object.values(filters.meta).some((vals) => vals.length > 0);
}

/** Filtre les projets selon le périmètre, la recherche texte (nom + métadonnées) et les critères combinés. */
export function filterBacklogProjects(
  projects: readonly Project[],
  teams: readonly Team[],
  query: BacklogQuery,
): Project[] {
  const { scope, search, filters } = query;
  const teamNames = new Map(teams.map((t) => [t.id, t.name]));
  const needle = normalizeSearch(search);

  return projects.filter((p) => {
    if (scope === 'common' && p.teamId !== null) return false;
    if (scope === 'waiting' && p.start !== null) return false;

    if (needle) {
      const inName = normalizeSearch(p.name).includes(needle);
      const inTeam = p.teamId ? normalizeSearch(teamNames.get(p.teamId) ?? '').includes(needle) : false;
      const inMeta = p.meta
        ? Object.entries(p.meta).some(
            ([k, v]) => normalizeSearch(v).includes(needle) || normalizeSearch(k).includes(needle),
          )
        : false;
      if (!inName && !inTeam && !inMeta) return false;
    }

    if (filters.priorities.length > 0) {
      const val = p.priority ?? EMPTY_VALUE;
      if (!filters.priorities.includes(val)) return false;
    }

    if (filters.sizes.length > 0) {
      if (!filters.sizes.includes(stoneSize(p.charge).id)) return false;
    }

    if (filters.colors.length > 0) {
      if (!filters.colors.includes(p.color)) return false;
    }

    if (filters.teams.length > 0) {
      const val = p.teamId ?? TEAM_COMMON;
      if (!filters.teams.includes(val)) return false;
    }

    for (const [metaKey, allowed] of Object.entries(filters.meta)) {
      if (allowed.length === 0) continue;
      const val = projectMetaValue(p, metaKey)?.trim();
      const effective = val ? val : EMPTY_VALUE;
      if (!allowed.includes(effective)) return false;
    }

    return true;
  });
}

/** Trie les projets selon le critère choisi, avec départage secondaire charge décroissante puis nom. */
export function sortBacklogProjects(projects: readonly Project[], sort: BacklogSort): Project[] {
  const factor = sort.dir === 'asc' ? 1 : -1;
  const metaKey = criterionMetaKey(sort.field);

  return [...projects].sort((a, b) => {
    let cmp = 0;
    if (sort.field === 'priority') {
      cmp = (priorityRank(a.priority) - priorityRank(b.priority)) * factor;
    } else if (sort.field === 'charge') {
      cmp = (a.charge - b.charge) * factor;
    } else if (sort.field === 'weeks') {
      cmp = (a.weeks - b.weeks) * factor;
    } else if (sort.field === 'name') {
      cmp = COLLATOR.compare(a.name, b.name) * factor;
    } else if (metaKey) {
      const va = projectMetaValue(a, metaKey)?.trim() ?? '';
      const vb = projectMetaValue(b, metaKey)?.trim() ?? '';
      // Les valeurs absentes restent toujours en bas de liste, quel que soit le sens du tri.
      if (!va && vb) return 1;
      if (va && !vb) return -1;
      if (va && vb) cmp = COLLATOR.compare(va, vb) * factor;
    }
    if (cmp !== 0) return cmp;
    if (b.charge !== a.charge) return b.charge - a.charge;
    return COLLATOR.compare(a.name, b.name);
  });
}

/**
 * Construit les groupes 1D (Liste ou Colonnes).
 * Les groupes vides des critères à référentiel connu (Priorité, Taille, Pierre, Équipe) et les
 * valeurs de métadonnées connues dans `allProjects` ou `extraValues` sont conservés dans l'ordre.
 */
export function groupBacklog1D(
  projects: readonly Project[],
  teams: readonly Team[],
  criterion: GroupCriterion,
  allProjects: readonly Project[],
  extraValues: readonly string[] = [],
): BacklogGroup[] {
  if (criterion === 'none') {
    const list = [...projects];
    return [
      {
        value: 'all',
        label: 'Tous les projets affichés',
        projects: list,
        count: list.length,
        charge: sumCharge(list),
        droppable: false,
      },
    ];
  }

  const buckets = buildBuckets(criterion, teams, allProjects, extraValues);
  const byValue = new Map<string, BacklogGroup>(
    buckets.map((b) => [b.value, { ...b, projects: [], count: 0, charge: 0 }]),
  );

  for (const p of projects) {
    const val = projectValueFor(p, criterion);
    let bucket = byValue.get(val);
    if (!bucket) {
      bucket = {
        value: val,
        label: val === EMPTY_VALUE ? 'Non renseigné' : val,
        droppable: isCriterionDroppable(criterion),
        projects: [],
        count: 0,
        charge: 0,
      };
      byValue.set(val, bucket);
    }
    bucket.projects.push(p);
    bucket.count++;
    bucket.charge += p.charge;
  }

  return [...byValue.values()];
}

/**
 * Construit une matrice 2D Colonnes × Swimlanes pour la vue Board.
 * Si `laneCriterion` vaut `'none'` ou est identique à `colCriterion`, renvoie une seule bande sans en-tête.
 */
export function groupBacklog2D(
  projects: readonly Project[],
  teams: readonly Team[],
  colCriterion: GroupCriterion,
  laneCriterion: GroupCriterion,
  allProjects: readonly Project[],
  extraColValues: readonly string[] = [],
): BacklogBoardMatrix {
  const effectiveCol: GroupCriterion = colCriterion === 'none' ? 'priority' : colCriterion;
  const colBuckets = buildBuckets(effectiveCol, teams, allProjects, extraColValues);
  const colIndex = new Map(colBuckets.map((c, i) => [c.value, i]));

  const hasLanes = laneCriterion !== 'none' && laneCriterion !== effectiveCol;
  const laneBuckets: GroupBucketMeta[] = hasLanes
    ? buildBuckets(laneCriterion, teams, allProjects, [])
    : [{ value: '__single__', label: '', droppable: false }];

  const lanes: BacklogSwimlane[] = laneBuckets.map((lb) => ({
    value: lb.value,
    label: lb.label,
    sublabel: lb.sublabel,
    accent: lb.accent,
    count: 0,
    charge: 0,
    cells: colBuckets.map((cb) => ({
      ...cb,
      projects: [],
      count: 0,
      charge: 0,
    })),
  }));
  const laneIndex = new Map(lanes.map((l, i) => [l.value, i]));

  const colTotals = colBuckets.map(() => ({ count: 0, charge: 0 }));

  for (const p of projects) {
    const cv = projectValueFor(p, effectiveCol);
    const ci = colIndex.get(cv);
    if (ci === undefined) continue;

    const lv = hasLanes ? projectValueFor(p, laneCriterion) : '__single__';
    const li = laneIndex.get(lv);
    if (li === undefined) continue;

    const lane = lanes[li];
    const cell = lane.cells[ci];
    cell.projects.push(p);
    cell.count++;
    cell.charge += p.charge;
    lane.count++;
    lane.charge += p.charge;
    colTotals[ci].count++;
    colTotals[ci].charge += p.charge;
  }

  // En mode swimlanes, on n'affiche que les bandes pertinentes ou toutes ?
  // On garde les bandes non vides pour ne pas encombrer verticalement avec des lignes vides,
  // sauf s'il n'y a aucun projet (on garde alors la première bande pour laisser les colonnes déposables).
  const visibleLanes = hasLanes
    ? lanes.filter((l) => l.count > 0)
    : lanes;
  const finalLanes = visibleLanes.length > 0 ? visibleLanes : lanes.slice(0, 1);

  return {
    columns: colBuckets.map((cb, i) => ({
      ...cb,
      count: colTotals[i].count,
      charge: colTotals[i].charge,
    })),
    lanes: finalLanes,
  };
}

/** Calcule le patch métier d'un dépôt inter-groupes (1 ou 2 axes). Retourne `null` si un axe est non déposable. */
export function resolveGroupDropPatch(target: BacklogDropTarget): BacklogDropPatch | null {
  const axes = target.secondary ? [target.primary, target.secondary] : [target.primary];
  const patch: BacklogDropPatch = {};

  for (const axis of axes) {
    if (!isCriterionDroppable(axis.criterion)) return null;
    if (axis.criterion === 'priority') {
      patch.priority = axis.value === EMPTY_VALUE ? null : (axis.value as Priority);
    } else if (axis.criterion === 'color') {
      patch.color = axis.value as StoneColor;
    } else if (axis.criterion === 'team') {
      patch.teamId = axis.value === TEAM_COMMON ? null : axis.value;
    } else {
      const key = criterionMetaKey(axis.criterion);
      if (!key) return null;
      if (axis.value === EMPTY_VALUE) {
        patch.metaRemove = [...(patch.metaRemove ?? []), key];
      } else {
        patch.metaSet = { ...(patch.metaSet ?? {}), [key]: axis.value };
      }
    }
  }
  return patch;
}

/**
 * Calcule l'index exact dans `cellProjects` où le fantôme d'atterrissage doit s'insérer
 * compte tenu du tri actif et du patch cible.
 */
export function previewDropInsertIndex(
  cellProjects: readonly Project[],
  dragged: Project,
  draggingIds: ReadonlySet<string>,
  patch: BacklogDropPatch,
  sort: BacklogSort,
): number {
  const simulated = simulatePatch(dragged, patch);
  const others = cellProjects.filter((p) => !draggingIds.has(p.id));
  const sorted = sortBacklogProjects([...others, simulated], sort);
  const pos = sorted.indexOf(simulated);
  const nextProject = sorted[pos + 1];
  return nextProject ? cellProjects.indexOf(nextProject) : cellProjects.length;
}

function simulatePatch(project: Project, patch: BacklogDropPatch): Project {
  let meta = project.meta ? { ...project.meta } : undefined;
  if (patch.metaSet) {
    meta = { ...(meta ?? {}), ...patch.metaSet };
  }
  if (patch.metaRemove && meta) {
    for (const k of patch.metaRemove) {
      const norm = headerKey(k);
      for (const existing of Object.keys(meta)) {
        if (headerKey(existing) === norm) delete meta[existing];
      }
    }
  }
  return {
    ...project,
    ...(patch.priority !== undefined ? { priority: patch.priority ?? undefined } : {}),
    ...(patch.color !== undefined ? { color: patch.color } : {}),
    ...(patch.teamId !== undefined ? { teamId: patch.teamId } : {}),
    ...(meta ? { meta } : {}),
  };
}

/** Clés de métadonnées effectivement affichées sur les lignes/cartes (dédoublonnées avec les axes actifs). */
export function effectiveVisibleMetaKeys(
  selected: readonly string[] | null,
  catalog: readonly MetaFieldInfo[],
  activeAxes: readonly GroupCriterion[],
): string[] {
  const hiddenNorms = new Set(
    activeAxes
      .map((a) => criterionMetaKey(a))
      .filter((k): k is string => k !== null)
      .map((k) => headerKey(k)),
  );
  const catalogKeys = new Map(catalog.map((c) => [c.normalized, c.key]));

  if (selected === null) {
    const statut = catalogKeys.get('statut');
    return statut && !hiddenNorms.has('statut') ? [statut] : [];
  }

  return selected
    .map((k) => catalogKeys.get(headerKey(k)) ?? k)
    .filter((k) => catalogKeys.has(headerKey(k)) && !hiddenNorms.has(headerKey(k)));
}

/** Bilan de charge d'un ensemble de projets face à la capacité restante globale de la période. */
export function backlogCapacitySummary(
  projects: readonly Project[],
  remainingCapacity: number,
): BacklogCapacitySummary {
  const charge = sumCharge(projects);
  return {
    count: projects.length,
    charge,
    remaining: remainingCapacity,
    fits: charge <= remainingCapacity,
  };
}

/** Valeur d'un projet pour un critère donné. */
export function projectValueFor(project: Project, criterion: GroupCriterion): string {
  if (criterion === 'priority') return project.priority ?? EMPTY_VALUE;
  if (criterion === 'size') return stoneSize(project.charge).id;
  if (criterion === 'color') return project.color;
  if (criterion === 'team') return project.teamId ?? TEAM_COMMON;
  const metaKey = criterionMetaKey(criterion);
  if (metaKey) {
    const val = projectMetaValue(project, metaKey)?.trim();
    return val ? val : EMPTY_VALUE;
  }
  return 'all';
}

function buildBuckets(
  criterion: GroupCriterion,
  teams: readonly Team[],
  allProjects: readonly Project[],
  extraValues: readonly string[],
): GroupBucketMeta[] {
  if (criterion === 'priority') {
    return [
      ...PRIORITIES.map((id) => ({
        value: id,
        label: PRIORITY_META[id].label,
        sublabel: PRIORITY_META[id].short,
        accent: PRIORITY_META[id].color,
        droppable: true,
      })),
      { value: EMPTY_VALUE, label: 'Non définie', droppable: true },
    ];
  }
  if (criterion === 'size') {
    return STONE_SIZES.map((id) => ({
      value: id,
      label: `${STONE_SIZE_META[id].tshirt} · ${STONE_SIZE_META[id].label}`,
      sublabel: STONE_SIZE_META[id].range,
      droppable: false,
    }));
  }
  if (criterion === 'color') {
    return STONE_COLORS.map((id) => ({
      value: id,
      label: STONES[id].label,
      accent: STONES[id].base,
      droppable: true,
    }));
  }
  if (criterion === 'team') {
    return [
      { value: TEAM_COMMON, label: 'Bac commun', sublabel: 'Non attribué', droppable: true },
      ...teams.map((t) => ({
        value: t.id,
        label: t.name,
        sublabel: `${t.size} pers.`,
        droppable: true,
      })),
    ];
  }
  const metaKey = criterionMetaKey(criterion);
  if (metaKey) {
    const catalog = extractMetaCatalog(allProjects);
    const entry = catalog.find((c) => c.normalized === headerKey(metaKey));
    const values = new Set(entry?.values ?? []);
    for (const raw of extraValues) {
      const clean = raw.trim();
      if (clean) values.add(clean);
    }
    const sorted = [...values].sort(COLLATOR.compare);
    return [
      ...sorted.map((v) => ({ value: v, label: v, droppable: true })),
      { value: EMPTY_VALUE, label: 'Non renseigné', droppable: true },
    ];
  }
  return [];
}

function sumCharge(projects: readonly Project[]): number {
  return projects.reduce((sum, p) => sum + p.charge, 0);
}

function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .toLocaleLowerCase('fr-FR');
}
