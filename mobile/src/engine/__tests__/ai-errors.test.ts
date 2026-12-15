import { describe, expect, it } from "vitest";
import { formatFriendlyApiError } from "../ai";

describe("formatFriendlyApiError (Turkish user-friendly API errors)", () => {
  it("explains 503 high demand in plain Turkish and suggests switching providers", () => {
    const msg = formatFriendlyApiError(
      503,
      "This model is currently experiencing high demand. Spikes in demand are usually temporary.",
      "Gemini",
      "gemini-3.8-flash",
    );
    expect(msg).toContain("Gemini");
    expect(msg).toContain("yoğun");
    expect(msg).toContain("Groq");
    expect(msg).toContain("OpenRouter");
    expect(msg).not.toContain("experiencing high demand");
  });

  it("explains 429 rate limit / quota and suggests alternative providers", () => {
    const msg = formatFriendlyApiError(429, "Quota exceeded for quota metric", "Groq", "llama-3.3-70b-versatile");
    expect(msg).toContain("Groq");
    expect(msg).toContain("sınır");
    expect(msg).toContain("Gemini");
    expect(msg).toContain("OpenRouter");
  });

  it("explains 401/403 invalid key clearly", () => {
    const msg = formatFriendlyApiError(401, "Incorrect API key provided", "OpenAI", "gpt-5.4-mini");
    expect(msg).toContain("OpenAI");
    expect(msg).toContain("API anahtarı");
  });

  it("explains 402 billing/credit issue and suggests free alternatives", () => {
    const msg = formatFriendlyApiError(402, "Insufficient balance", "DeepSeek", "deepseek-flash");
    expect(msg).toContain("kredi");
    expect(msg).toContain("Gemini");
  });

  it("explains 404 missing model with model name", () => {
    const msg = formatFriendlyApiError(404, "The model does not exist", "OpenRouter", "bad-model");
    expect(msg).toContain("bad-model");
    expect(msg).toContain("bulunamadı");
  });
});
