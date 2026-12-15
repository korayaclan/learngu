import "@fontsource-variable/plus-jakarta-sans";
import "./styles.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { initDb } from "./engine/db";
import { installFetchInterceptor } from "./engine/fetch-interceptor";
import { initTheme } from "./engine/theme";

initTheme();
installFetchInterceptor();

async function bootstrap() {
  await initDb();
  const el = document.getElementById("root");
  if (!el) return;
  createRoot(el).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}

void bootstrap();
