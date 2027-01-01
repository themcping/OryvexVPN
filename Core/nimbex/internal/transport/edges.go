package transport

import (
	_ "embed"
	"encoding/json"
	"sync"
)

//go:embed edges_data.json
var embeddedEdgesJSON []byte

// EdgeDataset holds the built-in (and build-time refreshed) Google GFE SNIs,
// clean Edge IPs, and CIDR ranges embedded inside the Nimbex binary.
type EdgeDataset struct {
	UpdatedAt string   `json:"updated_at"`
	Source    string   `json:"source"`
	SNIs      []string `json:"snis"`
	EdgeIPs   []string `json:"edge_ips"`
	CIDRs     []string `json:"cidrs"`
}

var (
	edgesOnce   sync.Once
	cachedEdges EdgeDataset
)

// EmbeddedEdges returns the built-in Google SNI & Edge IP dataset.
func EmbeddedEdges() EdgeDataset {
	edgesOnce.Do(func() {
		if err := json.Unmarshal(embeddedEdgesJSON, &cachedEdges); err != nil {
			cachedEdges = EdgeDataset{
				SNIs:    []string{"script.google.com", "www.google.com", "fonts.googleapis.com"},
				EdgeIPs: DefaultGoogleEdgeIPs,
			}
		}
		if len(cachedEdges.EdgeIPs) == 0 {
			cachedEdges.EdgeIPs = DefaultGoogleEdgeIPs
		}
		if len(cachedEdges.SNIs) == 0 {
			cachedEdges.SNIs = []string{"script.google.com", "www.google.com", "fonts.googleapis.com"}
		}
	})
	return cachedEdges
}
