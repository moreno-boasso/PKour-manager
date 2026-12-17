import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { AdminCommunityLocation, AdminEvent } from '../../../shared/models/admin.model';
import {
  APP_ICONS,
  contactHref,
  contactIcon,
  eventCategoryLabel,
  eventCostLabel,
  eventTimingLabel,
  externalHref,
  googleMapsViews,
  spotTipoLabel,
} from '../../../shared/app-labels';
import { AppIconComponent } from '../../../shared/components/app-icon.component';

const MONTHS = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];

/** Event detail laid out like the app's event screen. */
@Component({
  selector: 'app-event-detail-view',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, AppIconComponent],
  styles: [`
    .section { background: var(--bg3); border: 1px solid var(--border); border-radius: .75rem; padding: 1rem; }
    .section-title { font-size: .95rem; font-weight: 700; color: var(--text); margin-bottom: .75rem; }
    .chip { background: rgba(255,255,255,.1); color: #fff; border-radius: 999px; padding: .3rem .75rem; font-size: .75rem; }
    .chip-pending { background: rgba(255,150,38,.28); }
    .chip-rejected { background: rgba(247,81,81,.28); }
    .pill { backdrop-filter: blur(8px); background: rgba(0,0,0,.45); color: #fff; border-radius: 999px; padding: .3rem .7rem; font-size: .8rem; display: inline-flex; align-items: center; gap: .4rem; }
    .date-box { background: rgba(255,255,255,.08); border-radius: .75rem; padding: .6rem .9rem; text-align: center; min-width: 96px; }
  `],
  template: `
    @let e = event();

    <!-- Hero: banner + interested count -->
    <div class="relative h-56 sm:h-72 w-full" style="background:var(--bg3)">
      @if (e.banner_url) {
        <a [href]="e.banner_url" target="_blank" rel="noopener"><img [src]="e.banner_url" [alt]="e.nome" class="w-full h-full object-cover" /></a>
      } @else {
        <div class="w-full h-full flex flex-col items-center justify-center gap-2 text-sm" style="color:var(--text-muted)">
          <span class="text-4xl">📅</span> Nessun banner
        </div>
      }
      <span class="pill absolute bottom-3 right-3"><app-icon [src]="icons.interested" /> {{ e.interested_count }} interessati</span>
    </div>

    <div class="p-5 space-y-5">
      @if (e.rejection_reason) {
        <div class="bg-red-50 border border-red-100 rounded-lg p-3 text-sm">
          <p class="font-medium text-red-800 mb-1">Motivo rifiuto</p>
          <p class="text-red-700 whitespace-pre-wrap">{{ e.rejection_reason }}</p>
        </div>
      }

      <!-- Creator -->
      <div class="flex items-center gap-3">
        @if (e.creator.avatar_url) {
          <img [src]="e.creator.avatar_url" alt="" class="w-9 h-9 rounded-full object-cover" />
        } @else {
          <div class="w-9 h-9 rounded-full flex items-center justify-center" style="background:rgba(18,104,105,.25)">👤</div>
        }
        <div class="text-sm">
          <p class="text-xs" style="color:var(--text-muted)">Aggiunto da</p>
          <p style="color:var(--text)">{{ e.creator.username ?? e.creator.nome ?? e.creator.id }}
            <span style="color:var(--text-muted)"> · {{ e.created_at | date:'dd/MM/yyyy' }}</span></p>
        </div>
      </div>

      <!-- Date box + time -->
      <div class="flex items-center gap-4">
        <div class="date-box">
          @if (dateBox().single) {
            <p class="text-sm font-semibold" style="color:var(--text)">{{ dateBox().single }}</p>
          } @else {
            <p class="text-xs" style="color:var(--text-dim)">{{ dateBox().month }}</p>
            <p class="text-2xl font-bold leading-tight" style="color:var(--text)">{{ dateBox().days }}</p>
          }
        </div>
        <div class="text-sm space-y-0.5" style="color:var(--text-dim)">
          <p>Inizio <b style="color:var(--text)">{{ startLabel() }}</b></p>
          <p>Fine <b style="color:var(--text)">{{ endLabel() }}</b></p>
        </div>
      </div>

      <!-- Chips: category, price, timing, status -->
      <div class="flex flex-wrap gap-2">
        @if (category()) { <span class="chip">{{ category() }}</span> }
        @if (cost()) { <span class="chip">{{ cost() }}</span> }
        <span class="chip">{{ timing() }}</span>
        @if (e.status === 'pending') { <span class="chip chip-pending">In revisione</span> }
        @if (e.status === 'rejected') { <span class="chip chip-rejected">Rifiutato</span> }
      </div>

      <!-- Meta rows -->
      @if (e.contatto || e.link_evento) {
        <div class="space-y-2 text-sm">
          @if (e.contatto) {
            <div class="flex items-center gap-3" style="color:var(--text)">
              <app-icon [src]="contactIconUrl()" [size]="18" />
              @if (contactLink()) {
                <a [href]="contactLink()" target="_blank" rel="noopener" class="underline break-all">{{ e.contatto }}</a>
              } @else { <span class="break-all">{{ e.contatto }}</span> }
            </div>
          }
          @if (e.link_evento) {
            <div class="flex items-center gap-3" style="color:var(--text)">
              <app-icon [src]="icons.link" [size]="18" />
              @if (eventLink()) {
                <a [href]="eventLink()" target="_blank" rel="noopener" class="underline break-all">Link evento</a>
                <span class="text-xs truncate" style="color:var(--text-muted)">{{ e.link_evento }}</span>
              } @else { <span class="break-all">{{ e.link_evento }}</span> }
            </div>
          }
        </div>
      }

      <!-- Info -->
      @if (e.note) {
        <div class="section">
          <p class="section-title">Info</p>
          <p class="text-sm whitespace-pre-wrap" style="color:var(--text-dim)">{{ e.note }}</p>
        </div>
      }

      <!-- Locations -->
      <div class="section">
        <p class="section-title">Location</p>
        <div class="space-y-3">
          @for (loc of locations(); track $index) {
            <div class="flex gap-3 rounded-lg p-2" style="background:rgba(255,255,255,.04)">
              <div class="w-16 h-16 rounded-lg overflow-hidden shrink-0 flex items-center justify-center" style="background:var(--bg2)">
                @if (loc.foto_principale_url) {
                  <img [src]="loc.foto_principale_url" alt="" class="w-full h-full object-cover" />
                } @else { <app-icon [src]="icons.pin" [size]="22" /> }
              </div>
              <div class="min-w-0 flex-1 text-sm">
                <p class="font-medium truncate" style="color:var(--text)">
                  {{ loc.nome || 'Punto sulla mappa' }}
                  @if (loc.is_primary && locations().length > 1) { <span class="text-xs" style="color:var(--text-muted)">· principale</span> }
                </p>
                <p class="text-xs truncate" style="color:var(--text-muted)">
                  @if (loc.spot_id) { {{ tipoLabel(loc.tipo) }} · }
                  {{ loc.address || ((loc.lat | number:'1.5-5') + ', ' + (loc.lon | number:'1.5-5')) }}
                </p>
                <div class="flex flex-wrap gap-3 mt-1 text-xs">
                  @if (loc.spot_id) {
                    <a [routerLink]="['/spots']" [queryParams]="{ id: loc.spot_id }" class="underline" style="color:var(--accent-light)">Apri spot #{{ loc.spot_id }}</a>
                  }
                  <a [href]="mapsLink(loc)" target="_blank" rel="noopener" class="underline" style="color:var(--text-dim)">Google Maps ↗</a>
                </div>
              </div>
            </div>
          } @empty {
            <p class="text-sm" style="color:var(--text-muted)">Nessun luogo</p>
          }
        </div>
      </div>
    </div>
  `,
})
export class EventDetailViewComponent {
  readonly event = input.required<AdminEvent>();

