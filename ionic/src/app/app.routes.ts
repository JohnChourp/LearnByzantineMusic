import type { Routes } from '@angular/router';

import { pocRoutes } from './poc.routes';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/home/home.page').then((m) => m.HomePage),
  },
  {
    // A theory page under «8 Ήχοι» (ClickUp 1amndjntq9b): ?path= is the trail that led here, ?q= the search.
    path: 'theory/:key',
    loadComponent: () => import('./pages/theory-topic/theory-topic.page').then((m) => m.TheoryTopicPage),
  },
  {
    // The lessons of the theory (ClickUp 1amndjntq9b), each the page of a home tile.
    path: 'lessons/phthongs-names',
    loadComponent: () => import('./pages/lessons/phthongs-names/phthongs-names.page').then((m) => m.PhthongsNamesPage),
  },
  {
    path: 'lessons/testimonies',
    loadComponent: () => import('./pages/lessons/testimonies/testimonies.page').then((m) => m.TestimoniesPage),
  },
  {
    path: 'lessons/quality',
    loadComponent: () => import('./pages/lessons/quality/quality.page').then((m) => m.QualityPage),
  },
  {
    path: 'lessons/ascents',
    loadComponent: () => import('./pages/lessons/intervals/intervals.page').then((m) => m.IntervalsPage),
    data: { direction: 'UP' },
  },
  {
    path: 'lessons/descents',
    loadComponent: () => import('./pages/lessons/intervals/intervals.page').then((m) => m.IntervalsPage),
    data: { direction: 'DOWN' },
  },
  {
    path: 'lessons/climbing-compositions',
    loadComponent: () => import('./pages/lessons/climbing/climbing.page').then((m) => m.ClimbingPage),
  },
  {
    path: 'lessons/time',
    loadComponent: () => import('./pages/lessons/time/time.page').then((m) => m.TimePage),
  },
  {
    path: 'lessons/duotrioquatro',
    loadComponent: () => import('./pages/lessons/duotrioquatro/duotrioquatro.page').then((m) => m.DuotrioquatroPage),
  },
  {
    // «8 Ήχοι»; `?mode=<key>` opens it on that mode for this opening only.
    path: 'lessons/eight-modes',
    loadComponent: () => import('./pages/eight-modes/eight-modes.page').then((m) => m.EightModesPage),
  },
  {
    // «Πηγή της θεωρίας» (ClickUp 1amndjnwycv): the book, from «Ρυθμίσεις» and the line under every page of theory.
    path: 'theory-source',
    loadComponent: () => import('./pages/theory-source/theory-source.page').then((m) => m.TheorySourcePage),
  },
  {
    // «Ρυθμίσεις Εφαρμογής» (ClickUp 1amndjntq9f).
    path: 'settings',
    loadComponent: () => import('./pages/settings/settings.page').then((m) => m.SettingsPage),
  },
  {
    // «Μάντεψε τον ήχο» (ClickUp 1amndjntq9c).
    path: 'ear-trainer',
    loadComponent: () => import('./pages/ear-trainer/ear-trainer.page').then((m) => m.EarTrainerPage),
  },
  {
    // «Γυμναστής Μελωδίας» (ClickUp 1amndjntq9c).
    path: 'melody-trainer',
    loadComponent: () => import('./pages/melody-trainer/melody-trainer.page').then((m) => m.MelodyTrainerPage),
  },
  {
    // «Πεντάλεπτο της ημέρας» (ClickUp 1amndjntq9c).
    path: 'daily-practice',
    loadComponent: () => import('./pages/daily-practice/daily-practice.page').then((m) => m.DailyPracticePage),
  },
  {
    // «Ιστορικό εξάσκησης» (ClickUp 1amndjntq9c).
    path: 'practice-history',
    loadComponent: () => import('./pages/practice-history/practice-history.page').then((m) => m.PracticeHistoryPage),
  },
  {
    // «Ημερολόγιο Ήχου Εβδομάδας» (ClickUp 1amndjntq9d).
    path: 'calendar',
    loadComponent: () => import('./pages/calendar/calendar.page').then((m) => m.CalendarPage),
  },
  {
    // «Κείμενο αναγνώσματος» (ClickUp 1amndjntq9d): ?id= the reading and ?date= its day, as the calendar opens it.
    path: 'calendar/reading',
    loadComponent: () => import('./pages/reading-text/reading-text.page').then((m) => m.ReadingTextPage),
  },
  {
    // «Αναστασιματάριο» (ClickUp 1amndjntq9d): ?mode= the mode to open, as the calendar asks for the selected week's.
    path: 'anastasimatarion',
    loadComponent: () => import('./pages/anastasimatarion/anastasimatarion.page').then((m) => m.AnastasimatarionPage),
  },
  {
    // One hymn of it: ?mode= its mode's key and ?code= its code.
    path: 'anastasimatarion/hymn',
    loadComponent: () => import('./pages/hymn/hymn.page').then((m) => m.HymnPage),
  },
  {
    // «Σημειώσεις» (ClickUp 1amndjntq9e).
    path: 'notes',
    loadComponent: () => import('./pages/notes/notes.page').then((m) => m.NotesPage),
  },
  {
    // «Ψηφιακό αναλόγιο» (ClickUp 1amndjntq9e): the library of the user's own PDFs.
    path: 'lectern',
    loadComponent: () => import('./pages/lectern/lectern.page').then((m) => m.LecternPage),
  },
  {
    // One PDF of it: ?uri= and ?title=.
    path: 'lectern/reader',
    loadComponent: () => import('./pages/lectern-reader/lectern-reader.page').then((m) => m.LecternReaderPage),
  },
  {
    // The look of subtask 04 (ClickUp 1amndjntq98) in one page, to set beside the native app.
    path: 'showcase',
    loadComponent: () => import('./pages/showcase/showcase.page').then((m) => m.ShowcasePage),
  },
  {
    // «Ηχογραφήσεις» (ClickUp 1amndjntq9a); a hymn opens it with ?folder=&matchPrefix=&label=.
    path: 'recordings',
    loadComponent: () => import('./pages/recordings/recordings.page').then((m) => m.RecordingsPage),
  },
  {
    // «Διαχείριση ηχογραφήσεων» (ClickUp 1amndjntq9a, PR 3): the picked folder, from the index.
    path: 'recordings/manage',
    loadComponent: () =>
      import('./pages/recordings-manager/recordings-manager.page').then((m) => m.RecordingsManagerPage),
  },
  {
    // «Ανάλυση φθόγγων» (ClickUp 1amndjntq9a, PR 4b): `uri`, `rootUri` and `name` say which recording; `context` and
    // `mode`, the settings it shares and the mode it opens on.
    path: 'recordings/analysis',
    loadComponent: () =>
      import('./pages/recording-analysis/recording-analysis.page').then((m) => m.RecordingAnalysisPage),
  },
  ...pocRoutes,
  {
    path: '**',
    redirectTo: '',
  },
];
