import UIKit

/// The strip above the keys: [mode button] [suggestion chips…] [AI on/off].
final class SuggestionBar: UIView {
    var onModeTap: (() -> Void)?
    var onPick: ((String) -> Void)?
    var onToggleAI: (() -> Void)?

    private let modeButton = UIButton(type: .system)
    private let powerButton = UIButton(type: .system)
    private let scroll = UIScrollView()
    private let chips = UIStackView()
    private let statusLabel = UILabel()
    private let spinner = UIActivityIndicatorView(style: .medium)
    private(set) var isShowingStatus = false

    override init(frame: CGRect) {
        super.init(frame: frame)

        modeButton.tintColor = .systemIndigo
        modeButton.titleLabel?.font = .systemFont(ofSize: 13, weight: .semibold)
        modeButton.addTarget(self, action: #selector(modeTapped), for: .touchUpInside)
        modeButton.accessibilityHint = "Switches between complete, expand and ideas"

        powerButton.setImage(UIImage(systemName: "power"), for: .normal)
        powerButton.addTarget(self, action: #selector(powerTapped), for: .touchUpInside)
        powerButton.accessibilityLabel = "Toggle AI suggestions"

        scroll.showsHorizontalScrollIndicator = false
        chips.axis = .horizontal
        chips.spacing = 6
        chips.translatesAutoresizingMaskIntoConstraints = false
        scroll.addSubview(chips)

        statusLabel.font = .systemFont(ofSize: 13)
        statusLabel.textColor = .secondaryLabel
        statusLabel.adjustsFontSizeToFitWidth = true
        statusLabel.minimumScaleFactor = 0.7
        statusLabel.isHidden = true

        spinner.hidesWhenStopped = true

        let middle = UIView()
        [scroll, statusLabel, spinner].forEach {
            $0.translatesAutoresizingMaskIntoConstraints = false
            middle.addSubview($0)
        }
        let row = UIStackView(arrangedSubviews: [modeButton, middle, powerButton])
        row.spacing = 6
        row.translatesAutoresizingMaskIntoConstraints = false
        addSubview(row)

        NSLayoutConstraint.activate([
            row.leadingAnchor.constraint(equalTo: leadingAnchor, constant: 6),
            row.trailingAnchor.constraint(equalTo: trailingAnchor, constant: -6),
            row.topAnchor.constraint(equalTo: topAnchor, constant: 4),
            row.bottomAnchor.constraint(equalTo: bottomAnchor, constant: -4),
            modeButton.widthAnchor.constraint(equalToConstant: 92),
            powerButton.widthAnchor.constraint(equalToConstant: 32),

            scroll.leadingAnchor.constraint(equalTo: middle.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: middle.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: middle.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: middle.bottomAnchor),
            chips.leadingAnchor.constraint(equalTo: scroll.contentLayoutGuide.leadingAnchor),
            chips.trailingAnchor.constraint(equalTo: scroll.contentLayoutGuide.trailingAnchor),
            chips.topAnchor.constraint(equalTo: scroll.contentLayoutGuide.topAnchor),
            chips.bottomAnchor.constraint(equalTo: scroll.contentLayoutGuide.bottomAnchor),
            chips.heightAnchor.constraint(equalTo: scroll.frameLayoutGuide.heightAnchor),

            statusLabel.leadingAnchor.constraint(equalTo: middle.leadingAnchor, constant: 4),
            statusLabel.trailingAnchor.constraint(equalTo: middle.trailingAnchor),
            statusLabel.centerYAnchor.constraint(equalTo: middle.centerYAnchor),
            spinner.centerXAnchor.constraint(equalTo: middle.centerXAnchor),
            spinner.centerYAnchor.constraint(equalTo: middle.centerYAnchor),
        ])
    }

    required init?(coder: NSCoder) { fatalError("init(coder:) has not been implemented") }

    func setMode(_ mode: SuggestionMode) {
        modeButton.setImage(UIImage(systemName: mode.symbol), for: .normal)
        modeButton.setTitle(" " + mode.title, for: .normal)
    }

    func setAIEnabled(_ on: Bool) {
        powerButton.tintColor = on ? .systemGreen : .secondaryLabel
    }

    func setLoading(_ loading: Bool) {
        if loading {
            spinner.startAnimating()
            statusLabel.isHidden = true
            chips.arrangedSubviews.forEach { $0.alpha = 0.35 }
        } else {
            spinner.stopAnimating()
        }
    }

    func show(status: String) {
        isShowingStatus = true
        clearChips()
        statusLabel.text = status
        statusLabel.isHidden = false
    }

    func show(suggestions: [String]) {
        isShowingStatus = false
        statusLabel.isHidden = true
        clearChips()
        for s in suggestions {
            var config = UIButton.Configuration.tinted()
            config.title = s.trimmingCharacters(in: .whitespaces)
            config.cornerStyle = .capsule
            config.baseForegroundColor = .label
            config.baseBackgroundColor = .systemIndigo
            config.titleLineBreakMode = .byTruncatingTail
            config.contentInsets = NSDirectionalEdgeInsets(top: 4, leading: 10, bottom: 4, trailing: 10)
            let b = UIButton(configuration: config, primaryAction: UIAction { [weak self] _ in
                self?.onPick?(s)
            })
            b.widthAnchor.constraint(lessThanOrEqualToConstant: 260).isActive = true
            chips.addArrangedSubview(b)
        }
        scroll.setContentOffset(.zero, animated: false)
    }

    private func clearChips() {
        chips.arrangedSubviews.forEach { $0.removeFromSuperview() }
    }

    @objc private func modeTapped() { onModeTap?() }
    @objc private func powerTapped() { onToggleAI?() }
}
