import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.learngu.android",
  appName: "Learngu",
  webDir: "dist",
  android: {
    allowMixedContent: true,
    captureInput: true,
  },
  plugins: {
    CapacitorHttp: {
      enabled: true,
    },
    StatusBar: {
      overlaysWebView: false,
      backgroundColor: "#faf9ff",
      style: "LIGHT",
    },
  },
};

export default config;
