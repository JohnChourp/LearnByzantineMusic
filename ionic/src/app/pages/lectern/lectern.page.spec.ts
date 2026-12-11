import { TestBed } from '@angular/core/testing';
import { Capacitor } from '@capacitor/core';

import { PORT_STRINGS } from '../../i18n/port-strings';
import el from '../../i18n/strings/el.json';
import en from '../../i18n/strings/en.json';
import { provideAppTransloco } from '../../i18n/transloco';

import { LecternPage } from './lectern.page';

/** «Πώς διαβάζεις» (ClickUp 1amndjntq9e, PR 4): an iPhone gives its volume keys to no app. */
describe('how to read on the lectern', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideAppTransloco()] }));
  afterEach(() => vi.restoreAllMocks());

  const howBody = (platform: string) => {
    vi.spyOn(Capacitor, 'getPlatform').mockReturnValue(platform);
    return TestBed.createComponent(LecternPage).componentInstance.howBody;
  };

  it('names the volume keys on Android only', () => {
    expect(howBody('android')).toBe('lectern_how_body');
    expect(el.lectern_how_body).toContain('έντασης');
    expect(en.lectern_how_body).toContain('volume');

    expect(howBody('ios')).toBe('port_lectern_how_body_iphone');
    expect(PORT_STRINGS.el['port_lectern_how_body_iphone']).not.toMatch(/έντασ|ήχου/);
    expect(PORT_STRINGS.en['port_lectern_how_body_iphone']).not.toContain('volume');
  });
});
