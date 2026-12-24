package app.dailybacklog.nativekit.logic

import org.json.JSONObject

object SnapshotJson {
    /** Null for a missing or broken snapshot: the widget then shows the setup text. */
    fun readOrNull(text: String?): WidgetSnapshot? =
        try {
            text?.let(::read)
        } catch (_: PayloadException) {
            null
        }

    fun read(text: String): WidgetSnapshot =
        reading {
            val json = JSONObject(text)
            json.requireVersion()
            val art = json.getJSONObject("art")
            WidgetSnapshot(
                connected = json.getBoolean("connected"),
                hideNames = json.getBoolean("hideNames"),
                gaveUpOn = json.stringOrNull("gaveUpOn"),
                art = CharacterState.entries.associateWith { readArt(art.getJSONObject(it.wire)) },
                days = json.getJSONArray("days").mapObjects(::readDay),
            )
        }

    private fun readArt(json: JSONObject) =
        WidgetArt(json.stringOrNull("file"), json.getString("crew"), json.getBoolean("mirror"))

    private fun readDay(json: JSONObject): WidgetDay {
        val givenUp = json.getJSONObject("givenUp")
        val faces = json.getJSONArray("faces").mapObjects(::readFace)
        if (faces.isEmpty()) throw PayloadException("a day has no faces")
        return WidgetDay(
            day = json.getString("day"),
            dayName = json.getString("dayName"),
            total = json.getInt("total"),
            rows = json.getJSONArray("rows").mapObjects(::readRow),
            faces = faces,
            givenUp = GivenUpLines(givenUp.getString("line"), givenUp.getString("shortLine")),
            tooMany = json.stringOrNull("tooMany"),
            movedLine = json.getString("movedLine"),
        )
    }

    private fun readFace(json: JSONObject) =
        Face(byWire(json.getString("state")), json.getString("line"), json.getString("shortLine"))

    private fun readRow(json: JSONObject) =
        WidgetRow(
            taskId = json.getString("taskId"),
            order = json.getInt("order"),
            title = json.getString("title"),
            meta = json.getString("meta"),
            metaHot = json.getBoolean("metaHot"),
            done = json.getBoolean("done"),
            time = json.stringOrNull("time"),
            lateLine = json.getString("lateLine"),
        )
}
