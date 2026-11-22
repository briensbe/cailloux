import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, ElementRef, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  backlogCapacitySummary,
  BacklogDropTarget,
  BacklogLayout,
  BacklogScope,
  criterionMetaKey,
  effectiveVisibleMetaKeys,
  EMPTY_VALUE,
  extractMetaCatalog,
  filterBacklogProjects,
  groupBacklog1D,
  groupBacklog2D,
  GroupCriterion,
  hasActiveFilters,
  resolveGroupDropPatch,
  sortBacklogProjects,
  SortField,
  TEAM_COMMON,
} from '../../domain/backlog';
import { withCharge } from '../../domain/capacity';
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
} from '../../domain/model';
import { headerKey } from '../../domain/names';
import { periodFigures, sumFigures } from '../../domain/period';
import { FileImportService } from '../../state/file-import.service';
import { PlanningStore } from '../../state/planning.store';
import { ViewService } from '../../state/view.service';
import { Icon } from '../icon';
import { BacklogBoard } from './backlog-board/backlog-board';
import { BacklogList } from './backlog-list/backlog-list';

interface DragGhost {
  ids: readonly string[];
  project: Project;
  stone: string;
  sizeLabel: string;
  prioLabel: string | null;
  prioColor: string | null;
  prioBg: string | null;
  count: number;
  charge: number;
  width: number;
  offsetX: number;
  offsetY: number;
  x: number;
  y: number;
}

/**
 * Vue plein écran « Backlog » : périmètre configurable, dispositions Liste et Colonnes (+ swimlanes),
 * recherche, filtres multi-critères, tris, champs affichés, édition rapide, glisser-déposer inter-groupes
 * par Pointer Events, import de fichiers et actions de lot étendues.
 */
@Component({
  selector: 'app-backlog',
  imports: [DecimalPipe, FormsModule, Icon, BacklogList, BacklogBoard],
  templateUrl: './backlog.html',
  styleUrl: './backlog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.file-over]': 'fileOver()',
    '(window:dragover)': 'guard($event)',
    '(window:drop)': 'guard($event)',
    '(dragover)': 'onFileOver($event)',
    '(dragleave)': 'onFileLeave($event)',
    '(drop)': 'onFileDrop($event)',
    '(keydown)': 'onKeydown($event)',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
})
export class Backlog {
  protected readonly store = inject(PlanningStore);
  protected readonly view = inject(ViewService);
  private readonly fileImport = inject(FileImportService);
  private readonly hostEl = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly priorities = PRIORITIES;
  protected readonly priorityMeta = PRIORITY_META;
  protected readonly sizes = STONE_SIZES;
  protected readonly sizeMeta = STONE_SIZE_META;
  protected readonly colors = STONE_COLORS;
  protected readonly stones = STONES;
  protected readonly emptyValue = EMPTY_VALUE;
  protected readonly teamCommon = TEAM_COMMON;

  protected readonly state = this.view.backlog;
  protected readonly fileOver = signal(false);

  /** Colonnes temporaires créées via « + Nouvelle valeur » en vue Board, par clé de métadonnée. */
  private readonly extraMetaCols = signal<Record<string, string[]>>({});
  private lastAnchorId: string | null = null;

  /** Glisser-déposer inter-groupes (Pointer Events, indépendant de DragService). */
  protected readonly dragGhost = signal<DragGhost | null>(null);
  protected readonly dropHoverKey = signal<string | null>(null);
  protected readonly draggingIds = computed(() => new Set(this.dragGhost()?.ids ?? []));
  protected readonly justDroppedIds = signal<ReadonlySet<string>>(new Set());
  protected readonly dropPreview = computed(() => {
    const g = this.dragGhost();
    if (!g) return null;
    return {
      project: g.project,
      stone: g.stone,
      label: g.count === 1 ? g.project.name : `${g.count} projets`,
      count: g.count,
    };
  });

  /** Menu ouvert dans la barre d'actions de lot. */
  protected readonly batchMenu = signal<'priority' | 'meta' | 'place' | 'tray' | null>(null);
  protected readonly batchMetaKey = signal('');
  protected readonly batchMetaVal = signal('');

  protected readonly metaCatalog = computed(() => extractMetaCatalog(this.store.projects()));
  protected readonly batchMetaSuggestions = computed(() => {
    const norm = headerKey(this.batchMetaKey());
    if (!norm) return [];
    return this.metaCatalog().find((c) => c.normalized === norm)?.values ?? [];
  });

