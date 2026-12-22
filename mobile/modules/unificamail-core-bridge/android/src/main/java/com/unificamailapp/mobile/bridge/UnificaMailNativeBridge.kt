package com.unificamail.mobile.bridge

import android.content.Context

interface UnificaMailPlatformCallbacks {
  fun onCoreEvent(eventJson: String)
  fun secretGet(key: String): String?
  fun secretSet(key: String, value: String): Int
  fun secretDelete(key: String): Int
}

internal object UnificaMailNativeBridge {
  init {
    System.loadLibrary("unificamail_mobile_ffi")
  }

  @JvmStatic
  external fun nativeConfigurePlatform(
    context: Context,
    callbacks: UnificaMailPlatformCallbacks,
    rootCerts: Array<ByteArray>,
  ): Int

  @JvmStatic
  external fun nativeClearEventListener()

  @JvmStatic
  external fun nativeInit(dataDir: String): String

  @JvmStatic
  external fun nativeShutdown(): String

  @JvmStatic
  external fun nativeInvoke(command: String, payloadJson: String): String

  @JvmStatic
  external fun nativeBodyFetch(url: String): Array<Any?>?
}
