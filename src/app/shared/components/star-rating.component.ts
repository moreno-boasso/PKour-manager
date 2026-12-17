import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** 0–5 stars like the app (orange, half star when fraction is in [0.25, 0.75)) + numeric value. */
@Component({
  selector: 'app-star-rating',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .star { position: relative; display: inline-block; width: 16px; height: 16px; color: #868688; }
    .star .fill { position: absolute; inset: 0; overflow: hidden; color: #FF9800; }
    svg { width: 16px; height: 16px; display: block; }
  `],
  template: `
    <span class="inline-flex items-center gap-2" [attr.aria-label]="label()">
      <span class="inline-flex gap-1">
        @for (f of fills(); track $index) {
          <span class="star">
            <svg viewBox="0 0 24 24" fill="currentColor"><path [attr.d]="path" /></svg>
            @if (f > 0) {
              <span class="fill" [style.width.%]="f * 100">
                <svg viewBox="0 0 24 24" fill="currentColor"><path [attr.d]="path" /></svg>
              </span>
            }
          </span>
        }
      </span>
      <span class="text-sm font-mono" style="color:var(--text)">{{ value() == null ? '—' : value()!.toFixed(1) }}</span>
    </span>
  `,
})
export class StarRatingComponent {
  readonly value = input<number | null>(null);
  readonly path = 'M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3 6.1 20.6l1.3-6.6L2.5 9.4l6.6-.8z';

  readonly fills = computed(() => {
    const v = Math.max(0, Math.min(5, this.value() ?? 0));
    return [0, 1, 2, 3, 4].map((i) => {
      const frac = v - i;
      if (frac >= 0.75) return 1;
      if (frac >= 0.25) return 0.5;
      return 0;
    });
  });

  readonly label = computed(() => (this.value() == null ? 'Nessuna valutazione' : `${this.value()!.toFixed(1)} su 5`));
}
