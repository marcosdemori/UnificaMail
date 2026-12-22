export const ANDROID_BODY_ORIGIN_PREFIX =
  "https://appassets.androidplatform.net/unificamail-body";

/**
 * Returns the virtual HTTP(S) origin prefix required by Android's
 * `WebViewAssetLoader`, or `undefined` on iOS where `WKURLSchemeHandler`
 * serves the default `unificamail-body://localhost` custom scheme.
 */
export function bodyOriginPrefixForPlatform(os: string): string | undefined {
  return os === "android" ? ANDROID_BODY_ORIGIN_PREFIX : undefined;
}
