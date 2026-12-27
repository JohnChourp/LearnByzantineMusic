import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';
import { firstValueFrom } from 'rxjs';

import { provideAppTransloco } from '../i18n/transloco';

import { AgogiLineComponent } from './agogi-line.component';

describe('AgogiLineComponent (ClickUp 1amndjnwycd)', () => {
  const lines = async (language: string, tempos: readonly number[]): Promise<(string | undefined)[]> => {
    TestBed.configureTestingModule({ imports: [AgogiLineComponent], providers: [provideAppTransloco()] });
    const transloco = TestBed.inject(TranslocoService);
    await firstValueFrom(transloco.load(language));
    transloco.setActiveLang(language);
    const fixture = TestBed.createComponent(AgogiLineComponent);
    const read: (string | undefined)[] = [];
    for (const bpm of tempos) {
      fixture.componentRef.setInput('bpm', bpm);
      await fixture.whenStable();
      read.push((fixture.nativeElement as HTMLElement).textContent?.trim());
    }
    return read;
  };

  it('names the αγωγή of the tempo and follows it', async () => {
    expect(await lines('el', [55, 60, 80, 90, 100, 120, 200, 208, 240])).toEqual([
      'Αγωγή: πιο αργά από τη βραδεία',
      'Αγωγή: βραδεία',
      'Αγωγή: βραδεία ή μέση',
      'Αγωγή: μέση',
      'Αγωγή: μέση ή μετρία',
      'Αγωγή: μετρία',
      'Αγωγή: ταχεία',
      'Αγωγή: ταχεία ή χύμα',
      'Αγωγή: χύμα',
    ]);
  });

  it('says it in English with the Greek name', async () => {
    expect(await lines('en', [40, 80, 160])).toEqual([
      'Agogi: slower than the vradeia',
      'Agogi: vradeia (slow) or mesi (medium)',
      'Agogi: metria (moderate)',
    ]);
  });
});
