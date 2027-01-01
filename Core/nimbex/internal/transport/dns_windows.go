//go:build windows

package transport

// InitPlatformDNS is a no-op on Windows where the native OS resolver is used.
func InitPlatformDNS() {}