  protected readonly scopeTotal = computed(() => {
    const scope = this.state().scope;
    const all = this.store.projects();
    if (scope === 'common') return all.filter((p) => p.teamId === null).length;
    if (scope === 'waiting') return all.filter((p) => p.start === null).length;
    return all.length;
  });

  protected readonly filtered = computed(() => {
    const s = this.state();
    return filterBacklogProjects(this.store.projects(), this.store.teams(), {
      scope: s.scope,
      search: s.search,
      filters: s.filters,
    });
  });

  protected readonly sorted = computed(() => sortBacklogProjects(this.filtered(), this.state().sort));

  protected readonly filtersActive = computed(() => {
    const s = this.state();
    return hasActiveFilters(s.search, s.filters);
  });

  protected readonly activeMetaFilterCount = computed(() =>
    Object.values(this.state().filters.meta).reduce((sum, list) => sum + (list.length > 0 ? 1 : 0), 0),
  );

  protected readonly visibleMetaKeys = computed(() => {
    const s = this.state();
    const axes: GroupCriterion[] = s.layout === 'board' ? [s.groupBy, s.swimlaneBy] : [s.groupBy];
    return effectiveVisibleMetaKeys(s.visibleMetaKeys, this.metaCatalog(), axes);
  });

  protected readonly collapsedSet = computed(() => new Set(this.state().collapsedGroups));

  protected readonly extraValuesForGroup = computed(() => {
    const metaKey = criterionMetaKey(this.state().groupBy);
    if (!metaKey) return [];
    return this.extraMetaCols()[headerKey(metaKey)] ?? [];
  });

  protected readonly groups1D = computed(() =>
    groupBacklog1D(
      this.sorted(),
      this.store.teams(),
      this.state().groupBy,
      this.store.projects(),
      this.extraValuesForGroup(),
    ),
  );

  protected readonly boardMatrix = computed(() =>
    groupBacklog2D(
      this.sorted(),
      this.store.teams(),
      this.state().groupBy,
      this.state().swimlaneBy,
      this.store.projects(),
      this.extraValuesForGroup(),
    ),
  );

  protected readonly canAddBoardColumn = computed(() => criterionMetaKey(this.state().groupBy) !== null);

  /** Capacité restante globale de toutes les équipes sur la période sélectionnée. */
  protected readonly remainingCapacity = computed(() => {
    const period = this.view.period();
    const figs = this.store.teams().map((t) => periodFigures(t.size, this.store.projectsOf(t.id), period));
    return sumFigures(figs).remaining;
  });

  protected readonly summary = computed(() =>
    backlogCapacitySummary(this.filtered(), this.remainingCapacity()),
  );

  // ---------------------------------------------------------------- Multi-sélection & lot

  protected readonly selectedProjects = computed(() => {
    const ids = this.store.selectedIds();
    return this.store.projects().filter((p) => ids.has(p.id));
  });
  protected readonly selectedCharge = computed(() =>
    this.selectedProjects().reduce((sum, p) => sum + p.charge, 0),
  );
  protected readonly multiActive = computed(() => this.selectedProjects().length >= 2);
  protected readonly hasTeamProjects = computed(() => this.selectedProjects().some((p) => p.teamId !== null));
  protected readonly teamChoices = computed(() => {
    const period = this.view.period();
    const needed = this.selectedCharge();
    return this.store.teams().map((t) => {
      const fig = periodFigures(t.size, this.store.projectsOf(t.id), period);
      return { team: t, remaining: fig.remaining, fits: fig.remaining >= needed };
    });
  });

  // ---------------------------------------------------------------- Contrôles de vue

  protected setScope(scope: BacklogScope): void {
    this.view.patchBacklog({ scope });
  }

  protected setLayout(layout: BacklogLayout): void {
    const cur = this.state();
    const groupBy = layout === 'board' && cur.groupBy === 'none' ? 'priority' : cur.groupBy;
    this.view.patchBacklog({ layout, groupBy });
  }

  protected setGroupBy(value: string): void {
    const groupBy = value as GroupCriterion;
    const cur = this.state();
    const swimlaneBy = cur.swimlaneBy === groupBy ? 'none' : cur.swimlaneBy;
    this.view.patchBacklog({ groupBy, swimlaneBy });
  }

  protected setSwimlaneBy(value: string): void {
    this.view.patchBacklog({ swimlaneBy: value as GroupCriterion });
  }

  protected setSortField(value: string): void {
    this.view.patchBacklog({ sort: { ...this.state().sort, field: value as SortField } });
  }

  protected toggleSortDir(): void {
    const cur = this.state().sort;
    this.view.patchBacklog({ sort: { ...cur, dir: cur.dir === 'desc' ? 'asc' : 'desc' } });
  }

