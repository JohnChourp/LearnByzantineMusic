import type { PhthongName } from '../music/phthong';

import type { SignDrawing, SignPiece } from './opening-testimonies';

/**
 * The testimonies that the 1881 Committee prints for the other two genera (ClickUp 1amndjnwyc3): the chromatic scale of Β΄
 * (§ 48, p. 47), the chromatic tetrachord of Πλ. Β΄ (§ 46, p. 46) and the enharmonic tetrachords and scale (§ 47–48, p. 47).
 * The letter of the φθόγγος stays, and the sign under it changes. The fifteen of § 13 are those of the diatonic scale
 * (diagram of p. 33, § 48). For the φθόγγοι that are not here the book prints none in these genera, so the app has none.
 */
export interface GenusTestimony {
  readonly phthong: PhthongName;
  /** Of the Νήτη: the letter has an accent beside it. */
  readonly high?: boolean;
  /** One of the fifteen, where the genus does not change it. */
  readonly picture?: string;
  readonly drawing?: SignDrawing;
}

export interface GenusTestimonies {
  readonly key: 'second' | 'plagal_second' | 'enharmonic';
  /** The string key of what the row is. */
  readonly name: string;
  readonly row: readonly GenusTestimony[];
}

/** A part of a testimony: the size of its ink, and its piece with the ink's top left at a place of the drawing. */
interface Part {
  readonly width: number;
  readonly height: number;
  at(x: number, y: number): SignPiece;
}

/** An outline taken from the page's own pictures, so that the letters are those of the fifteen. */
const outline = (width: number, height: number, path: string): Part => ({
  width,
  height,
  at: (x, y) => ({ path, x, y, size: 1 }),
});

/** A character of the music font, by the left, top, right and bottom of its ink at the size of 1000. */
const music = (code: number, [left, top, right, bottom]: readonly number[], size: number): Part => ({
  width: ((right - left) * size) / 1000,
  height: ((bottom - top) * size) / 1000,
  at: (x, y) => ({
    music: String.fromCodePoint(code),
    x: x - (left * size) / 1000,
    y: y - (top * size) / 1000,
    size,
  }),
});

const LETTERS = {
  NI: outline(
    102,
    131,
    'M87 2L84 0L81 3Q78 6 77 17Q77 29 74 38Q72 47 63 64L53 80L52 78Q50 77 42 49Q33 22 27 15Q20 8 18 7Q15 6 10 6Q5 7 3 11Q0 14 0 19Q1 24 3 28Q5 31 14 38Q23 44 24 47Q25 50 32 70Q38 91 39 108Q39 126 42 128L45 131L48 129Q51 128 72 101Q93 73 97 61Q102 50 102 39Q102 28 100 22Q98 16 94 10Q90 4 87 2Z',
  ),
  PA: outline(
    134,
    131,
    'M47 2Q41 0 32 2Q23 4 19 6Q15 9 10 16Q5 24 3 31Q1 38 1 47L2 56L5 55Q9 55 18 49Q26 43 31 42Q36 42 37 44Q39 45 36 61Q33 77 21 93Q10 110 10 117Q10 123 12 126Q15 128 20 130Q26 131 30 129Q34 128 37 124Q41 120 46 102Q51 85 52 68Q53 52 55 47L57 43L67 43L78 44L77 52Q77 61 78 77Q79 93 83 105Q87 118 91 123Q95 128 99 129Q103 131 111 129Q119 127 124 121Q128 114 131 104Q134 94 134 90L133 86L131 85Q128 84 118 87Q107 90 104 90Q100 89 98 86Q95 82 94 72Q93 61 94 56Q96 50 98 48Q99 46 102 45Q105 44 115 45Q126 45 129 43Q132 40 133 37Q134 35 133 23Q132 11 130 9Q128 8 91 6Q53 4 47 2Z',
  ),
  GA: outline(
    130,
    155,
    'M109 0Q102 0 97 6Q92 12 92 21Q92 30 91 32Q90 33 78 36Q66 38 46 39Q26 39 22 41Q17 43 10 43Q3 43 1 44Q0 45 0 99Q0 152 1 153Q2 155 15 155Q28 155 30 154Q32 154 34 151Q36 147 36 102L36 57L45 55Q55 52 71 52Q87 51 97 49Q107 46 113 44Q119 42 124 36Q129 31 129 20Q128 9 122 5Q116 0 109 0Z',
  ),
  DI: outline(
    145,
    159,
    'M77 1L74 0L70 7Q65 14 32 84Q0 153 0 155L1 158L2 158Q4 159 37 159Q70 159 107 158L145 157L144 153Q144 148 116 83Q88 17 84 9Q80 2 77 1ZM50 87L69 45L70 45Q72 46 88 88L105 131L100 132Q95 134 80 134Q65 133 49 133L32 133L31 131Q30 129 50 87Z',
  ),
  ZO: outline(
    170,
    154,
    'M49 0Q41 0 32 6Q24 13 19 21Q13 29 13 33L13 36L17 37Q20 38 31 34Q42 30 51 36Q61 43 73 43L85 44L85 45Q85 46 46 87Q8 128 4 133Q1 138 1 140Q1 142 6 146Q11 150 15 150Q19 151 29 142Q39 134 43 132Q47 131 52 130Q58 129 67 134Q77 138 86 144Q95 151 103 152Q111 154 126 152Q140 149 146 146Q152 142 158 135Q163 128 167 119Q170 111 170 107Q170 103 168 95Q166 88 162 85Q159 83 154 83Q149 83 141 87Q134 91 134 97Q133 104 137 109Q141 114 143 115L145 116L145 118Q145 120 140 123Q135 126 130 125Q124 123 115 116Q105 109 99 106Q93 104 80 102Q66 100 62 101L58 102L62 97Q66 91 102 55Q137 20 139 16Q141 12 141 6L140 0L133 0Q127 0 117 8Q108 15 104 16Q100 18 91 17Q83 16 70 8Q57 0 49 0Z',
  ),
} as const satisfies Partial<Record<PhthongName, Part>>;

