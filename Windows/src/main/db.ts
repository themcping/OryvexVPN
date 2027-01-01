// Internal SQLite database for OryvexVPN (Windows) — persists all user settings, theme,
// servers, subscriptions, app rules, Mirror cache, and UI state in `oryvex.db` with WAL mode.
// Uses Node 22 / Electron 38 built-in `node:sqlite` (`DatabaseSync`) with busy_timeout,
// corruption auto-recovery, bidirectional JSON migration, and atomic JSON fallback.
import { copyFileSync, existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname } from 'node:path'
import type { AppRule, AppState, ServerProfile, Settings, Subscription } from '../shared/types'

interface SqliteStatement {
  run(...params: unknown[]): unknown
  get(...params: unknown[]): Record<string, unknown> | undefined
  all(...params: unknown[]): Record<string, unknown>[]
}

interface SqliteDatabase {
  exec(sql: string): void
  prepare(sql: string): SqliteStatement
  close(): void
}

type DatabaseSyncCtor = new (location: string) => SqliteDatabase

function loadDatabaseSync(): DatabaseSyncCtor | null {
  try {
    // Use dynamic require so bundlers and older Node test runners never fail at load time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('node:sqlite') as { DatabaseSync?: DatabaseSyncCtor }
    return typeof mod?.DatabaseSync === 'function' ? mod.DatabaseSync : null
  } catch {
    return null
  }
}

function atomicWriteJson(filePath: string, data: unknown): void {
  mkdirSync(dirname(filePath), { recursive: true })
  const tmp = `${filePath}.${process.pid}.tmp`
  const payload = JSON.stringify(data, null, 2)
  writeFileSync(tmp, payload, 'utf8')
  try {
    renameSync(tmp, filePath)
  } catch {
    // On Windows antivirus or another reader may briefly hold filePath; fall back to direct copy+write.
    try {
      copyFileSync(tmp, filePath)
    } catch {
      writeFileSync(filePath, payload, 'utf8')
    }
  }
}

export class OryvexDatabase {
  private sqlite: SqliteDatabase | null = null
  private readonly fallbackFile: string

  constructor(private readonly dbPath: string) {
    this.fallbackFile = dbPath + '.json'
    mkdirSync(dirname(dbPath), { recursive: true })
    this.openSqlite()
  }

  private openSqlite(): void {
    const DatabaseSync = loadDatabaseSync()
    if (!DatabaseSync) {
      this.sqlite = null
      return
    }
    try {
      const db = new DatabaseSync(this.dbPath)
      this.sqlite = db
      this.initSchema()
      // Verify DB integrity; if corrupt, quarantine and recreate cleanly.
      const check = db.prepare('PRAGMA quick_check').get()
      const ok = String(check?.quick_check ?? 'ok').toLowerCase() === 'ok'
      if (!ok) throw new Error('SQLite integrity check failed')
    } catch {
      try {
        this.sqlite?.close()
      } catch {
        // ignore
      }
      this.sqlite = null
      // Quarantine corrupted DB file once and try fresh creation
      if (existsSync(this.dbPath)) {
        try {
          renameSync(this.dbPath, `${this.dbPath}.corrupt.${Date.now()}`)
          const fresh = new DatabaseSync(this.dbPath)
          this.sqlite = fresh
          this.initSchema()
        } catch {
          this.sqlite = null
        }
      }
    }
  }

  get engine(): 'sqlite' | 'json-fallback' {
    return this.sqlite ? 'sqlite' : 'json-fallback'
  }

  private initSchema(): void {
    if (!this.sqlite) return
    this.sqlite.exec(`
      PRAGMA busy_timeout = 5000;
      PRAGMA journal_mode = WAL;
      PRAGMA synchronous = NORMAL;
      PRAGMA temp_store = MEMORY;

      CREATE TABLE IF NOT EXISTS kv_settings (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS servers (
        id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS subscriptions (
        id TEXT PRIMARY KEY,
        position INTEGER NOT NULL,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_rules (
        position INTEGER PRIMARY KEY,
        data_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS app_meta (
        key TEXT PRIMARY KEY,
        value_json TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );

      CREATE TABLE IF NOT EXISTS mirror_cache (
        file TEXT PRIMARY KEY,
        content TEXT NOT NULL,
        updated_at INTEGER NOT NULL
      );
    `)
  }

  hasData(): boolean {
    if (this.sqlite) {
      try {
        const s = this.sqlite.prepare('SELECT COUNT(*) AS c FROM kv_settings').get()
        const srv = this.sqlite.prepare('SELECT COUNT(*) AS c FROM servers').get()
        const meta = this.sqlite.prepare('SELECT COUNT(*) AS c FROM app_meta').get()
        if (Number(s?.c ?? 0) > 0 || Number(srv?.c ?? 0) > 0 || Number(meta?.c ?? 0) > 0) return true
      } catch {
        // fall through to JSON fallback check
      }
    }
    return existsSync(this.fallbackFile)
  }

