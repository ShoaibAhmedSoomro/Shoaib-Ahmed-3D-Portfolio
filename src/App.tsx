import { lazy, Suspense, useEffect } from "react";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import Page from "./components/Page";

const importWorld = () => import("./world/World");

// A stuck import() cannot be stopped, so after 20 seconds ask again under a new address and use
// whichever copy arrives first. The built file name is only found inside the import itself.
const World = lazy(() => {
  const file = String(importWorld).match(/World-[\w-]+\.js/)?.[0];
  let timer = 0;
  let tries = 0;
  return new Promise<Awaited<ReturnType<typeof importWorld>>>((resolve, reject) => {
    importWorld().then(resolve, reject);
    if (!file) return; // the dev server
    timer = window.setInterval(() => {
      if (++tries > 3) reject(new Error("The 3D code did not arrive")); // Shows the page without it.
      else import(/* @vite-ignore */ `/assets/${file}?${tries}`).then(resolve, () => undefined);
    }, 20000);
  }).finally(() => clearInterval(timer));
});

const LoadError = () => (
  <main role="alert" style={{ minHeight: "100vh", display: "grid", placeContent: "center", gap: "1rem", padding: "2rem", textAlign: "center" }}>
    <h1 style={{ fontSize: "1.75rem" }}>Shoaib Ahmed, AI &amp; Full-Stack Developer</h1>
    <p>The page did not load fully. Check your connection and try again.</p>
    <p>
      <a href="/" style={{ textDecoration: "underline" }}>Try again</a> or email{" "}
      <a href="mailto:soomro.shoaibahmed@gmail.com" style={{ textDecoration: "underline" }}>soomro.shoaibahmed@gmail.com</a>
    </p>
  </main>
);

// Without WebGL the page stands on its own: a painted sky and the project pictures inline.
const NoWorld = () => {
  useEffect(() => document.documentElement.classList.add("no-world"), []);
  return null;
};

const App = () => (
  <ErrorBoundary fallback={<LoadError />}>
    <ErrorBoundary fallback={<NoWorld />}>
      <Suspense fallback={null}>
        <World />
      </Suspense>
    </ErrorBoundary>
    <Page />
  </ErrorBoundary>
);

export default App;
