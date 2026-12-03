import Foundation
import Security

/// Settings shared between the app and the keyboard extension.
/// Non-secret preferences live in App Group UserDefaults; the API key lives in a
/// Keychain item that both targets can read (same keychain-access-groups entitlement).
enum SharedSettings {
    static let appGroup = "group.com.example.thinkboard"
    private static var defaults: UserDefaults { UserDefaults(suiteName: appGroup) ?? .standard }

    // MARK: Preferences

    static var model: String {
        get { defaults.string(forKey: "model") ?? AIModel.default.rawValue }
        set { defaults.set(newValue, forKey: "model") }
    }

    static var aiEnabled: Bool {
        get { defaults.object(forKey: "aiEnabled") as? Bool ?? true }
        set { defaults.set(newValue, forKey: "aiEnabled") }
    }

    /// Short description of the user's style/context, e.g. "Product manager, terse bullet notes".
    static var aboutMe: String {
        get { defaults.string(forKey: "aboutMe") ?? "" }
        set { defaults.set(newValue, forKey: "aboutMe") }
    }

    // MARK: API key (Keychain)

    private static let keychainService = "com.example.thinkboard.apikey"

    static var apiKey: String? {
        get {
            let query: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: keychainService,
                kSecReturnData as String: true,
                kSecMatchLimit as String: kSecMatchLimitOne,
            ]
            var out: AnyObject?
            guard SecItemCopyMatching(query as CFDictionary, &out) == errSecSuccess,
                  let data = out as? Data else { return nil }
            let key = String(data: data, encoding: .utf8)
            return (key?.isEmpty ?? true) ? nil : key
        }
        set {
            let base: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: keychainService,
            ]
            SecItemDelete(base as CFDictionary)
            guard let newValue, !newValue.isEmpty else { return }
            var add = base
            add[kSecValueData as String] = Data(newValue.utf8)
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock
            SecItemAdd(add as CFDictionary, nil)
        }
    }
}

enum AIModel: String, CaseIterable, Identifiable {
    case opus = "claude-opus-5-5"
    case sonnet = "claude-sonnet-5-5"
    case haiku = "claude-haiku-5-5"

    static let `default`: AIModel = .opus
    var id: String { rawValue }

    var label: String {
        switch self {
        case .opus: return "Opus 5.5: best quality"
        case .sonnet: return "Sonnet 5.5: balanced"
        case .haiku: return "Haiku 5.5: fastest, cheapest"
        }
    }
}
