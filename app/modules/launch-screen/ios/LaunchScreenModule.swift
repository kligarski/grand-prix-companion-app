import ExpoModulesCore

public class LaunchScreenModule: Module {
  public func definition() -> ModuleDefinition {
    Name("LaunchScreen")

    AsyncFunction("setAppearance") { (appearance: String) in
      guard appearance != LaunchScreen.appearance else { return }
      LaunchScreen.appearance = appearance
      if LaunchScreen.style == .unspecified {
        LaunchScreen.clearSnapshots()
      } else {
        LaunchScreen.replaceSnapshots()
      }
    }.runOnQueue(.main)

    OnAppEntersBackground {
      LaunchScreen.replaceSnapshots()
    }
  }
}
