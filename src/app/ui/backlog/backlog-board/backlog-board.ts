import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  BacklogBoardMatrix,
  BacklogGroup,
  BacklogSort,
  GroupCriterion,
  isCriterionDroppable,
  previewDropInsertIndex,
  projectMetaValue,
  resolveGroupDropPatch,
} from '../../../domain/backlog';
import {
  PRIORITIES,
  Priority,
  PRIORITY_META,
  Project,
  STONES,
  stoneSize,
  Team,
} from '../../../domain/model';
import { Icon } from '../../icon';

/**
 * Vue Colonnes (Board) du Backlog : colonnes côte à côte (y compris vides),
 * swimlanes horizontales optionnelles façon Jira, ajout rapide de colonne sur les métadonnées,
 * édition rapide priorité/charge et zones de dépôt inter-groupes.
 */
@Component({
  selector: 'app-backlog-board',
  imports: [DecimalPipe, FormsModule, Icon],
  templateUrl: './backlog-board.html',
  styleUrl: './backlog-board.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BacklogBoard {
  readonly matrix = input.required<BacklogBoardMatrix>();
  readonly colCriterion = input.required<GroupCriterion>();
  readonly laneCriterion = input.required<GroupCriterion>();
  readonly visibleMetaKeys = input.required<readonly string[]>();
  readonly showTeamState = input(false);
  readonly teams = input.required<readonly Team[]>();
  readonly selectedIds = input.required<ReadonlySet<string>>();
  readonly collapsedLanes = input.required<ReadonlySet<string>>();
  readonly draggingIds = input.required<ReadonlySet<string>>();
  readonly justDroppedIds = input<ReadonlySet<string>>(new Set());
  readonly dropPreview = input<{ project: Project; stone: string; label: string; count: number } | null>(null);
  readonly dropHoverKey = input<string | null>(null);
  readonly sort = input.required<BacklogSort>();
  readonly canAddColumn = input(false);

  readonly toggleLane = output<string>();
  readonly addColumnValue = output<string>();
  readonly pick = output<{ event: MouseEvent; project: Project }>();
  readonly cardPress = output<{ event: PointerEvent; project: Project }>();
  readonly openDetails = output<Project>();
  readonly priorityChange = output<{ id: string; priority: Priority | null }>();
  readonly chargeChange = output<{ project: Project; charge: number }>();

  protected readonly priorities = PRIORITIES;
  protected readonly priorityMeta = PRIORITY_META;
  protected readonly stones = STONES;

  protected readonly addingCol = signal(false);
  protected readonly newColValue = signal('');

  protected readonly hasSwimlanes = computed(
    () => this.laneCriterion() !== 'none' && this.laneCriterion() !== this.colCriterion(),
  );
  protected readonly colDroppable = computed(() => isCriterionDroppable(this.colCriterion()));
  protected readonly laneDroppable = computed(
    () => this.hasSwimlanes() && isCriterionDroppable(this.laneCriterion()),
  );
  protected readonly colCount = computed(
    () => this.matrix().columns.length + (this.canAddColumn() ? 1 : 0),
  );

  private readonly teamNames = computed(() => new Map(this.teams().map((t) => [t.id, t.name])));

  protected laneCollapseKey(laneValue: string): string {
    return `lane:${this.laneCriterion()}:${laneValue}`;
  }

  protected isLaneCollapsed(laneValue: string): boolean {
    return this.collapsedLanes().has(this.laneCollapseKey(laneValue));
  }

  protected cellDropKey(laneValue: string, colValue: string): string {
    return `board:${this.colCriterion()}:${colValue}|${this.laneCriterion()}:${laneValue}`;
  }

  protected placeholderIndex(cell: BacklogGroup, laneValue: string): number | null {
    const prev = this.dropPreview();
    if (!prev || this.dropHoverKey() !== this.cellDropKey(laneValue, cell.value)) return null;
    const patch = resolveGroupDropPatch({
      primary: { criterion: this.colCriterion(), value: cell.value },
      ...(this.laneDroppable() ? { secondary: { criterion: this.laneCriterion(), value: laneValue } } : {}),
    });
    if (!patch) return null;
    return previewDropInsertIndex(cell.projects, prev.project, this.draggingIds(), patch, this.sort());
  }

  protected isSelected(id: string): boolean {
    return this.selectedIds().has(id);
  }

  protected isDragging(id: string): boolean {
    return this.draggingIds().has(id);
  }

  protected sizeOf(p: Project) {
    return stoneSize(p.charge);
  }

  protected metaVal(p: Project, key: string): string | undefined {
    return projectMetaValue(p, key);
  }

  protected teamLabel(p: Project): { text: string; placed: boolean } {
    if (p.teamId === null) return { text: 'Bac commun', placed: false };
    const name = this.teamNames().get(p.teamId) ?? 'Équipe';
    return p.start !== null ? { text: `Posé · ${name}`, placed: true } : { text: `Bac · ${name}`, placed: false };
  }

  protected onPrioritySelect(p: Project, event: Event): void {
    const raw = (event.target as HTMLSelectElement).value;
    this.priorityChange.emit({ id: p.id, priority: raw ? (raw as Priority) : null });
  }

  protected onChargeCommit(p: Project, event: Event): void {
    const inputEl = event.target as HTMLInputElement;
    const val = parseFloat(inputEl.value.replace(',', '.'));
    if (!(val > 0)) {
      inputEl.value = String(p.charge);
      return;
    }
    this.chargeChange.emit({ project: p, charge: val });
  }

  protected onPick(event: MouseEvent, p: Project): void {
    event.stopPropagation();
    this.pick.emit({ event, project: p });
  }

  protected onCardPointerDown(event: PointerEvent, p: Project): void {
    if ((event.target as HTMLElement).closest('button, input, select')) return;
    this.cardPress.emit({ event, project: p });
  }

  protected submitNewColumn(): void {
    const value = this.newColValue().trim();
    if (!value) return;
    this.addColumnValue.emit(value);
    this.newColValue.set('');
    this.addingCol.set(false);
  }

  protected cancelNewColumn(): void {
    this.newColValue.set('');
    this.addingCol.set(false);
  }
}
