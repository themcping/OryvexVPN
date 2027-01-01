package com.muvixo.oryvexvpn.tor

import java.io.BufferedInputStream
import java.io.Closeable
import java.io.OutputStream
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Splits an initial TLS ClientHello record (content type 0x16, version 0x03 0x01..0x03)
 * into smaller valid TLS records so SNI DPI cannot inspect or reset WebTunnel handshakes.
 */
object TlsRecordSplitter {
    fun splitClientHello(data: ByteArray, chunkSize: Int = 18): List<ByteArray> {
        val safeChunk = chunkSize.coerceAtLeast(4)
        if (data.size < 6 || data[0] != 0x16.toByte() || data[1] != 0x03.toByte()) {
            return listOf(data)
        }
        val recLen = ((data[3].toInt() and 0xFF) shl 8) or (data[4].toInt() and 0xFF)
        if (recLen <= safeChunk || 5 + recLen > data.size) {
            return data.toList().chunked(safeChunk).map { it.toByteArray() }
        }
        val major = data[1]
        val minor = data[2]
        val out = mutableListOf<ByteArray>()
        var off = 0
        while (off < recLen) {
            val len = minOf(safeChunk, recLen - off)
            val frame = ByteArray(5 + len)
            frame[0] = 0x16.toByte()
            frame[1] = major
            frame[2] = minor
            frame[3] = ((len ushr 8) and 0xFF).toByte()
            frame[4] = (len and 0xFF).toByte()
            System.arraycopy(data, 5 + off, frame, 5, len)
            out += frame
            off += len
        }
        val tailStart = 5 + recLen
        if (tailStart < data.size) {
            out += data.copyOfRange(tailStart, data.size)
        }
        return out
    }
}

/**
 * Local SOCKS5 fragmentation proxy placed directly in front of WebTunnel transports.
 * Fragments the initial TLS ClientHello with controlled inter-chunk pacing to bypass SNI DPI.
 */
class TorFragmentProxy(
    private val chunkSize: Int = 18,
    private val delayMs: Long = 12L,
) : Closeable {

    private val running = AtomicBoolean(false)
    private var server: ServerSocket? = null
    private val pool = Executors.newCachedThreadPool { r ->
        Thread(r, "oryvex-tor-frag").apply { isDaemon = true }
    }

    val port: Int get() = server?.localPort ?: -1

    fun start(): Int {
        if (running.compareAndSet(false, true)) {
            val ss = ServerSocket(0, 32, InetAddress.getByName("127.0.0.1"))
            server = ss
            pool.execute {
                while (running.get()) {
                    val client = runCatching { ss.accept() }.getOrNull() ?: break
                    pool.execute { handleClient(client) }
                }
            }
        }
        return port
    }

    private fun handleClient(client: Socket) {
        client.use { c ->
            runCatching {
                c.soTimeout = 15_000
                val inp = BufferedInputStream(c.getInputStream())
                val out = c.getOutputStream()
                if (inp.read() != 0x05) return
                val nMethods = inp.read()
                if (nMethods <= 0) return
                repeat(nMethods) { inp.read() }
                out.write(byteArrayOf(0x05, 0x00))
                out.flush()

                val ver = inp.read()
                val cmd = inp.read()
                inp.read() // RSV
                val atyp = inp.read()
                if (ver != 0x05 || cmd != 0x01) return

                val host = when (atyp) {
                    0x01 -> {
                        val b = ByteArray(4)
                        readFully(inp, b)
                        InetAddress.getByAddress(b).hostAddress ?: return
                    }
                    0x03 -> {
                        val len = inp.read()
                        if (len <= 0) return
                        val b = ByteArray(len)
                        readFully(inp, b)
                        String(b, Charsets.US_ASCII)
                    }
                    0x04 -> {
                        val b = ByteArray(16)
                        readFully(inp, b)
                        InetAddress.getByAddress(b).hostAddress ?: return
                    }
                    else -> return
                }
                val pHi = inp.read()
                val pLo = inp.read()
                val targetPort = ((pHi and 0xFF) shl 8) or (pLo and 0xFF)

                val remote = Socket()
                remote.connect(InetSocketAddress(host, targetPort), 10_000)
                remote.use { r ->
                    out.write(byteArrayOf(0x05, 0x00, 0x00, 0x01, 0, 0, 0, 0, 0, 0))
                    out.flush()
                    c.soTimeout = 0

                    val firstBuf = ByteArray(4096)
                    val firstLen = inp.read(firstBuf)
                    if (firstLen <= 0) return
                    val rOut: OutputStream = r.getOutputStream()
                    val chunks = TlsRecordSplitter.splitClientHello(firstBuf.copyOf(firstLen), chunkSize)
                    for ((i, chunk) in chunks.withIndex()) {
                        rOut.write(chunk)
                        rOut.flush()
                        if (i < chunks.lastIndex && delayMs > 0) Thread.sleep(delayMs)
                    }

                    val t1 = pool.submit { runCatching { inp.copyTo(rOut) }; runCatching { r.shutdownOutput() } }
                    val t2 = pool.submit { runCatching { r.getInputStream().copyTo(out) }; runCatching { c.shutdownOutput() } }
                    runCatching { t1.get() }
                    runCatching { t2.get() }
                }
            }
        }
    }

    private fun readFully(inp: BufferedInputStream, buf: ByteArray) {
        var off = 0
        while (off < buf.size) {
            val n = inp.read(buf, off, buf.size - off)
            if (n < 0) throw java.io.EOFException()
            off += n
        }
    }

    override fun close() {
        running.set(false)
        runCatching { server?.close() }
        server = null
        pool.shutdownNow()
    }
}
