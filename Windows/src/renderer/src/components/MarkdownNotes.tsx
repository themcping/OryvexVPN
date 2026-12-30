// Crash-safe GitHub Flavored Markdown renderer for OryvexVPN Release Notes & Changelog.
// Supports H1-H4, Bold, Italic, Bold Italic, Strikethrough, Inline Code, Fenced Code Blocks
// (monospace + horizontal scroll), nested bullet & numbered lists, checklists, blockquotes,
// horizontal rules, GFM tables, clickable links / #PR / @user, and mixed RTL/LTR auto-direction.
import React, { useMemo } from 'react'

const REPO_URL = 'https://github.com/TheMcPing/OryvexVPN'

function openSafeUrl(raw: string): void {
  const url = raw.trim()
  if (!/^https?:\/\//i.test(url)) return
  try {
    const ext = typeof window !== 'undefined' ? (window.oryvex as unknown as { openExternal?: (u: string) => void } | undefined)?.openExternal : undefined
    if (typeof ext === 'function') {
      void ext(url)
    } else {
      window.open(url, '_blank', 'noopener,noreferrer')
    }
  } catch {
    // ignore
  }
}

const INLINE_RE =
  /(`[^`]+`)|(\[[^\]]+\]\((https?:\/\/[^\s)]+)\))|(\*\*\*[^*]+\*\*\*|___[^_]+___)|(\*\*[^*]+\*\*|__[^_]+__)|(~~[^~]+~~)|(\*[^*\n]+\*|_[^_\n]+_)|(https?:\/\/[^\s<)]+)|(\B#[0-9]{1,6}\b)|(\B@[a-zA-Z0-9-]{1,39}\b)/g

function renderInline(text: string, keyPrefix: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = []
  let last = 0
  let idx = 0
  INLINE_RE.lastIndex = 0
  let m: RegExpExecArray | null
  while ((m = INLINE_RE.exec(text)) !== null) {
    if (m.index > last) {
      nodes.push(text.slice(last, m.index))
    }
    const k = `${keyPrefix}-${idx++}`
    if (m[1]) {
      // Inline code
      nodes.push(
        <code
          key={k}
          dir="ltr"
          className="mx-0.5 rounded bg-muted/90 px-1.5 py-0.5 font-mono text-[11.5px] text-brand"
        >
          {m[1].slice(1, -1)}
        </code>
      )
    } else if (m[2] && m[3]) {
      // Markdown link [label](url)
      const closeBracket = m[2].indexOf('](')
      const label = closeBracket > 1 ? m[2].slice(1, closeBracket) : m[3]
      const url = m[3]
      nodes.push(
        <a
          key={k}
          href={url}
          onClick={(e) => {
            e.preventDefault()
            openSafeUrl(url)
          }}
          className="text-brand underline underline-offset-2 hover:opacity-80 cursor-pointer"
        >
          {label}
        </a>
      )
    } else if (m[4]) {
      // Bold Italic
      nodes.push(
        <strong key={k} className="font-bold italic text-foreground">
          {m[4].slice(3, -3)}
        </strong>
      )
    } else if (m[5]) {
      // Bold
      nodes.push(
        <strong key={k} className="font-semibold text-foreground">
          {m[5].slice(2, -2)}
        </strong>
      )
    } else if (m[6]) {
      // Strikethrough
      nodes.push(
        <del key={k} className="line-through opacity-75">
          {m[6].slice(2, -2)}
        </del>
      )
    } else if (m[7]) {
      // Italic
      nodes.push(
        <em key={k} className="italic">
          {m[7].slice(1, -1)}
        </em>
      )
    } else if (m[8]) {
      // Bare URL
      const url = m[8]
      nodes.push(
        <a
          key={k}
          href={url}
          dir="ltr"
          onClick={(e) => {
            e.preventDefault()
            openSafeUrl(url)
          }}
          className="text-brand underline underline-offset-2 hover:opacity-80 cursor-pointer break-all"
        >
          {url}
        </a>
      )
    } else if (m[9]) {
      // GitHub PR / Issue #123
      const num = m[9].slice(1)
      const url = `${REPO_URL}/issues/${num}`
      nodes.push(
        <a
          key={k}
          href={url}
          dir="ltr"
          onClick={(e) => {
            e.preventDefault()
            openSafeUrl(url)
          }}
          className="font-mono text-xs text-brand hover:underline cursor-pointer"
        >
          {m[9]}
        </a>
      )
    } else if (m[10]) {
      // GitHub @user
      const user = m[10].slice(1)
      const url = `https://github.com/${user}`
      nodes.push(
        <a
          key={k}
          href={url}
          dir="ltr"
          onClick={(e) => {
            e.preventDefault()
            openSafeUrl(url)
          }}
          className="font-medium text-brand hover:underline cursor-pointer"
        >
          {m[10]}
        </a>
      )
    }
    last = m.index + m[0].length
  }
  if (last < text.length) {
    nodes.push(text.slice(last))
  }
  return nodes
}

