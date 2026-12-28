package app.simrelay

import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

/**
 * On a home network there is no HTTPS to say which server answers, and another network can have a computer at the same
 * address. Only the real server knows the hash of this phone's key, so only it can answer a random question with it.
 */
object ServerProof {
    fun newQuestion(): String = hex(ByteArray(16).also(SecureRandom()::nextBytes))

    fun answer(token: String, question: String): String {
        val hash = hex(MessageDigest.getInstance("SHA-256").digest(token.toByteArray()))
        val mac = Mac.getInstance("HmacSHA256").apply { init(SecretKeySpec(hash.toByteArray(), "HmacSHA256")) }
        return hex(mac.doFinal("simrelay-server:$question".toByteArray()))
    }

    private fun hex(bytes: ByteArray) = bytes.joinToString("") { "%02x".format(it) }
}
