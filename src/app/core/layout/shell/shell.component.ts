import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NavigationEnd, Router, RouterModule, RouterLinkActive } from '@angular/router';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { filter, map, startWith } from 'rxjs';
import { AuthService } from '../../auth/auth.service';

interface NavItem {
  path: string;
  label: string;
  icon: string;
}

@Component({
  selector: 'app-shell',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterModule, RouterLinkActive],
  host: { '(document:keydown.escape)': 'menuOpen.set(false)' },
  styles: [`
    :host { display: contents; }
    aside { background: var(--bg2); border-right: 1px solid var(--border); }
    .nav-link { color: var(--text-dim); transition: all 0.15s; }
    .nav-link:hover { background: rgba(18,104,105,0.08); color: var(--text); }
    .nav-link.active { background: rgba(18,104,105,0.15); color: var(--accent-light); border-left: 2px solid var(--accent); }
    .logo-box { background: var(--accent); box-shadow: 0 0 16px var(--glow); }
    .user-area { border-top: 1px solid var(--border); }
    header { background: var(--bg2); border-bottom: 1px solid var(--border); }
    .mobile-menu { background: var(--bg2); border-bottom: 1px solid var(--border); box-shadow: 0 12px 32px rgba(0,0,0,.5); }
    .backdrop { background: rgba(0,0,0,.55); }
    main { background: var(--bg); }
    .eyebrow { font-family: 'Space Mono', monospace; font-size: 9px; color: var(--text-muted); letter-spacing: 2px; text-transform: uppercase; }
  `],
  template: `
    <div class="flex h-screen overflow-hidden" style="background:var(--bg)">

      <!-- Sidebar desktop -->
      <aside class="hidden md:flex flex-col w-56 shrink-0">
        <!-- Logo -->
        <div class="flex items-center gap-3 px-4 py-4" style="border-bottom:1px solid var(--border)">
          <img src="PKour Logo royal teal.png" alt="PKour" class="h-8 w-auto" />
          <div class="eyebrow" style="margin-top:2px">MANAGER</div>
        </div>

        <!-- Nav -->
        <nav class="flex-1 px-2 py-4 space-y-0.5 overflow-y-auto">
          @for (item of navItems; track item.path) {
            <a
              [routerLink]="item.path"
              routerLinkActive="active"
              [routerLinkActiveOptions]="{ exact: item.path === 'dashboard' }"
              class="nav-link flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium"
            >
              <span class="text-base leading-none w-5 text-center">{{ item.icon }}</span>
              <span>{{ item.label }}</span>
            </a>
          }
        </nav>

        <!-- User -->
        <div class="user-area px-3 py-4">
          <div class="flex items-center gap-3 px-3 py-2 rounded-lg">
            <div class="w-8 h-8 rounded-full flex items-center justify-center font-semibold text-xs shrink-0"
                 style="background:rgba(18,104,105,0.2);color:var(--accent-light);border:1px solid rgba(18,104,105,0.3)">
              {{ userInitial() }}
            </div>
            <div class="flex-1 min-w-0">
              <div class="text-xs font-medium truncate" style="color:var(--text-dim)">{{ auth.currentUser()?.email }}</div>
            </div>
            <button (click)="logout()" class="transition-colors" style="color:var(--text-muted)"
                    onmouseenter="this.style.color='#f87171'" onmouseleave="this.style.color='var(--text-muted)'"
                    title="Logout">
              <svg class="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1"/>
              </svg>
            </button>
          </div>
        </div>
      </aside>

      <!-- Main content -->
      <div class="flex-1 flex flex-col overflow-hidden">
        <!-- Mobile header + dropdown menu -->
        <div class="md:hidden relative z-40">
          <header class="flex items-center justify-between gap-3 px-4 py-3">
            <div class="flex items-center gap-2 min-w-0">
              <img src="PKour Logo royal teal.png" alt="PKour" class="h-7 w-auto shrink-0" />
              <span class="text-sm font-medium truncate" style="color:var(--text)">
                {{ currentItem()?.icon }} {{ currentItem()?.label }}
              </span>
            </div>
            <button type="button" (click)="toggleMenu()" class="p-1.5 rounded-lg" style="color:var(--text-dim)"
                    [attr.aria-expanded]="menuOpen()" aria-controls="mobile-menu"
                    [attr.aria-label]="menuOpen() ? 'Chiudi menu' : 'Apri menu'">
              @if (menuOpen()) {
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12"/>
                </svg>
              } @else {
                <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 6h16M4 12h16M4 18h16"/>
                </svg>
              }
            </button>
          </header>

          @if (menuOpen()) {
            <div class="backdrop fixed inset-0 top-[52px]" (click)="menuOpen.set(false)"></div>
            <nav id="mobile-menu" class="mobile-menu absolute inset-x-0 top-full max-h-[75vh] overflow-y-auto px-2 py-2">
              <div class="grid grid-cols-2 gap-0.5">
                @for (item of navItems; track item.path) {
                  <a
                    [routerLink]="item.path"
                    routerLinkActive="active"
                    [routerLinkActiveOptions]="{ exact: item.path === 'dashboard' }"
                    (click)="menuOpen.set(false)"
                    class="nav-link flex items-center gap-3 px-3 py-3 rounded-lg text-sm font-medium"
                  >
                    <span class="text-base leading-none w-5 text-center">{{ item.icon }}</span>
                    <span>{{ item.label }}</span>
                  </a>
                }
              </div>
              <div class="user-area mt-2 pt-2 flex items-center justify-between gap-3 px-3">
                <span class="text-xs truncate" style="color:var(--text-dim)">{{ auth.currentUser()?.email }}</span>
                <button type="button" (click)="logout()" class="btn-ghost !px-2 !py-1 text-xs">Logout</button>
              </div>
            </nav>
          }
        </div>

        <!-- Page content -->
        <main class="flex-1 overflow-y-auto">
          <router-outlet />
        </main>

      </div>
    </div>
  `,
})
export class ShellComponent {
  readonly auth = inject(AuthService);

