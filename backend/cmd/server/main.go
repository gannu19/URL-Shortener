package main

import (
	"context"
	"crypto/rand"
	"database/sql"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"math/big"
	"net/http"
	"net/url"
	"os"
	"strings"
	"time"

	_ "github.com/jackc/pgx/v5/stdlib"
)

const codeLength = 7
const codeAlphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"

type app struct {
	db          *sql.DB
	baseURL     string
	frontendURL string
}

type shortenRequest struct {
	URL string `json:"url"`
}

type shortenResponse struct {
	Code        string `json:"code"`
	OriginalURL string `json:"original_url"`
	ShortURL    string `json:"short_url"`
}

type resolveResponse struct {
	Code        string `json:"code"`
	OriginalURL string `json:"original_url"`
}

func main() {
	port := getEnv("PORT", "8080")
	dsn := getEnv("DATABASE_URL", "postgres://postgres:postgres@localhost:5432/url_shortener?sslmode=disable")
	baseURL := getEnv("BASE_URL", "http://localhost:8080")
	frontendURL := getEnv("FRONTEND_URL", "http://localhost:3000")

	db, err := sql.Open("pgx", dsn)
	if err != nil {
		log.Fatalf("failed to connect db: %v", err)
	}
	defer db.Close()

	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	if err := db.PingContext(ctx); err != nil {
		log.Fatalf("failed to ping db: %v", err)
	}

	if err := ensureSchema(ctx, db); err != nil {
		log.Fatalf("failed to create schema: %v", err)
	}

	a := &app{
		db:          db,
		baseURL:     strings.TrimRight(baseURL, "/"),
		frontendURL: frontendURL,
	}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /api/v1/health", a.healthHandler)
	mux.HandleFunc("POST /api/v1/shorten", a.shortenHandler)
	mux.HandleFunc("GET /api/v1/links/{code}", a.resolveHandler)
	mux.HandleFunc("GET /{code}", a.redirectHandler)

	handler := a.withLogging(a.withCORS(mux))
	server := &http.Server{
		Addr:         ":" + port,
		Handler:      handler,
		ReadTimeout:  10 * time.Second,
		WriteTimeout: 10 * time.Second,
		IdleTimeout:  30 * time.Second,
	}

	log.Printf("backend running on :%s", port)
	if err := server.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
		log.Fatalf("server error: %v", err)
	}
}

func (a *app) healthHandler(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (a *app) shortenHandler(w http.ResponseWriter, r *http.Request) {
	var req shortenRequest
	if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid json payload"})
		return
	}

	normalizedURL, err := normalizeURL(req.URL)
	if err != nil {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "invalid url"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	var existingCode string
	err = a.db.QueryRowContext(ctx, `SELECT code FROM short_urls WHERE original_url = $1`, normalizedURL).Scan(&existingCode)
	switch {
	case err == nil:
		writeJSON(w, http.StatusOK, shortenResponse{
			Code:        existingCode,
			OriginalURL: normalizedURL,
			ShortURL:    fmt.Sprintf("%s/%s", a.baseURL, existingCode),
		})
		return
	case !errors.Is(err, sql.ErrNoRows):
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "db read failed"})
		return
	}

	code, err := a.insertWithUniqueCode(ctx, normalizedURL)
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "could not create short url"})
		return
	}

	writeJSON(w, http.StatusCreated, shortenResponse{
		Code:        code,
		OriginalURL: normalizedURL,
		ShortURL:    fmt.Sprintf("%s/%s", a.baseURL, code),
	})
}

