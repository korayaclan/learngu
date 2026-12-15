import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.learngu.mobile",
  appName: "Learngu",
  webDir: "dist",
  android: {
    allowMixedContent: true,
    captureInput: true,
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
