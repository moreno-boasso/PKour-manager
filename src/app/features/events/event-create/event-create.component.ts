import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { ToastService } from '../../../core/ui/toast.service';
import {
  AdminEventCategory,
  CreateEventBody,
  CreateEventLocationInput,
} from '../../../shared/models/admin.model';
import { LocationPickerComponent } from './location-picker.component';

const CATEGORIES: { value: AdminEventCategory; label: string }[] = [
  { value: 'competition', label: 'Competizione' },
  { value: 'training', label: 'Allenamento' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'show', label: 'Show' },
  { value: 'open_gym', label: 'Open gym' },
  { value: 'jam', label: 'Jam' },
];

const MAX_BANNER_BYTES = 8 * 1024 * 1024;

@Component({
  selector: 'app-event-create',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule, RouterModule, LocationPickerComponent],
  styles: [`
    label { display: block; font-size: .75rem; font-weight: 500; color: var(--text-dim); margin-bottom: .25rem; }
    .field { width: 100%; border-radius: .5rem; border: 1px solid rgba(18,104,105,.25); background: var(--bg3);
             color: var(--text); padding: .5rem .75rem; font-size: .875rem; outline: none; }
    .field:focus { border-color: var(--accent); }
    .field[type="datetime-local"] { color-scheme: dark; }
  `],
  template: `
    <form class="p-4 md:p-6 space-y-6 max-w-3xl" (ngSubmit)="submit()">
      <div class="flex items-center gap-3">
        <a routerLink="/events" class="btn-ghost !px-2">←</a>
        <div>
          <h1 class="text-2xl font-bold text-gray-900">Nuovo evento</h1>
          <p class="text-sm text-gray-500 mt-1">Gli eventi creati dal manager sono pubblicati subito</p>
        </div>
      </div>

      <div class="card p-5 space-y-4">
        <div>
          <label for="nome">Nome *</label>
          <input id="nome" name="nome" class="field" maxlength="120" required [(ngModel)]="nome" />
        </div>
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label for="categoria">Categoria</label>
            <select id="categoria" name="categoria" class="field" [(ngModel)]="category">
              <option [ngValue]="null">—</option>
              @for (c of categories; track c.value) {
                <option [ngValue]="c.value">{{ c.label }}</option>
              }
            </select>
          </div>
          <div>
            <label for="contatto">Contatto *</label>
            <input id="contatto" name="contatto" class="field" maxlength="200" required
                   placeholder="email, telefono, @instagram…" [(ngModel)]="contatto" />
          </div>
          <div>
            <label for="inizio">Inizio *</label>
            <input id="inizio" name="inizio" type="datetime-local" class="field" required [(ngModel)]="startsAt" />
          </div>
          <div>
            <label for="fine">Fine *</label>
            <input id="fine" name="fine" type="datetime-local" class="field" required [(ngModel)]="endsAt" />
          </div>
        </div>
        <div>
          <label for="note">Descrizione</label>
          <textarea id="note" name="note" rows="4" class="field" maxlength="2000" [(ngModel)]="note"></textarea>
        </div>
      </div>

      <div class="card p-5 space-y-4">
        <h2 class="text-sm font-semibold text-gray-900">Costo e link</h2>
        <div class="flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 w-fit">
          @for (opt of costOptions; track opt.value) {
            <button type="button" (click)="costoLabel.set(opt.value)"
              [class]="costoLabel() === opt.value
                ? 'px-4 py-1.5 rounded-md bg-white shadow-sm text-sm font-medium text-gray-900'
                : 'px-4 py-1.5 rounded-md text-sm text-gray-500 hover:text-gray-700'">{{ opt.label }}</button>
          }
        </div>
        @if (costoLabel() === 'PAID') {
          <div class="grid grid-cols-[1fr_auto] gap-4">
            <div>
              <label for="importo">Importo</label>
              <input id="importo" name="importo" type="number" min="0" step="0.5" class="field" [(ngModel)]="costoAmount" />
            </div>
            <div>
              <label for="valuta">Valuta</label>
              <select id="valuta" name="valuta" class="field" [(ngModel)]="costoCurrency">
                @for (c of currencies; track c) { <option [value]="c">{{ c }}</option> }
              </select>
            </div>
          </div>
        }
        <div>
          <label for="link">Link evento {{ costoLabel() === 'PAID' ? '*' : '' }}</label>
          <input id="link" name="link" class="field" maxlength="500" placeholder="https://…" [(ngModel)]="link" />
        </div>
      </div>

      <div class="card p-5 space-y-4">
        <h2 class="text-sm font-semibold text-gray-900">Luogo *</h2>
        <app-location-picker (locationChange)="location.set($event)" />
        <div class="grid md:grid-cols-2 gap-4">
          <div>
            <label for="luogo">Nome luogo</label>
            <input id="luogo" name="luogo" class="field" maxlength="200" placeholder="Es. Parco Sempione" [(ngModel)]="placeName" />
          </div>
          <div>
            <label for="indirizzo">Indirizzo</label>
            <input id="indirizzo" name="indirizzo" class="field" maxlength="500" [(ngModel)]="address" />
          </div>
        </div>
      </div>

      <div class="card p-5 space-y-3">
        <h2 class="text-sm font-semibold text-gray-900">Banner</h2>
        <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
               class="text-sm text-gray-700" (change)="onBanner($event)" />
        @if (bannerPreview()) {
          <img [src]="bannerPreview()" alt="Anteprima banner" class="max-h-48 rounded-lg object-cover" />
        }
      </div>

      @if (error()) {
        <div class="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">{{ error() }}</div>
      }

      <div class="flex justify-end gap-3 pb-6">
        <a routerLink="/events" class="btn-ghost">Annulla</a>
        <button type="submit" class="btn-primary" [disabled]="saving()">
          {{ saving() ? 'Salvataggio…' : 'Pubblica evento' }}
        </button>
      </div>
    </form>
  `,
})
export class EventCreateComponent {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);

  readonly categories = CATEGORIES;
  readonly currencies = ['EUR', 'USD', 'GBP', 'CHF'];
  readonly costOptions = [
    { value: 'FREE' as const, label: 'Gratis' },
    { value: 'PAID' as const, label: 'A pagamento' },
  ];

  nome = '';
  category: AdminEventCategory | null = null;
  contatto = '';
  startsAt = '';
  endsAt = '';
  note = '';
  link = '';
  costoAmount: number | null = null;
  costoCurrency = 'EUR';
  placeName = '';
  address = '';

  readonly costoLabel = signal<'FREE' | 'PAID'>('FREE');
  readonly location = signal<CreateEventLocationInput | null>(null);
  readonly bannerFile = signal<File | null>(null);
  readonly bannerPreview = computed(() => {
    const f = this.bannerFile();
    return f ? URL.createObjectURL(f) : null;
  });
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);

  onBanner(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    if (file && file.size > MAX_BANNER_BYTES) {
      this.toast.error('Il banner supera 8 MB');
      (event.target as HTMLInputElement).value = '';
      this.bannerFile.set(null);
      return;
    }
    this.bannerFile.set(file);
  }

  submit(): void {
    const validation = this.validate();
    if (validation) {
      this.error.set(validation);
      return;
    }
    this.error.set(null);
    this.saving.set(true);

    this.api.createEvent(this.buildBody()).subscribe({
      next: (event) => {
        const banner = this.bannerFile();
        if (!banner) {
          this.done();
          return;
        }
        this.api.uploadEventBanner(event.id, banner).subscribe({
          next: () => this.done(),
          error: () => {
            this.toast.error('Evento creato, ma il caricamento del banner è fallito');
            this.done(false);
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(err.error?.error ?? 'Errore nella creazione evento');
      },
    });
  }

  private validate(): string | null {
    if (!this.nome.trim()) return 'Il nome è obbligatorio';
    if (!this.contatto.trim()) return 'Il contatto è obbligatorio';
    if (!this.startsAt || !this.endsAt) return 'Inserisci data di inizio e fine';
    if (new Date(this.endsAt) <= new Date(this.startsAt)) return 'La fine deve essere successiva all’inizio';
    if (this.costoLabel() === 'PAID') {
      if (this.costoAmount == null || this.costoAmount <= 0) return 'Inserisci un importo valido';
      if (!this.link.trim()) return 'Il link è obbligatorio per gli eventi a pagamento';
    }
    if (!this.location()) return 'Seleziona il luogo sulla mappa';
    return null;
  }

  private buildBody(): CreateEventBody {
    const paid = this.costoLabel() === 'PAID';
    const loc = this.location()!;
    return {
      nome: this.nome.trim(),
      note: this.note.trim() || null,
      starts_at: new Date(this.startsAt).toISOString(),
      ends_at: new Date(this.endsAt).toISOString(),
      link_evento: this.link.trim() || null,
      contatto: this.contatto.trim(),
      costo_label: this.costoLabel(),
      costo_amount: paid ? this.costoAmount : null,
      costo_currency: paid ? this.costoCurrency : null,
      category: this.category,
      locations: [
        {
          ...loc,
          nome: this.placeName.trim() || loc.nome || null,
          address: this.address.trim() || null,
        },
      ],
    };
  }

  private done(showSuccess = true): void {
    this.saving.set(false);
    if (showSuccess) this.toast.success('Evento pubblicato');
    this.router.navigate(['/events'], { queryParams: { tab: 'approved' } });
  }
}
