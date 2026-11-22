import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { extractMetaCatalog } from '../../domain/backlog';
import { footprint, weeksFor, withCharge, withPersons, withWeeks } from '../../domain/capacity';
import {
  LoadMode,
  MAX_TEAM_SIZE,
  PRIORITIES,
  Priority,
  PRIORITY_META,
  StoneColor,
  STONE_COLORS,
  STONES,
  stoneSize,
} from '../../domain/model';
import { headerKey } from '../../domain/names';
import { addDays, formatShort, isoWeek, parseIsoDate } from '../../domain/weeks';
import { PlanningStore } from '../../state/planning.store';
import { ViewService } from '../../state/view.service';
import { Icon } from '../icon';
import { Stepper } from '../stepper';

/** Panneau latéral : tout ce qu'on peut régler sur la brique sélectionnée. */
@Component({
  selector: 'app-inspector',
  imports: [Icon, Stepper, DecimalPipe, FormsModule],
  templateUrl: './inspector.html',
  styleUrl: './inspector.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Inspector {
  protected readonly store = inject(PlanningStore);
  protected readonly view = inject(ViewService);
  protected readonly project = this.store.selected;
  protected readonly titleExpanded = linkedSignal(() => {
    this.project()?.id;
    return false;
  });
  protected readonly newMetaKey = signal('');
  protected readonly newMetaVal = signal('');
  protected readonly colors = STONE_COLORS;
  protected readonly stones = STONES;
  protected readonly priorities = PRIORITIES;
  protected readonly priorityMeta = PRIORITY_META;

  protected readonly team = computed(() => {
    const p = this.project();
    return p ? (this.store.team(p.teamId) ?? null) : null;
  });
  /** Borne des personnes : l'effectif de l'équipe, ou l'effectif maximal pour un projet du bac commun. */
  protected readonly maxPersons = computed(() => this.team()?.size ?? MAX_TEAM_SIZE);
  /** Les métadonnées/catégories du projet sélectionné. */
  protected readonly meta = computed(() => Object.entries(this.project()?.meta ?? {}));
  /** Catalogue global des clés/valeurs pour l'auto-complétion. */
  protected readonly metaCatalog = computed(() => extractMetaCatalog(this.store.projects()));
  protected readonly newMetaSuggestions = computed(() => {
    const norm = headerKey(this.newMetaKey());
    if (!norm) return [];
    return this.metaCatalog().find((c) => c.normalized === norm)?.values ?? [];
  });
  protected readonly sizeInfo = computed(() => stoneSize(this.project()?.charge ?? 0));
  protected readonly air = computed(() => {
    const p = this.project();
    return p ? footprint(p) - p.charge : 0;
  });

  /** En charge fixe, la durée est bornée par « toute l'équipe » et « une seule personne ». */
  protected readonly weeksRange = computed(() => {
    const p = this.project()!;
    if (p.mode === 'free') return { min: 1, max: this.store.window().weeks };
    return { min: weeksFor(p.charge, this.maxPersons()), max: weeksFor(p.charge, 1) };
  });

  protected readonly period = computed(() => {
    const p = this.project();
    if (!p || p.start === null) return null;
    const start = parseIsoDate(p.start);
    // Le vendredi de la dernière semaine.
    const end = addDays(start, p.weeks * 7 - 3);
    return {
      from: { week: isoWeek(start), date: formatShort(start) },
      to: { week: isoWeek(end), date: formatShort(end) },
    };
  });

  protected rename(event: Event): void {
    const target = event.target as HTMLTextAreaElement;
    const name = target.value.trim();
    if (name) this.store.updateProject(this.project()!.id, { name });
    else target.value = this.project()!.name;
  }

  protected setCharge(event: Event): void {
    const input = event.target as HTMLInputElement;
    const value = parseFloat(input.value.replace(',', '.'));
    const p = this.project()!;
    if (!(value > 0)) {
      input.value = String(p.charge);
      return;
    }
    this.store.reshapeProject(p.id, withCharge(p, value));
  }

  protected setPersons(persons: number): void {
    const p = this.project()!;
    this.store.reshapeProject(p.id, withPersons(p, persons, this.maxPersons()));
  }

  protected setWeeks(weeks: number): void {
    const p = this.project()!;
    this.store.reshapeProject(p.id, withWeeks(p, weeks, this.maxPersons()));
  }

  protected setMode(mode: LoadMode): void {
    this.store.updateProject(this.project()!.id, { mode });
  }

  protected setColor(color: StoneColor): void {
    this.store.updateProject(this.project()!.id, { color });
  }

  protected setPriority(priority: Priority | null): void {
    this.store.setProjectPriority(this.project()!.id, priority);
  }

  protected valuesForKey(key: string): string[] {
    const norm = headerKey(key);
    return this.metaCatalog().find((c) => c.normalized === norm)?.values ?? [];
  }

  protected updateMeta(key: string, event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.store.setProjectMeta(this.project()!.id, key, value);
  }

  protected removeMeta(key: string): void {
    this.store.removeProjectMeta(this.project()!.id, key);
  }

  protected addMeta(): void {
    const key = this.newMetaKey().trim();
    const val = this.newMetaVal().trim();
    if (!key || !val) return;
    this.store.setProjectMeta(this.project()!.id, key, val);
    this.newMetaKey.set('');
    this.newMetaVal.set('');
  }

  protected moveTo(event: Event): void {
    // L'option vide est « Aucune (bac commun) ».
    this.store.moveToTeam(this.project()!.id, (event.target as HTMLSelectElement).value || null);
  }
}
