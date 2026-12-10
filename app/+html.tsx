import type { PropsWithChildren } from "react";
import { ECG_PATH, ECG_STYLES } from "../src/ui/ecgWave";
import { ScrollViewStyleReset } from "expo-router/html";

export default function Root({ children }: PropsWithChildren) {
  return (
    <html lang="da">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, viewport-fit=cover"
        />
        <meta name="application-name" content="AmbuAssist" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-title" content="AmbuAssist" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="theme-color" content="#25311f" />
        <link rel="manifest" href="/manifest.webmanifest" />
        <link rel="icon" type="image/png" sizes="192x192" href="/pwa-icon-192.png?v=20261117" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png?v=20261117" />
        <ScrollViewStyleReset />
        <style
          dangerouslySetInnerHTML={{
            __html: `
              html, body, #root {
                background-color: #10130f;
              }

              html, body {
                margin: 0;
                width: 100%;
                height: 100%;
                overflow: hidden;
                overscroll-behavior: none;
              }
              /* Exactly one viewport owner. Safari's layout and visual viewports can differ. */
              #root {
                position: fixed;
                display: flex;
                flex-direction: column;
                top: var(--ambu-viewport-top, 0px);
                left: var(--ambu-viewport-left, 0px);
                width: var(--ambu-viewport-width, 100%);
                height: 100vh;
                height: var(--ambu-viewport-height, 100dvh);
                min-height: 0;
                overflow: hidden;
              }
              html {
                --ambu-bottom-clearance: max(0px, calc(var(--ambu-safe-bottom, env(safe-area-inset-bottom, 0px)) - var(--ambu-viewport-bottom-cut, 0px)));
              }
              /* On phones, the bar itself extends into the bottom safe area.
                 The buttons remain above the gesture zone; no second empty gutter. */
              @media (max-width: 743px) {
                [data-testid="ambu-bottom-bar-shell"] {
                  padding-bottom: 0 !important;
                  padding-top: 3px !important;
                }
                [data-testid="ambu-bottom-navigation"] {
                  padding-bottom: max(5px, var(--ambu-bottom-clearance)) !important;
                  border-bottom-left-radius: 0 !important;
                  border-bottom-right-radius: 0 !important;
                  border-bottom-width: 0 !important;
                }
              }

              ::view-transition-group(ambuassist-route) {
                animation-duration: 260ms;
                animation-timing-function: cubic-bezier(0.22, 1, 0.36, 1);
              }

              ::view-transition-group(root),
              ::view-transition-old(root),
              ::view-transition-new(root) {
                animation: none;
              }

              ::view-transition-old(ambuassist-route) {
                animation: ambuassist-route-old-forward 110ms cubic-bezier(0.4, 0, 1, 1) both;
              }

              ::view-transition-new(ambuassist-route) {
                animation: ambuassist-route-new-forward 190ms 45ms cubic-bezier(0.22, 1, 0.36, 1) both;
              }

              html[data-ambu-route-direction="back"]::view-transition-old(ambuassist-route) {
                animation: ambuassist-route-old-back 140ms ease-out both;
              }

              html[data-ambu-route-direction="back"]::view-transition-group(ambuassist-route) {
                animation-duration: 140ms;
              }

              html[data-ambu-route-direction="back"]::view-transition-new(ambuassist-route) {
                animation: ambuassist-route-new-back 140ms ease-out both;
              }

              @keyframes ambuassist-route-old-forward {
                from { opacity: 1; transform: translate3d(0, 0, 0); }
                to { opacity: 0; transform: translate3d(-4px, 0, 0); }
              }

              @keyframes ambuassist-route-new-forward {
                from { opacity: 0; transform: translate3d(6px, 0, 0); }
                to { opacity: 1; transform: translate3d(0, 0, 0); }
              }

              @keyframes ambuassist-route-old-back {
                from { opacity: 1; }
                to { opacity: 0; }
              }

              @keyframes ambuassist-route-new-back {
                from { opacity: 0; }
                to { opacity: 1; }
              }

              @media (prefers-reduced-motion: reduce) {
                ::view-transition-group(ambuassist-route),
                ::view-transition-old(ambuassist-route),
                ::view-transition-new(ambuassist-route) {
                  animation-duration: 0.001ms !important;
                  animation-delay: 0ms !important;
                }
              }
            `,
          }}
        />
      <style dangerouslySetInnerHTML={{ __html: `
  /* First paint before JavaScript runs; replaced only when app bootstrap finishes. */
  #synapse-startup { position: fixed; inset: 0; z-index: 2147483646; display: flex;
    align-items: center; justify-content: center; padding: 48px 24px;
    min-height: 100vh; min-height: 100dvh; box-sizing: border-box;
    background: #25311F; color: #fff; font-family: system-ui, -apple-system, sans-serif; }
  #synapse-startup * { box-sizing: border-box; }
  #synapse-startup .identity { width: 100%; max-width: 480px; text-align: center;
    display: flex; flex-direction: column; align-items: center; }
  #synapse-startup .mark { display: block; width: 136px; height: 68px;
    object-fit: cover; margin-bottom: 14px; }
  #synapse-startup .title { margin: 0; color: #fff; font-size: 32px;
    line-height: 39px; font-weight: 800; letter-spacing: -.6px; }
  #synapse-startup .subtitle { margin: 9px 0 0; color: #e1e8e7;
    font-size: 14px; line-height: 21px; }
  #synapse-startup .loading { display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 4px; min-height: 96px; margin-top: 28px;
    color: #d3dcda; font-size: 13px; font-weight: 500; line-height: 19px; }
  #synapse-startup .studio-footer { display: flex; flex-direction: column;
    align-items: center; gap: 2px; margin-top: 46px; }
  #synapse-startup .part-of { color: #d3dcda; font-size: 11px;
    font-weight: 600; line-height: 16px; letter-spacing: 1.1px; }
  #synapse-startup .studio-logo { display: block; width: 164px;
    height: auto; max-width: 75vw; }
  ${ECG_STYLES}
` }} />
      </head>
      <body>
        <div id="synapse-startup" aria-label="AmbuAssist starter">
          <div className="identity">
            <img className="mark" src="/pwa-icon-512.png" alt="" aria-hidden="true" width="136" height="68" />
            
            <h1 className="title">AmbuAssist</h1>
            <p className="subtitle">Kliniske værktøjer. Lige ved hånden.</p>
            <div className="loading" role="status" aria-live="polite">
              <svg className="synapse-ecg" width="236" height="68" viewBox="0 0 236 68" style={{ color: "#E2C76D" }} aria-hidden="true" focusable="false">
                <path className="synapse-ecg-guide" d="M 2 34 L 234 34" />
                <path className="synapse-ecg-glow" d={ECG_PATH} pathLength={100} />
                <path className="synapse-ecg-trace" d={ECG_PATH} pathLength={100} />
              </svg>
              <span>Kontrollerer adgang…</span>
            </div>
            <div className="studio-footer" aria-label="Part of Synapse Studio">
              <span className="part-of">Part of</span>
              <img className="studio-logo" src="/synapsestudio-logo-white.svg" alt="SynapseStudio" width="164" height="44" />
            </div>
          </div>
        </div>
        {children}
      </body>
    </html>
  );
}
