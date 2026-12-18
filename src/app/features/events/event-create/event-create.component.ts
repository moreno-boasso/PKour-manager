import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { ToastService } from '../../../core/ui/toast.service';
import {
  AdminEvent,
  AdminEventCategory,
  CreateEventBody,
  CreateEventLocationInput,
} from '../../../shared/models/admin.model';
import { isEmailOrPhoneContact } from '../../../shared/app-labels';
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
    @if (!ready()) {
      <div class="p-4 md:p-6 space-y-4 max-w-3xl">
        @for (i of [1, 2, 3]; track i) {
          <div class="card p-5 animate-pulse space-y-3">
            <div class="h-4 bg-gray-200 rounded w-1/3"></div>
            <div class="h-9 bg-gray-200 rounded w-full"></div>
          </div>
        }
      </div>
    } @else {
    <form class="p-4 md:p-6 space-y-6 max-w-3xl" (ngSubmit)="submit()">
      <div class="flex items-center gap-3">
        <a routerLink="/events" class="btn-ghost !px-2">←</a>
        <div>
          <h1 class="text-2xl font-bold text-gray-900">{{ editId ? 'Modifica evento' : 'Nuovo evento' }}</h1>
          <p class="text-sm text-gray-500 mt-1">
            {{ editId ? 'Le modifiche sono applicate subito, lo stato dell’evento non cambia' : 'Gli eventi creati dal manager sono pubblicati subito' }}
          </p>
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
                   placeholder="email o telefono" [(ngModel)]="contatto" />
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
        <app-location-picker [initial]="initialLocation()" (locationChange)="onLocation($event)" />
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
        @if (bannerPreview() ?? existingBanner(); as src) {
          <img [src]="src" alt="Anteprima banner" class="max-h-48 rounded-lg object-cover" />
        }
      </div>

      @if (error()) {
        <div class="rounded-lg bg-red-50 border border-red-100 px-4 py-3 text-sm text-red-700">{{ error() }}</div>
      }

      <div class="flex justify-end gap-3 pb-6">
        <a routerLink="/events" class="btn-ghost">Annulla</a>
        <button type="submit" class="btn-primary" [disabled]="saving()">
          {{ saving() ? 'Salvataggio…' : editId ? 'Salva modifiche' : 'Pubblica evento' }}
        </button>
      </div>
    </form>
    }
  `,
})
export class EventCreateComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  /** Set on /events/:id/edit, null on /events/new. */
  readonly editId = Number(this.route.snapshot.paramMap.get('id')) || null;
  private editStatus: string | null = null;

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
  readonly ready = signal(this.editId === null);
  readonly existingBanner = signal<string | null>(null);
  readonly initialLocation = signal<{ spot_id: number | null; nome: string | null; lat: number; lon: number } | null>(null);

  ngOnInit(): void {
    if (this.editId === null) return;
    this.api.getEventDetail(this.editId).subscribe({
      next: (event) => {
        this.prefill(event);
        this.ready.set(true);
      },
      error: () => {
        this.toast.error('Evento non trovato');
        this.router.navigate(['/events']);
      },
    });
  }

  onLocation(loc: CreateEventLocationInput | null): void {
    this.location.set(loc);
    // An address picked from the search fills the (still editable) address field.
    if (loc?.address) this.address = loc.address.slice(0, 500);
  }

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

    const request$ = this.editId
      ? this.api.updateEvent(this.editId, this.buildBody())
      : this.api.createEvent(this.buildBody());

    request$.subscribe({
      next: (event) => {
        const banner = this.bannerFile();
        if (!banner) {
          this.done();
          return;
        }
        this.api.uploadEventBanner(event.id, banner).subscribe({
          next: () => this.done(),
          error: () => {
            this.toast.error(`Evento ${this.editId ? 'salvato' : 'creato'}, ma il caricamento del banner è fallito`);
            this.done(false);
          },
        });
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        this.error.set(err.error?.error ?? (this.editId ? 'Errore nel salvataggio' : 'Errore nella creazione evento'));
      },
    });
  }

  private validate(): string | null {
    if (!this.nome.trim()) return 'Il nome è obbligatorio';
    if (!this.contatto.trim()) return 'Il contatto è obbligatorio';
    if (!isEmailOrPhoneContact(this.contatto)) return 'Il contatto deve essere un email o un telefono';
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
    if (this.editId) {
      if (showSuccess) this.toast.success('Modifiche salvate');
      this.router.navigate(['/events'], { queryParams: { tab: this.editStatus ?? 'approved', id: this.editId } });
      return;
    }
    if (showSuccess) this.toast.success('Evento pubblicato');
    this.router.navigate(['/events'], { queryParams: { tab: 'approved' } });
  }

  private prefill(e: AdminEvent): void {
    this.editStatus = e.status;
    this.nome = e.nome;
    this.category = (CATEGORIES.some((c) => c.value === e.category) ? e.category : null) as AdminEventCategory | null;
    this.contatto = e.contatto ?? '';
    this.startsAt = toDatetimeLocal(e.starts_at);
    this.endsAt = toDatetimeLocal(e.ends_at);
    this.note = e.note ?? '';
    this.link = e.link_evento ?? '';

    const label = (e.costo_label ?? '').toUpperCase();
    const paid = label === 'PAID' || (label !== 'FREE' && (e.costo_amount ?? 0) > 0);
    this.costoLabel.set(paid ? 'PAID' : 'FREE');
    this.costoAmount = e.costo_amount;
    this.costoCurrency = e.costo_currency ?? 'EUR';

    this.existingBanner.set(e.banner_url);

    const loc = e.locations?.find((l) => l.is_primary) ?? e.locations?.[0] ?? e.location_primary;
    if (loc) {
      this.initialLocation.set({ spot_id: loc.spot_id, nome: loc.nome, lat: loc.lat, lon: loc.lon });
      this.placeName = loc.spot_id ? '' : (loc.nome ?? '');
      this.address = loc.address ?? '';
    }
  }
}

/** ISO timestamp → value for <input type="datetime-local"> in the browser's local time. */
function toDatetimeLocal(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
