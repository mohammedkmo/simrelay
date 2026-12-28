package app.simrelay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServerAddressTest {
    @Test
    fun addsTheRightScheme() {
        assertEquals("https://sms.example.com", ServerAddress.parse(" sms.example.com/ "))
        assertEquals("http://192.168.1.20:8080", ServerAddress.parse("192.168.1.20:8080"))
        assertEquals("https://sms.example.com:8443", ServerAddress.parse("HTTPS://SMS.example.com:8443/pair"))
    }

    @Test
    fun allowsPlainHttpOnlyOnPrivateNetworks() {
        for (host in listOf("10.0.2.2", "172.16.0.1", "172.31.9.9", "100.64.0.1", "localhost", "server.local")) {
            assertEquals("http://$host", ServerAddress.parse("http://$host"))
        }
        for (host in listOf("sms.example.com", "8.8.8.8", "172.32.0.1", "10.evil.com", "192.168.1.1.evil.com")) {
            assertNull(host, ServerAddress.parse("http://$host"))
        }
    }

    @Test
    fun refusesAnythingElse() {
        for (text in listOf("", "   ", "ftp://10.0.0.1", "https://", "https://user:pw@sms.example.com", "not an address")) {
            assertNull(text, ServerAddress.parse(text))
        }
    }
}
