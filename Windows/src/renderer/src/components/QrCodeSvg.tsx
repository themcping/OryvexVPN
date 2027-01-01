import { t } from '@/i18n'
import { useMemo } from 'react'

/**
 * Lightweight, zero-dependency ISO/IEC 18004 QR Code (Byte mode, EC Level M, Versions 1–10)
 * rendered as a crisp, scannable SVG for OryvexVPN LAN / Hotspot proxy links.
 */

// Error-correction parameters for EC Level M (Versions 1..10):
// [totalCodewords, ecCodewordsPerBlock, group1Blocks, group1DataCW, group2Blocks, group2DataCW]
const VER_M: [number, number, number, number, number, number][] = [
  [0, 0, 0, 0, 0, 0],
  [26, 10, 1, 16, 0, 0],     // V1  (21x21)  max 14 bytes
  [44, 16, 1, 28, 0, 0],     // V2  (25x25)  max 26 bytes
  [70, 26, 1, 44, 0, 0],     // V3  (29x29)  max 42 bytes
  [100, 18, 2, 32, 0, 0],    // V4  (33x33)  max 62 bytes
  [134, 24, 2, 43, 0, 0],    // V5  (37x37)  max 84 bytes
  [172, 16, 4, 27, 0, 0],    // V6  (41x41)  max 106 bytes
  [196, 18, 4, 31, 0, 0],    // V7  (45x45)  max 122 bytes
  [242, 22, 2, 38, 2, 39],   // V8  (49x49)  max 152 bytes
  [292, 22, 3, 36, 2, 37],   // V9  (53x53)  max 180 bytes
  [346, 26, 4, 43, 1, 44]    // V10 (57x57)  max 213 bytes
]

const ALIGN_POS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50]
]

// GF(256) with primitive polynomial 0x11D
const GF_EXP = new Uint8Array(512)
const GF_LOG = new Uint8Array(256)
{
  let x = 1
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x
    GF_LOG[x] = i
    x <<= 1
    if (x & 0x100) x ^= 0x11d
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255]
}

function gfMul(a: number, b: number): number {
  return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]]
}

function rsGenerator(degree: number): Uint8Array {
  let poly = new Uint8Array([1])
  for (let i = 0; i < degree; i++) {
    const next = new Uint8Array(poly.length + 1)
    const factor = GF_EXP[i]
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j]
      next[j + 1] ^= gfMul(poly[j], factor)
    }
    poly = next
  }
  return poly
}

function rsRemainder(data: Uint8Array, ecLen: number): Uint8Array {
  const gen = rsGenerator(ecLen)
  const rem = new Uint8Array(ecLen)
  for (let i = 0; i < data.length; i++) {
    const factor = data[i] ^ rem[0]
    rem.copyWithin(0, 1)
    rem[ecLen - 1] = 0
    if (factor !== 0) {
      for (let j = 0; j < ecLen; j++) {
        rem[j] ^= gfMul(gen[j + 1], factor)
      }
    }
  }
  return rem
}