  readonly icons = APP_ICONS;
  readonly tipoLabel = spotTipoLabel;

  readonly category = computed(() => eventCategoryLabel(this.event().category));
  readonly cost = computed(() => eventCostLabel(this.event()));
  readonly timing = computed(() => eventTimingLabel(this.event().starts_at, this.event().ends_at));
  readonly contactIconUrl = computed(() => contactIcon(this.event().contatto ?? ''));
  readonly contactLink = computed(() => contactHref(this.event().contatto ?? ''));
  readonly eventLink = computed(() => externalHref(this.event().link_evento));
  readonly locations = computed<AdminCommunityLocation[]>(() => {
    const e = this.event();
    if (e.locations && e.locations.length > 0) return e.locations;
    return e.location_primary ? [e.location_primary] : [];
  });

  /** App date chip: same day → "Ottobre / 12", same month → "Ottobre / 12–14", else "28 Ott – 2 Nov". */
  readonly dateBox = computed(() => {
    const s = new Date(this.event().starts_at);
    const e = new Date(this.event().ends_at);
    const sameMonth = s.getFullYear() === e.getFullYear() && s.getMonth() === e.getMonth();
    if (sameMonth) {
      const days = s.getDate() === e.getDate() ? `${s.getDate()}` : `${s.getDate()}–${e.getDate()}`;
      return { month: MONTHS[s.getMonth()], days, single: null };
    }
    const short = (d: Date) => `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
    return { month: null, days: null, single: `${short(s)} – ${short(e)}` };
  });

  readonly startLabel = computed(() => formatIt(this.event().starts_at));
  readonly endLabel = computed(() => formatIt(this.event().ends_at));

  mapsLink(loc: AdminCommunityLocation): string {
    return googleMapsViews(loc.lat, loc.lon).mapsLink;
  }
}

/** "sab 12 ott, 18:30" — Italian names without registering the Angular 'it' locale app-wide. */
function formatIt(iso: string): string {
  return new Date(iso).toLocaleString('it-IT', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}
