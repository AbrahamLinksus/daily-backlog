package app.dailybacklog.nativekit.logic

import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream

/** The owner's folder, in memory. Each way it can fail has a switch. */
internal class FakeChosenFolder : ChosenFolder {
    val files = linkedMapOf<String, ByteArray>()
    var stopsPartWay = false
    var failsOnClose = false
    var failsToRename = false
    var failsToDelete = false
    var created = 0

    override fun names(): List<String> = files.keys.toList()

    override fun create(name: String): NewDocument {
        created++
        files[name] = ByteArray(0)
        return Document(name)
    }

    private inner class Document(
        private var name: String,
    ) : NewDocument {
        override fun output(): OutputStream =
            object : ByteArrayOutputStream() {
                override fun write(
                    buffer: ByteArray,
                    from: Int,
                    length: Int,
                ) {
                    val taken = if (stopsPartWay) length / 2 else length
                    super.write(buffer, from, taken)
                    files[name] = toByteArray()
                    if (stopsPartWay) throw IOException("made up")
                }

                override fun close() {
                    if (failsOnClose) throw IOException("made up")
                }
            }

        override fun rename(newName: String) {
            if (failsToRename) throw IOException("made up")
            check(newName !in files) { "would replace a file" }
            files[newName] = requireNotNull(files.remove(name))
            name = newName
        }

        override fun delete() {
            if (failsToDelete) throw SecurityException("made up")
            files.remove(name)
        }
    }
}
