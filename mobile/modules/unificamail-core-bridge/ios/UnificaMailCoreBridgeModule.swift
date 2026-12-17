import ExpoModulesCore
import Foundation
import UnificaMailMobileFfi
import QuickLook
import UIKit

private final class ModuleHolder: @unchecked Sendable {
  static let shared = ModuleHolder()
  private let lock = NSLock()
  private weak var module: UnificaMailCoreBridgeModule?

  func set(_ module: UnificaMailCoreBridgeModule?) {
    lock.lock()
    defer { lock.unlock() }
    self.module = module
  }

  func current() -> UnificaMailCoreBridgeModule? {
    lock.lock()
    defer { lock.unlock() }
    return module
  }
}

private let unificamailEventTrampoline: UnificaMailEventCallback = { ptr in
  guard let ptr else { return }
  let json = String(cString: ptr)
  ModuleHolder.shared.current()?.sendEvent("onCoreEvent", ["json": json])
}

private func consumeRustString(_ ptr: UnsafeMutablePointer<CChar>?) throws -> String {
  guard let ptr else {
    throw NSError(
      domain: "UnificaMailCoreBridge",
      code: -1,
      userInfo: [NSLocalizedDescriptionKey: "Rust FFI returned a null pointer"]
    )
  }
  defer { unificamail_string_free(ptr) }
  return String(cString: ptr)
}

private func defaultUnificaMailDataDir() throws -> URL {
  let appSupport = try FileManager.default.url(
    for: .applicationSupportDirectory,
    in: .userDomainMask,
    appropriateFor: nil,
    create: true
  )
  let unificamailDir = appSupport.appendingPathComponent("unificamail", isDirectory: true)
  try FileManager.default.createDirectory(
    at: unificamailDir,
    withIntermediateDirectories: true,
    attributes: nil
  )
  return unificamailDir
}

private func topViewController() -> UIViewController? {
  let scenes = UIApplication.shared.connectedScenes
    .compactMap { $0 as? UIWindowScene }
    .filter { $0.activationState == .foregroundActive || $0.activationState == .foregroundInactive }
  let root = scenes.first?.windows.first(where: { $0.isKeyWindow })?.rootViewController
    ?? scenes.first?.windows.first?.rootViewController
  var current = root
  while let presented = current?.presentedViewController {
    current = presented
  }
  return current
}

private final class SingleFilePreviewDataSource: NSObject, QLPreviewControllerDataSource {
  let fileURL: URL

  init(fileURL: URL) {
    self.fileURL = fileURL
  }

  func numberOfPreviewItems(in controller: QLPreviewController) -> Int {
    1
  }

  func previewController(_ controller: QLPreviewController, previewItemAt index: Int) -> QLPreviewItem {
    fileURL as NSURL
  }
}

public class UnificaMailCoreBridgeModule: Module {
  private var previewDataSource: SingleFilePreviewDataSource?
  private var activeBgTask: UIBackgroundTaskIdentifier = .invalid

  public func definition() -> ModuleDefinition {
    Name("UnificaMailCoreBridge")

    Events("onCoreEvent")

    OnCreate {
      ModuleHolder.shared.set(self)
      unificamail_set_secret_store(
        unificamailKeychainGet,
        unificamailKeychainSet,
        unificamailKeychainDelete,
        unificamailKeychainFreeString
      )
      unificamail_set_event_listener(unificamailEventTrampoline)
    }

    OnDestroy {
      unificamail_set_event_listener(nil)
      ModuleHolder.shared.set(nil)
    }

    AsyncFunction("initCore") { (dataDir: String?) -> String in
      let targetPath: String
      if let dataDir, !dataDir.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
        targetPath = dataDir
      } else {
        targetPath = try defaultUnificaMailDataDir().path
      }
      return try targetPath.withCString { cPath in
        try consumeRustString(unificamail_init(cPath))
      }
    }

    AsyncFunction("shutdownCore") { () -> String in
      try consumeRustString(unificamail_shutdown())
    }

