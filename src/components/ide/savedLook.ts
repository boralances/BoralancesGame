const THEMES = ['aurora', 'cyberpunk', 'matrix', 'ember', 'arctic'];
const DEFAULT_ACCENT = '#38bdf8';

function apply(): void {
  try {
    const { state } = JSON.parse(localStorage.getItem('keycraft-studio-v1') ?? '{}');
    const root = document.documentElement;
    root.dataset.theme = THEMES.includes(state?.themeId) ? state.themeId : 'aurora';
    root.dataset.reducedMotion = String(state?.reducedMotion === true);
    const accent = state?.accentColor;
    if (/^#[\da-f]{6}$/i.test(accent) && accent !== DEFAULT_ACCENT) root.style.setProperty('--accent-custom', accent);
    else root.style.removeProperty('--accent-custom');
  } catch {
    // Without a readable profile the default theme stays.
  }
}

/** The one-file IDE has no store, so it reads the studio's theme from the saved profile and follows changes in other tabs. */
export function followSavedLook(): void {
  // Inside the studio itself the theme is already set.
  if (document.documentElement.dataset.theme) return;
  apply();
  window.addEventListener('storage', (event) => {
    if (event.key === 'keycraft-studio-v1') apply();
  });
}