function encodeQrMatrix(text: string): boolean[][] | null {
  const bytes = new TextEncoder().encode(text)
  let version = 0
  for (let v = 1; v < VER_M.length; v++) {
    const [, , g1b, g1d, g2b, g2d] = VER_M[v]
    const totalDataCW = g1b * g1d + g2b * g2d
    const countBits = v <= 9 ? 8 : 16
    const capacityBytes = Math.floor((totalDataCW * 8 - 4 - countBits) / 8)
    if (bytes.length <= capacityBytes) {
      version = v
      break
    }
  }
  if (!version) return null

  const [, ecPerBlock, g1b, g1d, g2b, g2d] = VER_M[version]
  const totalDataCW = g1b * g1d + g2b * g2d
  const countBits = version <= 9 ? 8 : 16

  // Build bit buffer: 0100 (Byte mode) + length + payload + terminator + padding
  const bits: number[] = []
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1)
  }
  pushBits(0b0100, 4)
  pushBits(bytes.length, countBits)
  for (const b of bytes) pushBits(b, 8)
  const maxBits = totalDataCW * 8
  for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0)
  while (bits.length % 8 !== 0) bits.push(0)

  const dataCW: number[] = []
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0
    for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j]
    dataCW.push(byte)
  }
  const pad = [0xec, 0x11]
  let pi = 0
  while (dataCW.length < totalDataCW) {
    dataCW.push(pad[pi++ & 1])
  }

  // Split into blocks & compute RS EC
  const dataBlocks: Uint8Array[] = []
  const ecBlocks: Uint8Array[] = []
  let offset = 0
  for (let i = 0; i < g1b; i++) {
    const blk = Uint8Array.from(dataCW.slice(offset, offset + g1d))
    offset += g1d
    dataBlocks.push(blk)
    ecBlocks.push(rsRemainder(blk, ecPerBlock))
  }
  for (let i = 0; i < g2b; i++) {
    const blk = Uint8Array.from(dataCW.slice(offset, offset + g2d))
    offset += g2d
    dataBlocks.push(blk)
    ecBlocks.push(rsRemainder(blk, ecPerBlock))
  }

  // Interleave codewords
  const interleaved: number[] = []
  const maxDataLen = Math.max(g1d, g2d)
  for (let i = 0; i < maxDataLen; i++) {
    for (const blk of dataBlocks) if (i < blk.length) interleaved.push(blk[i])
  }
  for (let i = 0; i < ecPerBlock; i++) {
    for (const ec of ecBlocks) interleaved.push(ec[i])
  }

  const size = version * 4 + 17
  const modules: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false))
  const isFunc: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false))

  const setFunc = (r: number, c: number, dark: boolean) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark
      isFunc[r][c] = true
    }
  }

  // Finder patterns + separators
  const drawFinder = (r0: number, c0: number) => {
    for (let dr = -1; dr <= 7; dr++) {
      for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr
        const c = c0 + dc
        if (r < 0 || r >= size || c < 0 || c >= size) continue
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6
        const dark =
          inOuter &&
          (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4))
        setFunc(r, c, dark)
      }
    }
  }
  drawFinder(0, 0)
  drawFinder(0, size - 7)
  drawFinder(size - 7, 0)

  // Alignment patterns
  const pos = ALIGN_POS[version]
  for (const r of pos) {
    for (const c of pos) {
      if (isFunc[r][c]) continue
      for (let dr = -2; dr <= 2; dr++) {
        for (let dc = -2; dc <= 2; dc++) {
          const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1
          setFunc(r + dr, c + dc, dark)
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0)
    setFunc(i, 6, i % 2 === 0)
  }

  // Reserve format info areas & dark module
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false)
    if (!isFunc[i][8]) setFunc(i, 8, false)
  }
  for (let i = size - 8; i < size; i++) {
    if (!isFunc[8][i]) setFunc(8, i, false)
    if (!isFunc[i][8]) setFunc(i, 8, false)
  }
  setFunc(size - 8, 8, true)

  // Reserve version info areas for Version >= 7
  if (version >= 7) {
    let rem = version
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
    const vBits = (version << 12) | rem
    for (let i = 0; i < 18; i++) {
      const bit = ((vBits >>> i) & 1) === 1
      const a = size - 11 + (i % 3)
      const b = Math.floor(i / 3)
      setFunc(a, b, bit)
      setFunc(b, a, bit)
    }
  }

  // Place data bits in zigzag columns
  const totalBits = interleaved.length * 8
  let bitIdx = 0
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    const upward = ((right + 1) & 2) === 0
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step
      for (let j = 0; j < 2; j++) {
        const c = right - j
        if (isFunc[r][c]) continue
        let dark = false
        if (bitIdx < totalBits) {
          dark = ((interleaved[bitIdx >>> 3] >>> (7 - (bitIdx & 7))) & 1) === 1
          bitIdx++
        }
        // Apply mask 0: (r + c) % 2 === 0
        modules[r][c] = (r + c) % 2 === 0 ? !dark : dark
      }
    }
  }

  // Write format info for EC Level M (00) + Mask 0 (000) => data = 0b00000
  const fmtData = (0b00 << 3) | 0b000
  let fmtRem = fmtData
  for (let i = 0; i < 10; i++) fmtRem = (fmtRem << 1) ^ ((fmtRem >>> 9) * 0x537)
  const fmtBits = ((fmtData << 10) | fmtRem) ^ 0x5412

  for (let i = 0; i <= 5; i++) modules[8][i] = ((fmtBits >>> i) & 1) === 1
  modules[8][7] = ((fmtBits >>> 6) & 1) === 1
  modules[8][8] = ((fmtBits >>> 7) & 1) === 1
  modules[7][8] = ((fmtBits >>> 8) & 1) === 1
  for (let i = 9; i < 15; i++) modules[14 - i][8] = ((fmtBits >>> i) & 1) === 1

  for (let i = 0; i < 8; i++) modules[size - 1 - i][8] = ((fmtBits >>> i) & 1) === 1
  for (let i = 8; i < 15; i++) modules[8][size - 15 + i] = ((fmtBits >>> i) & 1) === 1

  return modules
}

export function QrCodeSvg({ value, size = 172, className }: { value: string; size?: number; className?: string }) {
  const matrix = useMemo(() => encodeQrMatrix(value), [value])
  if (!matrix) return null
  const n = matrix.length
  const quiet = 3
  const total = n + quiet * 2
  const rects: string[] = []
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (matrix[r][c]) {
        rects.push(`M${c + quiet},${r + quiet}h1v1h-1z`)
      }
    }
  }
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className={className}
      role="img"
      aria-label={t('LAN / Hotspot QR Code')}
    >
      <rect width={total} height={total} fill="#FFFFFF" rx="2" />
      <path d={rects.join('')} fill="#000000" />
    </svg>
  )
}
