import { ANASTASIMATARION_ROUTE } from '../../anastasimatarion/anastasimatarion-route';
import { lessonScreen } from '../../learning/lesson-screens';

/** `TileAccent`: the colour family of a tile's badge. */
export type TileAccent = 'gold' | 'blue' | 'purple' | 'orange' | 'green' | 'brown';

export interface HomeTile {
  readonly id: string;
  /** String keys. */
  readonly title: string;
  readonly subtitle: string;
  /** The native tile's Material icon, by its `ion-icon` name (`theme/material-icons.ts`). */
  readonly icon: string;
  readonly accent: TileAccent;
  /** Null: its screen comes in a later subtask, and the tile says «σύντομα». */
  readonly route: string | null;
}

export interface HomeSection {
  readonly title: string;
  readonly subtitle?: string;
  /** `HomeInfo.QuantityVoices`: the quantity characters' explainer card, under the header. */
  readonly quantityInfo?: boolean;
  readonly tiles: readonly HomeTile[];
}

/** A lesson's tile: its title and page from `LESSON_SCREENS`, as the native `lessonTile`. */
function lessonTile(id: string, subtitle: string, icon: string, accent: TileAccent): HomeTile {
  const { title, route } = lessonScreen(id);
  return { id, title, subtitle, icon, accent, route };
}

/**
 * The six sections of the native home (`MainActivity.buildHomeSections`, ClickUp 1amndjntq9b), in teaching order:
 * that order is the beginner's path.
 */
export const HOME_SECTIONS: readonly HomeSection[] = [
  {
    title: 'home_section_phthongs',
    subtitle: 'home_section_phthongs_sub',
    tiles: [
      lessonTile('phthongs_names', 'home_tile_phthongs_names_sub', 'md-music-note', 'gold'),
      lessonTile('duotrioquatro', 'home_tile_duotrioquatro_sub', 'md-timer', 'gold'),
    ],
  },
  {
    title: 'quantity_characters',
    quantityInfo: true,
    tiles: [
      lessonTile('ascents', 'home_tile_ascents_sub', 'md-trending-up', 'blue'),
      lessonTile('descents', 'home_tile_descents_sub', 'md-trending-down', 'blue'),
      lessonTile('climbing_compositions', 'home_tile_climbing_sub', 'md-stairs', 'blue'),
    ],
  },
  {
    title: 'characters',
    subtitle: 'home_section_characters_sub',
    tiles: [
      lessonTile('quality', 'home_tile_quality_sub', 'md-auto-awesome', 'purple'),
      lessonTile('time', 'home_tile_time_sub', 'md-schedule', 'purple'),
    ],
  },
  {
    title: 'home_section_testimonies_modes',
    tiles: [
      lessonTile('testimonies', 'home_tile_testimonies_sub', 'md-menu-book', 'brown'),
      lessonTile('eight_modes', 'home_tile_eight_modes_sub', 'md-library-music', 'brown'),
    ],
  },
  {
    title: 'home_section_practice',
    subtitle: 'home_section_practice_sub',
    tiles: [
      tool(
        'melody_trainer',
        'melody_trainer_open',
        'home_tile_melody_trainer_sub',
        'md-graphic-eq',
        'green',
        '/melody-trainer',
      ),
      tool('ear_trainer', 'ear_trainer_title', 'home_tile_ear_trainer_sub', 'md-hearing', 'green', '/ear-trainer'),
      tool(
        'calendar',
        'weekly_mode_calendar_open',
        'home_tile_calendar_sub',
        'md-calendar-month',
        'green',
        '/calendar',
      ),
      tool('recordings', 'recordings_open', 'home_tile_recordings_sub', 'md-mic', 'orange', '/recordings'),
      tool(
        'anastasimatarion',
        'anastasimatarion_title',
        'home_tile_anastasimatarion_sub',
        'md-library-music',
        'gold',
        ANASTASIMATARION_ROUTE,
      ),
      tool('lectern', 'lectern_title', 'home_tile_lectern_sub', 'md-auto-stories', 'brown', '/lectern'),
      tool('notes', 'notes_open', 'home_tile_notes_sub', 'md-edit-note', 'orange', '/notes'),
    ],
  },
  {
    title: 'settings_button',
    tiles: [tool('settings', 'settings_button', 'home_tile_settings_sub', 'md-settings', 'brown', '/settings')],
  },
];

function tool(
  id: string,
  title: string,
  subtitle: string,
  icon: string,
  accent: TileAccent,
  route: string | null = null,
): HomeTile {
  return { id, title, subtitle, icon, accent, route };
}

/** The tile [id] of [sections], or null. */
export function homeTile(sections: readonly HomeSection[], id: string): HomeTile | null {
  for (const section of sections) {
    const tile = section.tiles.find((t) => t.id === id);
    if (tile) return tile;
  }
  return null;
}
