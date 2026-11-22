import { computed, effect, inject, Injectable, signal } from '@angular/core';
import {
  BacklogFilters,
  BacklogLayout,
  BacklogScope,
  BacklogSort,
  EMPTY_FILTERS,
  GroupCriterion,
} from '../domain/backlog';
import { PlanningExport } from '../domain/planning-export';
import { Period, PERIOD_PRESETS, periodEndExclusive, PeriodPreset, presetPeriod } from '../domain/period';
import { addDays, formatShort, parseIsoDate } from '../domain/weeks';
import { PlanningStore } from './planning.store';

/** Hauteur d'une ligne du vase (une personne), en pixels. */
export const CELL_H = 44;
/** Hauteur d'une ligne miniature sur l'Étagère (une personne), en pixels. */
export const SHELF_ROW_H = 16;

export const ZOOM_MIN = 12;
export const ZOOM_MAX = 110;

/** Largeur prise autour de la grille d'un vase (marges de la carte, axe des personnes, parois). */
const VASE_CHROME_PX = 150;
const FIT_MIN_PX = 6;
/** Largeur prise autour des vases miniatures de l'Étagère (colonne d'en-têtes, marges de la carte). */
const SHELF_CHROME_PX = 270;
const SHELF_FIT_MIN_PX = 3;

/** Les trois façons de travailler dans Cailloux : vases détaillés, Étagère globale, ou Backlog de raffinage. */
export type ViewMode = 'vases' | 'etagere' | 'backlog';

export interface BacklogViewState {
  scope: BacklogScope;
  layout: BacklogLayout;
  groupBy: GroupCriterion;
  swimlaneBy: GroupCriterion;
  sort: BacklogSort;
  search: string;
  filters: BacklogFilters;
  /** `null` = sélection automatique (`Statut` s'il existe). */
  visibleMetaKeys: readonly string[] | null;
  collapsedGroups: readonly string[];
}

export const DEFAULT_BACKLOG_VIEW: BacklogViewState = {
  scope: 'common',
  layout: 'list',
  groupBy: 'priority',
  swimlaneBy: 'none',
  sort: { field: 'priority', dir: 'desc' },
  search: '',
  filters: EMPTY_FILTERS,
  visibleMetaKeys: null,
  collapsedGroups: [],
};

const VIEW_KEY = 'cailloux.view.v1';

interface StoredView {
  zoom: number;
  fit: boolean;
  period: PeriodPreset | 'custom';
  custom: Period | null;
  mode: ViewMode;
  shelfZoom: number;
  shelfFit: boolean;
  dockOpen: boolean;
  backlog: BacklogViewState;
}

/** État purement visuel : il n'entre pas dans l'historique d'annulation, mais il est retenu d'une visite à l'autre. */
/** Un export de planification lu, prêt pour l'aperçu de comparaison. */
export interface PlanningSource {
  fileName: string;
  export: PlanningExport;
}

/** Un fichier lu, prêt pour l'aperçu d'import. */
export interface ImportSource {
  fileName: string;
  table: string[][];
}

@Injectable({ providedIn: 'root' })
export class ViewService {
  private readonly store = inject(PlanningStore);
  private readonly stored = readView();

  /** Zoom choisi au curseur : largeur d'une semaine en pixels. */
  readonly zoom = signal(this.stored.zoom);
  /** Mode « tout voir » : la fenêtre entière tient dans la largeur de l'écran. */
  readonly fit = signal(this.stored.fit);
  /** Largeur disponible pour les vases, mesurée par l'application. */
  readonly boardWidth = signal(0);

  /** Largeur d'une semaine en pixels, effectivement utilisée pour dessiner. */
  readonly cellW = computed(() => {
    if (!this.fit() || !this.boardWidth()) return this.zoom();
    const fitted = Math.floor((this.boardWidth() - VASE_CHROME_PX) / this.store.window().weeks);
    return Math.max(FIT_MIN_PX, Math.min(ZOOM_MAX, fitted));
  });

  /** Mode d'affichage : retenu d'une visite à l'autre, hors de l'historique d'annulation. */
  readonly mode = signal<ViewMode>(this.stored.mode);
  /** Zoom propre à l'Étagère, pour que passer d'un mode à l'autre ne fasse pas sauter le zoom. */
  readonly shelfZoom = signal(this.stored.shelfZoom);
  readonly shelfFit = signal(this.stored.shelfFit);
  /** Le dock du bac commun est-il déplié ? */
  readonly dockOpen = signal(this.stored.dockOpen);
  /** Préférences d'affichage de la vue Backlog (hors historique Ctrl+Z). */
  readonly backlog = signal<BacklogViewState>(this.stored.backlog);

