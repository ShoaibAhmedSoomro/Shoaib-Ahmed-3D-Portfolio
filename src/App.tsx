import { lazy, Suspense, useEffect } from "react";
import "./styles/App.css";

const CharacterModel = lazy(() => import("./components/Character/Scene"));
const MainContainer = lazy(() => import("./components/MainContainer"));
import { LoadingProvider, useLoading } from "./context/LoadingProvider";
import ErrorBoundary from "./components/ui/ErrorBoundary";

const Fallback = () => <div style={{ minHeight: "100vh" }} aria-hidden="true" />;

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

// The 3D scene normally completes the loading bar; without it, open the site anyway.
const NoCharacter = () => {
  const { setLoading } = useLoading();
  useEffect(() => {
    document.body.classList.add("no-character");
    setLoading(100);
  }, [setLoading]);
  return null;
};

const App = () => {
  return (
    <ErrorBoundary fallback={<LoadError />}>
      <LoadingProvider>
        <Suspense fallback={<Fallback />}>
          <MainContainer>
            <ErrorBoundary fallback={<NoCharacter />}>
              <Suspense fallback={null}>
                <CharacterModel />
              </Suspense>
            </ErrorBoundary>
          </MainContainer>
        </Suspense>
      </LoadingProvider>
    </ErrorBoundary>
  );
};

export default App;
