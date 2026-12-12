import { ChangeDetectionStrategy, Component, computed, inject, OnInit, signal } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { AdminApiService } from '../../core/api/admin-api.service';
import {
  UserGrowthGranularity,
  UserGrowthPoint,
  UserGrowthResponse,
} from '../../shared/models/admin.model';

interface KpiCard {
  key: UserGrowthGranularity;
  label: string;
  current: number;
  deltaPct: number | null;
}

const GRANULARITIES: { value: UserGrowthGranularity; label: string; title: string }[] = [
  { value: 'day', label: 'Giorno', title: 'Nuovi utenti al giorno · ultimi 30 giorni' },
  { value: 'week', label: 'Settimana', title: 'Nuovi utenti a settimana · ultime 12 settimane' },
  { value: 'month', label: 'Mese', title: 'Nuovi utenti al mese · ultimi 12 mesi' },
  { value: 'year', label: 'Anno', title: 'Nuovi utenti all’anno' },
];

const KPI_LABELS: Record<UserGrowthGranularity, string> = {
  day: 'Ultime 24h',
  week: 'Ultimi 7 giorni',
  month: 'Ultimi 30 giorni',
  year: 'Ultimi 365 giorni',
};

@Component({
  selector: 'app-user-growth',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  providers: [DatePipe],
  styles: [`
    .bar { background: var(--accent-light); border-radius: 4px 4px 0 0; transition: opacity .1s; }
    .bars:hover .bar { opacity: .45; }
    .bars .col:hover .bar { opacity: 1; }
    .grid-line { border-top: 1px dashed var(--border); }
    .tooltip { background: var(--bg3); border: 1px solid var(--border); box-shadow: var(--shadow-card); }
    .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  `],
  template: `
    <section class="space-y-4">
      <h2 class="text-lg font-semibold text-gray-900">Utenti</h2>

      <!-- KPI -->
      <div class="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div class="card p-5 col-span-2 lg:col-span-1">
          <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">Utenti totali</p>
          <p class="text-3xl font-bold mt-1 text-gray-900">{{ data()?.summary?.total ?? '—' }}</p>
        </div>
        @for (k of kpis(); track k.key) {
          <div class="card p-5">
            <p class="text-xs font-medium text-gray-500 uppercase tracking-wide">{{ k.label }}</p>
            <p class="text-2xl font-bold mt-1 text-gray-900">+{{ k.current }}</p>
            @if (k.deltaPct === null) {
              <p class="text-xs mt-1 text-gray-500">nessun dato precedente</p>
            } @else {
              <p class="text-xs mt-1 font-medium" [class]="k.deltaPct >= 0 ? 'text-emerald-600' : 'text-red-600'">
                {{ k.deltaPct >= 0 ? '▲' : '▼' }} {{ k.deltaPct >= 0 ? '+' : '' }}{{ k.deltaPct }}%
                <span class="text-gray-500 font-normal">vs periodo prec.</span>
              </p>
            }
          </div>
        }
      </div>

      <!-- Chart -->
      <div class="card p-5 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <p class="text-sm font-medium text-gray-900">{{ chartTitle() }}</p>
          <div class="flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
            @for (g of granularities; track g.value) {
              <button
                (click)="setGranularity(g.value)"
                [class]="granularity() === g.value
                  ? 'px-3 py-1 rounded-md bg-white shadow-sm text-xs font-medium text-gray-900'
                  : 'px-3 py-1 rounded-md text-xs text-gray-500 hover:text-gray-700'"
              >{{ g.label }}</button>
            }
          </div>
        </div>

        @if (loading()) {
          <div class="h-48 bg-gray-200 rounded animate-pulse"></div>
        } @else if (series().length === 0) {
          <p class="text-sm text-gray-500 py-12 text-center">Nessun dato disponibile</p>
        } @else {
          <div class="relative">
            <!-- y reference: max value -->
            <div class="absolute inset-x-0 top-0 grid-line"></div>
            <span class="absolute -top-2 right-0 text-[10px] font-mono text-gray-500 px-1" style="background:var(--bg2)">{{ maxValue() }}</span>

            <div class="bars flex items-end h-48 gap-[2px] border-b border-gray-200" (mouseleave)="hovered.set(null)">
              @for (p of series(); track p.bucket; let i = $index) {
                <div class="col flex-1 h-full flex items-end cursor-default"
                     (mouseenter)="hovered.set(i)" (click)="hovered.set(i)">
                  <div class="bar w-full" [style.height.%]="barHeight(p)" [style.min-height.px]="p.new_users > 0 ? 2 : 0"></div>
                </div>
              }
            </div>

            @if (hoveredPoint(); as hp) {
              <div class="tooltip absolute -top-2 z-10 rounded-lg px-3 py-2 text-xs pointer-events-none whitespace-nowrap"
                   [style.left.%]="tooltipLeft()" style="transform: translate(-50%, -100%)">
                <div class="font-medium text-gray-900">{{ bucketLabel(hp.bucket) }}</div>
                <div class="text-gray-700">Nuovi: <span class="font-mono text-gray-900">{{ hp.new_users }}</span></div>
                <div class="text-gray-700">Totale: <span class="font-mono text-gray-900">{{ hp.cumulative }}</span></div>
              </div>
            }

            <div class="flex justify-between mt-1 text-[10px] font-mono text-gray-500">
              <span>{{ bucketLabel(series()[0].bucket) }}</span>
              @if (series().length > 2) {
                <span>{{ bucketLabel(series()[midIndex()].bucket) }}</span>
              }
              <span>{{ bucketLabel(series()[series().length - 1].bucket) }}</span>
            </div>
          </div>

          <!-- accessible table view -->
          <table class="sr-only">
            <caption>{{ chartTitle() }}</caption>
            <tr><th>Periodo</th><th>Nuovi utenti</th><th>Totale</th></tr>
            @for (p of series(); track p.bucket) {
              <tr><td>{{ bucketLabel(p.bucket) }}</td><td>{{ p.new_users }}</td><td>{{ p.cumulative }}</td></tr>
            }
          </table>
        }
      </div>
    </section>
  `,
})
export class UserGrowthComponent implements OnInit {
  private readonly api = inject(AdminApiService);
  private readonly datePipe = inject(DatePipe);

