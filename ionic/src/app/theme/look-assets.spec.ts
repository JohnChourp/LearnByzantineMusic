import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import drawables from './drawables.json';
import palettes from './palettes.json';

const assets = resolve(process.cwd(), 'src/assets');

/** Width and height of a PNG, from its IHDR chunk. */
function pngSize(file: string): { width: number; height: number } {
  const bytes = readFileSync(file);
  expect(bytes.toString('latin1', 1, 4), file).toBe('PNG');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

/** The look's files, which came from the native app (ClickUp 1amndjntq98) and are kept by hand since 1amndjntq9k. */
describe('the files of the look', () => {
  it('lists every picture with its real size: a page draws it at that size', () => {
    const listed = Object.entries(drawables);
    expect(readdirSync(resolve(assets, 'drawables')).sort()).toEqual(listed.map(([name]) => `${name}.png`).sort());
    for (const [name, { file, density, width, height }] of listed) {
      expect(file).toBe(`assets/drawables/${name}.png`);
      expect(['mdpi', 'nodpi'], name).toContain(density);
      expect({ width, height }, name).toEqual(pngSize(resolve(assets, 'drawables', `${name}.png`)));
    }
  });

  it('gives every palette the same colours, each as #RRGGBB', () => {
    const { light, ...others } = palettes;
    for (const [name, palette] of Object.entries(others)) {
      expect(Object.keys(palette), name).toEqual(Object.keys(light));
    }
    for (const palette of Object.values(palettes)) {
      for (const [token, value] of Object.entries(palette)) {
        if (typeof value === 'string') expect(value, token).toMatch(/^#[0-9A-F]{6}$/);
      }
    }
  });

  it('ships the font with its licence, as the SIL OFL asks', () => {
    expect(readdirSync(resolve(assets, 'fonts')).sort()).toEqual(['OFL.txt', 'noto_sans_byzantine_music.ttf']);
  });
});