  protected setSearch(search: string): void {
    this.view.patchBacklog({ search });
  }

  protected togglePriorityFilter(val: Priority | typeof EMPTY_VALUE): void {
    const prev = this.state().filters;
    const next = toggleInList(prev.priorities, val);
    this.view.patchBacklog({ filters: { ...prev, priorities: next } });
  }

  protected toggleSizeFilter(val: StoneSize): void {
    const prev = this.state().filters;
    const next = toggleInList(prev.sizes, val);
    this.view.patchBacklog({ filters: { ...prev, sizes: next } });
  }

  protected toggleColorFilter(val: StoneColor): void {
    const prev = this.state().filters;
    const next = toggleInList(prev.colors, val);
    this.view.patchBacklog({ filters: { ...prev, colors: next } });
  }

  protected toggleTeamFilter(val: string): void {
    const prev = this.state().filters;
    const next = toggleInList(prev.teams, val);
    this.view.patchBacklog({ filters: { ...prev, teams: next } });
  }

  protected toggleMetaFilter(key: string, val: string): void {
    const prev = this.state().filters;
    const cur = prev.meta[key] ?? [];
    const nextList = toggleInList(cur, val);
    const nextMeta = { ...prev.meta };
    if (nextList.length === 0) delete nextMeta[key];
    else nextMeta[key] = nextList;
    this.view.patchBacklog({ filters: { ...prev, meta: nextMeta } });
  }

  protected isMetaFilterSelected(key: string, val: string): boolean {
    return (this.state().filters.meta[key] ?? []).includes(val);
  }

  protected isMetaFieldChecked(key: string): boolean {
    const selected = this.state().visibleMetaKeys;
    const norm = headerKey(key);
    if (selected === null) return norm === 'statut';
    return selected.some((k) => headerKey(k) === norm);
  }

  protected isMetaUsedAsAxis(key: string): boolean {
    const s = this.state();
    const norm = headerKey(key);
    const g = criterionMetaKey(s.groupBy);
    const l = s.layout === 'board' ? criterionMetaKey(s.swimlaneBy) : null;
    return (g !== null && headerKey(g) === norm) || (l !== null && headerKey(l) === norm);
  }

  protected toggleVisibleMetaField(key: string): void {
    const cur = this.state().visibleMetaKeys;
    const base =
      cur === null
        ? this.metaCatalog()
            .filter((c) => c.normalized === 'statut')
            .map((c) => c.key)
        : [...cur];
    const norm = headerKey(key);
    const exists = base.some((k) => headerKey(k) === norm);
    const next = exists ? base.filter((k) => headerKey(k) !== norm) : [...base, key];
    this.view.patchBacklog({ visibleMetaKeys: next });
  }

  protected addBoardColumnValue(rawValue: string): void {
    const metaKey = criterionMetaKey(this.state().groupBy);
    const value = rawValue.trim();
    if (!metaKey || !value) return;
    const norm = headerKey(metaKey);
    this.extraMetaCols.update((cur) => {
      const list = cur[norm] ?? [];
      if (list.includes(value)) return cur;
      return { ...cur, [norm]: [...list, value] };
    });
  }

  // ---------------------------------------------------------------- Édition rapide

  protected onPriorityChange(e: { id: string; priority: Priority | null }): void {
    this.store.setProjectPriority(e.id, e.priority);
  }

  protected onChargeChange(e: { project: Project; charge: number }): void {
    this.store.reshapeProject(e.project.id, withCharge(e.project, e.charge));
  }

  protected openDetails(p: Project): void {
    this.view.openInspector(p.id);
  }

  // ---------------------------------------------------------------- Sélection & glisser-déposer inter-groupes

  protected onPick(e: { event: MouseEvent; project: Project }): void {
    if (e.event.shiftKey) {
      this.selectRangeTo(e.project.id);
      return;
    }
    this.store.toggleSelect(e.project.id);
    this.lastAnchorId = e.project.id;
  }

