package com.orvanta.erp.ai;

import java.util.Optional;
import org.springframework.ai.chat.model.ChatModel;

/** Strategy for a chat model backend. Implementations report whether they can actually serve requests. */
public interface AiProvider {

    /** Identifier matching {@code app.ai.provider}. */
    String id();

    String model();

    /** Cheap check: is the provider usable right now (configured and reachable)? */
    Availability availability();

    Optional<ChatModel> chatModel();

    record Availability(boolean available, String message) {
        static Availability ok() {
            return new Availability(true, "ready");
        }

        static Availability down(String message) {
            return new Availability(false, message);
        }
    }
}
