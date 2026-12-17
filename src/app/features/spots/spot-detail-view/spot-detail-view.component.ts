import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { CommonModule } from '@angular/common';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';
import { AdminSpotDetail } from '../../../shared/models/admin.model';
import {
  APP_ICONS,
  googleMapsViews,
  spotFeatures,
  spotTipoLabel,
  unknownSpotFeatures,
} from '../../../shared/app-labels';
import { AppIconComponent } from '../../../shared/components/app-icon.component';
import { StarRatingComponent } from '../../../shared/components/star-rating.component';

type MapView = 'satellite' | 'streetview' | '3d';

/** Spot detail laid out like the app's spot screen (hero photos → info → map → features → rating). */
@Component({
  selector: 'app-spot-detail-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, AppIconComponent, StarRatingComponent],
  styles: [`
    .section { background: var(--bg3); border: 1px solid var(--border); border-radius: .75rem; padding: 1rem; }
    .section-title { font-size: .95rem; font-weight: 700; color: var(--text); margin-bottom: .75rem; }
    .chip { background: rgba(255,255,255,.1); color: #fff; border-radius: 999px; padding: .3rem .75rem; font-size: .75rem; display: inline-flex; align-items: center; gap: .4rem; }
    .feature-chip { border: 1px solid rgba(255,255,255,.16); color: #fff; border-radius: 999px; padding: .45rem .85rem; font-size: .8rem; display: inline-flex; align-items: center; gap: .5rem; }
    .pill { backdrop-filter: blur(8px); background: rgba(0,0,0,.45); color: #fff; border-radius: 999px; padding: .25rem .6rem; font-size: .75rem; }
    .tab { flex: 1; padding: .5rem; font-size: .75rem; color: var(--text-muted); border-bottom: 2px solid transparent; }
    .tab.active { color: var(--accent-light); border-color: var(--accent-light); font-weight: 600; }
  `],
  template: `
    @let d = spot();

    <!-- Hero: photos (cover + strip), like the app header -->
    <div class="relative h-64 sm:h-80 w-full" style="background:var(--bg3)">
      @if (d.foto.length > 0) {
        <img [src]="d.foto[coverIndex()].url" [alt]="d.nome" class="w-full h-full object-cover cursor-zoom-in" (click)="openViewer(coverIndex())" />
        <span class="pill absolute bottom-3 right-3">🖼 {{ d.foto.length }}</span>
        @if (d.foto[coverIndex()].status === 'pending') {
          <span class="absolute bottom-3 left-3 rounded-full px-2.5 py-1 text-xs text-white" style="background:var(--accent)">⏳ Foto in attesa</span>
        }
      } @else {
        <div class="w-full h-full flex flex-col items-center justify-center gap-2 text-sm" style="color:var(--text-muted)">
          <span class="text-4xl">📷</span> Nessuna foto
        </div>
      }
    </div>
    @if (d.foto.length > 1) {
      <div class="flex gap-2 overflow-x-auto px-5 pt-3">
        @for (f of d.foto; track f.id; let i = $index) {
          <button type="button" class="relative shrink-0 rounded-lg overflow-hidden h-16 w-24"
                  [style.outline]="i === coverIndex() ? '2px solid var(--accent-light)' : 'none'" (click)="coverIndex.set(i)">
            <img [src]="f.url" alt="" class="w-full h-full object-cover" loading="lazy" />
            @if (f.status === 'pending') {
              <span class="absolute top-1 left-1 text-[10px] rounded px-1 text-white" style="background:var(--accent)">⏳</span>
            }
          </button>
        }
      </div>
    }

    <div class="p-5 space-y-5">
      <!-- Chips + added by -->
      <div class="space-y-3">
        <div class="flex flex-wrap gap-2">
          <span class="chip">{{ tipoLabel() }}</span>
          <span class="chip">👣 {{ d.visitatori_count }} visitatori</span>
          <span class="chip font-mono">{{ d.posizione.lat | number:'1.5-5' }}, {{ d.posizione.lon | number:'1.5-5' }}</span>
        </div>
        @if (d.aggiunto_da) {
          <div class="flex items-center gap-3">
            <div class="w-9 h-9 rounded-full flex items-center justify-center" style="background:rgba(18,104,105,.25)">👤</div>
            <div class="text-sm">
              <p class="text-xs" style="color:var(--text-muted)">Aggiunto da</p>
              <p style="color:var(--text)">{{ d.aggiunto_da.username ?? d.aggiunto_da.nome ?? d.aggiunto_da.user_id }}
                @if (d.created_at) { <span style="color:var(--text-muted)"> · {{ d.created_at | date:'dd/MM/yyyy' }}</span> }
              </p>
            </div>
          </div>
        }
      </div>

      <!-- Google Maps: satellite / street view / 3D -->
      <div class="rounded-xl overflow-hidden" style="border:1px solid var(--border)">
        <div class="flex" style="background:var(--bg3)">
          <button type="button" class="tab" [class.active]="mapView() === 'satellite'" (click)="mapView.set('satellite')">🛰 Dall'alto</button>
          <button type="button" class="tab" [class.active]="mapView() === 'streetview'" (click)="mapView.set('streetview')">🚶 Street View</button>
          <button type="button" class="tab" [class.active]="mapView() === '3d'" (click)="mapView.set('3d')">🏙 3D</button>
        </div>
        <div class="relative h-72" style="background:var(--bg3)">
          @switch (mapView()) {
            @case ('satellite') {
              <iframe [src]="satelliteUrl()" class="w-full h-full border-0" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
            }
            @case ('streetview') {
              <iframe [src]="streetViewUrl()" class="w-full h-full border-0" loading="lazy" referrerpolicy="no-referrer-when-downgrade" allowfullscreen></iframe>
            }
            @case ('3d') {
              <div class="h-full flex flex-col items-center justify-center gap-3 p-6 text-center">
                <p class="text-sm" style="color:var(--text-dim)">La vista 3D di Google non si può incorporare senza una chiave API a pagamento: si apre in una nuova scheda.</p>
                <div class="flex flex-wrap justify-center gap-2">
                  <a [href]="views().earth3d" target="_blank" rel="noopener" class="btn-primary">🌍 Google Earth 3D</a>
                  <a [href]="views().maps3d" target="_blank" rel="noopener" class="btn-ghost border border-gray-200">Google Maps 3D</a>
                </div>
              </div>
            }
          }
          @if (mapView() !== '3d') {
            <a [href]="mapView() === 'streetview' ? views().streetViewLink : views().mapsLink" target="_blank" rel="noopener"
               class="pill absolute bottom-2 right-2 hover:underline">Apri in Google Maps ↗</a>
          }
        </div>
      </div>

      <!-- Caratteristiche -->
      <div class="section">
        <p class="section-title">Caratteristiche</p>
        @if (features().length > 0) {
          <div class="flex flex-wrap gap-2">
            @for (f of features(); track f.key) {
              <span class="feature-chip"><app-icon [src]="f.icon" /> {{ f.label }}</span>
            }
          </div>
        } @else {
          <p class="text-sm" style="color:var(--text-muted)">Nessuna caratteristica</p>
        }
        @if (unknownFeatures().length > 0) {
          <p class="text-xs mt-3" style="color:var(--text-muted)" title="Valori non mostrati in app">
            Nascosti in app: {{ unknownFeatures().join(', ') }}
          </p>
        }
      </div>

      <!-- Valutazione della community -->
      <div class="section">
        <p class="section-title">Valutazione della community
          @if (d.rating?.count) { <span class="text-xs font-normal" style="color:var(--text-muted)">· {{ d.rating!.count }} voti</span> }
        </p>
        <div class="space-y-2 text-sm">
          <div class="flex items-center justify-between"><span style="color:var(--text-dim)">Qualità</span><app-star-rating [value]="d.rating?.qualita_avg ?? null" /></div>
          <div class="flex items-center justify-between"><span style="color:var(--text-dim)">Sicurezza</span><app-star-rating [value]="d.rating?.sicurezza_avg ?? null" /></div>
        </div>
      </div>

      @if (d.rejection_reason) {
        <div class="bg-red-50 border border-red-100 rounded-lg p-3 text-sm">
          <p class="font-medium text-red-800 mb-1">Motivo rifiuto</p>
          <p class="text-red-700 whitespace-pre-wrap">{{ d.rejection_reason }}</p>
        </div>
      }

      <!-- Ultimi aggiornamenti (segnalazioni stato) -->
      @if (d.segnalazioni.length > 0) {
        <div class="section">
          <p class="section-title">Ultimi aggiornamenti</p>
          <div class="space-y-2">
            @for (s of d.segnalazioni; track $index) {
              <div class="text-sm">
                <p style="color:var(--text)"><b>{{ s.motivo }}</b>
                  <span class="text-xs" style="color:var(--text-muted)"> · {{ s.user.username ?? s.user.nome ?? '—' }} · {{ s.created_at | date:'dd/MM/yy' }}</span></p>
                @if (s.descrizione) { <p class="text-xs mt-0.5" style="color:var(--text-dim)">{{ s.descrizione }}</p> }
              </div>
            }
          </div>
        </div>
      }
    </div>

    <!-- Fullscreen carousel -->
    @if (viewerIndex() !== null) {
      <div class="fixed inset-0 z-[60] flex items-center justify-center" style="background:rgba(0,0,0,.95)" (click)="viewerIndex.set(null)">
        <img [src]="d.foto[viewerIndex()!].url" alt="" class="max-h-full max-w-full object-contain" (click)="$event.stopPropagation()" />
        <button type="button" class="absolute top-4 right-4 text-white text-3xl" (click)="viewerIndex.set(null)">✕</button>
        @if (d.foto.length > 1) {
          <button type="button" class="absolute left-3 text-white text-4xl px-3" (click)="step(-1); $event.stopPropagation()">‹</button>
          <button type="button" class="absolute right-3 text-white text-4xl px-3" (click)="step(1); $event.stopPropagation()">›</button>
          <span class="pill absolute bottom-4">{{ viewerIndex()! + 1 }} / {{ d.foto.length }}
            @if (d.foto[viewerIndex()!].status === 'pending') { · ⏳ in attesa }</span>
        }
      </div>
    }
  `,
})
export class SpotDetailViewComponent {
  private readonly sanitizer = inject(DomSanitizer);

