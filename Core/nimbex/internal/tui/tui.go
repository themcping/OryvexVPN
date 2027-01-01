package tui

import (
	"context"
	"fmt"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"
)

// LogEntry represents a single line in the TUI live traffic/event feed.
type LogEntry struct {
	Time  string
	Level string // "OK", "DIR", "CACHE", "AUTO", "ERR", "INFO"
	Text  string
}

// EditableSettings holds all user-customizable Nimbex settings edited live in the TUI.
type EditableSettings struct {
	Theme           string
	AutoMode        bool
	TLSFragment     bool
	FragmentBytes   int
	FragmentDelayMs int
	EdgeIP          string
	SNI             string
	BypassOn        bool
	BypassDomains   []string
	TimeoutSec      int
	MaxBodyMB       int
	SocksListen     string
	HTTPListen      string
	Endpoints       []string
}

// Snapshot holds live metrics rendered on each TUI frame.
type Snapshot struct {
	Version      string
	Online       bool
	Tuning       bool
	Mode         string
	EdgeIP       string
	SNI          string
	Fragment     bool
	Endpoints    int
	PingLatency  time.Duration
	SocksAddr    string
	HTTPAddr     string
	CAStatus     string
	CAPath       string
	Requests     uint64
	CacheHits    uint64
	Errors       uint64
	BytesIn      uint64
	BytesOut     uint64
	DirectCount  uint64
	BatchSaved   uint64
	BypassOn     bool
	EmbeddedSNIs []string
	EmbeddedIPs  []string
	Settings     EditableSettings
}

// Actions wires interactive TUI hotkeys, slash commands, and live Settings editor to Nimbex.
type Actions struct {
	GetSnapshot    func() Snapshot
	ApplySettings  func(s EditableSettings, saveToDisk bool) error
	OnAutoScan     func()
	OnToggleFrag   func()
	OnToggleBypass func()
	OnPing         func()
	OnInstallCA    func()
	OnClearCache   func()
	OnQuit         func()
}

type settingField struct {
	key    string
	label  string
	desc   string
	isBool bool
	isList bool
}

var settingsSchema = []settingField{
	{key: "theme", label: "Color Theme", desc: "Cycle OpenCode / Tokyo / Catppuccin / Matrix / Amber"},
	{key: "auto_mode", label: "Auto-Tune Mode", desc: "Automatically find fastest Direct / Edge IP / SNI", isBool: true},
	{key: "tls_fragment", label: "TLS Fragmentation", desc: "Split TLS ClientHello packets to bypass SNI DPI", isBool: true},
	{key: "fragment_bytes", label: "Fragment Size (B)", desc: "Chunk size in bytes for TLS ClientHello split (e.g. 40)"},
	{key: "fragment_delay_ms", label: "Fragment Delay (ms)", desc: "Delay between chunks in ms (e.g. 15)"},
	{key: "edge_ip", label: "Pinned Edge IP", desc: "Google GFE IP (empty = Auto / Direct DNS)"},
	{key: "sni", label: "Fronting SNI", desc: "Custom Google SNI (empty = script.google.com)"},
	{key: "bypass_on", label: "Direct Bypass (.ir)", desc: "Route .ir & LAN directly without Apps Script", isBool: true},
	{key: "bypass_domains", label: "Bypass Domains", desc: "Comma-separated direct patterns (*.ir, *.local)", isList: true},
	{key: "timeout_sec", label: "Request Timeout (s)", desc: "Apps Script HTTP timeout in seconds (default 60)"},
	{key: "max_body_mb", label: "Max Body Size (MB)", desc: "Maximum response payload size in MB (default 45)"},
	{key: "socks_listen", label: "SOCKS5 Listen Addr", desc: "Local SOCKS5 address (takes effect on restart)"},
	{key: "http_listen", label: "HTTP Listen Addr", desc: "Local HTTP proxy address (takes effect on restart)"},
	{key: "endpoints", label: "Apps Script URLs", desc: "Comma-separated /exec URLs for load balancing", isList: true},
}

// Dashboard renders the full OpenCode-style interactive multi-pane Terminal UI.
type Dashboard struct {
	actions   Actions
	startedAt time.Time

	mu      sync.Mutex
	logs    []LogEntry
	maxLogs int
	dirty   chan struct{}

	// UI state
	activeTab   int    // 0=Overview, 1=Settings, 2=Edge&SNI, 3=Commands
	theme       Theme
	logFilter   string // "", "OK", "DIR", "CACHE", "ERR"
	logScroll   int
	statusFlash string
	flashUntil  time.Time

	// Settings editor state
	setCursor   int
	editing     bool
	editBuffer  string

	// Edge & SNI picker state
	pickerCol    int // 0=SNIs, 1=EdgeIPs
	pickerCursor int

	// Slash command palette state
	cmdMode   bool
	cmdBuffer string
}

// NewDashboard creates a new OpenCode-style TUI Dashboard.
func NewDashboard(actions Actions) *Dashboard {
	th := Themes[0]
	if actions.GetSnapshot != nil {
		snap := actions.GetSnapshot()
		if snap.Settings.Theme != "" {
			th = ThemeByName(snap.Settings.Theme)
		}
	}
	return &Dashboard{
		actions:   actions,
		startedAt: time.Now(),
		logs:      make([]LogEntry, 0, 200),
		maxLogs:   200,
		dirty:     make(chan struct{}, 1),
		theme:     th,
	}
}

// AddLog appends a log line to the live feed and triggers a redraw.
func (d *Dashboard) AddLog(level, text string) {
	d.mu.Lock()
	entry := LogEntry{
		Time:  time.Now().Format("15:04:05"),
		Level: level,
		Text:  text,
	}
	d.logs = append(d.logs, entry)
	if len(d.logs) > d.maxLogs {
		d.logs = d.logs[len(d.logs)-d.maxLogs:]
	}
	d.mu.Unlock()
	d.TriggerRedraw()
}

func (d *Dashboard) flash(msg string) {
	d.mu.Lock()
	d.statusFlash = msg
	d.flashUntil = time.Now().Add(4 * time.Second)
	d.mu.Unlock()
	d.TriggerRedraw()
}

// TriggerRedraw schedules an immediate TUI frame update.
func (d *Dashboard) TriggerRedraw() {
	select {
	case d.dirty <- struct{}{}:
	default:
	}
}

// Run starts the TUI render loop and keyboard listener until ctx is canceled.
func (d *Dashboard) Run(ctx context.Context) {
	restore := PrepareTerminal()
	defer restore()

	d.render()

	go func() {
		for {
			ev, err := readKey(os.Stdin)
			if err != nil {
				return
			}
			d.handleKey(ev)
			d.TriggerRedraw()
		}
	}()

	ticker := time.NewTicker(500 * time.Millisecond)
	defer ticker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
			d.render()
		case <-d.dirty:
			d.render()
		}
	}
}