type MdBlock =
  | { type: 'heading'; level: number; text: string }
  | { type: 'code'; lang: string; code: string }
  | { type: 'quote'; lines: string[] }
  | { type: 'hr' }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'list'; items: { indent: number; ordered: boolean; marker: string; checked?: boolean; text: string }[] }
  | { type: 'paragraph'; text: string }

function parseBlocks(raw: string): MdBlock[] {
  const lines = (raw || '').replace(/\r\n/g, '\n').split('\n')
  const blocks: MdBlock[] = []
  let i = 0

  const isTableSep = (line: string) => /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(line)
  const splitRow = (line: string) =>
    line
      .trim()
      .replace(/^\|/, '')
      .replace(/\|$/, '')
      .split('|')
      .map((c) => c.trim())

  while (i < lines.length) {
    const line = lines[i]
    const trimmed = line.trim()

    if (!trimmed) {
      i++
      continue
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim()
      const codeLines: string[] = []
      i++
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i])
        i++
      }
      if (i < lines.length) i++
      blocks.push({ type: 'code', lang, code: codeLines.join('\n') })
      continue
    }

    // Horizontal rule
    if (/^([-*_])\1{2,}\s*$/.test(trimmed)) {
      blocks.push({ type: 'hr' })
      i++
      continue
    }

    // Heading H1-H4
    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/)
    if (hm) {
      blocks.push({ type: 'heading', level: hm[1].length, text: hm[2].trim() })
      i++
      continue
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const qLines: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      blocks.push({ type: 'quote', lines: qLines })
      continue
    }

    // GFM Table
    if (trimmed.includes('|') && i + 1 < lines.length && isTableSep(lines[i + 1])) {
      const headers = splitRow(line)
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitRow(lines[i]))
        i++
      }
      blocks.push({ type: 'table', headers, rows })
      continue
    }

    // Bullet / Ordered / Checklist items
    const listMatch = (l: string) => l.match(/^(\s*)(?:([-*+])|(\d+)\.)\s+(.*)$/)
    if (listMatch(line)) {
      const items: { indent: number; ordered: boolean; marker: string; checked?: boolean; text: string }[] = []
      while (i < lines.length) {
        const lm = listMatch(lines[i])
        if (!lm) break
        const indent = Math.min(3, Math.floor((lm[1] || '').length / 2))
        const ordered = Boolean(lm[3])
        const marker = ordered ? `${lm[3]}.` : '•'
        let text = lm[4]
        let checked: boolean | undefined
        const cb = text.match(/^\[([ xX])\]\s+(.*)$/)
        if (cb) {
          checked = cb[1].toLowerCase() === 'x'
          text = cb[2]
        }
        items.push({ indent, ordered, marker, checked, text })
        i++
      }
      blocks.push({ type: 'list', items })
      continue
    }

    // Paragraph
    const pLines: string[] = [trimmed]
    i++
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !lines[i].trim().startsWith('```') &&
      !lines[i].trim().startsWith('>') &&
      !/^#{1,4}\s+/.test(lines[i].trim()) &&
      !/^([-*_])\1{2,}\s*$/.test(lines[i].trim()) &&
      !listMatch(lines[i])
    ) {
      pLines.push(lines[i].trim())
      i++
    }
    blocks.push({ type: 'paragraph', text: pLines.join(' ') })
  }

  return blocks
}

