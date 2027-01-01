package com.muvixo.oryvexvpn

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject

/**
 * Internal SQLite database (`oryvex.db`) for OryvexVPN on Android.
 *
 * Persists all user settings, theme, Mirror configuration, Discord RPC configuration,
 * advanced WARP/CDN/scanner settings, saved servers, and subscriptions in a single
 * crash-safe WAL-enabled SQLite database, with automatic one-time migration from
 * legacy SharedPreferences.
 */
class OryvexDatabase private constructor(context: Context) :
    SQLiteOpenHelper(context.applicationContext, DB_NAME, null, DB_VERSION) {

    init {
        runCatching { setWriteAheadLoggingEnabled(true) }
    }

    override fun onConfigure(db: SQLiteDatabase) {
        super.onConfigure(db)
        runCatching { db.enableWriteAheadLogging() }
        runCatching { db.rawQuery("PRAGMA busy_timeout = 5000", null).use { it.moveToFirst() } }
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS kv_settings (
                namespace TEXT NOT NULL,
                key TEXT NOT NULL,
                value_type TEXT NOT NULL,
                value TEXT NOT NULL,
                updated_at INTEGER NOT NULL,
                PRIMARY KEY (namespace, key)
            )
            """.trimIndent(),
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS servers (
                id TEXT PRIMARY KEY,
                position INTEGER NOT NULL,
                name TEXT NOT NULL,
                link TEXT NOT NULL,
                subscription TEXT,
                delay INTEGER,
                exit_cc TEXT,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent(),
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS subscriptions (
                id TEXT PRIMARY KEY,
                position INTEGER NOT NULL,
                url TEXT NOT NULL,
                name TEXT NOT NULL,
                is_public INTEGER NOT NULL,
                updated_at INTEGER NOT NULL,
                usage_json TEXT
            )
            """.trimIndent(),
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS mirror_cache (
                file TEXT PRIMARY KEY,
                content TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent(),
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        onCreate(db)
    }

    @Synchronized
    fun contains(namespace: String, key: String): Boolean {
        readableDatabase.rawQuery(
            "SELECT 1 FROM kv_settings WHERE namespace = ? AND key = ? LIMIT 1",
            arrayOf(namespace, key),
        ).use { c -> return c.moveToFirst() }
    }

    @Synchronized
    fun getString(namespace: String, key: String, default: String? = null): String? {
        readableDatabase.rawQuery(
            "SELECT value FROM kv_settings WHERE namespace = ? AND key = ? LIMIT 1",
            arrayOf(namespace, key),
        ).use { c ->
            return if (c.moveToFirst()) c.getString(0) else default
        }
    }

    @Synchronized
    fun putString(namespace: String, key: String, value: String?) {
        if (value == null) {
            remove(namespace, key)
            return
        }
        putRaw(namespace, key, "string", value)
    }

    @Synchronized
    fun getBoolean(namespace: String, key: String, default: Boolean): Boolean {
        val raw = getString(namespace, key, null) ?: return default
        return raw == "1" || raw.equals("true", ignoreCase = true)
    }

    @Synchronized
    fun putBoolean(namespace: String, key: String, value: Boolean) {
        putRaw(namespace, key, "bool", if (value) "1" else "0")
    }

    @Synchronized
    fun getInt(namespace: String, key: String, default: Int): Int {
        return getString(namespace, key, null)?.toIntOrNull() ?: default
    }

    @Synchronized
    fun putInt(namespace: String, key: String, value: Int) {
        putRaw(namespace, key, "int", value.toString())
    }

    @Synchronized
    fun getLong(namespace: String, key: String, default: Long): Long {
        return getString(namespace, key, null)?.toLongOrNull() ?: default
    }

    @Synchronized
    fun putLong(namespace: String, key: String, value: Long) {
        putRaw(namespace, key, "long", value.toString())
    }

    @Synchronized
    fun getStringSet(namespace: String, key: String, default: Set<String> = emptySet()): Set<String> {
        val raw = getString(namespace, key, null) ?: return default
        val arr = runCatching { JSONArray(raw) }.getOrNull() ?: return default
        val out = LinkedHashSet<String>(arr.length())
        for (i in 0 until arr.length()) {
            arr.optString(i)?.let { out.add(it) }
        }
        return out
    }

    @Synchronized
    fun putStringSet(namespace: String, key: String, value: Set<String>) {
        val arr = JSONArray()
        value.forEach { arr.put(it) }
        putRaw(namespace, key, "set", arr.toString())
    }

    @Synchronized
    fun remove(namespace: String, key: String) {
        writableDatabase.delete("kv_settings", "namespace = ? AND key = ?", arrayOf(namespace, key))
    }

    @Synchronized
    fun clearNamespace(namespace: String) {
        writableDatabase.delete("kv_settings", "namespace = ?", arrayOf(namespace))
    }

    private fun putRaw(namespace: String, key: String, type: String, value: String) {
        val cv = ContentValues().apply {
            put("namespace", namespace)
            put("key", key)
            put("value_type", type)
            put("value", value)
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("kv_settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    @Synchronized
    fun getServers(): List<Server> {
        val list = mutableListOf<Server>()
        readableDatabase.rawQuery(
            "SELECT id, name, link, subscription, delay, exit_cc FROM servers ORDER BY position ASC",
            null,
        ).use { c ->
            while (c.moveToNext()) {
                val id = c.getString(0)
                val name = c.getString(1)
                val link = c.getString(2)
                val sub = if (c.isNull(3)) null else c.getString(3).ifEmpty { null }
                val delay = if (c.isNull(4)) null else c.getInt(4)
                val exit = if (c.isNull(5)) null else c.getString(5).ifEmpty { null }
                list += Server(id = id, name = name, link = link, subscription = sub, delay = delay, exit = exit)
            }
        }
        return list
    }

    @Synchronized
    fun replaceServers(servers: List<Server>) {
        val db = writableDatabase
        val now = System.currentTimeMillis()
        db.beginTransaction()
        try {
            db.delete("servers", null, null)
            servers.forEachIndexed { idx, s ->
                val cv = ContentValues().apply {
                    put("id", s.id)
                    put("position", idx)
                    put("name", s.name)
                    put("link", s.link)
                    if (s.subscription != null) put("subscription", s.subscription) else putNull("subscription")
                    if (s.delay != null) put("delay", s.delay) else putNull("delay")
                    if (s.exit != null) put("exit_cc", s.exit) else putNull("exit_cc")
                    put("updated_at", now)
                }
                db.insertWithOnConflict("servers", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun getSubscriptions(): List<Subscription> {
        val list = mutableListOf<Subscription>()
        readableDatabase.rawQuery(
            "SELECT id, url, name, is_public, updated_at, usage_json FROM subscriptions ORDER BY position ASC",
            null,
        ).use { c ->
            while (c.moveToNext()) {
                val id = c.getString(0)
                val url = c.getString(1)
                val name = c.getString(2)
                val isPublic = c.getInt(3) != 0
                val updatedAt = c.getLong(4)
                val usage = if (c.isNull(5)) null else runCatching {
                    val o = JSONObject(c.getString(5))
                    Usage(o.optLong("used"), o.optLong("total"), o.optLong("expire"), o.optLong("remaining"))
                }.getOrNull()
                list += Subscription(id = id, url = url, name = name, public = isPublic, updatedAt = updatedAt, usage = usage)
            }
        }
        return list
    }

    @Synchronized
    fun replaceSubscriptions(subs: List<Subscription>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            db.delete("subscriptions", null, null)
            subs.forEachIndexed { idx, s ->
                val usageJson = s.usage?.let { u ->
                    JSONObject()
                        .put("used", u.used)
                        .put("total", u.total)
                        .put("expire", u.expire)
                        .put("remaining", u.remaining)
                        .toString()
                }
                val cv = ContentValues().apply {
                    put("id", s.id)
                    put("position", idx)
                    put("url", s.url)
                    put("name", s.name)
                    put("is_public", if (s.public) 1 else 0)
                    put("updated_at", s.updatedAt)
                    if (usageJson != null) put("usage_json", usageJson) else putNull("usage_json")
                }
                db.insertWithOnConflict("subscriptions", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    @Synchronized
    fun migrateSharedPrefsIfPresent(context: Context, prefName: String, namespace: String) {
        val sp = context.applicationContext.getSharedPreferences(prefName, Context.MODE_PRIVATE)
        val all = sp.all
        if (all.isEmpty()) return

        val db = writableDatabase
        val now = System.currentTimeMillis()
        db.beginTransaction()
        try {
            for ((k, v) in all) {
                when (v) {
                    is Boolean -> putRaw(namespace, k, "bool", if (v) "1" else "0")
                    is Int -> putRaw(namespace, k, "int", v.toString())
                    is Long -> putRaw(namespace, k, "long", v.toString())
                    is Float -> putRaw(namespace, k, "float", v.toString())
                    is String -> {
                        if (namespace == NS_ORYVEX && k == "servers") {
                            val arr = runCatching { JSONArray(v) }.getOrNull()
                            if (arr != null) {
                                val parsed = (0 until arr.length()).mapNotNull { i ->
                                    arr.optJSONObject(i)?.let { runCatching { Server.fromJson(it) }.getOrNull() }
                                }
                                replaceServers(parsed)
                            }
                        } else if (namespace == NS_ORYVEX && k == "subscriptions") {
                            val arr = runCatching { JSONArray(v) }.getOrNull()
                            if (arr != null) {
                                val parsed = (0 until arr.length()).mapNotNull { i ->
                                    arr.optJSONObject(i)?.let { runCatching { Subscription.fromJson(it) }.getOrNull() }
                                }
                                replaceSubscriptions(parsed)
                            }
                        } else {
                            putRaw(namespace, k, "string", v)
                        }
                    }
                    is Set<*> -> {
                        val set = v.filterIsInstance<String>().toSet()
                        val arr = JSONArray()
                        set.forEach { arr.put(it) }
                        val cv = ContentValues().apply {
                            put("namespace", namespace)
                            put("key", k)
                            put("value_type", "set")
                            put("value", arr.toString())
                            put("updated_at", now)
                        }
                        db.insertWithOnConflict("kv_settings", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
                    }
                }
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
        sp.edit().clear().apply()
    }

    companion object {
        const val DB_NAME = "oryvex.db"
        const val DB_VERSION = 1

        const val NS_ORYVEX = "oryvex"
        const val NS_ADVANCED = "advanced"
        const val NS_MIRROR = "mirror"
        const val NS_DISCORD = "discord_rpc"

        @Volatile private var instance: OryvexDatabase? = null
        @Volatile private var instanceApp: Context? = null

        @Synchronized
        fun get(context: Context): OryvexDatabase {
            val app = context.applicationContext ?: context
            val existing = instance
            if (existing != null && instanceApp === app) return existing
            runCatching { existing?.close() }
            return OryvexDatabase(app).also {
                instance = it
                instanceApp = app
            }
        }
    }
}
