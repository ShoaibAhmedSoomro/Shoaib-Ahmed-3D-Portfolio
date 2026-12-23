import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import "./styles/index.css";
import { startRgbCycle } from "./utils/rgbCycle";
import { recoverFromLoadErrors } from "./utils/recoverLoad";

recoverFromLoadErrors();
startRgbCycle();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
