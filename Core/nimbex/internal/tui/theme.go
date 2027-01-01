package tui

import (
	"strings"
	"unicode/utf8"
)

// Theme defines an OpenCode-inspired color palette using 256-color ANSI SGR codes
// (compatible with Windows Terminal, cmd.exe, PowerShell, macOS, and Linux).
type Theme struct {
	Name      string
	Border    string
	Accent    string
	AccentDim string
	Text      string
	Muted     string
	Success   string
	Warning   string
	Danger    string
	Purple    string
	TabActive string
	RowSelect string
}

const (
	ansiReset    = "\x1b[0m"
	ansiBold     = "\x1b[1m"
	ansiDim      = "\x1b[2m"
	ansiAltOn    = "\x1b[?1049h"
	ansiAltOff   = "\x1b[?1049l"
	ansiHome     = "\x1b[H"
	ansiClrLine  = "\x1b[K"
	ansiClrBelow = "\x1b[J"
	ansiHideCur  = "\x1b[?25l"
	ansiShowCur  = "\x1b[?25h"
)

var Themes = []Theme{
	{
		Name:      "opencode",
		Border:    "\x1b[38;5;240m",
		Accent:    "\x1b[38;5;81m",
		AccentDim: "\x1b[38;5;67m",
		Text:      "\x1b[38;5;254m",
		Muted:     "\x1b[38;5;244m",
		Success:   "\x1b[38;5;114m",
		Warning:   "\x1b[38;5;221m",
		Danger:    "\x1b[38;5;203m",
		Purple:    "\x1b[38;5;177m",
		TabActive: "\x1b[48;5;238;38;5;81;1m",
		RowSelect: "\x1b[48;5;236;38;5;255;1m",
	},
	{
		Name:      "tokyo",
		Border:    "\x1b[38;5;60m",
		Accent:    "\x1b[38;5;111m",
		AccentDim: "\x1b[38;5;68m",
		Text:      "\x1b[38;5;189m",
		Muted:     "\x1b[38;5;103m",
		Success:   "\x1b[38;5;150m",
		Warning:   "\x1b[38;5;179m",
		Danger:    "\x1b[38;5;210m",
		Purple:    "\x1b[38;5;141m",
		TabActive: "\x1b[48;5;236;38;5;111;1m",
		RowSelect: "\x1b[48;5;235;38;5;189;1m",
	},
	{
		Name:      "catppuccin",
		Border:    "\x1b[38;5;241m",
		Accent:    "\x1b[38;5;183m",
		AccentDim: "\x1b[38;5;140m",
		Text:      "\x1b[38;5;255m",
		Muted:     "\x1b[38;5;245m",
		Success:   "\x1b[38;5;151m",
		Warning:   "\x1b[38;5;223m",
		Danger:    "\x1b[38;5;211m",
		Purple:    "\x1b[38;5;218m",
		TabActive: "\x1b[48;5;238;38;5;183;1m",
		RowSelect: "\x1b[48;5;236;38;5;255;1m",
	},
	{
		Name:      "matrix",
		Border:    "\x1b[38;5;28m",
		Accent:    "\x1b[38;5;46m",
		AccentDim: "\x1b[38;5;34m",
		Text:      "\x1b[38;5;157m",
		Muted:     "\x1b[38;5;65m",
		Success:   "\x1b[38;5;82m",
		Warning:   "\x1b[38;5;226m",
		Danger:    "\x1b[38;5;196m",
		Purple:    "\x1b[38;5;51m",
		TabActive: "\x1b[48;5;22;38;5;46;1m",
		RowSelect: "\x1b[48;5;235;38;5;82;1m",
	},
	{
		Name:      "amber",
		Border:    "\x1b[38;5;94m",
		Accent:    "\x1b[38;5;214m",
		AccentDim: "\x1b[38;5;172m",
		Text:      "\x1b[38;5;223m",
		Muted:     "\x1b[38;5;137m",
		Success:   "\x1b[38;5;149m",
		Warning:   "\x1b[38;5;220m",
		Danger:    "\x1b[38;5;203m",
		Purple:    "\x1b[38;5;216m",
		TabActive: "\x1b[48;5;236;38;5;214;1m",
		RowSelect: "\x1b[48;5;235;38;5;223;1m",
	},
}

// ThemeByName finds a theme by name (defaults to opencode).
func ThemeByName(name string) Theme {
	n := strings.ToLower(strings.TrimSpace(name))
	for _, t := range Themes {
		if t.Name == n {
			return t
		}
	}
	return Themes[0]
}

// NextTheme cycles to the next built-in color theme.
func NextTheme(current string) Theme {
	n := strings.ToLower(strings.TrimSpace(current))
	for i, t := range Themes {
		if t.Name == n {
			return Themes[(i+1)%len(Themes)]
		}
	}
	return Themes[0]
}

// visibleLen counts printable runes in s, ignoring ANSI escape sequences.
func visibleLen(s string) int {
	n := 0
	inEsc := false
	for i := 0; i < len(s); {
		if s[i] == '\x1b' {
			inEsc = true
			i++
			continue
		}
		if inEsc {
			if (s[i] >= 'A' && s[i] <= 'Z') || (s[i] >= 'a' && s[i] <= 'z') {
				inEsc = false
			}
			i++
			continue
		}
		_, size := utf8.DecodeRuneInString(s[i:])
		n++
		i += size
	}
	return n
}

// truncPlain truncates a plain (non-ANSI) string to max visible runes.
func truncPlain(s string, max int) string {
	if max <= 0 {
		return ""
	}
	runes := []rune(s)
	if len(runes) <= max {
		return s
	}
	if max <= 3 {
		return string(runes[:max])
	}
	return string(runes[:max-3]) + "..."
}

// padCell pads or truncates an ANSI-colored string to exact visible width w.
func padCell(s string, w int) string {
	vlen := visibleLen(s)
	if vlen == w {
		return s
	}
	if vlen < w {
		return s + strings.Repeat(" ", w-vlen)
	}
	// Truncate while preserving ANSI escape codes cleanly
	var b strings.Builder
	count := 0
	inEsc := false
	limit := w
	for i := 0; i < len(s); {
		if s[i] == '\x1b' {
			inEsc = true
			b.WriteByte(s[i])
			i++
			continue
		}
		if inEsc {
			b.WriteByte(s[i])
			if (s[i] >= 'A' && s[i] <= 'Z') || (s[i] >= 'a' && s[i] <= 'z') {
				inEsc = false
			}
			i++
			continue
		}
		r, size := utf8.DecodeRuneInString(s[i:])
		if count >= limit {
			break
		}
		b.WriteRune(r)
		count++
		i += size
	}
	b.WriteString(ansiReset)
	return b.String()
}
