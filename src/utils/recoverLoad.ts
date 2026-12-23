// A lazy file can fail to load after a network drop, or because a new version
// was published while the page was open. Reload once to pick up the current files.
const KEY = "reloaded-after-load-error";

export function recoverFromLoadErrors() {
  window.addEventListener("vite:preloadError", async (event) => {
    try {
      // At most one reload a minute, so a file that stays missing cannot loop.
      if (Date.now() - Number(sessionStorage.getItem(KEY)) < 60_000) return;
      sessionStorage.setItem(KEY, String(Date.now()));
    } catch {
      return; // No storage means no loop guard, so leave it to the error message.
    }
    // The browser may have cached the failed response, so refresh that file first.
    // Any answer, even "not found", means the network is back; otherwise wait for it.
    const path = String(event.payload).match(/\/assets\/[\w.-]+/)?.[0] ?? "/";
    for (let i = 0; i < 5; i++) {
      if (await fetch(path, { cache: "reload" }).catch(() => null)) break;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
    window.location.reload();
  });
}