  protected onItemPress(e: { event: PointerEvent; project: Project }): void {
    const { event, project } = e;
    if (event.button !== 0) return;
    if (event.ctrlKey || event.metaKey) {
      event.preventDefault();
      this.store.toggleSelect(project.id);
      this.lastAnchorId = project.id;
      return;
    }
    if (event.shiftKey) {
      event.preventDefault();
      this.selectRangeTo(project.id);
      return;
    }

    const itemEl = (event.target as HTMLElement).closest<HTMLElement>('.card, .row');
    const rect = itemEl?.getBoundingClientRect();
    const ghostWidth = rect ? Math.max(180, Math.min(rect.width, 250)) : 220;
    const offsetX = rect ? Math.max(16, Math.min(event.clientX - rect.left, ghostWidth - 20)) : 40;
    const offsetY = rect ? Math.max(12, Math.min(event.clientY - rect.top, rect.height - 12)) : 20;

    const startX = event.clientX;
    const startY = event.clientY;
    let lastX = startX;
    let lastY = startY;
    let dragging = false;
    let dragIds: string[] = [];
    let currentTarget: { key: string; target: BacklogDropTarget } | null = null;
    let scrollRaf = 0;

    const stepAutoScroll = () => {
      scrollRaf = 0;
      if (!dragging) return;
      const edge = 56;
      let dx = 0;
      let dy = 0;
      if (lastY < edge) dy = -Math.ceil(((edge - lastY) / edge) * 12);
      else if (lastY > window.innerHeight - edge) dy = Math.ceil(((lastY - (window.innerHeight - edge)) / edge) * 12);

      const boardScroll = this.hostEl.nativeElement.querySelector<HTMLElement>('.board-scroll');
      if (boardScroll) {
        const b = boardScroll.getBoundingClientRect();
        if (lastX < b.left + edge) dx = -Math.ceil(((b.left + edge - lastX) / edge) * 14);
        else if (lastX > b.right - edge) dx = Math.ceil(((lastX - (b.right - edge)) / edge) * 14);
        if (dx !== 0) boardScroll.scrollLeft += dx;
      }
      if (dy !== 0) window.scrollBy(0, dy);
      if (dx !== 0 || dy !== 0) {
        currentTarget = hitDropZone(lastX, lastY);
        this.dropHoverKey.set(currentTarget?.key ?? null);
        scrollRaf = requestAnimationFrame(stepAutoScroll);
      }
    };

    const move = (ev: PointerEvent) => {
      lastX = ev.clientX;
      lastY = ev.clientY;
      if (!dragging) {
        if (Math.hypot(ev.clientX - startX, ev.clientY - startY) < 5) return;
        dragging = true;
        const selected = this.store.selectedIds();
        dragIds = selected.has(project.id) && selected.size > 1 ? [...selected] : [project.id];
        const dragged = this.store.projects().filter((p) => dragIds.includes(p.id));
        const charge = dragged.reduce((s, p) => s + p.charge, 0);
        const prio = project.priority ? PRIORITY_META[project.priority] : null;
        document.body.classList.add('is-dragging');
        this.dragGhost.set({
          ids: dragIds,
          project,
          stone: STONES[project.color].base,
          sizeLabel: stoneSize(project.charge).tshirt,
          prioLabel: prio?.short ?? null,
          prioColor: prio?.color ?? null,
          prioBg: prio?.bg ?? null,
          count: dragIds.length,
          charge,
          width: ghostWidth,
          offsetX,
          offsetY,
          x: ev.clientX,
          y: ev.clientY,
        });
      }
      this.dragGhost.update((g) => (g ? { ...g, x: ev.clientX, y: ev.clientY } : null));
      currentTarget = hitDropZone(ev.clientX, ev.clientY);
      this.dropHoverKey.set(currentTarget?.key ?? null);
      if (!scrollRaf) scrollRaf = requestAnimationFrame(stepAutoScroll);
    };

    const end = () => {
      if (scrollRaf) cancelAnimationFrame(scrollRaf);
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      if (!dragging) {
        this.store.select(project.id);
        this.lastAnchorId = project.id;
        return;
      }
      document.body.classList.remove('is-dragging');
      this.dragGhost.set(null);
      this.dropHoverKey.set(null);
      if (currentTarget) {
        const patch = resolveGroupDropPatch(currentTarget.target);
        if (patch) {
          this.store.applyBacklogDrop(dragIds, patch);
          this.markJustDropped(dragIds);
        }
      }
    };

    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
  }

  private markJustDropped(ids: readonly string[]): void {
    const set = new Set(ids);
    this.justDroppedIds.set(set);
    setTimeout(() => {
      this.justDroppedIds.update((cur) => (cur === set ? new Set() : cur));
    }, 450);
  }

  private selectRangeTo(targetId: string): void {
    const list = this.sorted();
    const toIdx = list.findIndex((p) => p.id === targetId);
    if (toIdx === -1) return;
    const anchorIdx = this.lastAnchorId ? list.findIndex((p) => p.id === this.lastAnchorId) : -1;
    const fromIdx = anchorIdx === -1 ? 0 : anchorIdx;
    const [start, end] = fromIdx <= toIdx ? [fromIdx, toIdx] : [toIdx, fromIdx];
    const merged = new Set(this.store.selectedIds());
    for (const p of list.slice(start, end + 1)) merged.add(p.id);
    this.store.selectMany([...merged]);
    if (!this.lastAnchorId) this.lastAnchorId = list[fromIdx].id;
  }

