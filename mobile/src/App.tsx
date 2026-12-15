import React, { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { StatusBar, Style } from "@capacitor/status-bar";
import { CardsClient } from "@/app/cards/cards-client";
import { WordsClient } from "@/app/cards/words/words-client";
import { LessonClient } from "@/app/lesson/lesson-client";
import { ReadClient } from "@/app/read/read-client";
import { SpeakClient } from "@/app/speak/speak-client";
import { AppNav } from "@/components/app-nav";
import { I18nProvider } from "@/components/i18n-provider";
import { SelectionSpeaker } from "@/components/selection-speaker";
import { uiLocale } from "@/lib/i18n";
import { getNativeLanguage } from "@/lib/i18n/server";
import { getActiveProfile } from "@/lib/profile";
import { SCENARIOS } from "@/lib/scenarios";
import { TopSettingsBar } from "./components/TopSettingsBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { initTheme } from "./engine/theme";
import { AlphabetPage } from "./pages/AlphabetPage";
import { PlacementPage } from "./pages/PlacementPage";
import { ProfilesPage } from "./pages/ProfilesPage";
import { ProgressPage } from "./pages/ProgressPage";
import { SetupPage } from "./pages/SetupPage";
import { TodayPage } from "./pages/TodayPage";
import { RouterProvider, useMobileRouter } from "./router";

type LocaleState = {
  native: string;
  target: string;
};

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { error: Error | null }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <main className="mx-auto flex max-w-md flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
          <h1 className="text-xl font-bold">Bir hata oluştu</h1>
          <p className="text-muted-foreground text-sm">{this.state.error.message}</p>
          <button
            type="button"
            className="bg-primary text-primary-foreground rounded-lg px-4 py-2 text-sm font-semibold"
            onClick={() => {
              this.setState({ error: null });
              window.location.hash = "#/";
            }}
          >
            Ana sayfaya dön
          </button>
        </main>
      );
    }
    return this.props.children;
  }
}

function AppShell() {
  const { pathname, refreshKey } = useMobileRouter();
  const [localeState, setLocaleState] = useState<LocaleState>({ native: "tr", target: "en" });
  const [profileVersion, setProfileVersion] = useState(0);

  useEffect(() => {
    initTheme();
    const syncStatusBar = () => {
      if (!Capacitor.isNativePlatform()) return;
      const dark = document.documentElement.classList.contains("dark");
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
      void StatusBar.setBackgroundColor({ color: dark ? "#16122b" : "#faf9ff" }).catch(() => {});
    };
    syncStatusBar();
    window.addEventListener("learngu:theme-changed", syncStatusBar);
    return () => window.removeEventListener("learngu:theme-changed", syncStatusBar);
  }, []);

  useEffect(() => {
    const onChange = () => setProfileVersion((v) => v + 1);
    window.addEventListener("learngu:profile-changed", onChange);
    window.addEventListener("learngu:settings-changed", onChange);
    return () => {
      window.removeEventListener("learngu:profile-changed", onChange);
      window.removeEventListener("learngu:settings-changed", onChange);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getNativeLanguage(), getActiveProfile()]).then(([native, profile]) => {
      if (cancelled) return;
      const nextNative = native.code;
      const nextTarget = profile?.targetLanguage ?? "en";
      setLocaleState((prev) =>
        prev.native === nextNative && prev.target === nextTarget
          ? prev
          : { native: nextNative, target: nextTarget },
      );
    });
    return () => {
      cancelled = true;
    };
  }, [refreshKey, profileVersion]);

  const routeKey = `${profileVersion}`;
  let screen: React.ReactNode;
  switch (pathname) {
    case "/":
      screen = <TodayPage key={`today-${routeKey}`} />;
      break;
    case "/cards":
      screen = <CardsClient key={`cards-${routeKey}`} />;
      break;
    case "/cards/words":
      screen = <WordsClient key={`words-${routeKey}`} />;
      break;
    case "/lesson":
      screen = <LessonClient key={`lesson-${routeKey}`} />;
      break;
    case "/read":
      screen = <ReadClient key={`read-${routeKey}`} />;
      break;
    case "/speak":
      screen = <SpeakClient key={`speak-${routeKey}`} scenarios={SCENARIOS} />;
      break;
    case "/progress":
      screen = <ProgressPage key={`progress-${routeKey}`} />;
      break;
    case "/placement":
      screen = <PlacementPage key={`placement-${routeKey}`} />;
      break;
    case "/profiles":
      screen = <ProfilesPage />;
      break;
    case "/setup":
      screen = <SetupPage />;
      break;
    case "/alphabet":
      screen = <AlphabetPage key={`alphabet-${routeKey}`} />;
      break;
    default:
      screen = <TodayPage key={`fallback-${routeKey}`} />;
      break;
  }

  return (
    <I18nProvider locale={uiLocale(localeState.native)} native={localeState.native} target={localeState.target}>
      <ErrorBoundary>
        <TopSettingsBar />
        <UpdateBanner />
        {screen}
        <AppNav />
        <SelectionSpeaker />
      </ErrorBoundary>
    </I18nProvider>
  );
}

export function App() {
  return (
    <RouterProvider>
      <AppShell />
    </RouterProvider>
  );
}
