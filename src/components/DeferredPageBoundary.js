import PublicRoutePreview from './PublicRoutePreview';
import React, { Suspense } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";

// Only the route body suspends: header, language selection and auth stay mounted.
class PageErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) {
    console.error("Page could not be loaded", error);
    if (this.props.ready.current !== this.props.entry && error?.name === "ChunkLoadError") {
      window.__onepickRouteAssetError?.(error, this.props.pathname);
    }
  }
  componentDidUpdate(previous) {
    if (this.state.failed && previous.pathname !== this.props.pathname) {
      this.setState({ failed: false });
    }
  }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}

// React commits this marker only after the route itself resolves. An optional
// chunk failing later in an active page must never restart that page.
function RouteReady({ready, entry}) {
  React.useLayoutEffect(() => { ready.current = entry; }, [ready, entry]);
  return null;
}

export default function DeferredPageBoundary({ children }) {
  const { pathname, key: entry } = useLocation();
  const ready = React.useRef(null);
  const { t } = useTranslation();
  // Reserve a full page for the pending route without moving the spinner
  // below the fold on phones. The footer should appear only at its final position.
  const loading = <div style={{ minHeight: "100vh" }}>
    <div role="status" style={{ minHeight: "50vh", display: "grid", placeContent: "center", justifyItems: "center", gap: 12 }}>
      <svg aria-hidden="true" width="38" height="38" viewBox="0 0 40 40" style={{ color: "#5542b8" }}>
        <circle cx="20" cy="20" r="16" fill="none" stroke="currentColor" strokeWidth="4" opacity="0.18" />
        <path d="M20 4a16 16 0 0 1 16 16" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round">
          <animateTransform attributeName="transform" type="rotate" from="0 20 20" to="360 20 20" dur="1s" repeatCount="indefinite" />
        </path>
      </svg>
      <span>{t("loading", { defaultValue: "Loading..." })}</span>
    </div>
  </div>;
  const failure = <div role="alert" style={{ minHeight: "50vh", padding: 24, textAlign: "center", boxSizing: "border-box" }}>
    <p>{t("temporary_error", { defaultValue: "A temporary error occurred. Please try again." })}</p>
    <button type="button" onClick={() => window.location.reload()} style={{ padding: "12px 24px", cursor: "pointer" }}>
      {t("retry", { defaultValue: "Retry" })}
    </button>
  </div>;
  return <PageErrorBoundary pathname={pathname} fallback={failure} entry={entry} ready={ready}>
    <Suspense fallback={<PublicRoutePreview>{loading}</PublicRoutePreview>}>
      {children}
      <RouteReady ready={ready} entry={entry}/>
    </Suspense>
  </PageErrorBoundary>;
}