const ACCENT = outline(
  47,
  91,
  'M31 0Q28 0 21 5Q14 9 9 18Q5 28 4 39Q4 50 2 59Q0 67 0 77Q0 87 1 88Q2 90 5 90Q8 91 11 88Q14 85 31 51Q47 17 47 14Q47 11 45 8Q43 6 38 3Q34 0 31 0Z',
);
const SIGN_OF_GA = outline(
  254,
  182,
  'M47 1Q34 0 26 1Q19 2 12 7Q5 11 3 16Q1 22 1 28Q1 35 7 41Q12 47 20 47Q27 47 33 42Q38 37 37 30Q36 22 37 18Q38 14 45 12Q51 10 56 14Q60 17 63 23Q65 29 66 36Q66 44 65 78Q64 112 65 123Q66 134 68 140Q71 146 76 153Q81 160 86 165Q91 169 101 174Q111 179 112 180L112 182L123 182Q133 182 135 179Q136 176 135 173Q134 169 127 164Q119 159 117 153Q114 148 111 100Q108 52 103 40Q99 29 88 19Q78 10 70 5Q61 1 47 1ZM165 1Q151 0 144 1Q137 2 130 6Q122 11 120 16Q118 20 118 28Q118 35 124 41Q129 47 136 47Q143 47 149 43Q155 38 156 35Q156 32 154 27Q152 23 153 19L154 15L161 12Q168 10 173 14Q178 18 180 23Q182 27 182 33Q183 38 182 80Q180 121 182 130Q184 140 191 150Q197 160 204 166Q211 172 220 175Q228 179 230 180Q231 182 240 182Q250 182 252 179Q254 176 252 172Q250 168 243 164Q237 160 234 154Q230 148 227 98Q224 49 222 44Q221 39 216 32Q212 25 204 18Q197 11 187 6Q178 1 165 1Z',
);
const DOTS = music(0x1d086, [103, -268, 266, -209], 750);
const CURVE = music(0x1d0a5, [103, -300, 383, -208], 1300);
/** The φθορά of the top of the chromatic tetrachord, of Β΄ (§ 71, p. 52) and of Πλ. Β΄ (§ 102, p. 58). */
const TOP_OF_SECOND = music(0x1d0c4, [103, -654, 302, -467], 1000);
const TOP_OF_PLAGAL_SECOND = music(0x1d0c7, [103, -641, 268, -468], 1000);

const MARGIN = 15;

/** The letter with the parts of its sign in the middle under it, each as far under the letter's foot as it says. */
function draw(letter: Part, sign: readonly (readonly [part: Part, gap: number])[], high: boolean): SignDrawing {
  // The accent stands beside the letter and a little over it.
  const [over, beside] = high ? [20, 30 + ACCENT.width] : [0, 0];
  const side = Math.max(letter.width / 2 + beside, ...sign.map(([part]) => part.width / 2)) + MARGIN;
  const bottom = letter.height + Math.max(...sign.map(([part, gap]) => gap + part.height));
  return {
    box: [-side, -over - MARGIN, 2 * side, over + bottom + 2 * MARGIN],
    pieces: [
      letter.at(-letter.width / 2, 0),
      ...(high ? [ACCENT.at(letter.width / 2 + 30, -over)] : []),
      ...sign.map(([part, gap]) => part.at(-part.width / 2, letter.height + gap)),
    ],
  };
}

const drawn = (
  phthong: keyof typeof LETTERS,
  sign: readonly (readonly [part: Part, gap: number])[],
  high = false,
): GenusTestimony => ({ phthong, high, drawing: draw(LETTERS[phthong], sign, high) });
const ofTheFifteen = (phthong: PhthongName, written: string): GenusTestimony => ({
  phthong,
  picture: `diatonic_intermediates_testimonial_${written}`,
});

const BASE_OF_SECOND = [
  [DOTS, 45],
  [CURVE, 60],
] as const;
const ENHARMONIC = [[SIGN_OF_GA, 55]] as const;

/** The rows in the order of the page, each from its lowest φθόγγος up. */
export const GENUS_TESTIMONIES: readonly GenusTestimonies[] = [
  {
    key: 'second',
    name: 'testimonies_genus_second',
    row: [
      drawn('NI', BASE_OF_SECOND),
      drawn('GA', [[TOP_OF_SECOND, 45]]),
      drawn('DI', BASE_OF_SECOND),
      drawn('NI', [[TOP_OF_SECOND, 45]], true),
    ],
  },
  {
    key: 'plagal_second',
    name: 'testimonies_genus_plagal_second',
    row: [drawn('PA', [[CURVE, 45]]), drawn('DI', [[TOP_OF_PLAGAL_SECOND, 45]])],
  },
  {
    key: 'enharmonic',
    name: 'testimonies_genus_enharmonic',
    row: [
      drawn('ZO', ENHARMONIC),
      drawn('NI', ENHARMONIC),
      ofTheFifteen('VOU', 'bou'),
      ofTheFifteen('GA', 'ga'),
      drawn('ZO', ENHARMONIC, true),
    ],
  },
];
