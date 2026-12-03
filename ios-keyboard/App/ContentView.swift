import SwiftUI

struct ContentView: View {
    @State private var apiKey = SharedSettings.apiKey ?? ""
    @State private var model = AIModel(rawValue: SharedSettings.model) ?? .default
    @State private var aboutMe = SharedSettings.aboutMe
    @State private var aiEnabled = SharedSettings.aiEnabled
    @State private var scratch = ""
    @State private var saved = false
    @State private var testResult: String?
    @State private var testing = false

    var body: some View {
        NavigationStack {
            Form {
                Section("1 · Turn on the keyboard") {
                    Label("Settings → General → Keyboard → Keyboards → Add New Keyboard → ThinkBoard",
                          systemImage: "keyboard")
                    Label("Tap ThinkBoard there and enable **Allow Full Access** so it can reach the AI",
                          systemImage: "network")
                    Button("Open Settings") {
                        if let url = URL(string: UIApplication.openSettingsURLString) {
                            UIApplication.shared.open(url)
                        }
                    }
                }

                Section {
                    SecureField("sk-ant-…", text: $apiKey)
                        .textInputAutocapitalization(.never)
                        .autocorrectionDisabled()
                    Picker("Model", selection: $model) {
                        ForEach(AIModel.allCases) { Text($0.label).tag($0) }
                    }
                    Button(testing ? "Testing…" : "Save & test") { saveAndTest() }
                        .disabled(testing)
                    if let testResult {
                        Text(testResult).font(.footnote).foregroundStyle(.secondary)
                    }
                } header: {
                    Text("2 · Connect Claude")
                } footer: {
                    Text("Your key is stored in this phone's Keychain and only sent to api.anthropic.com. Get one at console.anthropic.com.")
                }

                Section {
                    TextField("e.g. Designer, I write quick lowercase bullet notes", text: $aboutMe, axis: .vertical)
                    Toggle("AI suggestions on", isOn: $aiEnabled)
                } header: {
                    Text("3 · Personalize")
                } footer: {
                    Text("This helps suggestions sound like you. You can also pause AI from the ⏻ button on the keyboard.")
                }

                Section {
                    TextEditor(text: $scratch)
                        .frame(minHeight: 140)
                } header: {
                    Text("Try it here")
                } footer: {
                    Text("Switch to ThinkBoard with the 🌐 key, start typing, and pause. Tap the mode button to cycle **Complete → Expand → Ideas**.")
                }

                Section("Privacy") {
                    Text("ThinkBoard only sees the text around your cursor in the field you're typing in, not your screen or other apps. It sends that text to Claude only after you pause typing, never in password or number fields, and never while AI is paused.")
                        .font(.footnote)
                }
            }
            .navigationTitle("ThinkBoard")
            .onChange(of: aboutMe) { SharedSettings.aboutMe = $0 }
            .onChange(of: aiEnabled) { SharedSettings.aiEnabled = $0 }
            .onChange(of: model) { SharedSettings.model = $0.rawValue }
        }
    }

    private func saveAndTest() {
        let key = apiKey.trimmingCharacters(in: .whitespacesAndNewlines)
        SharedSettings.apiKey = key
        SharedSettings.model = model.rawValue
        guard !key.isEmpty else { testResult = "Key removed."; return }
        testing = true
        testResult = nil
        Task {
            do {
                let out = try await ClaudeClient(apiKey: key, model: model.rawValue)
                    .suggestions(mode: .complete, before: "Ideas for the team offsite: ",
                                 after: "", aboutMe: aboutMe)
                testResult = "✅ Working. Sample: " + (out.first ?? "(empty)")
            } catch {
                testResult = "⚠️ " + error.localizedDescription
            }
            testing = false
        }
    }
}
