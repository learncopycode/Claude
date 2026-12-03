import UIKit

/// ThinkBoard keyboard: a normal QWERTY keyboard with an AI suggestion bar on top.
final class KeyboardViewController: UIInputViewController {

    // MARK: State

    private enum Layout { case letters, numbers, symbols }
    private var layout: Layout = .letters { didSet { rebuildKeys() } }
    private var shiftOn = true { didSet { updateKeyCaps() } }
    private var capsLock = false
    private var lastShiftTap = Date.distantPast

    private var mode: SuggestionMode = .complete
    private var fetchTask: Task<Void, Never>?
    private var debounce: Timer?
    private var lastContextKey = ""
    private var deleteTimer: Timer?

    // MARK: Views

    private let bar = SuggestionBar()
    private let keysStack = UIStackView()
    private var letterButtons: [UIButton] = []
    private var heightConstraint: NSLayoutConstraint?

    // MARK: Lifecycle

    override func viewDidLoad() {
        super.viewDidLoad()
        guard let root = inputView else { return }
        root.allowsSelfSizing = true

        bar.translatesAutoresizingMaskIntoConstraints = false
        bar.onModeTap = { [weak self] in self?.cycleMode() }
        bar.onPick = { [weak self] text in self?.apply(suggestion: text) }
        bar.onToggleAI = { [weak self] in self?.toggleAI() }

        keysStack.axis = .vertical
        keysStack.spacing = 10
        keysStack.distribution = .fillEqually
        keysStack.translatesAutoresizingMaskIntoConstraints = false

        root.addSubview(bar)
        root.addSubview(keysStack)
        let h = root.heightAnchor.constraint(equalToConstant: 270)
        h.priority = .defaultHigh
        heightConstraint = h
        NSLayoutConstraint.activate([
            h,
            bar.topAnchor.constraint(equalTo: root.topAnchor),
            bar.leadingAnchor.constraint(equalTo: root.leadingAnchor),
            bar.trailingAnchor.constraint(equalTo: root.trailingAnchor),
            bar.heightAnchor.constraint(equalToConstant: 44),
            keysStack.topAnchor.constraint(equalTo: bar.bottomAnchor, constant: 6),
            keysStack.leadingAnchor.constraint(equalTo: root.leadingAnchor, constant: 3),
            keysStack.trailingAnchor.constraint(equalTo: root.trailingAnchor, constant: -3),
            keysStack.bottomAnchor.constraint(equalTo: root.bottomAnchor, constant: -4),
        ])
        rebuildKeys()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        bar.setMode(mode)
        refreshBarState()
        updateAutoShift()
    }

    override func textDidChange(_ textInput: UITextInput?) {
        super.textDidChange(textInput)
        updateAutoShift()
        scheduleSuggestions()
    }

    // MARK: AI suggestions

    private var aiAllowedHere: Bool {
        guard SharedSettings.aiEnabled, hasFullAccess, SharedSettings.apiKey != nil else { return false }
        let proxy = textDocumentProxy
        if proxy.isSecureTextEntry == true { return false }
        if let type = proxy.textContentType ?? nil,
           [.password, .newPassword, .oneTimeCode, .creditCardNumber].contains(type) { return false }
        switch proxy.keyboardType ?? .default {
        case .numberPad, .phonePad, .decimalPad, .asciiCapableNumberPad: return false
        default: return true
        }
    }

    private func refreshBarState() {
        if !SharedSettings.aiEnabled {
            bar.show(status: "AI paused: tap ⏻ to resume")
        } else if !hasFullAccess {
            bar.show(status: "Turn on Allow Full Access for AI suggestions")
        } else if SharedSettings.apiKey == nil {
            bar.show(status: ClaudeError.noKey.localizedDescription)
        } else if bar.isShowingStatus {
            bar.show(suggestions: [])
        }
        bar.setAIEnabled(SharedSettings.aiEnabled)
    }

