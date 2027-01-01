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
import { BackgroundTaskBar } from "./components/BackgroundTaskBar";
import { SplashIntro } from "./components/SplashIntro";
import { TopSettingsBar } from "./components/TopSettingsBar";
import { UpdateBanner } from "./components/UpdateBanner";
import { initTheme } from "./engine/theme";
import { setSystemBarBackground } from "./engine/updater";
import { AlphabetPage } from "./pages/AlphabetPage";
import { LivePage } from "./pages/LivePage";
import { PlacementPage } from "./pages/PlacementPage";
import { PracticePage } from "./pages/PracticePage";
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

function isEditableElement(el: Element | null): boolean {
  if (!el) return false;
  const tag = el.tagName;
  return tag === "INPUT" || tag === "TEXTAREA" || (el as HTMLElement).isContentEditable;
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
      const bg = dark ? "#16122b" : "#faf9ff";
      void StatusBar.setStyle({ style: dark ? Style.Dark : Style.Light }).catch(() => {});
      void StatusBar.setBackgroundColor({ color: bg }).catch(() => {});
      void setSystemBarBackground(bg);
    };
    syncStatusBar();
    window.addEventListener("learngu:theme-changed", syncStatusBar);
    return () => window.removeEventListener("learngu:theme-changed", syncStatusBar);
  }, []);

  useEffect(() => {
    let baseHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
    let wasOpen = false;
    let blurTimer: number | null = null;

    const applyState = (open: boolean) => {
      document.documentElement.classList.toggle("keyboard-open", open);
      if (wasOpen && !open && document.querySelector(".mobile-speak-root > main > header")) {
        // Yalnızca Konuşma sohbet ekranında klavye kapandığında sayfayı sıfırla (Ders/Okuma sayfaları yukarı zıplamasın)
        requestAnimationFrame(() => window.scrollTo(0, 0));
      }
      wasOpen = open;
    };

    const evaluate = () => {
      const currentH = Math.min(
        window.innerHeight,
        window.visualViewport?.height ?? window.innerHeight,
      );
      if (currentH > baseHeight) baseHeight = currentH;
      const shrunk = baseHeight - currentH > 120;
      const focused = isEditableElement(document.activeElement);
      applyState(shrunk || (focused && baseHeight - currentH > 60));
    };

    const onOrientation = () => {
      baseHeight = Math.max(window.innerHeight, window.visualViewport?.height ?? 0);
      applyState(false);
    };

    const onFocusIn = (e: FocusEvent) => {
      if (blurTimer) {
        window.clearTimeout(blurTimer);
        blurTimer = null;
      }
      if (isEditableElement(e.target as Element | null)) {
        window.setTimeout(evaluate, 120);
      }
    };

    const onFocusOut = () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      blurTimer = window.setTimeout(() => {
        if (!isEditableElement(document.activeElement)) {
          evaluate();
        }
      }, 150);
    };

    window.addEventListener("resize", evaluate);
    window.visualViewport?.addEventListener("resize", evaluate);
    window.addEventListener("orientationchange", onOrientation);
    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      if (blurTimer) window.clearTimeout(blurTimer);
      window.removeEventListener("resize", evaluate);
      window.visualViewport?.removeEventListener("resize", evaluate);
      window.removeEventListener("orientationchange", onOrientation);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
      document.documentElement.classList.remove("keyboard-open");
    };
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
      screen = (
        <div className="mobile-speak-root flex flex-1 flex-col">
          <SpeakClient key={`speak-${routeKey}`} scenarios={SCENARIOS} />
        </div>
      );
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
    case "/live":
      screen = <LivePage key={`live-${routeKey}`} />;
      break;
    case "/practice":
      screen = <PracticePage key={`practice-${routeKey}`} />;
      break;
    default:
      screen = <TodayPage key={`fallback-${routeKey}`} />;
      break;
  }

  return (
    <I18nProvider locale={uiLocale(localeState.native)} native={localeState.native} target={localeState.target}>
      <ErrorBoundary>
        <SplashIntro />
        <TopSettingsBar />
        <UpdateBanner />
        <BackgroundTaskBar />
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
