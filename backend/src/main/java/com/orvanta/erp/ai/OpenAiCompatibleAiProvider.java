package com.orvanta.erp.ai;

import java.util.Optional;
import org.springframework.ai.chat.model.ChatModel;
import org.springframework.ai.openai.OpenAiChatModel;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

/** Any OpenAI-compatible endpoint (Groq, Google Gemini, OpenRouter, OpenAI ...). Needs AI_API_KEY. */
@Component
class OpenAiCompatibleAiProvider implements AiProvider {
    static final String PLACEHOLDER = "not-configured";
    private final ObjectProvider<OpenAiChatModel> model;
    private final AiProperties props;

    OpenAiCompatibleAiProvider(ObjectProvider<OpenAiChatModel> model, AiProperties props) {
        this.model = model;
        this.props = props;
    }

    @Override
    public String id() {
        return "openai";
    }

    @Override
    public String model() {
        return props.openaiModel();
    }

    @Override
    public Availability availability() {
        if (props.apiKey() == null || props.apiKey().isBlank() || PLACEHOLDER.equals(props.apiKey())) {
            return Availability.down("No AI_API_KEY set for the OpenAI-compatible provider (%s).".formatted(props.openaiBaseUrl()));
        }
        if (model.getIfAvailable() == null) {
            return Availability.down("OpenAI-compatible chat model is not enabled (set AI_PROVIDER=openai).");
        }
        return Availability.ok();
    }

    @Override
    public Optional<ChatModel> chatModel() {
        return Optional.ofNullable(model.getIfAvailable());
    }
}
