import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { catchError, debounceTime, EMPTY, Subject, switchMap } from 'rxjs';
import { AdminApiService } from '../../../core/api/admin-api.service';
import {
  AdminSpot,
  CreateEventLocationInput,
  MapBounds,
  MapSpot,
} from '../../../shared/models/admin.model';

const DEFAULT_CENTER: L.LatLngTuple = [41.9, 12.5]; // Italia
const DEFAULT_ZOOM = 5;
/** Below this zoom the viewport is too wide: don't load spots at all. */
const MIN_SPOTS_ZOOM = 10;
/** Max spots per viewport request (nearest to the center first). */
const VIEWPORT_LIMIT = 40;

interface GeocodeResult {
  place_id: number;
  display_name: string;
  lat: string;
  lon: string;
}

type PickedSpot = Pick<MapSpot, 'id' | 'nome' | 'lat' | 'lon'>;

const SPOT_STYLE: L.CircleMarkerOptions = {
  radius: 6,
  color: '#0d1515',
  weight: 2,
  fillColor: '#7a9999',
  fillOpacity: 0.9,
};

const PIN_ICON = L.divIcon({
  className: '',
  html: `<div style="width:22px;height:22px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);
          background:#1a9a9c;border:2px solid #e8f0f0;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>`,
  iconSize: [22, 22],
  iconAnchor: [11, 22],
});

/**
 * Pick the event location on a map: click / drag the pin for a free point,
 * or select an existing approved spot (search or click on its marker).
 */
@Component({
  selector: 'app-location-picker',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, FormsModule],
  template: `
    <div class="space-y-3">
      <div class="relative">
        <div class="flex gap-2">
          <input
            type="search"
            class="flex-1 min-w-0 rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary outline-none"
            placeholder="Cerca spot o indirizzo (Invio per l'indirizzo)…"
            [ngModel]="query()"
            (ngModelChange)="onSearch($event)"
            (keydown.enter)="$event.preventDefault(); searchAddress()"
          />
          <button type="button" class="btn-ghost !px-3 border border-gray-200 text-xs whitespace-nowrap"
                  [disabled]="!query().trim() || geocoding()" (click)="searchAddress()">
            {{ geocoding() ? 'Cerco…' : '🔎 Indirizzo' }}
          </button>
        </div>
        @if (query().trim() && (results().length > 0 || addresses() !== null)) {
          <ul class="absolute z-[1000] mt-1 w-full max-h-72 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
            @if (results().length > 0) {
              <li class="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide text-gray-500">Spot PKour</li>
              @for (spot of results(); track spot.id) {
                <li>
                  <button type="button" (click)="selectSearchResult(spot)"
                          class="w-full text-left px-3 py-2 text-sm text-gray-900 hover:bg-gray-100">
                    📍 {{ spot.nome }} <span class="text-xs text-gray-500">{{ spot.tipo }}</span>
                  </button>
                </li>
              }
            }
            @if (addresses(); as list) {
              <li class="px-3 pt-2 pb-1 text-[10px] uppercase tracking-wide text-gray-500">Indirizzi</li>
              @for (a of list; track a.place_id) {
                <li>
                  <button type="button" (click)="selectAddress(a)"
                          class="w-full text-left px-3 py-2 text-sm text-gray-900 hover:bg-gray-100">
                    🏠 {{ a.display_name }}
                  </button>
                </li>
              } @empty {
                <li class="px-3 py-2 text-sm text-gray-500">Nessun indirizzo trovato</li>
              }
            } @else if (results().length > 0) {
              <li class="px-3 py-2 text-xs text-gray-500">Premi Invio per cercare anche come indirizzo</li>
            }
          </ul>
        }
      </div>

      <div #mapEl class="isolate h-72 md:h-96 w-full rounded-lg overflow-hidden border border-gray-200"></div>

      <div class="flex flex-wrap items-center justify-between gap-2 text-xs">
        @if (selectedSpot(); as s) {
          <span class="text-gray-700">Spot collegato: <b class="text-gray-900">{{ s.nome }}</b>
            <button type="button" class="ml-2 underline text-gray-500" (click)="unlinkSpot()">scollega</button>
          </span>
        } @else if (point(); as p) {
          <span class="text-gray-700 font-mono">{{ p.lat.toFixed(5) }}, {{ p.lon.toFixed(5) }}</span>
        } @else {
          <span class="text-gray-500">Cerca uno spot o un indirizzo, oppure clicca sulla mappa</span>
        }
        <button type="button" class="btn-ghost !px-2 !py-1 text-xs" (click)="useMyPosition()">📡 La mia posizione</button>
      </div>
      <p class="text-[11px] text-gray-500">{{ spotsHint() }}</p>
    </div>
  `,
})
export class LocationPickerComponent implements AfterViewInit {
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');

