import { Directive, ElementRef, effect, inject, input } from '@angular/core';

/**
 * What a screen reader says for an `ion-range`'s value: Ionic's knob, the `role="slider"` element in its shadow root,
 * carries only the bare number (`aria-valuenow`) and inherits no `aria-valuetext` from the host. This sets it on the
 * knob itself, as the native slider's text says it («+4 μόρια», «0 μόρια (προεπιλογή)»). Ionic's render leaves an
 * attribute it does not manage in place.
 */
@Directive({
  selector: 'ion-range[appRangeValueText]',
  standalone: true,
})
export class RangeValueTextDirective {
  readonly appRangeValueText = input.required<string>();

  private readonly host = inject<ElementRef<HTMLElement & { componentOnReady?: () => Promise<unknown> }>>(ElementRef);

  constructor() {
    effect(() => {
      const text = this.appRangeValueText();
      const range = this.host.nativeElement;
      void (range.componentOnReady?.() ?? Promise.resolve()).then(() => {
        range.shadowRoot
          ?.querySelectorAll('[role="slider"]')
          .forEach((knob) => knob.setAttribute('aria-valuetext', text));
      });
    });
  }
}