export function MarkdownNotes({ content, className = '' }: { content: string; className?: string }) {
  const blocks = useMemo(() => {
    try {
      return parseBlocks(content)
    } catch {
      return [{ type: 'paragraph' as const, text: content || '' }]
    }
  }, [content])

  if (!blocks.length) return null

  return (
    <div className={`space-y-2.5 text-xs leading-relaxed text-slate-200 ${className}`}>
      {blocks.map((b, idx) => {
        if (b.type === 'heading') {
          const sizes: Record<number, string> = {
            1: 'text-base font-bold text-white pt-1',
            2: 'text-sm font-bold text-white pt-1',
            3: 'text-[13px] font-semibold text-brand pt-0.5',
            4: 'text-xs font-semibold text-slate-200'
          }
          return (
            <div key={idx} dir="auto" className={sizes[b.level] || sizes[3]}>
              {renderInline(b.text, `h-${idx}`)}
            </div>
          )
        }
        if (b.type === 'hr') {
          return <hr key={idx} className="border-border/80 my-2" />
        }
        if (b.type === 'code') {
          return (
            <div key={idx} dir="ltr" className="overflow-x-auto rounded-xl border border-border bg-[#080B12] p-3">
              {b.lang && <div className="mb-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{b.lang}</div>}
              <pre className="font-mono text-[11.5px] leading-relaxed text-slate-200 whitespace-pre">{b.code}</pre>
            </div>
          )
        }
        if (b.type === 'quote') {
          return (
            <blockquote
              key={idx}
              dir="auto"
              className="border-s-2 border-brand/70 bg-muted/40 rounded-e-lg px-3 py-1.5 text-slate-300 space-y-1"
            >
              {b.lines.map((l, qi) => (
                <div key={qi}>{renderInline(l, `q-${idx}-${qi}`)}</div>
              ))}
            </blockquote>
          )
        }
        if (b.type === 'table') {
          return (
            <div key={idx} className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/70 text-foreground">
                    {b.headers.map((h, hi) => (
                      <th key={hi} dir="auto" className="border-b border-border px-3 py-1.5 text-start font-semibold whitespace-nowrap">
                        {renderInline(h, `th-${idx}-${hi}`)}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/70">
                  {b.rows.map((row, ri) => (
                    <tr key={ri} className="bg-background/40">
                      {b.headers.map((_, ci) => (
                        <td key={ci} dir="auto" className="px-3 py-1.5 text-slate-300">
                          {renderInline(row[ci] ?? '', `td-${idx}-${ri}-${ci}`)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        }
        if (b.type === 'list') {
          return (
            <div key={idx} className="space-y-1">
              {b.items.map((it, li) => (
                <div
                  key={li}
                  dir="auto"
                  style={{ paddingInlineStart: `${it.indent * 16}px` }}
                  className="flex items-start gap-2"
                >
                  {it.checked !== undefined ? (
                    <span
                      className={`mt-0.5 inline-flex size-3.5 shrink-0 items-center justify-center rounded border text-[10px] font-bold ${
                        it.checked
                          ? 'border-success bg-success/20 text-success'
                          : 'border-border bg-muted/60 text-transparent'
                      }`}
                    >
                      ✓
                    </span>
                  ) : (
                    <span className="shrink-0 font-mono text-brand">{it.marker}</span>
                  )}
                  <span className="min-w-0 flex-1">{renderInline(it.text, `li-${idx}-${li}`)}</span>
                </div>
              ))}
            </div>
          )
        }
        return (
          <p key={idx} dir="auto" className="text-slate-300">
            {renderInline(b.text, `p-${idx}`)}
          </p>
        )
      })}
    </div>
  )
}
