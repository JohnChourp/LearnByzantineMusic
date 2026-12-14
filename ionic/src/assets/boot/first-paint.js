// Run before any style loads (ClickUp 1amndjntq98), from a file rather than inline so the Content-Security-Policy of
// `index.html` allows no inline script at all (ClickUp 1amndjntq9f, PR 4).

// The ground of the theme last painted, so a dark theme never starts white (AppTheme, PAGE_GROUND_HINT_KEY).
try {
  var ground = localStorage.getItem('lbm-theme-page-ground');
  if (/^#[0-9A-Fa-f]{6}$/.test(ground || '')) document.documentElement.style.backgroundColor = ground;
} catch (e) {}

// Android, before Ionic marks the platform, so the first text is already drawn in the system's sans-serif and the
// shipped Roboto is never fetched there (variables.scss).
if (/android/i.test(navigator.userAgent)) document.documentElement.classList.add('lbm-android');
