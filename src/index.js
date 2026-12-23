import { recoveryLanguage } from "./utils/passwordRecovery";
import ResetPasswordPage from "./components/ResetPasswordPage";
// src/index.js
import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App";
import { captureRoutePreview } from "./utils/initialRoutePreview";
import {capturePublicLinks} from "./utils/initialPublicLinks";
import { translationsReady } from "./i18n";
import "./styles/light-theme.css";

// ⬇️ 추가
import { HelmetProvider } from "react-helmet-async";

import { warmWorldcupHome } from "./utils/worldcupHomeApi";
import sitePaths from "./seo/sitePaths";

// Only warm public, unfiltered landing pages. Recovery links and private
// content continue through the normal route loader.
const landing = window.location.pathname.match(/^\/([a-z]{2})\/(ideal-type-world-cup|quiz)\/?$/);
if (!recoveryLanguage && !window.location.search && landing && sitePaths.LANGUAGES.includes(landing[1])) {
  if (landing[2] === "quiz") {
    import("./components/QuizPage")
      .then(page => page.warmQuizHome(landing[1], window.innerWidth))
      .catch(() => {}); // React.lazy will handle a failed route load.
  } else {
    warmWorldcupHome(window.innerWidth);
  }
}

// Fetch only the current board's code in parallel with language setup.
if (!recoveryLanguage && document.getElementById('top-nine-board-data')) {
  import('./components/topNine/PublicBoardPage').catch(() => {});
}

// Keep the public template visible until its own CSS and component are ready.
// On slow or failed downloads the existing lazy route and retry UI take over.
function prepareTemplate() {
  return new Promise(resolve => {
    const timer = setTimeout(resolve, 4000);
    import("./components/topNine/TemplatePage")
      .then(page => resolve(page.default), () => resolve())
      .finally(() => clearTimeout(timer));
  });
}
const templateReady = !recoveryLanguage && document.getElementById('top-nine-template-data')
  ? prepareTemplate() : undefined;

function renderApp(initialTemplatePage) {
  const container = document.getElementById("root");
  capturePublicLinks(container);
  captureRoutePreview(container, window.location);
  const root = ReactDOM.createRoot(container);
  root.render(
    <HelmetProvider>
      {recoveryLanguage ? <ResetPasswordPage /> : <App initialTemplatePage={initialTemplatePage} />}
    </HelmetProvider>
  );
}
// On a translation download failure the lazy loader retains a working fallback.
translationsReady.catch(error => {
  console.warn("Initial language setup failed", error);
}).then(() => templateReady).then(renderApp);

// Cache public candidate images only. Leave existing workers and local builds alone.
if (process.env.NODE_ENV === "production" &&
    ["www.onepickgame.com", "onepickgame.com"].includes(window.location.hostname) &&
    "serviceWorker" in navigator) {
  const workerUrl = new URL("/candidate-cache.js", window.location.origin).href;
  navigator.serviceWorker.getRegistration("/").then(existing => {
    const worker = existing?.active || existing?.waiting || existing?.installing;
    if (!worker || worker.scriptURL === workerUrl) {
      return navigator.serviceWorker.register(workerUrl, {updateViaCache: "none"});
    }
    return undefined;
  }).catch(() => {}); // Images still load normally when workers are disabled.
}