func (d *Dashboard) handleKey(ev KeyEvent) {
	if ev.Kind == KeyCtrlC {
		if d.actions.OnQuit != nil {
			d.actions.OnQuit()
		}
		return
	}

	d.mu.Lock()
	inCmd := d.cmdMode
	inEdit := d.editing
	d.mu.Unlock()

	if inCmd {
		d.handleCommandInput(ev)
		return
	}
	if inEdit {
		d.handleSettingInput(ev)
		return
	}

	// Global navigation & OpenCode slash palette
	switch ev.Kind {
	case KeyTab:
		d.mu.Lock()
		d.activeTab = (d.activeTab + 1) % 4
		d.mu.Unlock()
		return
	case KeyShiftTab:
		d.mu.Lock()
		d.activeTab = (d.activeTab + 3) % 4
		d.mu.Unlock()
		return
	}

	if ev.Kind == KeyChar {
		switch ev.Char {
		case '/', ':':
			d.mu.Lock()
			d.cmdMode = true
			d.cmdBuffer = "/"
			d.mu.Unlock()
			return
		case '1':
			d.setTab(0)
			return
		case '2':
			d.setTab(1)
			return
		case '3':
			d.setTab(2)
			return
		case '4':
			d.setTab(3)
			return
		case 'q', 'Q':
			if d.actions.OnQuit != nil {
				d.actions.OnQuit()
			}
			return
		case 't', 'T':
			d.cycleTheme()
			return
		}
	}

	d.mu.Lock()
	tab := d.activeTab
	d.mu.Unlock()

	switch tab {
	case 0:
		d.handleOverviewKey(ev)
	case 1:
		d.handleSettingsKey(ev)
	case 2:
		d.handlePickerKey(ev)
	case 3:
		// Commands tab: global hotkeys still work
		d.handleOverviewKey(ev)
	}
}

func (d *Dashboard) setTab(idx int) {
	d.mu.Lock()
	d.activeTab = idx
	d.mu.Unlock()
}

func (d *Dashboard) cycleTheme() {
	d.mu.Lock()
	d.theme = NextTheme(d.theme.Name)
	newName := d.theme.Name
	d.mu.Unlock()

	if d.actions.GetSnapshot != nil && d.actions.ApplySettings != nil {
		s := d.actions.GetSnapshot().Settings
		s.Theme = newName
		_ = d.actions.ApplySettings(s, false)
	}
	d.flash("Theme -> " + newName)
}

func (d *Dashboard) handleOverviewKey(ev KeyEvent) {
	switch ev.Kind {
	case KeyUp:
		d.mu.Lock()
		d.logScroll++
		d.mu.Unlock()
	case KeyDown:
		d.mu.Lock()
		if d.logScroll > 0 {
			d.logScroll--
		}
		d.mu.Unlock()
	case KeyChar:
		switch ev.Char {
		case 'k':
			d.mu.Lock()
			d.logScroll++
			d.mu.Unlock()
		case 'j':
			d.mu.Lock()
			if d.logScroll > 0 {
				d.logScroll--
			}
			d.mu.Unlock()
		case '0':
			d.mu.Lock()
			switch d.logFilter {
			case "":
				d.logFilter = "OK"
			case "OK":
				d.logFilter = "DIR"
			case "DIR":
				d.logFilter = "CACHE"
			case "CACHE":
				d.logFilter = "ERR"
			default:
				d.logFilter = ""
			}
			d.logScroll = 0
			f := d.logFilter
			d.mu.Unlock()
			if f == "" {
				f = "ALL"
			}
			d.flash("Log filter: " + f)
		case 'r', 'R':
			if d.actions.OnAutoScan != nil {
				go d.actions.OnAutoScan()
			}
		case 'f', 'F':
			if d.actions.OnToggleFrag != nil {
				go d.actions.OnToggleFrag()
			}
		case 'b', 'B':
			if d.actions.OnToggleBypass != nil {
				go d.actions.OnToggleBypass()
			}
		case 'p', 'P':
			if d.actions.OnPing != nil {
				go d.actions.OnPing()
			}
		case 'c', 'C':
			if d.actions.OnInstallCA != nil {
				go d.actions.OnInstallCA()
			}
		case 'x', 'X':
			if d.actions.OnClearCache != nil {
				go d.actions.OnClearCache()
			}
		}
	}
}

func (d *Dashboard) handleSettingsKey(ev KeyEvent) {
	switch ev.Kind {
	case KeyUp:
		d.mu.Lock()
		if d.setCursor > 0 {
			d.setCursor--
		}
		d.mu.Unlock()
	case KeyDown:
		d.mu.Lock()
		if d.setCursor < len(settingsSchema)-1 {
			d.setCursor++
		}
		d.mu.Unlock()
	case KeyEnter:
		d.activateSetting()
	case KeyChar:
		switch ev.Char {
		case 'k':
			d.mu.Lock()
			if d.setCursor > 0 {
				d.setCursor--
			}
			d.mu.Unlock()
		case 'j':
			d.mu.Lock()
			if d.setCursor < len(settingsSchema)-1 {
				d.setCursor++
			}
			d.mu.Unlock()
		case ' ':
			d.activateSetting()
		case 's', 'S':
			if d.actions.GetSnapshot != nil && d.actions.ApplySettings != nil {
				s := d.actions.GetSnapshot().Settings
				if err := d.actions.ApplySettings(s, true); err != nil {
					d.flash("Save failed: " + err.Error())
				} else {
					d.flash("Saved all settings to nimbex.json!")
				}
			}
		}
	}
}

func (d *Dashboard) activateSetting() {
	if d.actions.GetSnapshot == nil || d.actions.ApplySettings == nil {
		return
	}
	d.mu.Lock()
	idx := d.setCursor
	d.mu.Unlock()
	if idx < 0 || idx >= len(settingsSchema) {
		return
	}

	field := settingsSchema[idx]
	s := d.actions.GetSnapshot().Settings

	if field.key == "theme" {
		d.cycleTheme()
		return
	}

	if field.isBool {
		switch field.key {
		case "auto_mode":
			s.AutoMode = !s.AutoMode
		case "tls_fragment":
			s.TLSFragment = !s.TLSFragment
		case "bypass_on":
			s.BypassOn = !s.BypassOn
		}
		if err := d.actions.ApplySettings(s, false); err != nil {
			d.flash("Error: " + err.Error())
		} else {
			d.flash("Updated " + field.label + " (press [s] to save)")
		}
		return
	}

	// Open inline text editor with current value
	curVal := settingValueString(s, field.key)
	d.mu.Lock()
	d.editing = true
	d.editBuffer = curVal
	d.mu.Unlock()
}

func (d *Dashboard) handleSettingInput(ev KeyEvent) {
	switch ev.Kind {
	case KeyEsc:
		d.mu.Lock()
		d.editing = false
		d.editBuffer = ""
		d.mu.Unlock()
	case KeyBackspace:
		d.mu.Lock()
		runes := []rune(d.editBuffer)
		if len(runes) > 0 {
			d.editBuffer = string(runes[:len(runes)-1])
		}
		d.mu.Unlock()
	case KeyEnter:
		d.mu.Lock()
		idx := d.setCursor
		val := strings.TrimSpace(d.editBuffer)
		d.editing = false
		d.editBuffer = ""
		d.mu.Unlock()
		d.commitSettingValue(settingsSchema[idx].key, val)
	case KeyChar:
		if ev.Char >= 32 && ev.Char < 127 {
			d.mu.Lock()
			d.editBuffer += string(ev.Char)
			d.mu.Unlock()
		}
	}
}

