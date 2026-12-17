import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, type OnDestroy, computed, inject, signal } from '@angular/core';
import { IonContent, IonIcon, IonRippleEffect } from '@ionic/angular';
import { TranslocoPipe } from '@jsverse/transloco';

import { BackgroundIson } from '../../audio/background-ison';
import { EarTrainerPlayer } from '../../eartrainer/ear-trainer-player';
import { EarTrainerPrefs } from '../../eartrainer/ear-trainer-prefs';
import { LessonHeroComponent } from '../../lessons/lesson-hero.component';
import {
  DEFAULT_EAR_TRAINER_LEVEL,
  EAR_TRAINER_LEVELS,
  type EarTrainerLevel,
  nextEarTrainerMode,
  phraseMoriaFromBase,
} from '../../logic/eartrainer/ear-trainer';
import {
  CHROA_ANSWERS,
  type ChroaAnswer,
  EMPTY_CHROA_SCORES,
  chroaAnswerMoves,
  chroaScoreOf,
  nextChroaQuestion,
  recordChroaAnswer,
} from '../../logic/eartrainer/ear-trainer-chroa';
import {
  EMPTY_EAR_TRAINER_SCORES,
  type ModeScore,
  recordAnswer,
  scoreOf,
} from '../../logic/eartrainer/ear-trainer-scores';
import { signedMoria } from '../../logic/modes/chroai';
import { EIGHT_MODES, genusAccent } from '../../logic/modes/eight-modes';
import { isonBase, isonDominants } from '../../logic/modes/ison-drone';
import { scaleOf } from '../../logic/modes/scales';
import type { Mode } from '../../logic/music/mode';
import { modeNameKey } from '../../logic/music/mode-resources';
import { registerMaterialIcons } from '../../theme/material-icons';

const LEVEL_LABELS: Readonly<Record<EarTrainerLevel['name'], string>> = {
  KYRIOI: 'ear_trainer_level_kyrioi',
  ALL: 'ear_trainer_level_all',
  ALL_WITHOUT_ISON: 'ear_trainer_level_all_without_ison',
};

/** The two exercises: the ήχος, as the native app, and the χρόα (ClickUp 1amndjnu39p). Not stored: the page opens on the ήχος. */
export type EarTrainerExercise = 'mode' | 'chroa';

const CHROA_LABELS: Readonly<Record<ChroaAnswer, string>> = {
  NONE: 'chroa_none',
  ZYGOS: 'chroa_zygos',
  KLITON: 'chroa_kliton',
  SPATHI: 'chroa_spathi',
};

/** What an answer of the χρόα exercise moves on the Α΄ ήχος: «Πα +6, Γα +8», empty for «Καμία». */
export function chroaMovesText(answer: ChroaAnswer): string {
  return chroaAnswerMoves(answer)
    .map((move) => `${move.phthong.label} ${signedMoria(move.moria)}`)
    .join(', ');
}

/** Why a ήχος sounds as it does, ready for the card: the string keys and the φθόγγοι, in Greek in every language. */
export interface ModeFacts {
  readonly mode: Mode;
  readonly name: string;
  readonly genus: string;
  readonly base: string;
  /** μόρια with a true minus sign: «−20 −12 0 10 18 30». */
  readonly moria: string;
  readonly dominants: string;
}

export function modeFacts(mode: Mode): ModeFacts {
  return {
    mode,
    name: modeNameKey(mode),
    genus: genusAccent(scaleOf(mode).genus).name,
    base: isonBase(mode).label,
    moria: phraseMoriaFromBase(mode)
      .map((value) => (value < 0 ? `−${-value}` : `${value}`))
      .join(' '),
    dominants: isonDominants(mode)
      .map((phthong) => phthong.label)
      .join(', '),
  };
}

/**
 * «Μάντεψε τον ήχο», ported from the native `EarTrainerActivity` and `EarTrainerScreen` (ClickUp 1amndjntq9c): the
 * level, the question with its answers, what the answer means, and the score of each ήχος. «Άκου» plays the asked
 * ήχος's phrase, over its ison when the level has one; an answer counts once, and only after the phrase was heard.
 * Nothing plays once the page leaves the screen, and a background ison stops before a phrase, as two isons would
 * clash.
 */
