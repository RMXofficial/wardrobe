import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Api } from '../api';

@Component({
  selector: 'more-page',
  imports: [RouterLink],
  template: `
    <div class="page">
      <header class="page-head"><h1>More</h1></header>
      <nav class="stack">
        @for (l of links; track l.path) {
          <a class="card row link" [routerLink]="l.path">
            <span class="ico">{{ l.icon }}</span>
            <span class="spacer"><strong>{{ l.title }}</strong><br /><span class="muted small">{{ l.text }}</span></span>
            <span class="muted">›</span>
          </a>
        }
      </nav>
      <p class="muted small section">
        {{ api.user()?.name || api.user()?.email }} · AI: {{ api.health()?.ai?.ai ? api.health()?.ai?.provider + ' · ' + api.health()?.ai?.model : 'smart rules' }}
      </p>
    </div>
  `,
  styles: `.link { text-decoration: none; gap: 14px; } .ico { font-size: 26px; }`,
})
export class MorePage {
  api = inject(Api);
  links = [
    { path: '/trip', icon: '🧳', title: 'Trip packer', text: 'Capsule packing list for any destination' },
    { path: '/stats', icon: '📊', title: 'Insights', text: 'Cost per wear, palette, unworn pieces' },
    { path: '/history', icon: '📅', title: 'Wear history', text: 'Calendar of what you wore' },
    { path: '/settings', icon: '⚙️', title: 'Settings', text: 'Style profile, location, AI status' },
  ];
}
