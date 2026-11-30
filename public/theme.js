// Applies a saved light/dark choice before the first paint, so it doesn't
// flash (MWG dark-mode-toggle). A classic, non-deferred script on purpose,
// and a file rather than inline so the CSP can stay 'self'-only. Everything
// else about the theme lives in src/ui/panels.ts.
try {
  var saved = JSON.parse(localStorage.getItem("patience:settings") || "null");
  var theme = saved && saved.theme;
  if (theme === "light" || theme === "dark") {
    document.querySelector('meta[name="color-scheme"]').content = theme;
  }
} catch (e) {
  // No storage: follow the system.
}
