package app.simrelay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PairLinkTest {
    @Test
    fun readsTheCodeFromTheDashboard() {
        assertEquals(PairLink("https://sms.example.com", "ABCD2345"), PairLink.parse("https://sms.example.com/pair#ABCD2345"))
        assertEquals(PairLink("http://192.168.1.20:8080", "ABCD2345"), PairLink.parse("http://192.168.1.20:8080/pair#ABCD2345"))
    }

    @Test
    fun refusesOtherCodes() {
        for (text in listOf("", "https://example.com", "https://sms.example.com/pair", "https://sms.example.com/pair#ABC", "WIFI:S:home;;")) {
            assertNull(text, PairLink.parse(text))
        }
    }
}
