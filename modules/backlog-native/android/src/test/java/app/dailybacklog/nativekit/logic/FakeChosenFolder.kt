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
    var refusesToDelete = false
    var created = 0
    var onCreate: () -> Unit = {}

    override fun names(): List<String> = files.keys.toList()

    override fun create(name: String): NewDocument {
        onCreate()
        created++
        // As Android does, a taken name gets a number: no file is ever opened again.
        val free = generateSequence(1) { it + 1 }.map { "$name ($it)" }
        val made = (sequenceOf(name) + free).first { it !in files }
        files[made] = ByteArray(0)
        return Document(made)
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

        override fun delete(): Boolean {
            if (failsToDelete) throw SecurityException("made up")
            if (refusesToDelete) return false
            files.remove(name)
            return true
        }
    }
}