  /** Starting point (edit mode): linked spot when spot_id is set, otherwise a free point. */
  readonly initial = input<{ spot_id: number | null; nome: string | null; lat: number; lon: number } | null>(null);

  /** Emits the location payload (or null when nothing is selected). */
  readonly locationChange = output<CreateEventLocationInput | null>();

  readonly query = signal('');
  readonly results = signal<AdminSpot[]>([]);
  readonly selectedSpot = signal<PickedSpot | null>(null);
  readonly point = signal<{ lat: number; lon: number } | null>(null);
  /** Geocoding results; null = no address search done for the current query. */
  readonly addresses = signal<GeocodeResult[] | null>(null);
  readonly geocoding = signal(false);
  readonly spotsHint = signal('Avvicina la mappa per vedere gli spot');

  /** Label of the last chosen address; cleared when the pin is moved by hand. */
  private pickedAddress: string | null = null;
  private map?: L.Map;
  private pin?: L.Marker;
  private spotLayer = L.layerGroup();
  /** Markers currently on the map, by spot id (diffed on each viewport load). */
  private readonly markers = new Map<number, L.CircleMarker>();
  private readonly viewport$ = new Subject<MapBounds | null>();
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngAfterViewInit(): void {
    // Canvas renderer: circle markers drawn on one canvas instead of one DOM node each.
    this.map = L.map(this.mapEl().nativeElement, { preferCanvas: true }).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);
    this.spotLayer.addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.selectedSpot.set(null);
      this.pickedAddress = null;
      this.setPoint(e.latlng.lat, e.latlng.lng);
    });

    const start = this.initial();
    if (start) {
      if (start.spot_id != null) {
        this.selectedSpot.set({ id: start.spot_id, nome: start.nome ?? `Spot #${start.spot_id}`, lat: start.lat, lon: start.lon });
      }
      this.setPoint(start.lat, start.lon);
      this.map.setView([start.lat, start.lon], 15);
    }

    // Viewport loading: debounce pans/zooms, cancel stale requests (switchMap).
    this.viewport$
      .pipe(
        debounceTime(300),
        switchMap((bounds) => {
          if (!bounds) return EMPTY;
          return this.api.getMapSpots(bounds, VIEWPORT_LIMIT).pipe(catchError(() => EMPTY));
        })
      )
      .subscribe((res) => {
        this.renderSpots(res.data);
        this.spotsHint.set(
          res.truncated
            ? `${res.data.length} spot più vicini al centro · avvicina per vederne altri`
            : `${res.data.length} spot in quest'area`
        );
      });
    this.map.on('moveend', () => this.onViewportChange());

    // The map container may be sized after first paint (lazy route / flex layout).
    setTimeout(() => {
      this.map?.invalidateSize();
      this.onViewportChange();
    }, 0);

    this.destroyRef.onDestroy(() => {
      this.viewport$.complete();
      if (this.searchTimer) clearTimeout(this.searchTimer);
      this.map?.remove();
    });
  }

  onSearch(value: string): void {
    this.query.set(value);
    this.addresses.set(null);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.searchSpots(value.trim()), 300);
  }

  selectSearchResult(spot: AdminSpot): void {
    this.results.set([]);
    this.selectSpot({ id: spot.id, nome: spot.nome, lat: spot.posizione.lat, lon: spot.posizione.lon });
  }

  /** Address → coordinates via Nominatim (OSM). Explicit action only: their policy forbids search-as-you-type. */
  async searchAddress(): Promise<void> {
    const q = this.query().trim();
    if (!q || this.geocoding()) return;
    this.geocoding.set(true);
    try {
      const url =
        'https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&addressdetails=0' +
        `&accept-language=it&q=${encodeURIComponent(q)}`;
      // fetch, not HttpClient: the auth interceptor must not send the admin token to a third party.
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error(String(res.status));
      const data = (await res.json()) as GeocodeResult[];
      if (this.query().trim() === q) this.addresses.set(data);
    } catch {
      if (this.query().trim() === q) this.addresses.set([]);
    } finally {
      this.geocoding.set(false);
    }
  }

  selectAddress(a: GeocodeResult): void {
    const lat = Number(a.lat);
    const lon = Number(a.lon);
    this.query.set('');
    this.results.set([]);
    this.addresses.set(null);
    this.selectedSpot.set(null);
    this.pickedAddress = a.display_name;
    this.setPoint(lat, lon);
    this.map?.setView([lat, lon], 17);
  }

  selectSpot(spot: PickedSpot): void {
    this.pickedAddress = null;
    this.selectedSpot.set(spot);
    this.query.set('');
    this.setPoint(spot.lat, spot.lon);
    this.map?.setView([spot.lat, spot.lon], Math.max(this.map.getZoom(), 15));
  }

  unlinkSpot(): void {
    this.selectedSpot.set(null);
    this.emit();
  }

  useMyPosition(): void {
    navigator.geolocation?.getCurrentPosition((pos) => {
      this.selectedSpot.set(null);
      this.pickedAddress = null;
      this.setPoint(pos.coords.latitude, pos.coords.longitude);
      this.map?.setView([pos.coords.latitude, pos.coords.longitude], 15);
    });
  }

  private setPoint(lat: number, lon: number): void {
    this.point.set({ lat, lon });
    if (!this.map) return;
    if (this.pin) {
      this.pin.setLatLng([lat, lon]);
    } else {
      this.pin = L.marker([lat, lon], { icon: PIN_ICON, draggable: true }).addTo(this.map);
      this.pin.on('dragend', () => {
        const ll = this.pin!.getLatLng();
        this.selectedSpot.set(null);
        this.pickedAddress = null;
        this.point.set({ lat: ll.lat, lon: ll.lng });
        this.emit();
      });
    }
    this.emit();
  }

  private emit(): void {
    const spot = this.selectedSpot();
    const p = this.point();
    if (spot) {
      this.locationChange.emit({ spot_id: spot.id, nome: spot.nome, is_primary: true });
    } else if (p) {
      this.locationChange.emit({ lat: p.lat, lon: p.lon, address: this.pickedAddress, is_primary: true });
    } else {
      this.locationChange.emit(null);
    }
  }

  private onViewportChange(): void {
    if (!this.map) return;
    if (this.map.getZoom() < MIN_SPOTS_ZOOM) {
      this.viewport$.next(null);
      this.renderSpots([]);
      this.spotsHint.set('Avvicina la mappa per vedere gli spot');
      return;
    }
    const b = this.map.getBounds();
    const wrapLon = (lon: number) => ((((lon + 180) % 360) + 360) % 360) - 180;
    this.viewport$.next({
      sw_lat: Math.max(-90, b.getSouth()),
      ne_lat: Math.min(90, b.getNorth()),
      sw_lon: wrapLon(b.getWest()),
      ne_lon: wrapLon(b.getEast()),
    });
  }

  /** Add new markers, drop the ones out of the result — no full redraw. */
  private renderSpots(spots: MapSpot[]): void {
    const keep = new Set(spots.map((s) => s.id));
    for (const [id, marker] of this.markers) {
      if (!keep.has(id)) {
        this.spotLayer.removeLayer(marker);
        this.markers.delete(id);
      }
    }
    for (const spot of spots) {
      if (this.markers.has(spot.id)) continue;
      const marker = L.circleMarker([spot.lat, spot.lon], SPOT_STYLE)
        .bindTooltip(spot.nome)
        .on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          this.selectSpot(spot);
        });
      marker.addTo(this.spotLayer);
      this.markers.set(spot.id, marker);
    }
  }

  /** Name search for the dropdown only (markers come from the viewport). */
  private searchSpots(q: string): void {
    if (!q) {
      this.results.set([]);
      return;
    }
    this.api.getSpots('approved', 10, 0, q, 'nome', 'asc').subscribe({
      next: (res) => this.results.set(res.data),
    });
  }
}