    AsyncFunction("invoke") { (command: String, payloadJson: String) -> String in
      try command.withCString { cCommand in
        try payloadJson.withCString { cPayload in
          try consumeRustString(unificamail_invoke(cCommand, cPayload))
        }
      }
    }

    Function("copyToClipboard") { (text: String) in
      DispatchQueue.main.async {
        UIPasteboard.general.string = text
      }
    }

    AsyncFunction("openExternalUrl") { (urlString: String, promise: Promise) in
      guard let url = URL(string: urlString),
        let scheme = url.scheme?.lowercased(),
        scheme == "http" || scheme == "https" || scheme == "mailto"
      else {
        promise.resolve(false)
        return
      }
      DispatchQueue.main.async {
        UIApplication.shared.open(url, options: [:]) { opened in
          promise.resolve(opened)
        }
      }
    }

    AsyncFunction("previewFile") { (path: String, promise: Promise) in
      let fileURL = URL(fileURLWithPath: path)
      guard FileManager.default.fileExists(atPath: fileURL.path) else {
        promise.resolve(false)
        return
      }
      DispatchQueue.main.async { [weak self] in
        guard let self, let presenter = topViewController() else {
          promise.resolve(false)
          return
        }
        let dataSource = SingleFilePreviewDataSource(fileURL: fileURL)
        self.previewDataSource = dataSource
        let controller = QLPreviewController()
        controller.dataSource = dataSource
        presenter.present(controller, animated: true) {
          promise.resolve(true)
        }
      }
    }

    AsyncFunction("shareFile") { (path: String, promise: Promise) in
      let fileURL = URL(fileURLWithPath: path)
      guard FileManager.default.fileExists(atPath: fileURL.path) else {
        promise.resolve(false)
        return
      }
      DispatchQueue.main.async {
        guard let presenter = topViewController() else {
          promise.resolve(false)
          return
        }
        let sheet = UIActivityViewController(activityItems: [fileURL], applicationActivities: nil)
        if let popover = sheet.popoverPresentationController {
          popover.sourceView = presenter.view
          popover.sourceRect = CGRect(
            x: presenter.view.bounds.midX,
            y: presenter.view.bounds.midY,
            width: 0,
            height: 0
          )
          popover.permittedArrowDirections = []
        }
        presenter.present(sheet, animated: true) {
          promise.resolve(true)
        }
      }
    }

    AsyncFunction("beginBackgroundDrain") { (timeoutSeconds: Double, promise: Promise) in
      let bounded = max(1.0, min(timeoutSeconds, 25.0))
      DispatchQueue.main.async { [weak self] in
        guard let self else {
          promise.resolve(nil)
          return
        }
        if self.activeBgTask != .invalid {
          UIApplication.shared.endBackgroundTask(self.activeBgTask)
          self.activeBgTask = .invalid
        }
        var taskId: UIBackgroundTaskIdentifier = .invalid
        taskId = UIApplication.shared.beginBackgroundTask(withName: "UnificaMailBackgroundDrain") {
          if taskId != .invalid {
            UIApplication.shared.endBackgroundTask(taskId)
          }
          if self.activeBgTask == taskId {
            self.activeBgTask = .invalid
          }
        }
        self.activeBgTask = taskId
        DispatchQueue.main.asyncAfter(deadline: .now() + bounded) { [weak self] in
          guard let self else { return }
          if self.activeBgTask == taskId && taskId != .invalid {
            UIApplication.shared.endBackgroundTask(taskId)
            self.activeBgTask = .invalid
          }
        }
        promise.resolve(nil)
      }
    }

    View(UnificaMailBodyView.self) {
      Events("onLinkPress", "onBodyLoaded", "onBodyError")

      Prop("bodyUrl") { (view: UnificaMailBodyView, url: String?) in
        view.setBodyUrl(url)
      }

      Prop("darkMode") { (view: UnificaMailBodyView, darkMode: Bool) in
        view.setDarkMode(darkMode)
      }

      Prop("bottomInset") { (view: UnificaMailBodyView, bottomInset: Double) in
        view.setBottomInset(bottomInset)
      }
    }
  }
}
