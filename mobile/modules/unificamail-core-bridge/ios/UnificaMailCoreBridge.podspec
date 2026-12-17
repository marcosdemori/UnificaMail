Pod::Spec.new do |s|
  s.name             = 'UnificaMailCoreBridge'
  s.version          = '0.1.0'
  s.summary          = 'UnificaMail mobile C-ABI bridge to unificamail-core'
  s.description      = 'Links UnificaMailMobileFfi.xcframework into Expo Modules with Keychain SecretStore, QuickLook attachment preview, and isolated WKWebView'
  s.author           = 'OWNER'
  s.homepage         = 'https://unificamail.invalid'
  s.platforms        = { :ios => '16.0' }
  s.source           = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'

  s.source_files = "**/*.{h,m,mm,swift}"
  s.vendored_frameworks = "UnificaMailMobileFfi.xcframework"
  s.libraries = "resolv"
  s.frameworks = "Security", "SystemConfiguration", "CoreFoundation", "WebKit", "QuickLook"

  s.pod_target_xcconfig = {
    'DEFINES_MODULE' => 'YES',
    'SWIFT_COMPILATION_MODE' => 'wholemodule',
    'EXCLUDED_ARCHS[sdk=iphonesimulator*]' => 'x86_64'
  }
end
