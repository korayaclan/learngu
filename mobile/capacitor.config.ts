import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "io.github.korayaclan.learngu",
  appName: "Learngu CE",
  webDir: "dist",
  android: {
    allowMixedContent: false,
    // captureInput: true Android WebView'ın yerel InputConnection'ını ezerek klavyede Backspace/silme tuşunu bozar
    captureInput: false,
  },
  plugins: {
    // window.fetch('/api/...') çağrılarının yerel motora gitmesi için global fetch yaması kapalı;
    // bulut AI ve güncelleyici doğrudan CapacitorHttp.request() kullanır.
    CapacitorHttp: {
      enabled: false,
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: "#faf9ff",
      style: "LIGHT",
    },
  },
};

export default config;