  /** Largeur d'une semaine sur l'Étagère, en pixels. */
  readonly shelfCellW = computed(() => {
    if (!this.shelfFit() || !this.boardWidth()) return this.shelfZoom();
    const fitted = Math.floor((this.boardWidth() - SHELF_CHROME_PX) / this.store.window().weeks);
    return Math.max(SHELF_FIT_MIN_PX, Math.min(ZOOM_MAX, fitted));
  });

  /** Zoom et « tout voir » du mode affiché : c'est ce que pilote la barre d'outils. */
  readonly activeCellW = computed(() => (this.mode() === 'etagere' ? this.shelfCellW() : this.cellW()));
  readonly activeCellH = computed(() => (this.mode() === 'etagere' ? SHELF_ROW_H : CELL_H));
  readonly activeFit = computed(() => (this.mode() === 'etagere' ? this.shelfFit() : this.fit()));

  /** Ouverture explicite du panneau Inspecteur (un simple clic sélectionne sans l'ouvrir). */
  readonly inspectorOpen = signal(false);
  readonly showInspector = computed(() => this.store.selected() !== null && this.inspectorOpen());

  readonly periodChoice = signal<PeriodPreset | 'custom'>(this.stored.period);
  private readonly custom = signal<Period | null>(this.stored.custom);
  /** La période d'analyse : prédéfinie (à partir de la semaine en cours) ou personnalisée. */
  readonly period = computed<Period>(() => {
    const choice = this.periodChoice();
    const custom = this.custom();
    if (choice === 'custom' && custom) return custom;
    return presetPeriod(choice === 'custom' ? '3m' : choice);
  });

  readonly periodLabel = computed(() => {
    const choice = this.periodChoice();
    const preset = PERIOD_PRESETS.find((p) => p.id === choice);
    if (preset) return `Sur ${preset.label}`;
    const period = this.period();
    const sunday = addDays(parseIsoDate(periodEndExclusive(period)), -1);
    return `Du ${formatShort(parseIsoDate(period.start))} au ${formatShort(sunday)}`;
  });

  /**
   * Fenêtre « Nouveau caillou » : `null` = fermée ; `teamId` = l'équipe visée,
   * ou `null` pour créer le projet dans le bac commun.
   */
  readonly newProjectFor = signal<{ teamId: string | null } | null>(null);

  /**
   * Aperçu d'import : `null` = fermé ; sinon le fichier lu (première ligne = en-têtes).
   * Non retenu dans le stockage : un aperçu interrompu par un rechargement est simplement abandonné.
   */
  readonly importSource = signal<ImportSource | null>(null);

  /** Aperçu de comparaison avec un export de planification : `null` = fermé. Non retenu, comme l'aperçu d'import. */
  readonly planningSource = signal<PlanningSource | null>(null);

  /** Dialogue d'avertissement avant suppression d'un ou plusieurs projets : liste vide = fermé. */
  readonly confirmDeleteProjectIds = signal<readonly string[]>([]);

  /** Rectangle de sélection au lasso actif (en coordonnées viewport), affiché dans DragOverlay. */
  readonly lasso = signal<{ left: number; top: number; width: number; height: number } | null>(null);

  constructor() {
    effect(() => {
      const view: StoredView = {
        zoom: this.zoom(),
        fit: this.fit(),
        period: this.periodChoice(),
        custom: this.custom(),
        mode: this.mode(),
        shelfZoom: this.shelfZoom(),
        shelfFit: this.shelfFit(),
        dockOpen: this.dockOpen(),
        backlog: this.backlog(),
      };
      try {
        localStorage.setItem(VIEW_KEY, JSON.stringify(view));
      } catch {
        // Stockage indisponible (navigation privée…) : l'affichage ne sera simplement pas retenu.
      }
    });
  }

