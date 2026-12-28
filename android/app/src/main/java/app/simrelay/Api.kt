package app.simrelay

import org.json.JSONException
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL

/** The server answered, but refused the request. */
class ApiException(val code: Int, message: String) : IOException(message)

class Message(val id: String, val to: String, val text: String)

class Api(private val server: String, val token: String?) {

    fun pair(code: String, phoneName: String): String =
        post("/device/pair", JSONObject().put("code", code).put("name", phoneName)).getString("token")

    fun next(waitSeconds: Int): Message? =
        request("GET", "/device/next?wait=$waitSeconds", null, waitSeconds)
            ?.let { Message(it.getString("id"), it.getString("to"), it.getString("text")) }

    fun claim(id: String): Boolean = post("/device/claim", JSONObject().put("id", id)).getBoolean("send")

    fun report(report: Report) {
        post("/device/report", JSONObject().put("id", report.id).put("status", report.status).put("error", report.error))
    }

    fun leave() {
        post("/device/leave", JSONObject())
    }

    private fun post(path: String, body: JSONObject): JSONObject =
        request("POST", path, body, 0) ?: throw IOException("Empty answer")

    private fun request(method: String, path: String, body: JSONObject?, waitSeconds: Int): JSONObject? {
        if (token != null && server.startsWith("http://")) checkServer(token)
        return exchange(method, path, body, waitSeconds, token)
    }

    /** Runs before every request, because the phone may have moved to another network since the last one. */
    private fun checkServer(token: String) {
        val question = ServerProof.newQuestion()
        val proofs = try {
            exchange("POST", "/device/hello", JSONObject().put("nonce", question), 0, null)?.optJSONArray("proofs")
        } catch (_: ApiException) {
            null // A stranger's refusal must not look like one from the real server, which makes the phone disconnect.
        }
        val expected = ServerProof.answer(token, question)
        if (proofs == null || (0 until proofs.length()).none { proofs.optString(it) == expected }) {
            throw IOException("Another server is using this address")
        }
    }

    private fun exchange(method: String, path: String, body: JSONObject?, waitSeconds: Int, token: String?): JSONObject? {
        val connection = URL(server + path).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = method
            connection.connectTimeout = 15_000
            connection.readTimeout = 15_000 + waitSeconds * 1000
            connection.instanceFollowRedirects = false
            token?.let { connection.setRequestProperty("Authorization", "Bearer $it") }
            if (body != null) {
                connection.doOutput = true
                connection.setRequestProperty("Content-Type", "application/json")
                connection.outputStream.use { it.write(body.toString().toByteArray()) }
            }
            val code = connection.responseCode
            if (code == HttpURLConnection.HTTP_NO_CONTENT) return null
            val stream = if (code < 400) connection.inputStream else connection.errorStream
            val text = stream?.use { it.readBytes().decodeToString() }.orEmpty()
            val json = try {
                JSONObject(text)
            } catch (_: JSONException) {
                throw IOException("Not a SimRelay server")
            }
            if (code != HttpURLConnection.HTTP_OK) throw ApiException(code, json.optString("error"))
            return json
        } finally {
            connection.disconnect()
        }
    }
}
