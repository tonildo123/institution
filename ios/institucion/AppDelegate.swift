import UIKit
import FirebaseCore
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    FirebaseApp.configure()

    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "institucion",
      in: window,
      launchOptions: launchOptions
    )

    screenProtection.start(window: window)

    return true
  }

  private let screenProtection = ScreenProtection()
}

/// iOS no permite bloquear capturas de pantalla (ver docs/screen-capture.md).
/// Lo que sí se puede: tapar el contenido en la vista multitarea y mientras se graba o duplica la pantalla.
final class ScreenProtection {
  private weak var window: UIWindow?
  private var cover: UIView?
  private var inBackground = false

  func start(window: UIWindow?) {
    self.window = window
    let center = NotificationCenter.default
    center.addObserver(self, selector: #selector(willResignActive), name: UIApplication.willResignActiveNotification, object: nil)
    center.addObserver(self, selector: #selector(didBecomeActive), name: UIApplication.didBecomeActiveNotification, object: nil)
    center.addObserver(self, selector: #selector(refresh), name: UIScreen.capturedDidChangeNotification, object: nil)
    refresh()
  }

  @objc private func willResignActive() { inBackground = true; refresh() }
  @objc private func didBecomeActive() { inBackground = false; refresh() }

  @objc private func refresh() {
    guard let window = window else { return }
    let shouldCover = inBackground || UIScreen.main.isCaptured
    if shouldCover, cover == nil {
      let view = UIStoryboard(name: "LaunchScreen", bundle: nil).instantiateInitialViewController()?.view ?? UIView()
      view.backgroundColor = view.backgroundColor ?? .white
      view.frame = window.bounds
      view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      window.addSubview(view)
      cover = view
    } else if !shouldCover {
      cover?.removeFromSuperview()
      cover = nil
    } else if let cover = cover {
      window.bringSubviewToFront(cover)
    }
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
