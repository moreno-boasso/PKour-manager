import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

/** App SVG icon tinted with currentColor (the app icons are drawn with a black stroke). */
@Component({
  selector: 'app-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'inline-block shrink-0',
    'aria-hidden': 'true',
    // attr.style: vendor-prefixed mask properties aren't reliable as [style.x] bindings
    '[attr.style]': 'css()',
  },
  template: '',
})
export class AppIconComponent {
  readonly src = input.required<string>();
  readonly size = input(16);
  readonly css = computed(() => {
    const mask = `url("${this.src()}") center / contain no-repeat`;
    return `width:${this.size()}px;height:${this.size()}px;background-color:currentColor;mask:${mask};-webkit-mask:${mask}`;
  });
}
