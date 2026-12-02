package com.orvanta.erp.ai;

import java.util.List;
import java.util.Optional;
import org.springframework.ai.chat.client.ChatClient;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.stereotype.Component;

/** Picks the configured {@link AiProvider} strategy and hands out a ChatClient only when the provider is usable. */
@Component
public class AiGateway {
    private final AiProvider active;

    public AiGateway(List<AiProvider> providers, AiProperties props) {
        this.active = providers.stream().filter(p -> p.id().equalsIgnoreCase(props.provider())).findFirst()
                .orElseThrow(() -> new IllegalStateException("Unknown app.ai.provider '%s'. Use 'ollama' or 'openai'.".formatted(props.provider())));
    }

    public record Status(boolean available, String provider, String model, String message) {
    }

    public Status status() {
        AiProvider.Availability a = active.availability();
        return new Status(a.available(), active.id(), active.model(), a.message());
    }

    public Optional<ChatClient.Builder> client() {
        if (!active.availability().available()) {
            return Optional.empty();
        }
        return active.chatModel().map(ChatClient::builder);
    }

    public Optional<ChatModel> model() {
        return active.availability().available() ? active.chatModel() : Optional.empty();
    }
}