  loadState(): Partial<AppState> | null {
    if (this.sqlite) {
      try {
        const sCount = Number(this.sqlite.prepare('SELECT COUNT(*) AS c FROM kv_settings').get()?.c ?? 0)
        const srvCount = Number(this.sqlite.prepare('SELECT COUNT(*) AS c FROM servers').get()?.c ?? 0)
        const metaCount = Number(this.sqlite.prepare('SELECT COUNT(*) AS c FROM app_meta').get()?.c ?? 0)
        if (sCount > 0 || srvCount > 0 || metaCount > 0) {
          const settingsObj: Record<string, unknown> = {}
          for (const row of this.sqlite.prepare('SELECT key, value_json FROM kv_settings').all()) {
            const k = String(row.key)
            try {
              settingsObj[k] = JSON.parse(String(row.value_json))
            } catch {
              // Skip malformed row rather than losing the entire DB.
            }
          }

          const servers: ServerProfile[] = []
          for (const row of this.sqlite.prepare('SELECT data_json FROM servers ORDER BY position ASC').all()) {
            try {
              servers.push(JSON.parse(String(row.data_json)) as ServerProfile)
            } catch {
              // Skip malformed row.
            }
          }

          const subscriptions: Subscription[] = []
          for (const row of this.sqlite.prepare('SELECT data_json FROM subscriptions ORDER BY position ASC').all()) {
            try {
              subscriptions.push(JSON.parse(String(row.data_json)) as Subscription)
            } catch {
              // Skip malformed row.
            }
          }

          const appRules: AppRule[] = []
          for (const row of this.sqlite.prepare('SELECT data_json FROM app_rules ORDER BY position ASC').all()) {
            try {
              appRules.push(JSON.parse(String(row.data_json)) as AppRule)
            } catch {
              // Skip malformed row.
            }
          }

          const meta: Record<string, unknown> = {}
          for (const row of this.sqlite.prepare('SELECT key, value_json FROM app_meta').all()) {
            try {
              meta[String(row.key)] = JSON.parse(String(row.value_json))
            } catch {
              // Skip malformed row.
            }
          }

          const state: Partial<AppState> = {
            servers,
            subscriptions,
            appRules,
            settings: settingsObj as unknown as Settings
          }
          if (typeof meta.selectedServerId === 'string') state.selectedServerId = meta.selectedServerId
          if (Array.isArray(meta.vpnSites)) state.vpnSites = meta.vpnSites as string[]
          if (meta.warpPlus && typeof meta.warpPlus === 'object') {
            state.warpPlus = meta.warpPlus as AppState['warpPlus']
          }
          return state
        }
      } catch {
        // Fall through to fallbackFile if SQLite read fails.
      }
    }

    if (!existsSync(this.fallbackFile)) return null
    try {
      const parsed = JSON.parse(readFileSync(this.fallbackFile, 'utf8')) as Partial<AppState>
      return parsed
    } catch {
      return null
    }
  }

  saveState(state: AppState): void {
    const now = Date.now()
    if (this.sqlite) {
      const db = this.sqlite
      try {
        db.exec('BEGIN IMMEDIATE')
        db.exec('DELETE FROM kv_settings')
        const putSetting = db.prepare('INSERT OR REPLACE INTO kv_settings (key, value_json, updated_at) VALUES (?, ?, ?)')
        for (const [k, v] of Object.entries(state.settings)) {
          if (v !== undefined) putSetting.run(k, JSON.stringify(v), now)
        }

        db.exec('DELETE FROM servers')
        const putServer = db.prepare('INSERT OR REPLACE INTO servers (id, position, data_json, updated_at) VALUES (?, ?, ?, ?)')
        state.servers.forEach((srv, idx) => {
          putServer.run(srv.id, idx, JSON.stringify(srv), now)
        })

        db.exec('DELETE FROM subscriptions')
        const putSub = db.prepare('INSERT OR REPLACE INTO subscriptions (id, position, data_json, updated_at) VALUES (?, ?, ?, ?)')
        state.subscriptions.forEach((sub, idx) => {
          putSub.run(sub.id, idx, JSON.stringify(sub), now)
        })

        db.exec('DELETE FROM app_rules')
        const putRule = db.prepare('INSERT OR REPLACE INTO app_rules (position, data_json, updated_at) VALUES (?, ?, ?)')
        state.appRules.forEach((rule, idx) => {
          putRule.run(idx, JSON.stringify(rule), now)
        })

        const putMeta = db.prepare('INSERT OR REPLACE INTO app_meta (key, value_json, updated_at) VALUES (?, ?, ?)')
        const delMeta = db.prepare('DELETE FROM app_meta WHERE key = ?')
        if (state.selectedServerId !== undefined) putMeta.run('selectedServerId', JSON.stringify(state.selectedServerId), now)
        else delMeta.run('selectedServerId')

        if (state.vpnSites !== undefined) putMeta.run('vpnSites', JSON.stringify(state.vpnSites), now)
        else delMeta.run('vpnSites')

        if (state.warpPlus !== undefined) putMeta.run('warpPlus', JSON.stringify(state.warpPlus), now)
        else delMeta.run('warpPlus')

        putMeta.run('schemaVersion', '2', now)
        db.exec('COMMIT')
        return
      } catch {
        try {
          db.exec('ROLLBACK')
        } catch {
          // ignore
        }
        // Gracefully fall back to atomic JSON snapshot so user changes are never lost.
      }
    }

    atomicWriteJson(this.fallbackFile, state)
  }

  saveMirrorCache(file: string, content: string): void {
    if (!this.sqlite) return
    try {
      this.sqlite
        .prepare('INSERT OR REPLACE INTO mirror_cache (file, content, updated_at) VALUES (?, ?, ?)')
        .run(file, content, Date.now())
    } catch {
      // non-fatal
    }
  }

  loadMirrorCache(file: string): string | null {
    if (!this.sqlite) return null
    try {
      const row = this.sqlite.prepare('SELECT content FROM mirror_cache WHERE file = ?').get(file)
      return typeof row?.content === 'string' ? row.content : null
    } catch {
      return null
    }
  }

  close(): void {
    try {
      this.sqlite?.close()
    } catch {
      // ignore
    }
    this.sqlite = null
  }
}
