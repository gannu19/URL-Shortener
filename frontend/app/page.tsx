"use client";

import React, { FormEvent, useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import {
  Link2,
  Copy,
  Check,
  BarChart3,
  QrCode,
  ExternalLink,
  Clock,
  Sparkles,
  ChevronDown,
  ChevronUp,
  Trash2,
  MousePointerClick,
  Calendar,
  X,
  RefreshCw,
} from "lucide-react";

type ShortenResult = {
  code: string;
  original_url: string;
  short_url: string;
  created_at?: string;
  expires_at?: string | null;
};

type AnalyticsData = {
  link: {
    code: string;
    original_url: string;
    short_url: string;
    click_count: number;
    created_at: string;
    expires_at: string | null;
  };
  stats: {
    total_clicks: number;
    clicks_24h: number;
    clicks_7d: number;
    devices: { name: string; value: number }[];
    browsers: { name: string; value: number }[];
    os: { name: string; value: number }[];
    referrers: { name: string; value: number }[];
    timeline: { date: string; count: number }[];
    recent_clicks: { clicked_at: string; browser: string; os: string; device: string; referer: string }[];
  };
};

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080";

export default function HomePage() {
  const [url, setUrl] = useState("");
  const [customCode, setCustomCode] = useState("");
  const [expiresInHours, setExpiresInHours] = useState<string>("");
  const [showOptions, setShowOptions] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ShortenResult | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  // History saved in localStorage
  const [history, setHistory] = useState<ShortenResult[]>([]);

  // Analytics Modal
  const [analyticsModalCode, setAnalyticsModalCode] = useState<string | null>(null);
  const [analyticsData, setAnalyticsData] = useState<AnalyticsData | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);
  const [analyticsError, setAnalyticsError] = useState("");

  // QR Modal
  const [qrModalUrl, setQrModalUrl] = useState<string | null>(null);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("shortener_history");
      if (saved) {
        setHistory(JSON.parse(saved));
      }
    } catch {
      // Ignore storage errors
    }
  }, []);

  const saveToHistory = (item: ShortenResult) => {
    setHistory((prev) => {
      const filtered = prev.filter((i) => i.code !== item.code);
      const updated = [item, ...filtered].slice(0, 20);
      try {
        localStorage.setItem("shortener_history", JSON.stringify(updated));
      } catch {
        // Ignore
      }
      return updated;
    });
  };

  const removeFromHistory = (code: string) => {
    setHistory((prev) => {
      const updated = prev.filter((i) => i.code !== code);
      try {
        localStorage.setItem("shortener_history", JSON.stringify(updated));
      } catch {
        // Ignore
      }
      return updated;
    });
  };

  async function handleShorten(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setResult(null);

    const inputUrl = url.trim();
    if (!inputUrl) {
      setError("Please enter a long URL to shorten.");
      return;
    }

    try {
      setLoading(true);
      const payload: { url: string; custom_code?: string; expires_in_hours?: number } = { url: inputUrl };
      if (customCode.trim()) payload.custom_code = customCode.trim();
      if (expiresInHours) payload.expires_in_hours = parseFloat(expiresInHours);

      const res = await fetch(`${API_BASE}/api/v1/shorten`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to shorten URL.");
        return;
      }

      setResult(data);
      saveToHistory(data);
      setUrl("");
      setCustomCode("");
      setExpiresInHours("");
    } catch {
      setError("Unable to connect to the backend server. Please make sure the backend is running.");
    } finally {
      setLoading(false);
    }
  }

  async function copyToClipboard(text: string, identifier: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(identifier);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      // Fallback copy
    }
  }

  async function openAnalytics(code: string) {
    setAnalyticsModalCode(code);
    setLoadingAnalytics(true);
    setAnalyticsError("");
    setAnalyticsData(null);

    try {
      const res = await fetch(`${API_BASE}/api/v1/links/${code}/analytics`);
      const data = await res.json();
      if (!res.ok) {
        setAnalyticsError(data.error || "Could not load analytics.");
        return;
      }
      setAnalyticsData(data);
    } catch {
      setAnalyticsError("Failed to fetch analytics from backend.");
    } finally {
      setLoadingAnalytics(false);
    }
  }

  return (
    <main className="main-wrapper">
      <div className="glow-orb-1" />
      <div className="glow-orb-2" />

      {/* Hero Header */}
      <header className="header-hero">
        <div className="badge">
          <Sparkles size={14} /> Next-Gen Link Shortener
        </div>
        <h1>Shorten, Share & Track Your Links</h1>
        <p>
          Transform long URLs into sleek, memorable links. Track real-time click analytics, browser stats, and generate instant QR codes.
        </p>
      </header>

      {/* Main Glass Form Card */}
      <div className="glass-card">
        <form onSubmit={handleShorten} className="shorten-form">
          <div className="input-group">
            <Link2 className="input-icon" size={20} />
            <input
              type="text"
              className="main-input"
              placeholder="Paste your long URL here (e.g. https://example.com/very-long-link)..."
              value={url}
              onChange={(e) => setUrl(e.target.value)}
            />
          </div>

          <div
            className="options-toggle"
            onClick={() => setShowOptions(!showOptions)}
          >
            <span>Advanced Settings (Custom Code & Expiration)</span>
            {showOptions ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
          </div>

          {showOptions && (
            <div className="options-content">
              <div>
                <label className="field-label">Custom Short Alias (Optional)</label>
                <input
                  type="text"
                  className="sub-input"
                  placeholder="e.g. my-custom-link"
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value)}
                />
              </div>
              <div>
                <label className="field-label">Expires In (Hours - Optional)</label>
                <input
                  type="number"
                  min="1"
                  className="sub-input"
                  placeholder="e.g. 24 for 1 day"
                  value={expiresInHours}
                  onChange={(e) => setExpiresInHours(e.target.value)}
                />
              </div>
            </div>
          )}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? (
              <>
                <RefreshCw className="animate-spin" size={18} /> Shortening...
              </>
            ) : (
              <>
                Shorten Link <Sparkles size={18} />
              </>
            )}
          </button>
        </form>

        {error && <div className="error-banner" style={{ marginTop: "16px" }}>{error}</div>}

        {/* Shortened Result Card */}
        {result && (
          <div className="result-card">
            <div className="result-header">
              <span className="result-title">Your Short Link is Ready</span>
              {result.expires_at && (
                <span className="badge" style={{ margin: 0, fontSize: "0.75rem" }}>
                  <Clock size={12} /> Expires: {new Date(result.expires_at).toLocaleString()}
                </span>
              )}
            </div>

            <a
              href={result.short_url}
              target="_blank"
              rel="noreferrer"
              className="short-url-link"
            >
              {result.short_url}
            </a>

            <div className="actions-row">
              <button
                type="button"
                className="btn-secondary btn-accent"
                onClick={() => copyToClipboard(result.short_url, "result")}
              >
                {copiedCode === "result" ? <Check size={16} /> : <Copy size={16} />}
                {copiedCode === "result" ? "Copied!" : "Copy Short URL"}
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => setQrModalUrl(result.short_url)}
              >
                <QrCode size={16} /> QR Code
              </button>

              <button
                type="button"
                className="btn-secondary"
                onClick={() => openAnalytics(result.code)}
              >
                <BarChart3 size={16} /> Analytics
              </button>

              <a
                href={result.short_url}
                target="_blank"
                rel="noreferrer"
                className="btn-secondary"
              >
                <ExternalLink size={16} /> Test Redirect
              </a>
            </div>
          </div>
        )}
      </div>

      {/* Link History Section */}
      {history.length > 0 && (
        <section className="history-section">
          <div className="history-title">
            <span>Recent Shortened Links</span>
            <span style={{ fontSize: "0.85rem", color: "var(--text-muted)", fontWeight: "normal" }}>
              {history.length} saved
            </span>
          </div>

          <div className="history-list">
            {history.map((item) => (
              <div key={item.code} className="history-item">
                <div className="history-urls">
                  <a
                    href={item.short_url}
                    target="_blank"
                    rel="noreferrer"
                    className="history-short"
                  >
                    {item.short_url}
                  </a>
                  <span className="history-original" title={item.original_url}>
                    {item.original_url}
                  </span>
                </div>

                <div className="history-actions">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => copyToClipboard(item.short_url, item.code)}
                    title="Copy Link"
                  >
                    {copiedCode === item.code ? <Check size={14} /> : <Copy size={14} />}
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setQrModalUrl(item.short_url)}
                    title="View QR Code"
                  >
                    <QrCode size={14} />
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => openAnalytics(item.code)}
                    title="View Click Analytics"
                  >
                    <BarChart3 size={14} />
                  </button>

                  <button
                    type="button"
                    className="btn-secondary"
                    style={{ color: "var(--error)", borderColor: "rgba(239, 68, 68, 0.2)" }}
                    onClick={() => removeFromHistory(item.code)}
                    title="Remove from history"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Analytics Modal */}
      {analyticsModalCode && (
        <div className="modal-overlay" onClick={() => setAnalyticsModalCode(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <div className="modal-title">
                <BarChart3 className="text-cyan-400" size={24} />
                Link Analytics for /{analyticsModalCode}
              </div>
              <button
                className="close-btn"
                onClick={() => setAnalyticsModalCode(null)}
              >
                <X size={20} />
              </button>
            </div>

            <div className="modal-body">
              {loadingAnalytics && (
                <div style={{ textAlign: "center", padding: "40px", color: "var(--text-muted)" }}>
                  <RefreshCw className="animate-spin" size={24} /> Fetching analytics...
                </div>
              )}

              {analyticsError && (
                <div className="error-banner">{analyticsError}</div>
              )}

              {analyticsData && (
                <>
                  {/* Top Stats Overview */}
                  <div className="stats-grid">
                    <div className="stat-box">
                      <div className="stat-icon-wrapper">
                        <MousePointerClick size={24} />
                      </div>
                      <div className="stat-info">
                        <div className="stat-num">{analyticsData.stats.total_clicks}</div>
                        <div className="stat-label">Total Clicks</div>
                      </div>
                    </div>

                    <div className="stat-box">
                      <div className="stat-icon-wrapper" style={{ background: "rgba(16, 185, 129, 0.12)", color: "#34d399" }}>
                        <Clock size={24} />
                      </div>
                      <div className="stat-info">
                        <div className="stat-num">{analyticsData.stats.clicks_24h}</div>
                        <div className="stat-label">Past 24 Hours</div>
                      </div>
                    </div>

                    <div className="stat-box">
                      <div className="stat-icon-wrapper" style={{ background: "rgba(139, 92, 246, 0.12)", color: "#a78bfa" }}>
                        <Calendar size={24} />
                      </div>
                      <div className="stat-info">
                        <div className="stat-num">{analyticsData.stats.clicks_7d}</div>
                        <div className="stat-label">Past 7 Days</div>
                      </div>
                    </div>
                  </div>

                  {/* Clicks Timeline Chart */}
                  <div className="chart-card">
                    <h3>Clicks Over Past 7 Days</h3>
                    <div className="timeline-bars">
                      {analyticsData.stats.timeline.map((point) => {
                        const maxCount = Math.max(...analyticsData.stats.timeline.map((t) => t.count), 1);
                        const heightPct = Math.max((point.count / maxCount) * 100, 5);
                        return (
                          <div key={point.date} className="timeline-col">
                            <span className="timeline-val">{point.count}</span>
                            <div className="timeline-bar-wrapper">
                              <div
                                className="timeline-bar"
                                style={{ height: `${heightPct}%` }}
                              />
                            </div>
                            <span className="timeline-label">{point.date.slice(5)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Distribution Cards */}
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "16px" }}>
                    {/* Device Breakdown */}
                    <div className="chart-card">
                      <h3>Device Types</h3>
                      <div className="distribution-list">
                        {analyticsData.stats.devices.length === 0 ? (
                          <p style={{ fontSize: "0.85rem", color: "var(--text-dim)" }}>No click data yet</p>
                        ) : (
                          analyticsData.stats.devices.map((d) => {
                            const pct = Math.round((d.value / (analyticsData.stats.total_clicks || 1)) * 100);
                            return (
                              <div key={d.name} className="dist-item">
                                <div className="dist-label-row">
                                  <span>{d.name}</span>
                                  <span>{d.value} ({pct}%)</span>
                                </div>
                                <div className="dist-bar-track">
                                  <div className="dist-bar-fill" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Browsers Breakdown */}
                    <div className="chart-card">
                      <h3>Top Browsers</h3>
                      <div className="distribution-list">
                        {analyticsData.stats.browsers.length === 0 ? (
                          <p style={{ fontSize: "0.85rem", color: "var(--text-dim)" }}>No click data yet</p>
                        ) : (
                          analyticsData.stats.browsers.map((b) => {
                            const pct = Math.round((b.value / (analyticsData.stats.total_clicks || 1)) * 100);
                            return (
                              <div key={b.name} className="dist-item">
                                <div className="dist-label-row">
                                  <span>{b.name}</span>
                                  <span>{b.value} ({pct}%)</span>
                                </div>
                                <div className="dist-bar-track">
                                  <div className="dist-bar-fill" style={{ width: `${pct}%`, background: "linear-gradient(135deg, #10b981 0%, #06b6d4 100%)" }} />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>

                    {/* Referrers Breakdown */}
                    <div className="chart-card">
                      <h3>Referrers</h3>
                      <div className="distribution-list">
                        {analyticsData.stats.referrers.length === 0 ? (
                          <p style={{ fontSize: "0.85rem", color: "var(--text-dim)" }}>No click data yet</p>
                        ) : (
                          analyticsData.stats.referrers.map((r) => {
                            const pct = Math.round((r.value / (analyticsData.stats.total_clicks || 1)) * 100);
                            return (
                              <div key={r.name} className="dist-item">
                                <div className="dist-label-row">
                                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", maxWidth: "160px" }}>{r.name}</span>
                                  <span>{r.value} ({pct}%)</span>
                                </div>
                                <div className="dist-bar-track">
                                  <div className="dist-bar-fill" style={{ width: `${pct}%`, background: "linear-gradient(135deg, #8b5cf6 0%, #ec4899 100%)" }} />
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Recent Click Log */}
                  {analyticsData.stats.recent_clicks.length > 0 && (
                    <div className="chart-card">
                      <h3>Recent Click Log</h3>
                      <div style={{ overflowX: "auto" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.85rem", textAlign: "left" }}>
                          <thead>
                            <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.1)", color: "var(--text-dim)" }}>
                              <th style={{ padding: "8px" }}>Time</th>
                              <th style={{ padding: "8px" }}>Device</th>
                              <th style={{ padding: "8px" }}>Browser / OS</th>
                            </tr>
                          </thead>
                          <tbody>
                            {analyticsData.stats.recent_clicks.map((click, idx) => (
                              <tr key={idx} style={{ borderBottom: "1px solid rgba(255,255,255,0.05)", color: "var(--text-muted)" }}>
                                <td style={{ padding: "8px" }}>{new Date(click.clicked_at).toLocaleString()}</td>
                                <td style={{ padding: "8px" }}>{click.device || "Desktop"}</td>
                                <td style={{ padding: "8px" }}>{click.browser} on {click.os}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* QR Code Modal */}
      {qrModalUrl && (
        <div className="modal-overlay" onClick={() => setQrModalUrl(null)}>
          <div
            className="modal-content"
            style={{ maxWidth: "420px", textAlign: "center" }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <div className="modal-title">
                <QrCode size={20} /> Link QR Code
              </div>
              <button className="close-btn" onClick={() => setQrModalUrl(null)}>
                <X size={20} />
              </button>
            </div>

            <div className="modal-body" style={{ alignItems: "center", textAlign: "center" }}>
              <div
                style={{
                  background: "white",
                  padding: "20px",
                  borderRadius: "16px",
                  boxShadow: "0 10px 30px rgba(0,0,0,0.5)",
                }}
              >
                <QRCodeSVG value={qrModalUrl} size={220} level="H" includeMargin />
              </div>

              <p style={{ fontSize: "0.85rem", color: "var(--text-muted)", marginTop: "12px", wordBreak: "break-all" }}>
                {qrModalUrl}
              </p>

              <button
                className="btn-primary"
                style={{ marginTop: "12px", width: "100%" }}
                onClick={() => copyToClipboard(qrModalUrl, "qr")}
              >
                {copiedCode === "qr" ? <Check size={16} /> : <Copy size={16} />}
                {copiedCode === "qr" ? "URL Copied!" : "Copy Link"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