    private func scheduleSuggestions(immediately: Bool = false) {
        debounce?.invalidate()
        guard aiAllowedHere else { refreshBarState(); return }
        let delay = immediately ? 0.01 : 0.7   // wait for a pause in typing
        debounce = Timer.scheduledTimer(withTimeInterval: delay, repeats: false) { [weak self] _ in
            self?.fetchSuggestions(force: immediately)
        }
    }

    private func fetchSuggestions(force: Bool) {
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        let after = textDocumentProxy.documentContextAfterInput ?? ""
        guard before.trimmingCharacters(in: .whitespacesAndNewlines).count >= 3 else {
            bar.show(suggestions: [])
            return
        }
        let key = "\(mode.rawValue)|\(before)|\(after)"
        if key == lastContextKey && !force { return }
        lastContextKey = key

        guard let apiKey = SharedSettings.apiKey else { return }
        let client = ClaudeClient(apiKey: apiKey, model: SharedSettings.model)
        let mode = self.mode
        let aboutMe = SharedSettings.aboutMe

        fetchTask?.cancel()
        bar.setLoading(true)
        fetchTask = Task { [weak self] in
            do {
                let list = try await client.suggestions(mode: mode, before: before,
                                                        after: after, aboutMe: aboutMe)
                guard !Task.isCancelled else { return }
                await MainActor.run {
                    self?.bar.setLoading(false)
                    self?.bar.show(suggestions: list)
                }
            } catch {
                guard !Task.isCancelled, (error as? URLError)?.code != .cancelled else { return }
                await MainActor.run {
                    self?.bar.setLoading(false)
                    self?.bar.show(status: error.localizedDescription)
                    self?.lastContextKey = ""
                }
            }
        }
    }

    private func cycleMode() {
        mode = mode.next
        bar.setMode(mode)
        bar.show(suggestions: [])
        lastContextKey = ""
        scheduleSuggestions(immediately: true)
    }

    private func toggleAI() {
        SharedSettings.aiEnabled.toggle()
        fetchTask?.cancel()
        bar.setLoading(false)
        lastContextKey = ""
        refreshBarState()
        if SharedSettings.aiEnabled { scheduleSuggestions(immediately: true) }
    }

    private func apply(suggestion: String) {
        let proxy = textDocumentProxy
        let before = proxy.documentContextBeforeInput ?? ""
        let currentLine = before.components(separatedBy: "\n").last ?? ""

        switch mode {
        case .complete:
            var text = suggestion
            if let last = before.last, !last.isWhitespace, let first = text.first,
               first.isLetter || first.isNumber {
                text = " " + text
            }
            proxy.insertText(text)
        case .expand:
            for _ in 0..<currentLine.count { proxy.deleteBackward() }
            proxy.insertText(suggestion)
        case .ideas:
            let prefix = Self.bulletPrefix(of: currentLine)
            let needsNewline = !(before.isEmpty || before.hasSuffix("\n"))
            proxy.insertText((needsNewline ? "\n" : "") + prefix + suggestion)
        }
        lastContextKey = ""
        bar.show(suggestions: [])
    }

    /// Reuses the bullet style of the current line ("- ", "• ", "* ", "3. " → "4. ").
    static func bulletPrefix(of line: String) -> String {
        let trimmed = line.drop(while: { $0 == " " })
        let indent = String(line.prefix(line.count - trimmed.count))
        for marker in ["- ", "• ", "* ", "– "] where trimmed.hasPrefix(marker) {
            return indent + marker
        }
        let digits = trimmed.prefix(while: { $0.isNumber })
        if let n = Int(digits), trimmed.dropFirst(digits.count).hasPrefix(". ") {
            return indent + "\(n + 1). "
        }
        return "• "
    }

    // MARK: Keys

    private static let letterRows = ["qwertyuiop", "asdfghjkl", "zxcvbnm"]
    private static let numberRows = ["1234567890", "-/:;()$&@\"", ".,?!'"]
    private static let symbolRows = ["[]{}#%^*+=", "_\\|~<>€£¥•", ".,?!'"]

