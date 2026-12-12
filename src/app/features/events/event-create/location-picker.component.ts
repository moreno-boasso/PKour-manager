import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import * as L from 'leaflet';
import { AdminApiService } from '../../../core/api/admin-api.service';
import { AdminSpot, CreateEventLocationInput } from '../../../shared/models/admin.model';

const DEFAULT_CENTER: L.LatLngTuple = [41.9, 12.5]; // Italia
const DEFAULT_ZOOM = 5;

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
        <input
          type="search"
          class="w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-primary outline-none"
          placeholder="Cerca uno spot esistente…"
          [ngModel]="query()"
          (ngModelChange)="onSearch($event)"
        />
        @if (results().length > 0 && query().trim()) {
          <ul class="absolute z-[1000] mt-1 w-full max-h-56 overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
            @for (spot of results(); track spot.id) {
              <li>
                <button type="button" (click)="selectSpot(spot)"
                        class="w-full text-left px-3 py-2 text-sm text-gray-900 hover:bg-gray-100">
                  📍 {{ spot.nome }} <span class="text-xs text-gray-500">{{ spot.tipo }}</span>
                </button>
              </li>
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
          <span class="text-gray-500">Clicca sulla mappa o scegli uno spot</span>
        }
        <button type="button" class="btn-ghost !px-2 !py-1 text-xs" (click)="useMyPosition()">📡 La mia posizione</button>
      </div>
    </div>
  `,
})
export class LocationPickerComponent implements AfterViewInit {
  private readonly api = inject(AdminApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');

  /** Emits the location payload (or null when nothing is selected). */
  readonly locationChange = output<CreateEventLocationInput | null>();

  readonly query = signal('');
  readonly results = signal<AdminSpot[]>([]);
  readonly selectedSpot = signal<AdminSpot | null>(null);
  readonly point = signal<{ lat: number; lon: number } | null>(null);

  private map?: L.Map;
  private pin?: L.Marker;
  private spotLayer = L.layerGroup();
  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  ngAfterViewInit(): void {
    this.map = L.map(this.mapEl().nativeElement).setView(DEFAULT_CENTER, DEFAULT_ZOOM);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; OpenStreetMap',
    }).addTo(this.map);
    this.spotLayer.addTo(this.map);

    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.selectedSpot.set(null);
      this.setPoint(e.latlng.lat, e.latlng.lng);
    });

    // The map container may be sized after first paint (lazy route / flex layout).
    setTimeout(() => this.map?.invalidateSize(), 0);
    this.loadSpots();

    this.destroyRef.onDestroy(() => {
      if (this.searchTimer) clearTimeout(this.searchTimer);
      this.map?.remove();
    });
  }

  onSearch(value: string): void {
    this.query.set(value);
    if (this.searchTimer) clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => this.loadSpots(value.trim()), 300);
  }

  selectSpot(spot: AdminSpot): void {
    this.selectedSpot.set(spot);
    this.query.set('');
    this.setPoint(spot.posizione.lat, spot.posizione.lon);
    this.map?.setView([spot.posizione.lat, spot.posizione.lon], Math.max(this.map.getZoom(), 15));
  }

  unlinkSpot(): void {
    this.selectedSpot.set(null);
    this.emit();
  }

  useMyPosition(): void {
    navigator.geolocation?.getCurrentPosition((pos) => {
      this.selectedSpot.set(null);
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
      this.locationChange.emit({ lat: p.lat, lon: p.lon, is_primary: true });
    } else {
      this.locationChange.emit(null);
    }
  }

  private loadSpots(q?: string): void {
    this.api.getSpots('approved', 100, 0, q || undefined, 'nome', 'asc').subscribe({
      next: (res) => {
        this.results.set(q ? res.data.slice(0, 20) : []);
        this.spotLayer.clearLayers();
        for (const spot of res.data) {
          L.circleMarker([spot.posizione.lat, spot.posizione.lon], SPOT_STYLE)
            .bindTooltip(spot.nome)
            .on('click', (e) => {
              L.DomEvent.stopPropagation(e);
              this.selectSpot(spot);
            })
            .addTo(this.spotLayer);
        }
      },
    });
  }
}
