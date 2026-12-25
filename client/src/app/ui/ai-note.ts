import { Component, input } from '@angular/core';

/** Shows where a suggestion came from (Claude vs. rules) and any fallback warning. */
@Component({
  selector: 'ai-note',
  template: `
    @if (warning()) {
      <div class="banner">{{ warning() }}</div>
    } @else {
      <span class="badge" [class.accent]="source() === 'ai'">{{ source() === 'ai' ? '✨ AI stylist' : '⚙︎ Smart rules' }}</span>
    }
  `,
})
export class AiNote {
  source = input<'ai' | 'rules' | undefined>();
  warning = input<string | undefined>();
}
