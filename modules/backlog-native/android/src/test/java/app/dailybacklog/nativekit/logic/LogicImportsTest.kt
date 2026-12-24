package app.dailybacklog.nativekit.logic

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class LogicImportsTest {
    @Test
    fun noLogicFileNamesAnAndroidPackage() {
        val folder = "src/main/java/app/dailybacklog/nativekit/logic"
        val files = File(System.getProperty("user.dir"), folder).listFiles().orEmpty()
        val android = Regex("""(^|[^\w.])(android|androidx)\.[a-z]""")

        val offenders = files.filter { file -> file.readLines().any(android::containsMatchIn) }

        assertTrue(files.isNotEmpty())
        assertEquals(emptyList<String>(), offenders.map { it.name })
    }
}
