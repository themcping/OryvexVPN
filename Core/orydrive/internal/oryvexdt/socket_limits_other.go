//go:build !darwin && !linux && !windows

package oryvexdt

func automaticExitStreamLimit() int { return defaultExitStreamLimit }

func socketResourcesExhausted(error) bool { return false }