func (a *app) resolveHandler(w http.ResponseWriter, r *http.Request) {
	code := strings.TrimSpace(r.PathValue("code"))
	if code == "" {
		writeJSON(w, http.StatusBadRequest, map[string]string{"error": "missing code"})
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	var originalURL string
	err := a.db.QueryRowContext(ctx, `SELECT original_url FROM short_urls WHERE code = $1`, code).Scan(&originalURL)
	if errors.Is(err, sql.ErrNoRows) {
		writeJSON(w, http.StatusNotFound, map[string]string{"error": "short url not found"})
		return
	}
	if err != nil {
		writeJSON(w, http.StatusInternalServerError, map[string]string{"error": "db read failed"})
		return
	}

	writeJSON(w, http.StatusOK, resolveResponse{
		Code:        code,
		OriginalURL: originalURL,
	})
}

func (a *app) redirectHandler(w http.ResponseWriter, r *http.Request) {
	code := strings.TrimSpace(r.PathValue("code"))
	if code == "" {
		http.NotFound(w, r)
		return
	}

	ctx, cancel := context.WithTimeout(r.Context(), 3*time.Second)
	defer cancel()

	var originalURL string
	err := a.db.QueryRowContext(ctx, `SELECT original_url FROM short_urls WHERE code = $1`, code).Scan(&originalURL)
	if errors.Is(err, sql.ErrNoRows) {
		http.NotFound(w, r)
		return
	}
	if err != nil {
		http.Error(w, "internal server error", http.StatusInternalServerError)
		return
	}

	http.Redirect(w, r, originalURL, http.StatusTemporaryRedirect)
}

func (a *app) insertWithUniqueCode(ctx context.Context, originalURL string) (string, error) {
	for range 10 {
		code, err := generateCode(codeLength)
		if err != nil {
			return "", err
		}

		_, err = a.db.ExecContext(ctx, `
			INSERT INTO short_urls (code, original_url)
			VALUES ($1, $2)
			ON CONFLICT (code) DO NOTHING
		`, code, originalURL)
		if err != nil {
			return "", err
		}

		var storedCode string
		if err := a.db.QueryRowContext(ctx, `SELECT code FROM short_urls WHERE original_url = $1`, originalURL).Scan(&storedCode); err == nil {
			return storedCode, nil
		}
	}

	return "", errors.New("unable to generate unique code")
}

func ensureSchema(ctx context.Context, db *sql.DB) error {
	_, err := db.ExecContext(ctx, `
		CREATE TABLE IF NOT EXISTS short_urls (
			id BIGSERIAL PRIMARY KEY,
			code VARCHAR(16) NOT NULL UNIQUE,
			original_url TEXT NOT NULL UNIQUE,
			created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
		);
	`)
	return err
}

func normalizeURL(raw string) (string, error) {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		return "", errors.New("url empty")
	}

	if !strings.HasPrefix(trimmed, "http://") && !strings.HasPrefix(trimmed, "https://") {
		trimmed = "https://" + trimmed
	}

	parsed, err := url.ParseRequestURI(trimmed)
	if err != nil || parsed.Scheme == "" || parsed.Host == "" {
		return "", errors.New("invalid url")
	}

	return parsed.String(), nil
}

func generateCode(length int) (string, error) {
	if length <= 0 {
		return "", errors.New("invalid length")
	}

	var sb strings.Builder
	sb.Grow(length)

	max := big.NewInt(int64(len(codeAlphabet)))
	for i := 0; i < length; i++ {
		n, err := rand.Int(rand.Reader, max)
		if err != nil {
			return "", err
		}
		sb.WriteByte(codeAlphabet[n.Int64()])
	}

	return sb.String(), nil
}

func (a *app) withCORS(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Access-Control-Allow-Origin", a.frontendURL)
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type")

		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}

		next.ServeHTTP(w, r)
	})
}

func (a *app) withLogging(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		next.ServeHTTP(w, r)
		log.Printf("%s %s %s", r.Method, r.URL.Path, time.Since(start))
	})
}

func writeJSON(w http.ResponseWriter, status int, body any) {
	w.Header().Set("Content-Type", "application/json")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(body)
}

func getEnv(key, fallback string) string {
	value := os.Getenv(key)
	if strings.TrimSpace(value) == "" {
		return fallback
	}
	return value
}
