package com.orvanta.erp.ai;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * @param provider     "ollama" (local, default, no key) or "openai" (any OpenAI-compatible API such as Groq or Gemini)
 * @param ollamaUrl    base URL of the local Ollama server
 * @param ollamaModel  model to use with Ollama
 * @param apiKey       API key for the OpenAI-compatible provider (empty = not configured)
 * @param openaiModel  model name for the OpenAI-compatible provider
 * @param healthTtl    how long a reachability check is cached
 */
@ConfigurationProperties("app.ai")
public record AiProperties(String provider, String ollamaUrl, String ollamaModel, String apiKey, String openaiModel,
                           String openaiBaseUrl, Duration healthTtl) {
}
