package app.simrelay

import java.net.URI

object ServerAddress {
    /** Returns the address as "https://host[:port]", or null if it cannot be used safely. */
    fun parse(input: String): String? {
        val text = input.trim()
        if (text.isEmpty()) return null
        val withScheme = if ("://" in text) text else {
            val host = text.substringBefore('/').substringBefore(':')
            (if (isPrivate(host)) "http://" else "https://") + text
        }
        val uri = runCatching { URI(withScheme) }.getOrNull() ?: return null
        val host = uri.host?.lowercase() ?: return null
        val scheme = uri.scheme.lowercase()
        if (uri.userInfo != null) return null
        if (scheme != "https" && !(scheme == "http" && isPrivate(host))) return null
        return "$scheme://$host" + if (uri.port == -1) "" else ":${uri.port}"
    }

    /** Home networks, this device, and private VPNs such as Tailscale. */
    private fun isPrivate(host: String): Boolean {
        val name = host.lowercase()
        if (name == "localhost" || name.endsWith(".local")) return true
        val octets = name.split('.').map { it.toIntOrNull()?.takeIf { n -> n in 0..255 } ?: return false }
        if (octets.size != 4) return false
        val (a, b) = octets
        return a == 10 || a == 127 || (a == 192 && b == 168) || (a == 172 && b in 16..31) || (a == 100 && b in 64..127)
    }
}
