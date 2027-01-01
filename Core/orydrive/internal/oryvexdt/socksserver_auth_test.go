package oryvexdt

import (
	"context"
	"io"
	"net"
	"testing"
	"time"
)

func TestSOCKSServerAuthMode(t *testing.T) {
	t.Run("empty username preserves no-auth loopback behavior", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		reached := make(chan string, 1)
		server := &SOCKSServer{
			Handler: func(_ context.Context, target string, conn net.Conn) {
				reached <- target
				_ = conn.Close()
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		if err := writeAll(client, []byte{0x05, 0x01, 0x00}); err != nil {
			t.Fatal(err)
		}
		var method [2]byte
		if _, err := io.ReadFull(client, method[:]); err != nil || method != [2]byte{0x05, 0x00} {
			t.Fatalf("method = %x, err = %v", method, err)
		}
		if err := writeAll(client, []byte{0x05, 0x01, 0x00, 0x01, 127, 0, 0, 1, 0x01, 0xbb}); err != nil {
			t.Fatal(err)
		}
		var rep [10]byte
		if _, err := io.ReadFull(client, rep[:]); err != nil || rep[1] != 0x00 {
			t.Fatalf("reply = %x, err = %v", rep, err)
		}
		if got := <-reached; got != "127.0.0.1:443" {
			t.Fatalf("target = %q, want 127.0.0.1:443", got)
		}
		<-done
	})

	t.Run("auth enabled rejects no-auth only client", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		server := &SOCKSServer{
			Username: "oryvexdt",
			Password: "synthetic-lan-password-1",
			Handler: func(context.Context, string, net.Conn) {
				t.Error("unauthenticated client reached handler")
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		if err := writeAll(client, []byte{0x05, 0x01, 0x00}); err != nil {
			t.Fatal(err)
		}
		var method [2]byte
		if _, err := io.ReadFull(client, method[:]); err != nil || method != [2]byte{0x05, 0xff} {
			t.Fatalf("method = %x, err = %v, want 05ff", method, err)
		}
		<-done
	})

	t.Run("auth enabled accepts valid credentials", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		reached := make(chan string, 1)
		server := &SOCKSServer{
			Username: "oryvexdt",
			Password: "synthetic-lan-password-1",
			Handler: func(_ context.Context, target string, conn net.Conn) {
				reached <- target
				_ = conn.Close()
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		if err := writeAll(client, []byte{0x05, 0x02, 0x00, 0x02}); err != nil {
			t.Fatal(err)
		}
		var method [2]byte
		if _, err := io.ReadFull(client, method[:]); err != nil || method != [2]byte{0x05, 0x02} {
			t.Fatalf("method = %x, err = %v, want 0502", method, err)
		}
		auth := []byte{0x01, byte(len("oryvexdt"))}
		auth = append(auth, "oryvexdt"...)
		auth = append(auth, byte(len("synthetic-lan-password-1")))
		auth = append(auth, "synthetic-lan-password-1"...)
		if err := writeAll(client, auth); err != nil {
			t.Fatal(err)
		}
		var authReply [2]byte
		if _, err := io.ReadFull(client, authReply[:]); err != nil || authReply != [2]byte{0x01, 0x00} {
			t.Fatalf("auth reply = %x, err = %v, want 0100", authReply, err)
		}
		if err := writeAll(client, []byte{0x05, 0x01, 0x00, 0x01, 127, 0, 0, 1, 0x01, 0xbb}); err != nil {
			t.Fatal(err)
		}
		var rep [10]byte
		if _, err := io.ReadFull(client, rep[:]); err != nil || rep[1] != 0x00 {
			t.Fatalf("reply = %x, err = %v", rep, err)
		}
		if got := <-reached; got != "127.0.0.1:443" {
			t.Fatalf("target = %q, want 127.0.0.1:443", got)
		}
		<-done
	})

	t.Run("auth enabled rejects wrong credentials", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		server := &SOCKSServer{
			Username: "oryvexdt",
			Password: "synthetic-lan-password-1",
			Handler: func(context.Context, string, net.Conn) {
				t.Error("invalid credentials reached handler")
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		if err := writeAll(client, []byte{0x05, 0x01, 0x02}); err != nil {
			t.Fatal(err)
		}
		var method [2]byte
		if _, err := io.ReadFull(client, method[:]); err != nil || method != [2]byte{0x05, 0x02} {
			t.Fatalf("method = %x, err = %v, want 0502", method, err)
		}
		auth := []byte{0x01, byte(len("oryvexdt"))}
		auth = append(auth, "oryvexdt"...)
		auth = append(auth, byte(len("wrong-password")))
		auth = append(auth, "wrong-password"...)
		if err := writeAll(client, auth); err != nil {
			t.Fatal(err)
		}
		var authReply [2]byte
		if _, err := io.ReadFull(client, authReply[:]); err != nil || authReply != [2]byte{0x01, 0x01} {
			t.Fatalf("auth reply = %x, err = %v, want 0101", authReply, err)
		}
		<-done
	})
}
