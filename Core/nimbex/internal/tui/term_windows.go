//go:build windows

package tui

import (
	"os"
	"syscall"
	"unsafe"
)

var (
	kernel32                       = syscall.NewLazyDLL("kernel32.dll")
	procGetStdHandle               = kernel32.NewProc("GetStdHandle")
	procGetConsoleMode             = kernel32.NewProc("GetConsoleMode")
	procSetConsoleMode             = kernel32.NewProc("SetConsoleMode")
	procGetConsoleScreenBufferInfo = kernel32.NewProc("GetConsoleScreenBufferInfo")
)

const (
	stdInputHandle  = ^uintptr(9)  // -10
	stdOutputHandle = ^uintptr(10) // -11

	enableProcessedInput            = 0x0001
	enableLineInput                 = 0x0002
	enableEchoInput                 = 0x0004
	enableVirtualTerminalInput      = 0x0200
	enableVirtualTerminalProcessing = 0x0004
)

type coord struct {
	X int16
	Y int16
}

type smallRect struct {
	Left   int16
	Top    int16
	Right  int16
	Bottom int16
}

type consoleScreenBufferInfo struct {
	Size              coord
	CursorPosition    coord
	Attributes        uint16
	Window            smallRect
	MaximumWindowSize coord
}

// IsTerminal reports whether stdout is attached to an interactive console.
func IsTerminal() bool {
	h, _, _ := procGetStdHandle.Call(stdOutputHandle)
	if h == 0 || h == ^uintptr(0) {
		return false
	}
	var mode uint32
	r, _, _ := procGetConsoleMode.Call(h, uintptr(unsafe.Pointer(&mode)))
	return r != 0
}

// TermSize returns the current Windows console window width and height.
func TermSize() (int, int) {
	h, _, _ := procGetStdHandle.Call(stdOutputHandle)
	if h == 0 || h == ^uintptr(0) {
		return 100, 30
	}
	var info consoleScreenBufferInfo
	r, _, _ := procGetConsoleScreenBufferInfo.Call(h, uintptr(unsafe.Pointer(&info)))
	if r == 0 {
		return 100, 30
	}
	w := int(info.Window.Right-info.Window.Left) + 1
	ht := int(info.Window.Bottom-info.Window.Top) + 1
	if w < 60 {
		w = 60
	}
	if ht < 20 {
		ht = 20
	}
	return w, ht
}

// PrepareTerminal enables ANSI escape sequences and VT arrow-key input on Windows
// and enters the alternate screen buffer. Returns a restore callback.
func PrepareTerminal() func() {
	var restores []func()

	if hOut, _, _ := procGetStdHandle.Call(stdOutputHandle); hOut != 0 && hOut != ^uintptr(0) {
		var origOut uint32
		if r, _, _ := procGetConsoleMode.Call(hOut, uintptr(unsafe.Pointer(&origOut))); r != 0 {
			newOut := origOut | enableVirtualTerminalProcessing
			_, _, _ = procSetConsoleMode.Call(hOut, uintptr(newOut))
			restores = append(restores, func() {
				_, _, _ = procSetConsoleMode.Call(hOut, uintptr(origOut))
			})
		}
	}

	if hIn, _, _ := procGetStdHandle.Call(stdInputHandle); hIn != 0 && hIn != ^uintptr(0) {
		var origIn uint32
		if r, _, _ := procGetConsoleMode.Call(hIn, uintptr(unsafe.Pointer(&origIn))); r != 0 {
			newIn := (origIn &^ (enableLineInput | enableEchoInput)) | enableProcessedInput | enableVirtualTerminalInput
			_, _, _ = procSetConsoleMode.Call(hIn, uintptr(newIn))
			restores = append(restores, func() {
				_, _, _ = procSetConsoleMode.Call(hIn, uintptr(origIn))
			})
		}
	}

	_, _ = os.Stdout.WriteString(ansiAltOn + ansiHideCur)

	return func() {
		_, _ = os.Stdout.WriteString(ansiShowCur + ansiReset + ansiAltOff)
		for _, fn := range restores {
			fn()
		}
	}
}
