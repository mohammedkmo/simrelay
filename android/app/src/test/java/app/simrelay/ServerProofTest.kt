package app.simrelay

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ServerProofTest {
    /** The server's tests expect the same value. */
    @Test
    fun matchesTheServer() {
        assertEquals(
            "1f96b1fcbbb1bc66d4fa80c65f6e609e0946d82145701ccd6c75c93605bce87a",
            ServerProof.answer("test-phone-token", "0123456789abcdef0123456789abcdef"),
        )
    }

    @Test
    fun asksSomethingNewEachTime() {
        assertTrue(ServerProof.newQuestion().matches(Regex("[0-9a-f]{32}")))
        assertNotEquals(ServerProof.newQuestion(), ServerProof.newQuestion())
    }
}