  private readonly router = inject(Router);

  readonly navItems: NavItem[] = [
    { path: 'dashboard', label: 'Dashboard', icon: '🏠' },
    { path: 'spots', label: 'Spot', icon: '📍' },
    { path: 'events', label: 'Eventi', icon: '📅' },
    { path: 'jams', label: 'Jam', icon: '🤝' },
    { path: 'reviews', label: 'Recensioni', icon: '⭐' },
    { path: 'reports', label: 'Segnalazioni', icon: '🚩' },
    { path: 'bugs', label: 'Bug', icon: '🐛' },
    { path: 'bans', label: 'Ban', icon: '⛔' },
    { path: 'spot-status', label: 'Stato spot', icon: '⚠️' },
    { path: 'photos', label: 'Foto', icon: '📷' },
    { path: 'tricks', label: 'Tricks', icon: '🛹' },
  ];

  readonly menuOpen = signal(false);

  private readonly url = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map((e) => e.urlAfterRedirects),
      startWith(this.router.url)
    ),
    { initialValue: this.router.url }
  );

  /** Nav item matching the first URL segment (e.g. /events/new → Eventi). */
  readonly currentItem = computed(() => {
    const segment = this.url().split(/[/?#]/).filter(Boolean)[0] ?? 'dashboard';
    return this.navItems.find((i) => i.path === segment) ?? null;
  });

  constructor() {
    // Close the dropdown on any navigation (back button, programmatic, link).
    this.router.events
      .pipe(filter((e) => e instanceof NavigationEnd), takeUntilDestroyed())
      .subscribe(() => this.menuOpen.set(false));
  }

  toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  readonly userInitial = () => {
    const email = this.auth.currentUser()?.email ?? '';
    return email.charAt(0).toUpperCase();
  };

  logout(): void {
    this.auth.logout().subscribe();
  }
}
