import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { BacklogGroup, GroupCriterion, projectMetaValue } from '../../../domain/backlog';
import {
  PRIORITIES,
  Priority,
  PRIORITY_META,
  Project,
  STONES,
  stoneSize,
  Team,
} from '../../../domain/model';

/**
 * Vue Liste du Backlog : bandes horizontales pliables par groupe, lignes denses,
 * édition rapide en ligne de la priorité et de la charge, dépôt inter-groupes.
 */
@Component({
  selector: 'app-backlog-list',
  imports: [DecimalPipe],
  templateUrl: './backlog-list.html',
  styleUrl: './backlog-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class BacklogList {
  readonly groups = input.required<readonly BacklogGroup[]>();
  readonly groupBy = input.required<GroupCriterion>();
  readonly visibleMetaKeys = input.required<readonly string[]>();
  readonly showTeamState = input(false);
  readonly teams = input.required<readonly Team[]>();
  readonly selectedIds = input.required<ReadonlySet<string>>();
  readonly collapsedKeys = input.required<ReadonlySet<string>>();
  readonly draggingIds = input.required<ReadonlySet<string>>();
  readonly justDroppedIds = input<ReadonlySet<string>>(new Set());
  readonly dropHoverKey = input<string | null>(null);

  readonly toggleCollapse = output<string>();
  readonly pick = output<{ event: MouseEvent; project: Project }>();
  readonly rowPress = output<{ event: PointerEvent; project: Project }>();
  readonly openDetails = output<Project>();
  readonly priorityChange = output<{ id: string; priority: Priority | null }>();
  readonly chargeChange = output<{ project: Project; charge: number }>();

  protected readonly priorities = PRIORITIES;
  protected readonly priorityMeta = PRIORITY_META;
  protected readonly stones = STONES;

  private readonly teamNames = computed(() => new Map(this.teams().map((t) => [t.id, t.name])));

  protected collapseKey(value: string): string {
    return `${this.groupBy()}:${value}`;
  }

  protected isCollapsed(value: string): boolean {
    return this.collapsedKeys().has(this.collapseKey(value));
  }

  protected dropKey(value: string): string {
    return `list:${this.groupBy()}:${value}`;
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

  protected onRowPointerDown(event: PointerEvent, p: Project): void {
    if ((event.target as HTMLElement).closest('button, input, select')) return;
    this.rowPress.emit({ event, project: p });
  }
}