  readonly spot = input.required<AdminSpotDetail>();

  readonly icons = APP_ICONS;
  readonly mapView = signal<MapView>('satellite');
  readonly coverIndex = signal(0);
  readonly viewerIndex = signal<number | null>(null);

  readonly tipoLabel = computed(() => spotTipoLabel(this.spot().tipo));
  readonly features = computed(() => spotFeatures(this.spot().features));
  readonly unknownFeatures = computed(() => unknownSpotFeatures(this.spot().features));
  readonly views = computed(() => googleMapsViews(this.spot().posizione.lat, this.spot().posizione.lon));
  readonly satelliteUrl = computed<SafeResourceUrl>(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(this.views().satelliteEmbed)
  );
  readonly streetViewUrl = computed<SafeResourceUrl>(() =>
    this.sanitizer.bypassSecurityTrustResourceUrl(this.views().streetViewEmbed)
  );

  constructor() {
    // Reset local view state when another spot is shown in the same drawer.
    effect(() => {
      this.spot().id;
      untracked(() => {
        this.coverIndex.set(0);
        this.viewerIndex.set(null);
        this.mapView.set('satellite');
      });
    });
  }

  openViewer(i: number): void {
    this.viewerIndex.set(i);
  }

  step(delta: number): void {
    const n = this.spot().foto.length;
    this.viewerIndex.update((i) => ((i ?? 0) + delta + n) % n);
  }
}