  /** Toucher au zoom du mode affiché quitte son « tout voir ». */
  setZoom(px: number): void {
    const zoom = Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, Math.round(px)));
    if (this.mode() === 'etagere') {
      this.shelfZoom.set(zoom);
      this.shelfFit.set(false);
    } else {
      this.zoom.set(zoom);
      this.fit.set(false);
    }
  }

  toggleFit(): void {
    if (this.mode() === 'etagere') this.shelfFit.update((v) => !v);
    else this.fit.update((v) => !v);
  }

  /** Passer d'un mode à l'autre referme les dialogues et l'Inspecteur. */
  setMode(mode: ViewMode): void {
    this.inspectorOpen.set(false);
    if (mode !== this.mode()) {
      this.store.select(null);
      this.newProjectFor.set(null);
      this.importSource.set(null);
      this.planningSource.set(null);
      this.confirmDeleteProjectIds.set([]);
    }
    this.mode.set(mode);
  }

  patchBacklog(patch: Partial<BacklogViewState>): void {
    this.backlog.update((cur) => ({ ...cur, ...patch }));
  }

  resetBacklogFilters(): void {
    this.backlog.update((cur) => ({ ...cur, search: '', filters: EMPTY_FILTERS }));
  }

  toggleBacklogGroupCollapsed(groupKey: string): void {
    this.backlog.update((cur) => {
      const set = new Set(cur.collapsedGroups);
      if (set.has(groupKey)) set.delete(groupKey);
      else set.add(groupKey);
      return { ...cur, collapsedGroups: [...set] };
    });
  }

  openInspector(id: string): void {
    this.store.select(id);
    this.inspectorOpen.set(true);
  }

  closeInspector(): void {
    this.inspectorOpen.set(false);
  }

  setCustomPeriod(period: Period): void {
    this.custom.set(period);
    this.periodChoice.set('custom');
  }
}

function readView(): StoredView {
  const fallback: StoredView = {
    zoom: 64,
    fit: false,
    period: '3m',
    custom: null,
    mode: 'vases',
    shelfZoom: 24,
    shelfFit: true,
    dockOpen: true,
    backlog: DEFAULT_BACKLOG_VIEW,
  };
  try {
    const raw = localStorage.getItem(VIEW_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<StoredView>;
    const view: StoredView = {
      ...fallback,
      ...parsed,
      backlog: readBacklogView(parsed.backlog),
    };
    if (!(view.zoom >= ZOOM_MIN && view.zoom <= ZOOM_MAX)) view.zoom = fallback.zoom;
    if (!(view.shelfZoom >= ZOOM_MIN && view.shelfZoom <= ZOOM_MAX)) view.shelfZoom = fallback.shelfZoom;
    if (view.mode !== 'vases' && view.mode !== 'etagere' && view.mode !== 'backlog') view.mode = fallback.mode;
    return view;
  } catch {
    return fallback;
  }
}

function readBacklogView(raw: Partial<BacklogViewState> | undefined): BacklogViewState {
  if (!raw || typeof raw !== 'object') return DEFAULT_BACKLOG_VIEW;
  const scope = raw.scope === 'common' || raw.scope === 'waiting' || raw.scope === 'all' ? raw.scope : 'common';
  const layout = raw.layout === 'list' || raw.layout === 'board' ? raw.layout : 'list';
  const groupBy = typeof raw.groupBy === 'string' ? (raw.groupBy as GroupCriterion) : 'priority';
  const swimlaneBy = typeof raw.swimlaneBy === 'string' ? (raw.swimlaneBy as GroupCriterion) : 'none';
  const sort: BacklogSort =
    raw.sort && typeof raw.sort.field === 'string' && (raw.sort.dir === 'asc' || raw.sort.dir === 'desc')
      ? { field: raw.sort.field, dir: raw.sort.dir }
      : DEFAULT_BACKLOG_VIEW.sort;
  const filters: BacklogFilters = {
    priorities: Array.isArray(raw.filters?.priorities) ? raw.filters.priorities : [],
    sizes: Array.isArray(raw.filters?.sizes) ? raw.filters.sizes : [],
    colors: Array.isArray(raw.filters?.colors) ? raw.filters.colors : [],
    teams: Array.isArray(raw.filters?.teams) ? raw.filters.teams : [],
    meta: raw.filters?.meta && typeof raw.filters.meta === 'object' ? raw.filters.meta : {},
  };
  return {
    scope,
    layout,
    groupBy,
    swimlaneBy,
    sort,
    search: typeof raw.search === 'string' ? raw.search : '',
    filters,
    visibleMetaKeys: Array.isArray(raw.visibleMetaKeys) ? raw.visibleMetaKeys : null,
    collapsedGroups: Array.isArray(raw.collapsedGroups) ? raw.collapsedGroups : [],
  };
}