func (d *Dashboard) commitSettingValue(key, val string) {
	if d.actions.GetSnapshot == nil || d.actions.ApplySettings == nil {
		return
	}
	s := d.actions.GetSnapshot().Settings
	switch key {
	case "fragment_bytes":
		if n, err := strconv.Atoi(val); err == nil && n > 0 {
			s.FragmentBytes = n
		} else {
			d.flash("Invalid integer for Fragment Size")
			return
		}
	case "fragment_delay_ms":
		if n, err := strconv.Atoi(val); err == nil && n >= 0 {
			s.FragmentDelayMs = n
		} else {
			d.flash("Invalid integer for Fragment Delay")
			return
		}
	case "edge_ip":
		if strings.EqualFold(val, "auto") {
			val = ""
		}
		s.EdgeIP = val
	case "sni":
		if strings.EqualFold(val, "auto") || strings.EqualFold(val, "default") {
			val = ""
		}
		s.SNI = val
	case "bypass_domains":
		s.BypassDomains = splitCSV(val)
	case "timeout_sec":
		if n, err := strconv.Atoi(val); err == nil && n >= 5 {
			s.TimeoutSec = n
		} else {
			d.flash("Timeout must be >= 5 seconds")
			return
		}
	case "max_body_mb":
		if n, err := strconv.Atoi(val); err == nil && n >= 1 {
			s.MaxBodyMB = n
		} else {
			d.flash("Max Body MB must be >= 1")
			return
		}
	case "socks_listen":
		s.SocksListen = val
	case "http_listen":
		if val != "" {
			s.HTTPListen = val
		}
	case "endpoints":
		eps := splitCSV(val)
		if len(eps) == 0 {
			d.flash("At least 1 Apps Script endpoint URL is required")
			return
		}
		s.Endpoints = eps
	}

	if err := d.actions.ApplySettings(s, false); err != nil {
		d.flash("Apply error: " + err.Error())
	} else {
		d.flash("Applied " + key + " live! Press [s] to save to nimbex.json")
	}
}

func (d *Dashboard) handlePickerKey(ev KeyEvent) {
	if d.actions.GetSnapshot == nil {
		return
	}
	snap := d.actions.GetSnapshot()

	d.mu.Lock()
	col := d.pickerCol
	cur := d.pickerCursor
	d.mu.Unlock()

	listLen := len(snap.EmbeddedSNIs)
	if col == 1 {
		listLen = len(snap.EmbeddedIPs)
	}

	switch ev.Kind {
	case KeyLeft, KeyRight:
		d.mu.Lock()
		d.pickerCol = 1 - d.pickerCol
		d.pickerCursor = 0
		d.mu.Unlock()
	case KeyUp:
		if cur > 0 {
			d.mu.Lock()
			d.pickerCursor--
			d.mu.Unlock()
		}
	case KeyDown:
		if cur < listLen-1 {
			d.mu.Lock()
			d.pickerCursor++
			d.mu.Unlock()
		}
	case KeyEnter:
		if d.actions.ApplySettings == nil || listLen == 0 {
			return
		}
		s := snap.Settings
		if col == 0 && cur < len(snap.EmbeddedSNIs) {
			chosen := snap.EmbeddedSNIs[cur]
			if chosen == "script.google.com" {
				s.SNI = ""
			} else {
				s.SNI = chosen
			}
			_ = d.actions.ApplySettings(s, false)
			d.flash("Active SNI -> " + chosen)
		} else if col == 1 && cur < len(snap.EmbeddedIPs) {
			chosen := snap.EmbeddedIPs[cur]
			s.EdgeIP = chosen
			s.TLSFragment = true
			_ = d.actions.ApplySettings(s, false)
			d.flash("Pinned Edge IP -> " + chosen + " (+Fragment)")
		}
	case KeyChar:
		switch ev.Char {
		case 'k':
			if cur > 0 {
				d.mu.Lock()
				d.pickerCursor--
				d.mu.Unlock()
			}
		case 'j':
			if cur < listLen-1 {
				d.mu.Lock()
				d.pickerCursor++
				d.mu.Unlock()
			}
		case ' ':
			d.mu.Lock()
			d.pickerCol = 1 - d.pickerCol
			d.pickerCursor = 0
			d.mu.Unlock()
		case 'r', 'R':
			if d.actions.OnAutoScan != nil {
				go d.actions.OnAutoScan()
			}
		case 'a', 'A':
			if d.actions.ApplySettings != nil {
				s := snap.Settings
				s.EdgeIP = ""
				s.SNI = ""
				_ = d.actions.ApplySettings(s, false)
				d.flash("Reset Edge IP & SNI to Auto / Direct")
			}
		}
	}
}

func (d *Dashboard) handleCommandInput(ev KeyEvent) {
	switch ev.Kind {
	case KeyEsc:
		d.mu.Lock()
		d.cmdMode = false
		d.cmdBuffer = ""
		d.mu.Unlock()
	case KeyBackspace:
		d.mu.Lock()
		runes := []rune(d.cmdBuffer)
		if len(runes) > 1 {
			d.cmdBuffer = string(runes[:len(runes)-1])
		} else {
			d.cmdMode = false
			d.cmdBuffer = ""
		}
		d.mu.Unlock()
	case KeyEnter:
		d.mu.Lock()
		raw := strings.TrimSpace(d.cmdBuffer)
		d.cmdMode = false
		d.cmdBuffer = ""
		d.mu.Unlock()
		d.executeSlashCommand(raw)
	case KeyChar:
		if ev.Char >= 32 && ev.Char < 127 {
			d.mu.Lock()
			d.cmdBuffer += string(ev.Char)
			d.mu.Unlock()
		}
	}
}

