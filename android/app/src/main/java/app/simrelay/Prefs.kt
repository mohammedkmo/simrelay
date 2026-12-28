package app.simrelay

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

class Report(val id: String, val status: String, val error: String?)

/** The pairing, and the reports the server has not received yet, kept across restarts. */
class Prefs(context: Context) {
    private val store = context.applicationContext.getSharedPreferences("simrelay", Context.MODE_PRIVATE)

    val server: String? get() = store.getString("server", null)
    val token: String? get() = store.getString("token", null)
    val isPaired: Boolean get() = token != null

    /** Whether the owner has seen Android's screen for keeping the permissions of unused apps. */
    var openedKeepSetting: Boolean
        get() = store.getBoolean("opened_keep_setting", false)
        set(value) = store.edit().putBoolean("opened_keep_setting", value).apply()

    fun pair(server: String, token: String) = synchronized(LOCK) {
        store.edit().clear().putString("server", server).putString("token", token).apply()
    }

    fun forget() = synchronized(LOCK) { store.edit().clear().apply() }

    fun reports(): List<Report> = synchronized(LOCK) {
        val saved = savedReports()
        (0 until saved.length()).map {
            val item = saved.getJSONObject(it)
            Report(item.getString("id"), item.getString("status"), item.optString("error").ifEmpty { null })
        }
    }

    fun addReport(report: Report) = synchronized(LOCK) {
        val item = JSONObject().put("id", report.id).put("status", report.status).put("error", report.error)
        save(savedReports().put(item))
    }

    fun removeFirstReport() = synchronized(LOCK) { save(savedReports().apply { remove(0) }) }

    private fun savedReports() = JSONArray(store.getString("reports", "[]"))
    private fun save(reports: JSONArray) = store.edit().putString("reports", reports.toString()).apply()

    private companion object {
        val LOCK = Any()
    }
}
