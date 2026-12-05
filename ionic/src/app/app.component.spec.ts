import { shouldLeaveApp } from './app.component';

/** Android's back on the home (ClickUp 1amndjntq9b), and not over a dialog (review of PR 210). */
describe('shouldLeaveApp', () => {
  afterEach(() => document.body.replaceChildren());

  it('leaves from the first page only', () => {
    expect(shouldLeaveApp(false, document)).toBe(true);
    expect(shouldLeaveApp(true, document)).toBe(false);
  });

  it('stays while a dialog is shown, not once it is hidden', () => {
    const alert = document.createElement('ion-alert');
    document.body.append(alert);
    expect(shouldLeaveApp(false, document)).toBe(false);
    alert.classList.add('overlay-hidden');
    expect(shouldLeaveApp(false, document)).toBe(true);
  });
});
