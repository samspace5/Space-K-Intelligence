import { describe, expect, it } from "vitest";
import { readGeminiConfig } from "../../functions/src/gemini";

describe("Gemini configuration", () => {
  it("stays unconfigured unless both the key and the model name are set", () => {
    expect(readGeminiConfig({})).toBeNull();
    expect(readGeminiConfig({ GEMINI_API_KEY: "test-key", GEMINI_MODEL: "  " })).toBeNull();
    expect(readGeminiConfig({ GEMINI_API_KEY: "", GEMINI_MODEL: "gemini-test" })).toBeNull();
    expect(readGeminiConfig({ GEMINI_API_KEY: " test-key ", GEMINI_MODEL: " gemini-test " })).toEqual({
      apiKey: "test-key",
      model: "gemini-test",
    });
  });
});
