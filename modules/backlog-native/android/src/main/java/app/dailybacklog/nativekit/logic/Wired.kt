package app.dailybacklog.nativekit.logic

/** A value that cannot be accepted at the module boundary. */
class PayloadException(
    message: String,
    cause: Throwable? = null,
) : IllegalArgumentException(message, cause)

/** An enum whose values have a fixed spelling in JSON and in the database. */
interface Wired {
    val wire: String
}

inline fun <reified E> byWire(text: String): E where E : Enum<E>, E : Wired =
    enumValues<E>().firstOrNull { it.wire == text }
        ?: throw PayloadException("unknown ${E::class.java.simpleName}")
