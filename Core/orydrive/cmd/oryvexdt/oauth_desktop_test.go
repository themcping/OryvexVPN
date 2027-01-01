package main

import (
	"net/url"
	"testing"
)

func TestParseOAuthRedirectValuesRejectsMissingState(t *testing.T) {
	values := url.Values{}
	values.Set("code", "4/0SyntheticAuthCodeOnly")
	if _, err := parseOAuthRedirectValues(values, "expected-state-token"); err == nil {
		t.Fatal("expected error when OAuth redirect omits state parameter")
	}
}

func TestParseOAuthRedirectValuesAcceptsMatchingState(t *testing.T) {
	values := url.Values{}
	values.Set("code", "4/0SyntheticAuthCodeOnly")
	values.Set("state", "expected-state-token")
	code, err := parseOAuthRedirectValues(values, "expected-state-token")
	if err != nil {
		t.Fatalf("unexpected error for matching state: %v", err)
	}
	if code != "4/0SyntheticAuthCodeOnly" {
		t.Fatalf("code = %q, want %q", code, "4/0SyntheticAuthCodeOnly")
	}
}