  protected onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target.closest('input, textarea, select')) return;
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
      const ids = this.sorted().map((p) => p.id);
      if (!ids.length) return;
      event.preventDefault();
      this.store.selectMany(ids);
      this.lastAnchorId = ids[0];
    }
  }

  // ---------------------------------------------------------------- Actions de lot

  protected toggleBatchMenu(kind: 'priority' | 'meta' | 'place' | 'tray'): void {
    this.batchMenu.update((cur) => (cur === kind ? null : kind));
  }

  protected batchSetPriority(priority: Priority | null): void {
    const ids = this.selectedProjects().map((p) => p.id);
    this.batchMenu.set(null);
    this.store.setProjectsPriority(ids, priority);
  }

  protected batchApplyMeta(): void {
    const key = this.batchMetaKey().trim();
    const val = this.batchMetaVal().trim();
    if (!key || !val) return;
    const ids = this.selectedProjects().map((p) => p.id);
    this.batchMenu.set(null);
    this.store.setProjectsMeta(ids, key, val);
    this.batchMetaVal.set('');
  }

  protected batchRemoveMeta(): void {
    const key = this.batchMetaKey().trim();
    if (!key) return;
    const ids = this.selectedProjects().map((p) => p.id);
    this.batchMenu.set(null);
    this.store.removeProjectsMeta(ids, key);
  }

  protected batchMoveToTeam(teamId: string): void {
    const mode = this.batchMenu();
    if (mode !== 'place' && mode !== 'tray') return;
    const ids = this.selectedProjects().map((p) => p.id);
    this.batchMenu.set(null);
    this.store.moveProjectsToTeam(ids, teamId, mode);
  }

  protected batchMoveToCommon(): void {
    const ids = this.selectedProjects().map((p) => p.id);
    this.batchMenu.set(null);
    this.store.moveProjectsToCommon(ids);
  }

  protected batchDelete(): void {
    const ids = this.selectedProjects().map((p) => p.id);
    this.batchMenu.set(null);
    if (ids.length > 0) this.view.confirmDeleteProjectIds.set(ids);
  }

  protected clearSelection(): void {
    this.batchMenu.set(null);
    this.store.select(null);
  }

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (!this.batchMenu()) return;
    const bar = this.hostEl.nativeElement.querySelector('.batch-bar');
    if (bar && !bar.contains(event.target as Node)) {
      this.batchMenu.set(null);
    }
  }

  // ---------------------------------------------------------------- Import par dépôt de fichier

  protected onFileOver(event: DragEvent): void {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer!.dropEffect = 'copy';
    this.fileOver.set(true);
  }

  protected onFileLeave(event: DragEvent): void {
    const host = event.currentTarget as HTMLElement;
    if (!host.contains(event.relatedTarget as Node | null)) this.fileOver.set(false);
  }

  protected onFileDrop(event: DragEvent): void {
    this.fileOver.set(false);
    if (!hasFiles(event)) return;
    event.preventDefault();
    const file = event.dataTransfer!.files[0];
    if (file) void this.fileImport.open(file);
  }

  protected guard(event: DragEvent): void {
    if (!hasFiles(event) || event.defaultPrevented) return;
    event.preventDefault();
    if (event.type === 'dragover') event.dataTransfer!.dropEffect = 'none';
  }
}

function toggleInList<T>(list: readonly T[], value: T): T[] {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

function hitDropZone(x: number, y: number): { key: string; target: BacklogDropTarget } | null {
  for (const el of document.elementsFromPoint(x, y)) {
    const zone = (el as HTMLElement).closest?.<HTMLElement>('[data-backlog-drop="1"]');
    if (!zone) continue;
    const key = zone.dataset['dropKey'];
    const pCrit = zone.dataset['dropPrimaryCriterion'] as GroupCriterion | undefined;
    const pVal = zone.dataset['dropPrimaryValue'];
    if (!key || !pCrit || pVal === undefined) continue;
    const sCrit = zone.dataset['dropSecondaryCriterion'] as GroupCriterion | undefined;
    const sVal = zone.dataset['dropSecondaryValue'];
    return {
      key,
      target: {
        primary: { criterion: pCrit, value: pVal },
        ...(sCrit && sVal !== undefined ? { secondary: { criterion: sCrit, value: sVal } } : {}),
      },
    };
  }
  return null;
}