    private func rebuildKeys() {
        keysStack.arrangedSubviews.forEach { $0.removeFromSuperview() }
        letterButtons.removeAll()

        let rows: [String]
        switch layout {
        case .letters: rows = Self.letterRows
        case .numbers: rows = Self.numberRows
        case .symbols: rows = Self.symbolRows
        }

        // Row 1 & 2: plain character keys.
        keysStack.addArrangedSubview(row(rows[0].map { charKey(String($0)) },
                                         inset: 0))
        keysStack.addArrangedSubview(row(rows[1].map { charKey(String($0)) },
                                         inset: layout == .letters ? 16 : 0))

        // Row 3: shift / symbols toggle + characters + backspace.
        let left: UIButton
        if layout == .letters {
            left = specialKey(image: "shift", action: #selector(shiftTapped))
        } else {
            left = specialKey(title: layout == .numbers ? "#+=" : "123",
                              action: #selector(symbolsToggleTapped))
        }
        let back = specialKey(image: "delete.left", action: #selector(backspaceDown))
        back.addTarget(self, action: #selector(backspaceUp), for: [.touchUpInside, .touchUpOutside, .touchCancel])
        var third: [UIView] = [left]
        third += rows[2].map { charKey(String($0)) }
        third.append(back)
        let thirdRow = row(third, inset: 0)
        left.widthAnchor.constraint(equalToConstant: 44).isActive = true
        back.widthAnchor.constraint(equalToConstant: 44).isActive = true
        keysStack.addArrangedSubview(thirdRow)

        // Row 4: layout switch, globe, space, return.
        let switcher = specialKey(title: layout == .letters ? "123" : "ABC",
                                  action: #selector(layoutSwitchTapped))
        let globe = specialKey(image: "globe", action: nil)
        globe.addTarget(self, action: #selector(handleInputModeList(from:with:)), for: .allTouchEvents)
        globe.isHidden = !needsInputModeSwitchKey
        let space = specialKey(title: "space", action: #selector(spaceTapped))
        space.backgroundColor = Self.keyColor
        let ret = specialKey(title: "return", action: #selector(returnTapped))
        let bottom = UIStackView(arrangedSubviews: [switcher, globe, space, ret])
        bottom.spacing = 6
        switcher.widthAnchor.constraint(equalToConstant: 50).isActive = true
        globe.widthAnchor.constraint(equalToConstant: 44).isActive = true
        ret.widthAnchor.constraint(equalToConstant: 84).isActive = true
        keysStack.addArrangedSubview(bottom)

        updateKeyCaps()
    }

    private func row(_ keys: [UIView], inset: CGFloat) -> UIView {
        let stack = UIStackView(arrangedSubviews: keys)
        stack.spacing = 6
        stack.distribution = .fill
        // Make all character keys equal width.
        let chars = keys.compactMap { $0 as? UIButton }.filter { $0.tag == 1 }
        if let first = chars.first {
            chars.dropFirst().forEach { $0.widthAnchor.constraint(equalTo: first.widthAnchor).isActive = true }
        }
        guard inset > 0 else { return stack }
        let wrap = UIView()
        stack.translatesAutoresizingMaskIntoConstraints = false
        wrap.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.topAnchor.constraint(equalTo: wrap.topAnchor),
            stack.bottomAnchor.constraint(equalTo: wrap.bottomAnchor),
            stack.leadingAnchor.constraint(equalTo: wrap.leadingAnchor, constant: inset),
            stack.trailingAnchor.constraint(equalTo: wrap.trailingAnchor, constant: -inset),
        ])
        return wrap
    }

    private static let keyColor = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(white: 0.42, alpha: 1) : .white }
    private static let specialColor = UIColor { $0.userInterfaceStyle == .dark
        ? UIColor(white: 0.27, alpha: 1) : UIColor(red: 0.67, green: 0.69, blue: 0.73, alpha: 1) }

    private func charKey(_ char: String) -> UIButton {
        let b = UIButton(type: .system)
        b.tag = 1
        b.accessibilityLabel = char
        b.setTitle(char, for: .normal)
        b.titleLabel?.font = .systemFont(ofSize: 22)
        b.setTitleColor(.label, for: .normal)
        b.backgroundColor = Self.keyColor
        b.layer.cornerRadius = 5
        b.layer.shadowColor = UIColor.black.cgColor
        b.layer.shadowOpacity = 0.25
        b.layer.shadowOffset = CGSize(width: 0, height: 1)
        b.layer.shadowRadius = 0
        b.addTarget(self, action: #selector(charTapped(_:)), for: .touchUpInside)
        if layout == .letters { letterButtons.append(b) }
        return b
    }

    private func specialKey(title: String? = nil, image: String? = nil, action: Selector?) -> UIButton {
        let b = UIButton(type: .system)
        if let title {
            b.setTitle(title, for: .normal)
            b.titleLabel?.font = .systemFont(ofSize: 16)
        }
        if let image { b.setImage(UIImage(systemName: image), for: .normal) }
        b.tintColor = .label
        b.setTitleColor(.label, for: .normal)
        b.backgroundColor = Self.specialColor
        b.layer.cornerRadius = 5
        if let action { b.addTarget(self, action: action, for: .touchDown) }
        return b
    }

    private func updateKeyCaps() {
        for b in letterButtons {
            guard let c = b.accessibilityLabel else { continue }
            b.setTitle(shiftOn ? c.uppercased() : c, for: .normal)
        }
    }

    private func updateAutoShift() {
        guard layout == .letters, !capsLock else { return }
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        let trimmed = before.trimmingCharacters(in: .whitespaces)
        let startOfSentence = trimmed.isEmpty || trimmed.hasSuffix(".") || trimmed.hasSuffix("!")
            || trimmed.hasSuffix("?") || before.hasSuffix("\n")
        if textDocumentProxy.autocapitalizationType == UITextAutocapitalizationType.none {
            shiftOn = false
        } else {
            shiftOn = startOfSentence && (before.isEmpty || before.last?.isWhitespace == true)
        }
    }

    // MARK: Key actions

    @objc private func charTapped(_ sender: UIButton) {
        guard let title = sender.title(for: .normal) else { return }
        UIDevice.current.playInputClick()
        textDocumentProxy.insertText(title)
        if shiftOn && !capsLock && layout == .letters { shiftOn = false }
    }

    @objc private func shiftTapped() {
        let now = Date()
        if now.timeIntervalSince(lastShiftTap) < 0.3 {
            capsLock = true
            shiftOn = true
        } else {
            capsLock = false
            shiftOn.toggle()
        }
        lastShiftTap = now
    }

    @objc private func backspaceDown() {
        textDocumentProxy.deleteBackward()
        deleteTimer?.invalidate()
        deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.45, repeats: false) { [weak self] _ in
            self?.deleteTimer = Timer.scheduledTimer(withTimeInterval: 0.08, repeats: true) { _ in
                self?.textDocumentProxy.deleteBackward()
            }
        }
    }

    @objc private func backspaceUp() {
        deleteTimer?.invalidate()
        deleteTimer = nil
    }

    @objc private func spaceTapped() {
        // Double-space → ". " like the system keyboard.
        let before = textDocumentProxy.documentContextBeforeInput ?? ""
        if before.hasSuffix(" "), let prev = before.dropLast().last, prev.isLetter || prev.isNumber {
            textDocumentProxy.deleteBackward()
            textDocumentProxy.insertText(". ")
        } else {
            textDocumentProxy.insertText(" ")
        }
        if layout != .letters { layout = .letters }
    }

    @objc private func returnTapped() { textDocumentProxy.insertText("\n") }

    @objc private func layoutSwitchTapped() { layout = layout == .letters ? .numbers : .letters }

    @objc private func symbolsToggleTapped() { layout = layout == .numbers ? .symbols : .numbers }
}
