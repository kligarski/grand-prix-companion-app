import UIKit

enum LaunchScreen {
  private static let key = "launchScreenAppearance"

  static var appearance: String {
    get { UserDefaults.standard.string(forKey: key) ?? "system" }
    set { UserDefaults.standard.set(newValue, forKey: key) }
  }

  static var style: UIUserInterfaceStyle {
    switch appearance {
    case "light": .light
    case "dark": .dark
    default: .unspecified
    }
  }

  private static var snapshots: [URL] {
    let library = FileManager.default.urls(for: .libraryDirectory, in: .userDomainMask)[0]
    let folder = library.appendingPathComponent("SplashBoard/Snapshots/\(Bundle.main.bundleIdentifier!) - {DEFAULT GROUP}")
    return (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
  }

  static func clearSnapshots() {
    snapshots.forEach { try? FileManager.default.removeItem(at: $0) }
  }

  static func replaceSnapshots() {
    guard style != .unspecified, let picture = render() else { return }
    snapshots.forEach { try? picture.write(to: $0) }
  }

  private static func render() -> Data? {
    guard
      let scene = UIApplication.shared.connectedScenes.first as? UIWindowScene,
      let view = UIStoryboard(name: "SplashScreen", bundle: nil).instantiateInitialViewController()?.view
    else { return nil }
    let window = UIWindow(windowScene: scene)
    view.overrideUserInterfaceStyle = style
    view.frame = window.bounds
    window.addSubview(view)
    window.layoutIfNeeded()
    return UIGraphicsImageRenderer(bounds: view.bounds).pngData { view.layer.render(in: $0.cgContext) }
  }
}