  readonly granularities = GRANULARITIES;
  readonly granularity = signal<UserGrowthGranularity>('day');
  readonly data = signal<UserGrowthResponse | null>(null);
  readonly loading = signal(true);
  readonly hovered = signal<number | null>(null);

  readonly series = computed(() => this.data()?.series ?? []);
  readonly maxValue = computed(() => Math.max(1, ...this.series().map((p) => p.new_users)));
  readonly midIndex = computed(() => Math.floor((this.series().length - 1) / 2));
  readonly chartTitle = computed(
    () => GRANULARITIES.find((g) => g.value === this.granularity())?.title ?? ''
  );
  readonly hoveredPoint = computed(() => {
    const i = this.hovered();
    return i === null ? null : (this.series()[i] ?? null);
  });
  readonly tooltipLeft = computed(() => {
    const i = this.hovered() ?? 0;
    const n = this.series().length || 1;
    // keep the tooltip inside the card at the edges
    return Math.min(88, Math.max(12, ((i + 0.5) / n) * 100));
  });

  readonly kpis = computed<KpiCard[]>(() => {
    const periods = this.data()?.summary.periods;
    if (!periods) return [];
    return (Object.keys(KPI_LABELS) as UserGrowthGranularity[]).map((key) => {
      const { current, previous } = periods[key];
      return {
        key,
        label: KPI_LABELS[key],
        current,
        deltaPct: previous > 0 ? Math.round(((current - previous) / previous) * 100) : null,
      };
    });
  });

  ngOnInit(): void {
    this.load();
  }

  setGranularity(g: UserGrowthGranularity): void {
    if (g === this.granularity()) return;
    this.granularity.set(g);
    this.load();
  }

  barHeight(p: UserGrowthPoint): number {
    return (p.new_users / this.maxValue()) * 100;
  }

  bucketLabel(bucket: string): string {
    const format: Record<UserGrowthGranularity, string> = {
      day: 'dd/MM',
      week: "'sett.' dd/MM",
      month: 'MMM yy',
      year: 'yyyy',
    };
    return this.datePipe.transform(bucket, format[this.data()?.granularity ?? this.granularity()]) ?? bucket;
  }

  private load(): void {
    this.loading.set(true);
    this.hovered.set(null);
    this.api.getUserGrowth(this.granularity()).subscribe({
      next: (res) => {
        this.data.set(res);
        this.loading.set(false);
      },
      error: () => this.loading.set(false),
    });
  }
}
