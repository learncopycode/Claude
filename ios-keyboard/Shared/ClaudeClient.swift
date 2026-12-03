import Foundation

/// What kind of help the keyboard asks for.
enum SuggestionMode: String, CaseIterable {
    case complete   // continue the current sentence / thought
    case expand     // turn shorthand in the current line into full prose
    case ideas      // brainstorm next ideas / bullets

    var title: String {
        switch self {
        case .complete: return "Complete"
        case .expand: return "Expand"
        case .ideas: return "Ideas"
        }
    }

    var symbol: String {
        switch self {
        case .complete: return "text.append"
        case .expand: return "arrow.up.left.and.arrow.down.right"
        case .ideas: return "lightbulb"
        }
    }

    var next: SuggestionMode {
        let all = Self.allCases
        return all[(all.firstIndex(of: self)! + 1) % all.count]
    }
}

enum ClaudeError: LocalizedError {
    case noKey, http(Int, String), refused, badResponse

    var errorDescription: String? {
        switch self {
        case .noKey: return "Add your API key in the ThinkBoard app"
        case .http(let code, let msg): return "API error \(code): \(msg)"
        case .refused: return "No suggestion for this text"
        case .badResponse: return "Unexpected response"
        }
    }
}

/// Minimal raw-HTTP client for the Claude Messages API (no official Swift SDK).
struct ClaudeClient {
    var apiKey: String
    var model: String
    var session: URLSession = .shared

    private static let endpoint = URL(string: "https://api.anthropic.com/v1/messages")!

    /// Returns up to 3 short suggestions for the text around the cursor.
    func suggestions(mode: SuggestionMode,
                     before: String,
                     after: String,
                     aboutMe: String) async throws -> [String] {
        var system = """
        You are the suggestion engine inside a phone keyboard. The user is ideating or taking notes \
        and wants to type less. You receive the text before and after their cursor. \
        Return exactly 3 distinct, short options that match their voice, language, casing and \
        formatting (bullets, dashes, lowercase, etc.). Never repeat text already present. \
        Never add quotes, labels or explanations.
        """
        switch mode {
        case .complete:
            system += """
             Mode: COMPLETE. Each option is the text to insert at the cursor that finishes the \
            current sentence or thought (max ~15 words). Start with a leading space only if one is \
            needed after the last character before the cursor.
            """
        case .expand:
            system += """
             Mode: EXPAND. Take the user's current line (the text after the last newline before \
            the cursor), which may be shorthand or fragments, and rewrite it as clear, complete \
            prose or a clean note line. Each option replaces that whole line. Keep any leading \
            bullet marker. Max ~40 words.
            """
        case .ideas:
            system += """
             Mode: IDEAS. Suggest 3 new ideas that would come next in this note: angles, \
            follow-ups, questions or action items the user has not written yet. Each option is \
            one concise line (max ~15 words), written as the content only, without a bullet marker.
            """
        }
        if !aboutMe.isEmpty {
            system += "\nAbout the user: \(aboutMe)"
        }

        let user = """
        <before_cursor>\(before)</before_cursor>
        <after_cursor>\(after)</after_cursor>
        """

        let body: [String: Any] = [
            "model": model,
            "max_tokens": 1024,
            "system": system,
            "messages": [["role": "user", "content": user]],
            // Keyboard suggestions need to be fast: lowest effort.
            "output_config": [
                "effort": "low",
                "format": [
                    "type": "json_schema",
                    "schema": [
                        "type": "object",
                        "properties": [
                            "suggestions": [
                                "type": "array",
                                "items": ["type": "string"],
                            ],
                        ],
                        "required": ["suggestions"],
                        "additionalProperties": false,
                    ],
                ],
            ],
        ]

        var req = URLRequest(url: Self.endpoint)
        req.httpMethod = "POST"
        req.timeoutInterval = 20
        req.setValue("application/json", forHTTPHeaderField: "content-type")
        req.setValue(apiKey, forHTTPHeaderField: "x-api-key")
        req.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        req.httpBody = try JSONSerialization.data(withJSONObject: body)

        let (data, resp) = try await session.data(for: req)
        let status = (resp as? HTTPURLResponse)?.statusCode ?? 0
        let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]

        guard status == 200, let json else {
            let msg = ((json?["error"] as? [String: Any])?["message"] as? String) ?? "request failed"
            throw ClaudeError.http(status, msg)
        }
        if (json["stop_reason"] as? String) == "refusal" { throw ClaudeError.refused }

        let text = (json["content"] as? [[String: Any]] ?? [])
            .filter { $0["type"] as? String == "text" }
            .compactMap { $0["text"] as? String }
            .joined()
        guard let payload = text.data(using: .utf8),
              let parsed = try? JSONSerialization.jsonObject(with: payload) as? [String: Any],
              let list = parsed["suggestions"] as? [String] else {
            throw ClaudeError.badResponse
        }
        return list
            .map { $0.trimmingCharacters(in: .newlines) }
            .filter { !$0.trimmingCharacters(in: .whitespaces).isEmpty }
            .prefix(3)
            .map { $0 }
    }
}