func (d *Dashboard) executeSlashCommand(raw string) {
	raw = strings.TrimPrefix(strings.TrimPrefix(raw, "/"), ":")
	fields := strings.Fields(raw)
	if len(fields) == 0 {
		return
	}
	cmd := strings.ToLower(fields[0])
	arg := ""
	if len(fields) > 1 {
		arg = strings.Join(fields[1:], " ")
	}

	snap := d.actions.GetSnapshot()
	s := snap.Settings

	switch cmd {
	case "q", "quit", "exit":
		if d.actions.OnQuit != nil {
			d.actions.OnQuit()
		}
	case "scan", "auto", "tune":
		if d.actions.OnAutoScan != nil {
			go d.actions.OnAutoScan()
		}
	case "ping":
		if d.actions.OnPing != nil {
			go d.actions.OnPing()
		}
	case "sni":
		if arg == "" || strings.EqualFold(arg, "auto") || strings.EqualFold(arg, "default") {
			s.SNI = ""
		} else {
			s.SNI = arg
		}
		_ = d.actions.ApplySettings(s, false)
		d.flash("SNI updated -> " + displayOrAuto(s.SNI, "script.google.com"))
	case "edge", "ip":
		if arg == "" || strings.EqualFold(arg, "auto") || strings.EqualFold(arg, "direct") {
			s.EdgeIP = ""
		} else {
			s.EdgeIP = arg
		}
		_ = d.actions.ApplySettings(s, false)
		d.flash("Edge IP updated -> " + displayOrAuto(s.EdgeIP, "Auto / Direct"))
	case "frag", "fragment":
		switch strings.ToLower(arg) {
		case "on", "true", "1":
			s.TLSFragment = true
		case "off", "false", "0":
			s.TLSFragment = false
		default:
			s.TLSFragment = !s.TLSFragment
		}
		_ = d.actions.ApplySettings(s, false)
		d.flash(fmt.Sprintf("TLS Fragment -> %v", s.TLSFragment))
	case "bypass":
		sub := strings.Fields(arg)
		if len(sub) >= 2 && strings.EqualFold(sub[0], "add") {
			s.BypassDomains = append(s.BypassDomains, sub[1])
			s.BypassOn = true
			_ = d.actions.ApplySettings(s, false)
			d.flash("Added direct bypass: " + sub[1])
		} else if len(sub) == 1 && strings.EqualFold(sub[0], "on") {
			s.BypassOn = true
			_ = d.actions.ApplySettings(s, false)
			d.flash("Direct bypass -> ON")
		} else if len(sub) == 1 && strings.EqualFold(sub[0], "off") {
			s.BypassOn = false
			_ = d.actions.ApplySettings(s, false)
			d.flash("Direct bypass -> OFF")
		} else if d.actions.OnToggleBypass != nil {
			go d.actions.OnToggleBypass()
		}
	case "theme":
		th := ThemeByName(arg)
		d.mu.Lock()
		d.theme = th
		d.mu.Unlock()
		s.Theme = th.Name
		_ = d.actions.ApplySettings(s, false)
		d.flash("Theme -> " + th.Name)
	case "ca":
		if d.actions.OnInstallCA != nil {
			go d.actions.OnInstallCA()
		}
	case "cache":
		if d.actions.OnClearCache != nil {
			go d.actions.OnClearCache()
		}
	case "save":
		if err := d.actions.ApplySettings(s, true); err != nil {
			d.flash("Save failed: " + err.Error())
		} else {
			d.flash("Saved configuration to nimbex.json!")
		}
	default:
		d.flash("Unknown command: /" + cmd + " (see Tab 4: Commands)")
	}
}

func (d *Dashboard) render() {
	if d.actions.GetSnapshot == nil {
		return
	}
	snap := d.actions.GetSnapshot()
	w, h := TermSize()
	if w > 140 {
		w = 140
	}
	if w < 36 {
		w = 36
	}
	if h < 14 {
		h = 14
	}

	d.mu.Lock()
	th := d.theme
	tab := d.activeTab
	inCmd := d.cmdMode
	cmdBuf := d.cmdBuffer
	inEdit := d.editing
	editBuf := d.editBuffer
	setCur := d.setCursor
	pCol := d.pickerCol
	pCur := d.pickerCursor
	filter := d.logFilter
	scroll := d.logScroll
	flashMsg := ""
	if time.Now().Before(d.flashUntil) {
		flashMsg = d.statusFlash
	}
	logsCopy := make([]LogEntry, len(d.logs))
	copy(logsCopy, d.logs)
	d.mu.Unlock()

	var b strings.Builder
	b.Grow(4096)
	b.WriteString(ansiHome)

	// 1. Top OpenCode Header + Tab Bar (3 lines)
	d.renderTopBar(&b, snap, th, tab, w)

	// Body height = total height - top(3) - bottom(3)
	bodyH := h - 6
	if bodyH < 8 {
		bodyH = 8
	}

	switch tab {
	case 0:
		d.renderOverview(&b, snap, th, w, bodyH, logsCopy, filter, scroll)
	case 1:
		d.renderSettings(&b, snap, th, w, bodyH, setCur, inEdit, editBuf)
	case 2:
		d.renderPicker(&b, snap, th, w, bodyH, pCol, pCur)
	case 3:
		d.renderCommands(&b, snap, th, w, bodyH)
	}

	// Bottom Command / Status Bar (3 lines)
	d.renderBottomBar(&b, th, tab, w, inCmd, cmdBuf, inEdit, flashMsg)
	b.WriteString(ansiClrBelow)

	_, _ = os.Stdout.WriteString(b.String())
}

