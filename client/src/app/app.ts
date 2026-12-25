import { Component, inject, OnInit } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { SwUpdate } from '@angular/service-worker';
import { Api } from './api';
import { Toast } from './ui/toast';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive],
  template: `
    <main><router-outlet /></main>

    @if (api.taggingPending() > 0) {
      <div class="tagging"><span class="spinner"></span> AI is tagging {{ api.taggingPending() }} photo{{ api.taggingPending() > 1 ? 's' : '' }}…</div>
    }
    @if (toast.message(); as m) { <div class="toast" role="status">{{ m }}</div> }

    @if (api.user()) {
    <nav class="tabs">
      @for (t of tabs; track t.path) {
        <a [routerLink]="t.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: t.path === '/' }">
          <span class="ico">{{ t.icon }}</span><span>{{ t.label }}</span>
        </a>
      }
    </nav>
    }
  `,
  styles: `
    .tabs {
      position: fixed; left: 0; right: 0; bottom: 0; z-index: 40;
      display: grid; grid-template-columns: repeat(5, 1fr);
      height: calc(var(--nav-h) + var(--safe-b)); padding-bottom: var(--safe-b);
      background: color-mix(in srgb, var(--surface) 92%, transparent);
      backdrop-filter: blur(12px); border-top: 1px solid var(--line);
    }
    .tabs a {
      display: grid; place-content: center; justify-items: center; gap: 2px;
      text-decoration: none; color: var(--ink-3); font-size: 11px; font-weight: 600;
    }
    .tabs a .ico { font-size: 22px; line-height: 1; filter: grayscale(1); opacity: .7; transition: .15s; }
    .tabs a.on { color: var(--ink); }
    .tabs a.on .ico { filter: none; opacity: 1; transform: translateY(-1px); }
    .toast, .tagging {
      position: fixed; left: 50%; transform: translateX(-50%); z-index: 60;
      bottom: calc(var(--nav-h) + var(--safe-b) + 12px);
      background: var(--ink); color: var(--bg); padding: 10px 16px; border-radius: 999px;
      font-size: 14px; font-weight: 500; box-shadow: var(--shadow); white-space: nowrap;
      display: flex; gap: 8px; align-items: center;
    }
    .tagging { background: var(--accent); color: var(--accent-ink); }
    .toast { bottom: calc(var(--nav-h) + var(--safe-b) + 60px); }
  `,
})
export class App implements OnInit {
  api = inject(Api);
  toast = inject(Toast);
  private sw = inject(SwUpdate);
  tabs = [
    { path: '/', icon: '☀️', label: 'Today' },
    { path: '/closet', icon: '👕', label: 'Closet' },
    { path: '/outfits', icon: '✨', label: 'Outfits' },
    { path: '/shop', icon: '🛍️', label: 'Shop' },
    { path: '/more', icon: '☰', label: 'More' },
  ];

  async ngOnInit() {
    if (await this.api.loadMe()) await this.api.afterLogin();
    // the app is installed as a PWA: pick up a freshly deployed build instead of the cached one
    if (this.sw.isEnabled) {
      this.sw.versionUpdates.subscribe((e) => { if (e.type === 'VERSION_READY') document.location.reload(); });
      this.sw.checkForUpdate().catch(() => {});
    }
  }
}
