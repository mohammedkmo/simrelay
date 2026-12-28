package app.simrelay

/** What the QR code in the dashboard says, such as "https://sms.example.com/pair#ABCD2345". */
data class PairLink(val address: String, val code: String) {
    companion object {
        private val SHAPE = Regex("(https?://[^/]+)/pair#([A-Z0-9]{8})")

        fun parse(text: String): PairLink? {
            val (address, code) = SHAPE.matchEntire(text)?.destructured ?: return null
            return PairLink(address, code)
        }
    }
}
