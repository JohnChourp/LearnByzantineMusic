import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import {
  PHTHORAI,
  type PhthoraGroup,
  type PhthoraName,
  type PhthoraPlacement,
  phthoraNameArgs,
  phthoraSign,
} from '../../logic/modes/phthorai';
import { PHTHONG_DISPLAY, PHTHONG_NAMES, type PhthongName } from '../../logic/music/phthong';

import type { ChroaSummary } from './chroa-card.component';
import { PhthoraSignComponent } from './phthora-sign.component';

const GROUPS: readonly PhthoraGroup[] = ['diatonic', 'second', 'plagal_second', 'enharmonic'];

/**
 * «Φθορά» (ClickUp 1amndjnwyan, 06.1), under «Χρόα»: «Καμία» and the twelve φθορές that the book explains, by γένος, as one
 * radio group, each with its sign; once one is chosen, the φθόγγος it sits on, its own until another is; a line saying
 * what moved, which a screen reader hears as it changes; and «Τι είναι;» for the theory sheet. The page owns the choice.
 */
@Component({
  selector: 'app-phthora-card',
  standalone: true,
  imports: [IonIcon, IonRippleEffect, PhthoraSignComponent, TranslocoPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './phthora-card.component.html',
  styleUrls: ['./chroa-card.component.scss', './phthora-card.component.scss'],
})
export class PhthoraCardComponent {
  readonly placement = input.required<PhthoraPlacement | null>();
  readonly summary = input.required<ChroaSummary>();
  readonly chosen = output<PhthoraName | null>();
  readonly placed = output<PhthongName>();
  readonly info = output<void>();

  readonly groups = GROUPS.map((group) => ({
    group,
    options: PHTHORAI.filter((phthora) => phthora.group === group).map((phthora) => ({
      name: phthora.name,
      sign: phthoraSign(phthora.name),
      args: phthoraNameArgs(phthora),
    })),
  }));
  readonly phthongs = PHTHONG_NAMES.map((name) => ({ name, label: PHTHONG_DISPLAY[name].displayName }));

  /** The arrow keys on the φθορές, «Καμία» first. */
  step(event: KeyboardEvent, from: PhthoraName | null): void {
    const next = stepped(event, [null, ...PHTHORAI.map(({ name }) => name)], from);
    if (next !== undefined) this.chosen.emit(next);
  }

  /** The arrow keys on the φθόγγοι. */
  stepPhthong(event: KeyboardEvent, from: PhthongName): void {
    const next = stepped(event, PHTHONG_NAMES, from);
    if (next !== undefined) this.placed.emit(next);
  }
}

/**
 * The arrow keys of a radio group: the option after or before [from] in [options], round the ends, focused at once by its
 * place, as the new choice is drawn only later. Undefined for any other key.
 */
function stepped<T>(event: KeyboardEvent, options: readonly T[], from: T): T | undefined {
  const delta = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
  if (!delta) return undefined;
  event.preventDefault();
  const next = (options.indexOf(from) + delta + options.length) % options.length;
  const group = (event.currentTarget as HTMLElement).closest('[role="radiogroup"]');
  group?.querySelectorAll<HTMLElement>('[role="radio"]')[next]?.focus();
  return options[next];
}