func (d *Dashboard) renderTopBar(b *strings.Builder, snap Snapshot, th Theme, tab, w int) {
	inner := w - 2
	uptime := time.Since(d.startedAt).Round(time.Second)

	var badge string
	switch {
	case snap.Tuning:
		badge = th.Warning + ansiBold + "◌ TUNING" + ansiReset
	case snap.Online:
		badge = th.Success + ansiBold + "● ONLINE" + ansiReset
	default:
		badge = th.Danger + ansiBold + "✕ OFFLINE" + ansiReset
	}

	tabNames := []string{"1 Overview", "2 Settings", "3 Edge & SNI", "4 Commands"}
	if w < 74 {
		tabNames = []string{"1:Home", "2:Cfg", "3:Edge", "4:Cmd"}
	}
	var tabsBuilder strings.Builder
	for i, name := range tabNames {
		pad := " "
		if w < 48 {
			pad = ""
		}
		if i == tab {
			tabsBuilder.WriteString(th.TabActive + pad + name + pad + ansiReset)
		} else {
			tabsBuilder.WriteString(th.Muted + pad + name + pad + ansiReset)
		}
		if i < len(tabNames)-1 {
			tabsBuilder.WriteString(th.Border + "│" + ansiReset)
		}
	}

	left := " " + th.Accent + ansiBold + "◆ NIMBEX" + ansiReset + " " + th.Muted + truncPlain(snap.Version, 8) + ansiReset + "  " + badge
	right := th.Muted + fmt.Sprintf("Up %s  EP:%d ", uptime.String(), snap.Endpoints) + ansiReset
	if w < 74 {
		left = " " + th.Accent + ansiBold + "◆ NIMBEX" + ansiReset + " " + badge
		right = th.Muted + fmt.Sprintf("%s ", uptime.String()) + ansiReset
	}
	gap := inner - visibleLen(left) - visibleLen(right)
	if gap < 1 {
		gap = 1
	}

	b.WriteString(th.Border + "╭" + strings.Repeat("─", inner) + "╮" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "│" + ansiReset + padCell(left+strings.Repeat(" ", gap)+right, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "├" + ansiReset + padCell(" "+tabsBuilder.String(), inner) + th.Border + "┤" + ansiReset + ansiClrLine + "\n")
}

func (d *Dashboard) renderOverview(b *strings.Builder, snap Snapshot, th Theme, w, bodyH int, logs []LogEntry, filter string, scroll int) {
	if w < 74 {
		d.renderOverviewMobile(b, snap, th, w, bodyH, logs, filter, scroll)
		return
	}
	sideW := 34
	if w < 84 {
		sideW = 30
	}
	mainW := w - sideW - 3 // │ side │ main │

	pingText := "—"
	if snap.PingLatency > 0 {
		pingText = snap.PingLatency.Round(time.Millisecond).String()
	}
	fragBadge := th.Muted + "OFF" + ansiReset
	if snap.Fragment {
		fragBadge = th.Success + "ON" + ansiReset
	}
	bypassBadge := th.Muted + "OFF" + ansiReset
	if snap.BypassOn {
		bypassBadge = th.Success + "ON (.ir)" + ansiReset
	}
	cachePct := 0
	if snap.Requests > 0 {
		cachePct = int((snap.CacheHits * 100) / snap.Requests)
	}

	sideLines := []string{
		th.Accent + ansiBold + " TRANSPORT" + ansiReset,
		" " + th.Muted + "Mode  " + ansiReset + th.Text + truncPlain(snap.Mode, sideW-8) + ansiReset,
		" " + th.Muted + "Edge  " + ansiReset + th.Text + truncPlain(displayOrAuto(snap.EdgeIP, "Auto / Direct"), sideW-8) + ansiReset,
		" " + th.Muted + "SNI   " + ansiReset + th.Text + truncPlain(displayOrAuto(snap.SNI, "script.google.com"), sideW-8) + ansiReset,
		" " + th.Muted + "Ping  " + ansiReset + th.Accent + pingText + ansiReset + "  " + th.Muted + "Frag " + ansiReset + fragBadge,
		th.Border + strings.Repeat("─", sideW) + ansiReset,
		th.Accent + ansiBold + " PROXIES" + ansiReset,
		" " + th.Muted + "SOCKS " + ansiReset + th.Success + truncPlain(snap.SocksAddr, sideW-8) + ansiReset,
		" " + th.Muted + "HTTP  " + ansiReset + th.Success + truncPlain(snap.HTTPAddr, sideW-8) + ansiReset,
		" " + th.Muted + "Split " + ansiReset + bypassBadge + " " + th.Muted + fmt.Sprintf("(%d)", snap.DirectCount) + ansiReset,
		" " + th.Muted + "CA    " + ansiReset + th.Text + truncPlain(snap.CAStatus, sideW-8) + ansiReset,
		th.Border + strings.Repeat("─", sideW) + ansiReset,
		th.Accent + ansiBold + " TELEMETRY" + ansiReset,
		" " + th.Muted + "Reqs  " + ansiReset + th.Text + fmt.Sprintf("%-6d", snap.Requests) + ansiReset + " " + th.Muted + "Err " + ansiReset + th.Danger + fmt.Sprintf("%d", snap.Errors) + ansiReset,
		" " + th.Muted + "Cache " + ansiReset + th.Purple + fmt.Sprintf("%d (%d%%)", snap.CacheHits, cachePct) + ansiReset,
		" " + th.Muted + "Batch " + ansiReset + th.Accent + fmt.Sprintf("%d calls saved", snap.BatchSaved) + ansiReset,
		" " + th.Muted + "Down  " + ansiReset + th.Accent + formatBytes(snap.BytesIn) + ansiReset,
		" " + th.Muted + "Up    " + ansiReset + th.AccentDim + formatBytes(snap.BytesOut) + ansiReset,
		" " + th.Muted + "Theme " + ansiReset + th.Purple + th.Name + ansiReset + th.Muted + " [t]" + ansiReset,
	}

	// Filter logs
	filtered := make([]LogEntry, 0, len(logs))
	for _, entry := range logs {
		if filter == "" || entry.Level == filter {
			filtered = append(filtered, entry)
		}
	}

	filterLabel := "ALL"
	if filter != "" {
		filterLabel = filter
	}
	mainLines := make([]string, 0, bodyH)
	mainLines = append(mainLines, " "+th.Accent+ansiBold+"LIVE TRAFFIC & EVENTS"+ansiReset+"  "+th.Muted+"Filter:["+filterLabel+"] (0)  Scroll:↑↓"+ansiReset)
	mainLines = append(mainLines, th.Border+strings.Repeat("─", mainW)+ansiReset)

	visibleLogRows := bodyH - 2
	if visibleLogRows < 1 {
		visibleLogRows = 1
	}

	if len(filtered) == 0 {
		mainLines = append(mainLines, " "+th.Muted+"Waiting for traffic on SOCKS5 / HTTP proxy..."+ansiReset)
	} else {
		end := len(filtered) - scroll
		if end < visibleLogRows {
			end = len(filtered)
			if end > visibleLogRows {
				end = visibleLogRows
			}
		}
		if end > len(filtered) {
			end = len(filtered)
		}
		start := end - visibleLogRows
		if start < 0 {
			start = 0
		}
		for _, entry := range filtered[start:end] {
			lvlColor := th.Text
			switch entry.Level {
			case "OK", "DIR":
				lvlColor = th.Success
			case "CACHE":
				lvlColor = th.Purple
			case "AUTO":
				lvlColor = th.Accent
			case "ERR":
				lvlColor = th.Danger
			case "INFO":
				lvlColor = th.Warning
			}
			maxTxt := mainW - 18
			if maxTxt < 12 {
				maxTxt = 12
			}
			line := fmt.Sprintf(" %s%s%s %s%-5s%s %s%s%s",
				th.Muted, entry.Time, ansiReset,
				lvlColor+ansiBold, entry.Level, ansiReset,
				th.Text, truncPlain(entry.Text, maxTxt), ansiReset)
			mainLines = append(mainLines, line)
		}
	}

	for row := 0; row < bodyH; row++ {
		sLine := ""
		if row < len(sideLines) {
			sLine = sideLines[row]
		}
		mLine := ""
		if row < len(mainLines) {
			mLine = mainLines[row]
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(sLine, sideW) +
			th.Border + "│" + ansiReset + padCell(mLine, mainW) +
			th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}

func (d *Dashboard) renderSettings(b *strings.Builder, snap Snapshot, th Theme, w, bodyH, cursor int, editing bool, editBuf string) {
	if w < 74 {
		d.renderSettingsMobile(b, snap, th, w, bodyH, cursor, editing, editBuf)
		return
	}
	inner := w - 2
	s := snap.Settings

	lines := make([]string, 0, bodyH)
	lines = append(lines, " "+th.Accent+ansiBold+"CONFIGURATION EDITOR"+ansiReset+"  "+th.Muted+"↑↓ Navigate   Enter/Space Edit or Toggle   [s] Save to nimbex.json"+ansiReset)
	lines = append(lines, th.Border+strings.Repeat("─", inner)+ansiReset)

	for i, field := range settingsSchema {
		valStr := settingValueString(s, field.key)
		if editing && i == cursor {
			valStr = editBuf + "▌"
		}
		if field.isBool {
			if valStr == "ON" {
				valStr = th.Success + ansiBold + "● ON " + ansiReset
			} else {
				valStr = th.Muted + "○ OFF" + ansiReset
			}
		} else {
			if valStr == "" {
				valStr = th.Muted + "(auto)" + ansiReset
			} else {
				valStr = th.Accent + truncPlain(valStr, 30) + ansiReset
			}
		}

		prefix := "   "
		rowStyle := th.Text
		if i == cursor {
			prefix = " ▸ "
			rowStyle = th.RowSelect
		}

		descW := inner - 56
		if descW < 10 {
			descW = 10
		}
		line := fmt.Sprintf("%s%s%-20s%s  %s  %s%s%s",
			th.Accent+prefix+ansiReset,
			rowStyle, field.label, ansiReset,
			padCell(valStr, 28),
			th.Muted, truncPlain(field.desc, descW), ansiReset)
		lines = append(lines, line)
	}

	for row := 0; row < bodyH; row++ {
		ln := ""
		if row < len(lines) {
			ln = lines[row]
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}

func (d *Dashboard) renderPicker(b *strings.Builder, snap Snapshot, th Theme, w, bodyH, col, cursor int) {
	if w < 74 {
		d.renderPickerMobile(b, snap, th, w, bodyH, col, cursor)
		return
	}
	inner := w - 2
	leftW := inner / 2
	rightW := inner - leftW - 1

	sniHdr := " " + th.Muted + fmt.Sprintf("BUILT-IN GOOGLE SNIs (%d)", len(snap.EmbeddedSNIs)) + ansiReset
	ipHdr := " " + th.Muted + fmt.Sprintf("BUILT-IN EDGE IPs (%d)", len(snap.EmbeddedIPs)) + ansiReset
	if col == 0 {
		sniHdr = " " + th.Accent + ansiBold + fmt.Sprintf("▸ BUILT-IN GOOGLE SNIs (%d)", len(snap.EmbeddedSNIs)) + ansiReset
	} else {
		ipHdr = " " + th.Accent + ansiBold + fmt.Sprintf("▸ BUILT-IN EDGE IPs (%d)", len(snap.EmbeddedIPs)) + ansiReset
	}

	b.WriteString(th.Border + "│" + ansiReset + padCell(" "+th.Accent+ansiBold+"EDGE IP & FRONTING SNI PICKER"+ansiReset+"  "+th.Muted+"←→ Switch Column   ↑↓ Select   Enter Apply Live   [r] Auto-Tune   [a] Reset Auto"+ansiReset, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "│" + ansiReset + padCell(sniHdr, leftW) + th.Border + "│" + ansiReset + padCell(ipHdr, rightW) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "├" + strings.Repeat("─", leftW) + "┼" + strings.Repeat("─", rightW) + "┤" + ansiReset + ansiClrLine + "\n")

	listH := bodyH - 3
	if listH < 1 {
		listH = 1
	}

	// Scroll window for active column
	sniStart, ipStart := 0, 0
	if col == 0 && cursor >= listH {
		sniStart = cursor - listH + 1
	}
	if col == 1 && cursor >= listH {
		ipStart = cursor - listH + 1
	}

	activeSNI := displayOrAuto(snap.SNI, "script.google.com")
	for row := 0; row < listH; row++ {
		lCell := ""
		if idx := sniStart + row; idx < len(snap.EmbeddedSNIs) {
			name := snap.EmbeddedSNIs[idx]
			mark := "  "
			if strings.EqualFold(name, activeSNI) {
				mark = th.Success + "● " + ansiReset
			}
			if col == 0 && idx == cursor {
				lCell = th.RowSelect + " ▸ " + name + " " + ansiReset
			} else {
				lCell = " " + mark + th.Text + name + ansiReset
			}
		}

		rCell := ""
		if idx := ipStart + row; idx < len(snap.EmbeddedIPs) {
			ip := snap.EmbeddedIPs[idx]
			mark := "  "
			if ip == snap.EdgeIP {
				mark = th.Success + "● " + ansiReset
			}
			if col == 1 && idx == cursor {
				rCell = th.RowSelect + " ▸ " + ip + " " + ansiReset
			} else {
				rCell = " " + mark + th.Text + ip + ansiReset
			}
		}

		b.WriteString(th.Border + "│" + ansiReset + padCell(lCell, leftW) +
			th.Border + "│" + ansiReset + padCell(rCell, rightW) +
			th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}

func (d *Dashboard) renderCommands(b *strings.Builder, snap Snapshot, th Theme, w, bodyH int) {
	if w < 74 {
		d.renderCommandsMobile(b, snap, th, w, bodyH)
		return
	}
	inner := w - 2
	lines := []string{
		" " + th.Accent + ansiBold + "OPENCODE-STYLE SLASH COMMANDS" + ansiReset + "  " + th.Muted + "(Press / or : anywhere to run)" + ansiReset,
		th.Border + strings.Repeat("─", inner) + ansiReset,
		"  " + th.Accent + "/scan" + ansiReset + "                      " + th.Text + "Run 4-stage Auto-Tune (Direct -> Frag -> Edge IP -> SNI)" + ansiReset,
		"  " + th.Accent + "/sni <domain|auto>" + ansiReset + "         " + th.Text + "Switch Google Fronting SNI live (e.g. /sni fonts.googleapis.com)" + ansiReset,
		"  " + th.Accent + "/edge <ip|auto>" + ansiReset + "            " + th.Text + "Pin a clean Google Edge IP live (e.g. /edge 216.239.36.21)" + ansiReset,
		"  " + th.Accent + "/frag on|off" + ansiReset + "               " + th.Text + "Toggle TLS ClientHello Fragmentation" + ansiReset,
		"  " + th.Accent + "/bypass on|off" + ansiReset + "             " + th.Text + "Toggle Direct split-tunneling for .ir & LAN" + ansiReset,
		"  " + th.Accent + "/bypass add <pattern>" + ansiReset + "      " + th.Text + "Add domain to direct bypass (e.g. /bypass add *.digikala.com)" + ansiReset,
		"  " + th.Accent + "/theme <name>" + ansiReset + "              " + th.Text + "Switch color theme: opencode | tokyo | catppuccin | matrix | amber" + ansiReset,
		"  " + th.Accent + "/ping" + ansiReset + "                      " + th.Text + "Ping all configured Google Apps Script deployments" + ansiReset,
		"  " + th.Accent + "/ca install" + ansiReset + "                " + th.Text + "Install Nimbex Local Root CA into Windows/macOS trust store" + ansiReset,
		"  " + th.Accent + "/cache clear" + ansiReset + "               " + th.Text + "Clear local 64 MB static asset cache" + ansiReset,
		"  " + th.Accent + "/save" + ansiReset + "                      " + th.Text + "Persist all live settings & theme to nimbex.json" + ansiReset,
		"",
		" " + th.Accent + ansiBold + "QUICK CLIENT SETUP" + ansiReset,
		th.Border + strings.Repeat("─", inner) + ansiReset,
		"  " + th.Muted + "SOCKS5 (Telegram / v2rayN): " + ansiReset + th.Success + "socks5h://" + snap.SocksAddr + ansiReset,
		"  " + th.Muted + "HTTP/HTTPS (Browser / OS):  " + ansiReset + th.Success + "http://" + snap.HTTPAddr + ansiReset,
		"  " + th.Muted + "Root CA Path:               " + ansiReset + th.Text + snap.CAPath + ansiReset,
	}

	for row := 0; row < bodyH; row++ {
		ln := ""
		if row < len(lines) {
			ln = lines[row]
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}

func (d *Dashboard) renderBottomBar(b *strings.Builder, th Theme, tab, w int, inCmd bool, cmdBuf string, inEdit bool, flashMsg string) {
	inner := w - 2
	b.WriteString(th.Border + "├" + strings.Repeat("─", inner) + "┤" + ansiReset + ansiClrLine + "\n")

	var content string
	switch {
	case inCmd:
		content = " " + th.Accent + ansiBold + "❯ " + ansiReset + th.Text + cmdBuf + "▌" + ansiReset + "  " + th.Muted + "(Enter run, Esc cancel)" + ansiReset
	case inEdit:
		content = " " + th.Warning + ansiBold + "EDITING" + ansiReset + "  " + th.Muted + "Type new value, Enter to apply live, Esc to cancel" + ansiReset
	case flashMsg != "":
		content = " " + th.Success + ansiBold + "✓ " + flashMsg + ansiReset
	default:
		if w < 74 {
			content = " " +
				th.Accent + "[/]" + th.Muted + "Cmd " +
				th.Accent + "[1-4]" + th.Muted + "Tab " +
				th.Accent + "[r]" + th.Muted + "Scan " +
				th.Accent + "[t]" + th.Muted + "Thm " +
				th.Danger + "[q]" + th.Muted + "Quit" + ansiReset
		} else {
			content = " " +
				th.Accent + "[/]" + th.Muted + "Cmd " +
				th.Accent + "[Tab]" + th.Muted + "Views " +
				th.Accent + "[r]" + th.Muted + "AutoScan " +
				th.Accent + "[f]" + th.Muted + "Frag " +
				th.Accent + "[b]" + th.Muted + "Bypass " +
				th.Accent + "[t]" + th.Muted + "Theme " +
				th.Accent + "[s]" + th.Muted + "Save " +
				th.Danger + "[q]" + th.Muted + "Quit" + ansiReset
		}
	}

	b.WriteString(th.Border + "│" + ansiReset + padCell(content, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "╰" + strings.Repeat("─", inner) + "╯" + ansiReset + ansiClrLine)
}

func settingValueString(s EditableSettings, key string) string {
	switch key {
	case "theme":
		return displayOrAuto(s.Theme, "opencode")
	case "auto_mode":
		return boolOnOff(s.AutoMode)
	case "tls_fragment":
		return boolOnOff(s.TLSFragment)
	case "fragment_bytes":
		return strconv.Itoa(s.FragmentBytes)
	case "fragment_delay_ms":
		return strconv.Itoa(s.FragmentDelayMs)
	case "edge_ip":
		return s.EdgeIP
	case "sni":
		return s.SNI
	case "bypass_on":
		return boolOnOff(s.BypassOn)
	case "bypass_domains":
		return strings.Join(s.BypassDomains, ", ")
	case "timeout_sec":
		return strconv.Itoa(s.TimeoutSec)
	case "max_body_mb":
		return strconv.Itoa(s.MaxBodyMB)
	case "socks_listen":
		return s.SocksListen
	case "http_listen":
		return s.HTTPListen
	case "endpoints":
		return strings.Join(s.Endpoints, ", ")
	default:
		return ""
	}
}

func boolOnOff(v bool) string {
	if v {
		return "ON"
	}
	return "OFF"
}

func displayOrAuto(val, fallback string) string {
	if strings.TrimSpace(val) == "" {
		return fallback
	}
	return val
}

func splitCSV(s string) []string {
	parts := strings.Split(s, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		p = strings.TrimSpace(p)
		if p != "" {
			out = append(out, p)
		}
	}
	return out
}

func formatBytes(n uint64) string {
	const (
		kb = 1024
		mb = 1024 * kb
		gb = 1024 * mb
	)
	switch {
	case n >= gb:
		return fmt.Sprintf("%.2f GB", float64(n)/float64(gb))
	case n >= mb:
		return fmt.Sprintf("%.2f MB", float64(n)/float64(mb))
	case n >= kb:
		return fmt.Sprintf("%.1f KB", float64(n)/float64(kb))
	default:
		return fmt.Sprintf("%d B", n)
	}
}

func (d *Dashboard) renderOverviewMobile(b *strings.Builder, snap Snapshot, th Theme, w, bodyH int, logs []LogEntry, filter string, scroll int) {
	inner := w - 2
	pingText := "—"
	if snap.PingLatency > 0 {
		pingText = snap.PingLatency.Round(time.Millisecond).String()
	}
	fragStr := th.Muted + "OFF" + ansiReset
	if snap.Fragment {
		fragStr = th.Success + "ON" + ansiReset
	}
	bypStr := th.Muted + "OFF" + ansiReset
	if snap.BypassOn {
		bypStr = th.Success + "ON" + ansiReset
	}

	summary := []string{
		" " + th.Muted + "Mode:" + ansiReset + th.Accent + truncPlain(snap.Mode, inner-18) + ansiReset + " " + th.Muted + "Ping:" + ansiReset + th.Text + pingText + ansiReset,
		" " + th.Muted + "SNI:" + ansiReset + th.Text + truncPlain(displayOrAuto(snap.SNI, "script.google.com"), inner-15) + ansiReset + " " + th.Muted + "Fg:" + ansiReset + fragStr,
		" " + th.Muted + "SOCKS:" + ansiReset + th.Success + truncPlain(snap.SocksAddr, inner-18) + ansiReset + " " + th.Muted + ".ir:" + ansiReset + bypStr,
		" " + th.Muted + "Req:" + ansiReset + th.Text + fmt.Sprintf("%d", snap.Requests) + ansiReset + " " + th.Muted + "Err:" + ansiReset + th.Danger + fmt.Sprintf("%d", snap.Errors) + ansiReset + " " + th.Muted + "Dn:" + ansiReset + th.Accent + formatBytes(snap.BytesIn) + ansiReset,
	}

	for _, ln := range summary {
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
	b.WriteString(th.Border + "├" + strings.Repeat("─", inner) + "┤" + ansiReset + ansiClrLine + "\n")

	filterLabel := "ALL"
	if filter != "" {
		filterLabel = filter
	}
	b.WriteString(th.Border + "│" + ansiReset + padCell(" "+th.Accent+ansiBold+"TRAFFIC"+ansiReset+" "+th.Muted+"["+filterLabel+"](0) ↑↓"+ansiReset, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")

	logRows := bodyH - len(summary) - 2
	if logRows < 1 {
		logRows = 1
	}

	filtered := make([]LogEntry, 0, len(logs))
	for _, entry := range logs {
		if filter == "" || entry.Level == filter {
			filtered = append(filtered, entry)
		}
	}

	rendered := make([]string, 0, logRows)
	if len(filtered) == 0 {
		rendered = append(rendered, " "+th.Muted+"Waiting for SOCKS5/HTTP traffic..."+ansiReset)
	} else {
		end := len(filtered) - scroll
		if end < logRows {
			end = len(filtered)
			if end > logRows {
				end = logRows
			}
		}
		if end > len(filtered) {
			end = len(filtered)
		}
		start := end - logRows
		if start < 0 {
			start = 0
		}
		for _, entry := range filtered[start:end] {
			lvlColor := th.Text
			switch entry.Level {
			case "OK", "DIR":
				lvlColor = th.Success
			case "CACHE":
				lvlColor = th.Purple
			case "AUTO":
				lvlColor = th.Accent
			case "ERR":
				lvlColor = th.Danger
			case "INFO":
				lvlColor = th.Warning
			}
			maxTxt := inner - 12
			if maxTxt < 8 {
				maxTxt = 8
			}
			shortTime := entry.Time
			if len(shortTime) >= 5 {
				shortTime = shortTime[:5]
			}
			line := fmt.Sprintf(" %s%s%s %s%-4s%s %s%s%s",
				th.Muted, shortTime, ansiReset,
				lvlColor+ansiBold, truncPlain(entry.Level, 4), ansiReset,
				th.Text, truncPlain(entry.Text, maxTxt), ansiReset)
			rendered = append(rendered, line)
		}
	}

	for row := 0; row < logRows; row++ {
		ln := ""
		if row < len(rendered) {
			ln = rendered[row]
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}

func (d *Dashboard) renderSettingsMobile(b *strings.Builder, snap Snapshot, th Theme, w, bodyH, cursor int, editing bool, editBuf string) {
	inner := w - 2
	s := snap.Settings
	b.WriteString(th.Border + "│" + ansiReset + padCell(" "+th.Accent+ansiBold+"SETTINGS"+ansiReset+" "+th.Muted+"↑↓ Enter:Edit [s]Save"+ansiReset, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "├" + strings.Repeat("─", inner) + "┤" + ansiReset + ansiClrLine + "\n")

	listH := bodyH - 4
	if listH < 1 {
		listH = 1
	}
	start := 0
	if cursor >= listH {
		start = cursor - listH + 1
	}

	labelW := 16
	valW := inner - labelW - 4
	if valW < 8 {
		valW = 8
	}

	for row := 0; row < listH; row++ {
		idx := start + row
		ln := ""
		if idx < len(settingsSchema) {
			field := settingsSchema[idx]
			valStr := settingValueString(s, field.key)
			if editing && idx == cursor {
				valStr = editBuf + "▌"
			}
			if field.isBool {
				if valStr == "ON" {
					valStr = th.Success + ansiBold + "ON" + ansiReset
				} else {
					valStr = th.Muted + "OFF" + ansiReset
				}
			} else if valStr == "" {
				valStr = th.Muted + "(auto)" + ansiReset
			} else {
				valStr = th.Accent + truncPlain(valStr, valW) + ansiReset
			}
			prefix := "  "
			style := th.Text
			if idx == cursor {
				prefix = "▸ "
				style = th.RowSelect
			}
			ln = fmt.Sprintf(" %s%s%-15s%s %s", th.Accent+prefix+ansiReset, style, truncPlain(field.label, 15), ansiReset, valStr)
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}

	b.WriteString(th.Border + "├" + strings.Repeat("─", inner) + "┤" + ansiReset + ansiClrLine + "\n")
	desc := ""
	if cursor >= 0 && cursor < len(settingsSchema) {
		desc = settingsSchema[cursor].desc
	}
	b.WriteString(th.Border + "│" + ansiReset + padCell(" "+th.Muted+truncPlain(desc, inner-2)+ansiReset, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
}

func (d *Dashboard) renderPickerMobile(b *strings.Builder, snap Snapshot, th Theme, w, bodyH, col, cursor int) {
	inner := w - 2
	hdr := " " + th.Accent + ansiBold + "SNIs" + ansiReset + " " + th.Muted + "| IPs (Space/←→ switch)" + ansiReset
	items := snap.EmbeddedSNIs
	activeVal := displayOrAuto(snap.SNI, "script.google.com")
	if col == 1 {
		hdr = " " + th.Muted + "SNIs | " + ansiReset + th.Accent + ansiBold + "Edge IPs" + ansiReset + " " + th.Muted + "(Space/←→)" + ansiReset
		items = snap.EmbeddedIPs
		activeVal = snap.EdgeIP
	}
	b.WriteString(th.Border + "│" + ansiReset + padCell(hdr, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	b.WriteString(th.Border + "├" + strings.Repeat("─", inner) + "┤" + ansiReset + ansiClrLine + "\n")

	listH := bodyH - 2
	if listH < 1 {
		listH = 1
	}
	start := 0
	if cursor >= listH {
		start = cursor - listH + 1
	}

	for row := 0; row < listH; row++ {
		idx := start + row
		ln := ""
		if idx < len(items) {
			val := items[idx]
			mark := "  "
			if strings.EqualFold(val, activeVal) {
				mark = th.Success + "● " + ansiReset
			}
			if idx == cursor {
				ln = " " + th.RowSelect + " ▸ " + truncPlain(val, inner-6) + " " + ansiReset
			} else {
				ln = " " + mark + th.Text + truncPlain(val, inner-5) + ansiReset
			}
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}

func (d *Dashboard) renderCommandsMobile(b *strings.Builder, snap Snapshot, th Theme, w, bodyH int) {
	inner := w - 2
	lines := []string{
		" " + th.Accent + ansiBold + "SLASH COMMANDS" + ansiReset + " " + th.Muted + "(press /)" + ansiReset,
		th.Border + strings.Repeat("─", inner) + ansiReset,
		" " + th.Accent + "/scan" + ansiReset + "        " + th.Text + "Auto-Tune Edge/SNI" + ansiReset,
		" " + th.Accent + "/sni <host>" + ansiReset + "  " + th.Text + "Set fronting SNI" + ansiReset,
		" " + th.Accent + "/edge <ip>" + ansiReset + "   " + th.Text + "Pin Google Edge IP" + ansiReset,
		" " + th.Accent + "/frag on|off" + ansiReset + " " + th.Text + "Toggle TLS Fragment" + ansiReset,
		" " + th.Accent + "/bypass" + ansiReset + "      " + th.Text + "Toggle .ir direct" + ansiReset,
		" " + th.Accent + "/theme <id>" + ansiReset + "  " + th.Text + "Switch TUI theme" + ansiReset,
		" " + th.Accent + "/ca" + ansiReset + "          " + th.Text + "Export/Install CA" + ansiReset,
		" " + th.Accent + "/save" + ansiReset + "        " + th.Text + "Save nimbex.json" + ansiReset,
		th.Border + strings.Repeat("─", inner) + ansiReset,
		" " + th.Muted + "SOCKS5: " + ansiReset + th.Success + snap.SocksAddr + ansiReset,
		" " + th.Muted + "HTTP:   " + ansiReset + th.Success + snap.HTTPAddr + ansiReset,
	}
	for row := 0; row < bodyH; row++ {
		ln := ""
		if row < len(lines) {
			ln = lines[row]
		}
		b.WriteString(th.Border + "│" + ansiReset + padCell(ln, inner) + th.Border + "│" + ansiReset + ansiClrLine + "\n")
	}
}
