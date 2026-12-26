import { lazy, Suspense, useEffect } from "react";
import ErrorBoundary from "./components/ui/ErrorBoundary";
import Page from "./components/Page";

const World = lazy(() => import("./world/World"));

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
