package oryvexdt

import (
	"bufio"
	"context"
	"encoding/base64"
	"io"
	"net"
	"net/http"
	"strings"
	"testing"
	"time"
)

func TestHTTPProxyAuth(t *testing.T) {
	t.Run("empty credentials preserve no-auth CONNECT behavior", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		reached := make(chan string, 1)
		server := &HTTPProxyServer{
			Handler: func(_ context.Context, target string, conn net.Conn) {
				reached <- target
				_ = conn.Close()
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		_, err := io.WriteString(client, "CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n")
		if err != nil {
			t.Fatal(err)
		}
		resp, err := http.ReadResponse(bufio.NewReader(client), &http.Request{Method: http.MethodConnect})
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want 200", resp.StatusCode)
		}
		if got := <-reached; got != "example.com:443" {
			t.Fatalf("target = %q, want example.com:443", got)
		}
		<-done
	})

	t.Run("auth enabled rejects missing Proxy-Authorization with 407", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		server := &HTTPProxyServer{
			Username: "oryvexdt",
			Password: "synthetic-lan-password-1",
			Handler: func(context.Context, string, net.Conn) {
				t.Error("unauthenticated HTTP proxy request reached handler")
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		_, err := io.WriteString(client, "CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n")
		if err != nil {
			t.Fatal(err)
		}
		resp, err := http.ReadResponse(bufio.NewReader(client), &http.Request{Method: http.MethodConnect})
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusProxyAuthRequired {
			t.Fatalf("status = %d, want 407", resp.StatusCode)
		}
		if !strings.Contains(resp.Header.Get("Proxy-Authenticate"), "Basic") {
			t.Fatalf("Proxy-Authenticate = %q, want Basic", resp.Header.Get("Proxy-Authenticate"))
		}
		<-done
	})

	t.Run("auth enabled rejects invalid credentials with 407", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		server := &HTTPProxyServer{
			Username: "oryvexdt",
			Password: "synthetic-lan-password-1",
			Handler: func(context.Context, string, net.Conn) {
				t.Error("invalid HTTP proxy credentials reached handler")
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		badAuth := base64.StdEncoding.EncodeToString([]byte("oryvexdt:wrong-password"))
		_, err := io.WriteString(client, "CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\nProxy-Authorization: Basic "+badAuth+"\r\n\r\n")
		if err != nil {
			t.Fatal(err)
		}
		resp, err := http.ReadResponse(bufio.NewReader(client), &http.Request{Method: http.MethodConnect})
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusProxyAuthRequired {
			t.Fatalf("status = %d, want 407", resp.StatusCode)
		}
		<-done
	})

	t.Run("auth enabled accepts valid Basic credentials", func(t *testing.T) {
		serverConn, client := net.Pipe()
		defer client.Close()
		_ = client.SetDeadline(time.Now().Add(2 * time.Second))
		reached := make(chan string, 1)
		server := &HTTPProxyServer{
			Username: "oryvexdt",
			Password: "synthetic-lan-password-1",
			Handler: func(_ context.Context, target string, conn net.Conn) {
				reached <- target
				_ = conn.Close()
			},
		}
		done := make(chan struct{})
		go func() { defer close(done); server.handle(context.Background(), serverConn) }()

		goodAuth := base64.StdEncoding.EncodeToString([]byte("oryvexdt:synthetic-lan-password-1"))
		_, err := io.WriteString(client, "CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\nProxy-Authorization: Basic "+goodAuth+"\r\n\r\n")
		if err != nil {
			t.Fatal(err)
		}
		resp, err := http.ReadResponse(bufio.NewReader(client), &http.Request{Method: http.MethodConnect})
		if err != nil {
			t.Fatal(err)
		}
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			t.Fatalf("status = %d, want 200", resp.StatusCode)
		}
		if got := <-reached; got != "example.com:443" {
			t.Fatalf("target = %q, want example.com:443", got)
		}
		<-done
	})
}
