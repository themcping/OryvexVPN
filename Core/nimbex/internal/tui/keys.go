package tui

import "io"

// KeyKind identifies special navigation and control keys.
type KeyKind int

const (
	KeyChar KeyKind = iota
	KeyUp
	KeyDown
	KeyLeft
	KeyRight
	KeyEnter
	KeyBackspace
	KeyTab
	KeyShiftTab
	KeyEsc
	KeyCtrlC
)

// KeyEvent represents a decoded terminal keypress.
type KeyEvent struct {
	Kind KeyKind
	Char rune
}

// readKey reads one decoded KeyEvent from r (handling ANSI arrow/CSI sequences).
func readKey(r io.Reader) (KeyEvent, error) {
	var b [8]byte
	n, err := r.Read(b[:1])
	if err != nil || n == 0 {
		return KeyEvent{}, err
	}

	ch := b[0]
	switch ch {
	case 3:
		return KeyEvent{Kind: KeyCtrlC}, nil
	case '\r', '\n':
		return KeyEvent{Kind: KeyEnter}, nil
	case '\t':
		return KeyEvent{Kind: KeyTab}, nil
	case 127, 8:
		return KeyEvent{Kind: KeyBackspace}, nil
	case 0x1b: // Escape or CSI sequence (\x1b[A, \x1b[B, \x1b[Z, etc.)
		n2, err2 := r.Read(b[1:2])
		if err2 != nil || n2 == 0 {
			return KeyEvent{Kind: KeyEsc}, nil
		}
		if b[1] == '[' || b[1] == 'O' {
			n3, err3 := r.Read(b[2:3])
			if err3 != nil || n3 == 0 {
				return KeyEvent{Kind: KeyEsc}, nil
			}
			switch b[2] {
			case 'A':
				return KeyEvent{Kind: KeyUp}, nil
			case 'B':
				return KeyEvent{Kind: KeyDown}, nil
			case 'C':
				return KeyEvent{Kind: KeyRight}, nil
			case 'D':
				return KeyEvent{Kind: KeyLeft}, nil
			case 'Z':
				return KeyEvent{Kind: KeyShiftTab}, nil
			}
		}
		return KeyEvent{Kind: KeyEsc}, nil
	default:
		return KeyEvent{Kind: KeyChar, Char: rune(ch)}, nil
	}
}
