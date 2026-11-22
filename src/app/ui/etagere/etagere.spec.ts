import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { PlanningStore } from '../../state/planning.store';
import { Etagere } from './etagere';

describe('Etagere — filtre par équipe de la bande', () => {
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({});
  });

  it('affiche toute l’étagère par défaut et permet de filtrer une ou plusieurs équipes sans masquer les vases', () => {
    const store = TestBed.inject(PlanningStore);
    if (store.teams().length < 3) store.addTeam();
    const fixture = TestBed.createComponent(Etagere);
    fixture.detectChanges();

    const teams = store.teams();
    expect(teams.length).toBeGreaterThanOrEqual(3);

    const el = fixture.nativeElement as HTMLElement;
    const trigger = el.querySelector<HTMLButtonElement>('.band-filter-btn');
    expect(trigger?.textContent).toContain("Toute l'étagère");
    expect(el.querySelector('.band-reset')).toBeNull();
    expect(el.querySelectorAll('.head.team').length).toBe(teams.length);

    // Sélectionner la première équipe
    const checkboxes = () => Array.from(el.querySelectorAll<HTMLInputElement>('.popover-item input[type="checkbox"]'));
    checkboxes()[0].click();
    fixture.detectChanges();

    expect(trigger?.textContent).toContain(teams[0].name);
    expect(el.querySelector('.band-reset')).not.toBeNull();
    // Les vases en dessous restent tous visibles
    expect(el.querySelectorAll('.head.team').length).toBe(teams.length);

    // Ajouter une deuxième équipe
    checkboxes()[1].click();
    fixture.detectChanges();

    expect(trigger?.textContent).toContain(`2 / ${teams.length} équipes`);

    // Réinitialiser via le bouton ×
    el.querySelector<HTMLButtonElement>('.band-reset')!.click();
    fixture.detectChanges();

    expect(trigger?.textContent).toContain("Toute l'étagère");
    expect(el.querySelector('.band-reset')).toBeNull();
  });

  it('revient à toute l’étagère quand toutes les équipes sont cochées', () => {
    const fixture = TestBed.createComponent(Etagere);
    const store = TestBed.inject(PlanningStore);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const checkboxes = Array.from(el.querySelectorAll<HTMLInputElement>('.popover-item input[type="checkbox"]'));
    expect(checkboxes.length).toBe(store.teams().length);

    for (const cb of checkboxes) {
      cb.click();
      fixture.detectChanges();
    }

    const trigger = el.querySelector<HTMLButtonElement>('.band-filter-btn');
    expect(trigger?.textContent).toContain("Toute l'étagère");
    expect(el.querySelector('.band-reset')).toBeNull();
  });
});
