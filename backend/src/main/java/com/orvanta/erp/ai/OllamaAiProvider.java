package com.orvanta.erp.ai;

import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.ollama.OllamaChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;

/** Local, free and private: talks to an Ollama server (no API key needed). */
@Component
class OllamaAiProvider implements AiProvider {
    private final ObjectProvider<OllamaChatModel> model;
    private final AiProperties props;
    private final RestClient http;
    private volatile Availability cached;
    private volatile Instant checkedAt = Instant.EPOCH;

    OllamaAiProvider(ObjectProvider<OllamaChatModel> model, AiProperties props) {
        this.model = model;
        this.props = props;
        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(Duration.ofMillis(800));
        rf.setReadTimeout(Duration.ofSeconds(2));
        this.http = RestClient.builder().baseUrl(props.ollamaUrl()).requestFactory(rf).build();
    }

    @Override
    public String id() {
        return "ollama";
    }

    @Override
    public String model() {
        return props.ollamaModel();
    }

    @Override
    public Availability availability() {
        if (cached != null && checkedAt.plus(props.healthTtl()).isAfter(Instant.now())) {
            return cached;
        }
        cached = check();
        checkedAt = Instant.now();
        return cached;
    }

    @SuppressWarnings("unchecked")
    private Availability check() {
        if (model.getIfAvailable() == null) {
            return Availability.down("Ollama chat model is not enabled (set AI_PROVIDER=ollama).");
        }
        try {
            Map<String, Object> tags = http.get().uri("/api/tags").retrieve().body(Map.class);
            List<Map<String, Object>> models = tags == null ? List.of() : (List<Map<String, Object>>) tags.getOrDefault("models", List.of());
            String wanted = props.ollamaModel();
            boolean present = models.stream().map(m -> String.valueOf(m.get("name")))
                    .anyMatch(n -> n.equals(wanted) || n.equals(wanted + ":latest") || n.startsWith(wanted + ":"));
            return present ? Availability.ok()
                    : Availability.down("Ollama is running but model '%s' is not pulled. Run: ollama pull %s".formatted(wanted, wanted));
        } catch (Exception e) {
            return Availability.down("Ollama is not reachable at %s. Install it from https://ollama.com and run: ollama pull %s"
                    .formatted(props.ollamaUrl(), props.ollamaModel()));
        }
    }

    @Override
    public Optional<ChatModel> chatModel() {
        return Optional.ofNullable(model.getIfAvailable());
    }
}
