package codegen_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"

	"example.com/code-generation/api"
)

// 生成された ServerInterface を、埋め込みで最小限だけ実装する
type server struct{ api.ServerInterface }

func (server) GetEvent(w http.ResponseWriter, r *http.Request, eventId api.EventId) {
	w.Header().Set("Content-Type", "application/json")
	w.Write([]byte(`{"id":"` + eventId + `","title":"勉強会","capacity":20,"reservedCount":20,` +
		`"startsAt":"2027-02-10T19:00:00+09:00","venue":{"kind":"onsite","address":"東京"}}`))
}

func TestGetEvent(t *testing.T) {
	ts := httptest.NewServer(api.Handler(server{}))
	defer ts.Close()

	client, err := api.NewClientWithResponses(ts.URL)
	if err != nil {
		t.Fatal(err)
	}
	res, err := client.GetEventWithResponse(context.Background(), "evt_1")
	if err != nil {
		t.Fatal(err)
	}
	venue, err := res.JSON200.Venue.ValueByDiscriminator()
	if err != nil {
		t.Fatal(err)
	}
	onsite, ok := venue.(api.OnsiteVenue)
	if !ok || onsite.Address != "東京" {
		t.Fatalf("venue = %#v", venue)
	}
	t.Logf("status=%d id=%s venue=%T", res.StatusCode(), *res.JSON200.Id, venue)
}
