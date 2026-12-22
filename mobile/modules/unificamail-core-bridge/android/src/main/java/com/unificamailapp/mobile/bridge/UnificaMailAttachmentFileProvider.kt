package com.unificamail.mobile.bridge

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File

/**
 * Dedicated FileProvider subclass scoped strictly to UnificaMail's exported
 * attachment cache directories so other libraries' FileProvider declarations
 * cannot collide and the core SQLite database is never exposed.
 */
class UnificaMailAttachmentFileProvider : FileProvider() {
  companion object {
    fun resolveAllowedAttachmentUri(context: Context, rawPath: String): Uri? {
      val target = runCatching { File(rawPath).canonicalFile }.getOrNull() ?: return null
      if (!target.isFile) {
        return null
      }
      val allowedRoots = listOf(
        File(context.filesDir, "unificamail/attachment-cache"),
        File(context.cacheDir, "attachment-cache"),
      ).mapNotNull { root ->
        runCatching { root.canonicalPath }.getOrNull()
      }

      val targetPath = target.path
      val withinAllowedDir = allowedRoots.any { root ->
        targetPath.startsWith(root + File.separator)
      }
      if (!withinAllowedDir) {
        return null
      }
      val authority = "${context.packageName}.unificamail.fileprovider"
      return runCatching { getUriForFile(context, authority, target) }.getOrNull()
    }
  }
}
