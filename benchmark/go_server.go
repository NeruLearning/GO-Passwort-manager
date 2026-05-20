package main

import (
	"encoding/json"
	"net/http"
)

type Payload struct {
	Name  string `json:"name"`
	Value string `json:"value"`
}

func handler(w http.ResponseWriter, r *http.Request) {
	var p Payload
	json.NewDecoder(r.Body).Decode(&p)
	w.WriteHeader(http.StatusOK)
}

func main() {
	http.HandleFunc("/test", handler)
	http.ListenAndServe(":8000", nil)
}