@Component({
  selector: 'app-ear-trainer',
  standalone: true,
  imports: [NgTemplateOutlet, IonContent, IonIcon, IonRippleEffect, TranslocoPipe, LessonHeroComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './ear-trainer.page.html',
  styleUrl: './ear-trainer.page.scss',
})
export class EarTrainerPage implements OnDestroy {
  private readonly prefs = inject(EarTrainerPrefs);
  private readonly player = inject(EarTrainerPlayer);
  private readonly backgroundIson = inject(BackgroundIson);

  readonly levels = EAR_TRAINER_LEVELS;
  readonly levelLabels = LEVEL_LABELS;
  readonly chroaAnswers = CHROA_ANSWERS;
  readonly chroaLabels = CHROA_LABELS;
  readonly chroaRows: readonly ChroaAnswer[][] = [CHROA_ANSWERS.slice(0, 2), CHROA_ANSWERS.slice(2)];

  readonly exercises: readonly { key: EarTrainerExercise; label: string }[] = [
    { key: 'mode', label: 'ear_trainer_exercise_mode' },
    { key: 'chroa', label: 'ear_trainer_exercise_chroa' },
  ];
  readonly exercise = signal<EarTrainerExercise>('mode');

  /** False until the saved level and scores are read: the cards show only then. */
  readonly loaded = signal(false);
  readonly level = signal(DEFAULT_EAR_TRAINER_LEVEL);
  readonly asked = signal<Mode>(DEFAULT_EAR_TRAINER_LEVEL.modes[0]);
  readonly chosen = signal<Mode | null>(null);
  /** Whether the asked ήχος has been played: only then can it be answered. */
  readonly heard = signal(false);
  /** The ήχος whose phrase sounds now. */
  readonly sounding = signal<Mode | null>(null);
  readonly scores = signal(EMPTY_EAR_TRAINER_SCORES);
  /** The answer card's facts: the asked ήχος's, and the chosen one's when it is another. */
  readonly askedFacts = computed(() => modeFacts(this.asked()));
  readonly chosenFacts = computed(() => {
    const chosen = this.chosen();
    return chosen === null || chosen.name === this.asked().name ? null : modeFacts(chosen);
  });

  /** «Ποια χρόα ακούς;»: the asked answer, the learner's, whether it was heard, what sounds, and the scores. */
  readonly chroaAsked = signal<ChroaAnswer>(nextChroaQuestion(null));
  readonly chroaChosen = signal<ChroaAnswer | null>(null);
  readonly chroaHeard = signal(false);
  readonly chroaSounding = signal<ChroaAnswer | null>(null);
  readonly chroaScores = signal(EMPTY_CHROA_SCORES);

  /** Whether the saved scores were read: an answer is saved only then, so it never writes over scores unread. */
  private scoresRead = false;
  private chroaScoresRead = false;

  private readonly visibilityChanged = (): void => {
    // Home, another app, the power button: the phrase stops, nothing sounds in the background.
    if (document.visibilityState === 'hidden') this.stopPlayback();
  };

  constructor() {
    registerMaterialIcons();
    document.addEventListener('visibilitychange', this.visibilityChanged);
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [level, scores] = await Promise.all([this.prefs.level(), this.prefs.scores()]);
      this.level.set(level);
      this.scores.set(scores);
      this.scoresRead = true;
    } catch (error) {
      // The page still works, from the first level and no scores, and keeps its answers to itself.
      console.error('The ear trainer could not read what it keeps.', error);
    }
    try {
      // Apart from the ήχος scores: if only these cannot be read, only these are lost.
      this.chroaScores.set(await this.prefs.chroaScores());
      this.chroaScoresRead = true;
    } catch (error) {
      console.error('The ear trainer could not read the χρόα scores.', error);
    }
    this.asked.set(nextEarTrainerMode(this.level(), null));
    this.loaded.set(true);
  }

  ionViewWillLeave(): void {
    this.stopPlayback();
  }

  ngOnDestroy(): void {
    document.removeEventListener('visibilitychange', this.visibilityChanged);
    this.stopPlayback();
  }

  /** The 8 Ήχοι selector's short name of [mode], which fits a button two to a row. */
  shortName(mode: Mode): string {
    return EIGHT_MODES.find((row) => row.mode.name === mode.name)!.selectorName;
  }

  /** The level's ήχοι, two to a row. */
  rows(level: EarTrainerLevel): Mode[][] {
    const rows: Mode[][] = [];
    for (let i = 0; i < level.modes.length; i += 2) rows.push(level.modes.slice(i, i + 2));
    return rows;
  }

  name(mode: Mode): string {
    return modeNameKey(mode);
  }

  score(mode: Mode): ModeScore {
    return scoreOf(this.scores(), mode);
  }

  isSounding(mode: Mode): boolean {
    return this.sounding()?.name === mode.name;
  }

  /** Plays [mode]'s phrase: the question, or after an answer either of the two ήχοι compared. */
  play(mode: Mode): void {
    if (this.backgroundIson.playing() !== null) this.backgroundIson.stop();
    if (mode.name === this.asked().name) this.heard.set(true);
    this.chroaSounding.set(null);
    this.sounding.set(mode);
    void this.player.play(mode, this.level().withIson, () => this.sounding.set(null));
  }

  /** Stops whatever sounds, at once. */
  stopPlayback(): void {
    this.player.stop();
    this.sounding.set(null);
    this.chroaSounding.set(null);
  }

  /** The other exercise: whatever sounds stops; each exercise keeps its own question. */
  changeExercise(exercise: EarTrainerExercise): void {
    if (exercise === this.exercise()) return;
    this.stopPlayback();
    this.exercise.set(exercise);
  }

  chroaScore(answer: ChroaAnswer): ModeScore {
    return chroaScoreOf(this.chroaScores(), answer);
  }

  chroaLabel(answer: ChroaAnswer): string {
    return CHROA_LABELS[answer];
  }

  chroaMoves(answer: ChroaAnswer): string {
    return chroaMovesText(answer);
  }

  isChroaSounding(answer: ChroaAnswer): boolean {
    return this.chroaSounding() === answer;
  }

  /** Plays the phrase with [answer]'s χρόα: the question, or after an answer either of the two compared. */
  playChroa(answer: ChroaAnswer): void {
    if (this.backgroundIson.playing() !== null) this.backgroundIson.stop();
    if (answer === this.chroaAsked()) this.chroaHeard.set(true);
    this.sounding.set(null);
    this.chroaSounding.set(answer);
    void this.player.playChroa(answer, () => this.chroaSounding.set(null));
  }

  /** The learner's χρόα answer: recorded once, for the answer that sounded. */
  answerChroa(answer: ChroaAnswer): void {
    if (this.chroaChosen() !== null || !this.chroaHeard()) return;
    const asked = this.chroaAsked();
    this.chroaChosen.set(answer);
    const scores = recordChroaAnswer(this.chroaScores(), asked, answer === asked);
    this.chroaScores.set(scores);
    if (this.chroaScoresRead) void this.prefs.saveChroaScores(scores);
  }

  nextChroaQuestion(): void {
    this.chroaAsked.set(nextChroaQuestion(this.chroaAsked()));
    this.chroaChosen.set(null);
    this.playChroa(this.chroaAsked());
  }

  /** The learner's answer to the current question: recorded once, for the ήχος that sounded. */
  answer(mode: Mode): void {
    if (this.chosen() !== null || !this.heard()) return;
    const asked = this.asked();
    this.chosen.set(mode);
    const scores = recordAnswer(this.scores(), asked, mode.name === asked.name);
    this.scores.set(scores);
    if (this.scoresRead) void this.prefs.saveScores(scores);
  }

  nextQuestion(): void {
    this.asked.set(nextEarTrainerMode(this.level(), this.asked()));
    this.chosen.set(null);
    this.play(this.asked());
  }

  /** Another level: saved, and a new question from its ήχοι, not yet played. */
  changeLevel(level: EarTrainerLevel): void {
    if (level.key === this.level().key) return;
    this.stopPlayback();
    this.level.set(level);
    void this.prefs.saveLevel(level);
    this.asked.set(nextEarTrainerMode(level, this.asked()));
    this.chosen.set(null);
    this.heard.set(false);
  }
}
