import { inject, Injectable } from '@angular/core';
import { findNameColumn } from '../domain/import';
import { parsePlanningExport } from '../domain/planning-export';
import { readFirstSheet, XlsxError } from '../io/xlsx';
import { ToastService } from './toast.service';
import { ViewService } from './view.service';

/**
 * Lecture et validation d'un fichier importé (`.xlsx` ou export JSON de planification).
 * Partagé entre le dock du bac commun (mode Vases) et la vue Backlog.
 */
@Injectable({ providedIn: 'root' })
export class FileImportService {
  private readonly view = inject(ViewService);
  private readonly toast = inject(ToastService);

  async open(file: File): Promise<void> {
    if (file.name.toLowerCase().endsWith('.json')) return this.openPlanning(file);
    let table: string[][];
    try {
      table = await readFirstSheet(await file.arrayBuffer());
    } catch (e) {
      this.toast.show(e instanceof XlsxError ? e.message : `« ${file.name} » n'a pas pu être lu.`);
      return;
    }
    if (findNameColumn(table[0] ?? []) === null) {
      this.toast.show('Aucune colonne de nom (« Nom Projet » ou « Nom ») dans la première feuille du fichier.');
      return;
    }
    if (table.length < 2) {
      this.toast.show('Le fichier ne contient aucun projet.');
      return;
    }
    this.view.importSource.set({ fileName: file.name, table });
  }

  private async openPlanning(file: File): Promise<void> {
    let data: unknown;
    try {
      data = JSON.parse(await file.text());
    } catch {
      this.toast.show(`« ${file.name} » n'a pas pu être lu : ce n'est pas un fichier JSON valide.`);
      return;
    }
    const planning = parsePlanningExport(data);
    if (!planning) {
      this.toast.show(
        `« ${file.name} » n'est pas un export de planification (listes « projets » et « equipes » attendues).`,
      );
      return;
    }
    this.view.planningSource.set({ fileName: file.name, export: planning });
  }
}
