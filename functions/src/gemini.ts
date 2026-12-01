export function readGeminiConfig(env: Record<string, string | undefined>) {
  const apiKey = env.GEMINI_API_KEY?.trim() ?? "";
  const model = env.GEMINI_MODEL?.trim() ?? "";
  if (!apiKey || !model) return null;
  return { apiKey, model };
}
