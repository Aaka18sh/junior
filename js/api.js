/**
 * Resilient API client for routing LLM chat completions through a
 * Cloudflare Worker proxy with timeout control and structured validation.
 */
export class ApiClient {
  constructor(getSettings) {
    this.getSettings = getSettings;
  }

  async generateReply({ model, systemPrompt, history }) {
    const { workerUrl, requestTimeoutMs, maxHistoryTurns } = this.getSettings();

    if (!workerUrl) {
      throw new Error("Cloudflare Worker proxy URL is not configured.");
    }

    const recentMessages = history.slice(-maxHistoryTurns).map((msg) => ({
      role: msg.role,
      content: msg.content,
    }));

    const payload = {
      model,
      messages: [
        { role: "system", content: systemPrompt },
        ...recentMessages,
      ],
    };

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), requestTimeoutMs);

    try {
      const response = await fetch(workerUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal,
      });

      const rawText = await response.text();
      let data;
      try {
        data = JSON.parse(rawText);
      } catch {
        throw new Error(`Unexpected non-JSON response (HTTP ${response.status}).`);
      }

      if (!response.ok) {
        const errMsg = data?.error?.message || data?.error || `HTTP ${response.status}`;
        throw new Error(`Proxy request failed: ${errMsg}`);
      }

      const reply = this.extractAssistantText(data);
      if (!reply) {
        throw new Error("The model returned an empty response.");
      }

      return reply;
    } catch (err) {
      if (err.name === "AbortError") {
        throw new Error("Request timed out. Please try again.");
      }
      throw err;
    } finally {
      clearTimeout(timeoutId);
    }
  }

  /**
   * Normalizes responses from OpenRouter (OpenAI-compatible), Gemini,
   * or custom Cloudflare Worker wrappers.
   */
  extractAssistantText(data) {
    if (typeof data?.reply === "string") return data.reply.trim();
    if (typeof data?.text === "string") return data.text.trim();
    const openRouterContent = data?.choices?.[0]?.message?.content;
    if (typeof openRouterContent === "string") return openRouterContent.trim();
    const geminiContent = data?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (typeof geminiContent === "string") return geminiContent.trim();
    return "";
  }
}
