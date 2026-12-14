import { WebLearningDataFiles } from './learning-data-files';

/** The browser's side of the «Δεδομένα μάθησης» pickers (ClickUp 1amndjntq9f, PR 3). */
describe('WebLearningDataFiles', () => {
  afterEach(() => vi.useRealTimers());

  function chooser(): { files: WebLearningDataFiles; input: () => HTMLInputElement } {
    let input!: HTMLInputElement;
    const create = document.createElement.bind(document);
    const doc = Object.create(document, {
      createElement: {
        value: (tag: string) => {
          const element = create(tag);
          if (tag === 'input') {
            input = element as HTMLInputElement;
            input.click = () => undefined;
          }
          return element;
        },
      },
      defaultView: { value: window },
    }) as Document;
    return { files: new WebLearningDataFiles(doc), input: () => input };
  }

  it('reads the chosen file', async () => {
    const { files, input } = chooser();
    const opened = files.open();
    Object.defineProperty(input(), 'files', { value: [new File(['{"a":1}'], 'data.json')] });
    input().dispatchEvent(new Event('change'));
    await expect(opened).resolves.toEqual({ cancelled: false, text: '{"a":1}' });
  });

  it('counts the chooser as closed when the page gets its focus back and no file comes', async () => {
    vi.useFakeTimers();
    const { files } = chooser();
    const opened = files.open();
    window.dispatchEvent(new Event('focus'));
    await vi.advanceTimersByTimeAsync(1000);
    await expect(opened).resolves.toEqual({ cancelled: true });
  });

  it('counts it as closed at once when the browser says so', async () => {
    const { files, input } = chooser();
    const opened = files.open();
    input().dispatchEvent(new Event('cancel'));
    await expect(opened).resolves.toEqual({ cancelled: true });
  });
});
