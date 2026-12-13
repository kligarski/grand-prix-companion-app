import ExpoModulesCore
internal import React

public class LaunchScreenSubscriber: ExpoAppDelegateSubscriber {
  public func customizeRootView(_ rootView: UIView) {
    guard let view = (rootView as? RCTSurfaceHostingProxyRootView)?.loadingView else { return }
    view.overrideUserInterfaceStyle = LaunchScreen.style
  }
}
