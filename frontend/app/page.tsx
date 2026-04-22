"use client";

import { FormEvent, useMemo, useState } from "react";

type ShortenResult = {
  code: string;
  original_url: string;
  short_url: string;
};

const apiBase = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8080";

export default function HomePage() {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<ShortenResult | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const normalizedInput = useMemo(() => url.trim(), [url]);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setResult(null);

    if (!normalizedInput) {
      setError("Please enter a URL.");
      return;
    }

    try {
      setLoading(true);
      const response = await fetch(`${apiBase}/api/v1/shorten`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ url: normalizedInput })
      });

      const payload = await response.json();
      if (!response.ok) {
        setError(payload.error ?? "Something went wrong.");
        return;
      }

      setResult(payload as ShortenResult);
      setUrl("");
    } catch {
      setError("Could not connect to backend. Check if API is running.");
    } finally {
      setLoading(false);
    }
  }

  async function onCopy() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.short_url);
    } catch {
      setError("Copy failed. Please copy manually.");
    }
  }

  return (
    <main className="page">
      <section className="card">
        <h1>URL Shortener</h1>
        <p>Create compact links using Next.js, Go, and Postgres.</p>

        <form onSubmit={onSubmit} className="form">
          <label htmlFor="url">Long URL</label>
          <input
            id="url"
            type="text"
            placeholder="https://example.com/very/long/path"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
          />
          <button type="submit" disabled={loading}>
            {loading ? "Shortening..." : "Shorten URL"}
          </button>
        </form>

        {error && <p className="error">{error}</p>}

        {result && (
          <div className="result">
            <p>Short URL</p>
            <a href={result.short_url} target="_blank" rel="noreferrer">
              {result.short_url}
            </a>
            <div className="actions">
              <button onClick={onCopy} type="button">
                Copy
              </button>
              <a href={result.short_url} target="_blank" rel="noreferrer">
                Open
              </a>
            </div>
          </div>
        )}
      </section>
    </main>
  );
}

