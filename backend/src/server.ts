import express, { Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import crypto from 'crypto';
import { UAParser } from 'ua-parser-js';
import { z } from 'zod';
import { pool, initDb } from './db';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;
const BASE_URL = (process.env.BASE_URL || 'http://localhost:8080').replace(/\/$/, '');
const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:3000';

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());

// Request logger middleware
app.use((req: Request, res: Response, next: NextFunction) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.originalUrl} ${res.statusCode} ${duration}ms`);
  });
  next();
});

const CODE_ALPHABET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

function generateRandomCode(length = 7): string {
  let result = '';
  const bytes = crypto.randomBytes(length);
  for (let i = 0; i < length; i++) {
    result += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  }
  return result;
}

function normalizeUrl(rawUrl: string): string {
  let trimmed = rawUrl.trim();
  if (!trimmed) throw new Error('URL cannot be empty');
  if (!/^https?:\/\//i.test(trimmed)) {
    trimmed = 'https://' + trimmed;
  }
  const parsed = new URL(trimmed);
  if (!parsed.hostname) throw new Error('Invalid host');
  return parsed.toString();
}

const ShortenSchema = z.object({
  url: z.string().min(1, 'URL is required'),
  custom_code: z
    .string()
    .min(3, 'Custom code must be at least 3 characters')
    .max(32, 'Custom code cannot exceed 32 characters')
    .regex(/^[a-zA-Z0-9_-]+$/, 'Custom code can only contain letters, numbers, hyphens, and underscores')
    .optional()
    .or(z.literal('')),
  expires_in_hours: z.number().positive().optional().nullable(),
});

// Health check
app.get('/api/v1/health', async (_req: Request, res: Response) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', timestamp: new Date().toISOString(), database: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', database: 'disconnected' });
  }
});

// Shorten URL endpoint
app.post('/api/v1/shorten', async (req: Request, res: Response) => {
  const parseResult = ShortenSchema.safeParse(req.body);
  if (!parseResult.success) {
    const errorMsg = parseResult.error.errors.map((e) => e.message).join(', ');
    return res.status(400).json({ error: errorMsg });
  }

  const { url, custom_code, expires_in_hours } = parseResult.data;

  let normalized: string;
  try {
    normalized = normalizeUrl(url);
  } catch (err) {
    return res.status(400).json({ error: 'Invalid URL format. Please enter a valid Web URL.' });
  }

  let expiresAt: Date | null = null;
  if (expires_in_hours) {
    expiresAt = new Date(Date.now() + expires_in_hours * 60 * 60 * 1000);
  }

  const isCustom = Boolean(custom_code && custom_code.trim().length > 0);

  try {
    if (isCustom) {
      const cleanCustomCode = custom_code!.trim();
      
      // Check reserved prefixes
      if (['api', 'health', 'shorten', 'links', 'favicon.ico'].includes(cleanCustomCode.toLowerCase())) {
        return res.status(400).json({ error: 'This custom code is reserved. Please try another.' });
      }

      const existing = await pool.query('SELECT id FROM short_urls WHERE code = $1', [cleanCustomCode]);
      if (existing.rows.length > 0) {
        return res.status(409).json({ error: `Custom short code "${cleanCustomCode}" is already taken.` });
      }

      const insertResult = await pool.query(
        `INSERT INTO short_urls (code, original_url, custom_alias, expires_at)
         VALUES ($1, $2, $3, $4)
         RETURNING code, original_url, created_at, expires_at`,
        [cleanCustomCode, normalized, true, expiresAt]
      );

      const row = insertResult.rows[0];
      return res.status(201).json({
        code: row.code,
        original_url: row.original_url,
        short_url: `${BASE_URL}/${row.code}`,
        expires_at: row.expires_at,
        created_at: row.created_at,
      });
    } else {
      // Reuse existing non-expired URL if no custom code or expiration is specified
      if (!expiresAt) {
        const existing = await pool.query(
          `SELECT code, original_url, created_at FROM short_urls 
           WHERE original_url = $1 AND custom_alias = FALSE AND (expires_at IS NULL OR expires_at > NOW())
           LIMIT 1`,
          [normalized]
        );
        if (existing.rows.length > 0) {
          const row = existing.rows[0];
          return res.status(200).json({
            code: row.code,
            original_url: row.original_url,
            short_url: `${BASE_URL}/${row.code}`,
            created_at: row.created_at,
          });
        }
      }

      // Generate random unique code
      let code = '';
      let attempts = 0;
      while (attempts < 10) {
        code = generateRandomCode(7);
        const check = await pool.query('SELECT id FROM short_urls WHERE code = $1', [code]);
        if (check.rows.length === 0) break;
        attempts++;
      }

      if (attempts >= 10) {
        return res.status(500).json({ error: 'Failed to generate unique short code. Please try again.' });
      }

      const insertResult = await pool.query(
        `INSERT INTO short_urls (code, original_url, custom_alias, expires_at)
         VALUES ($1, $2, $3, $4)
         RETURNING code, original_url, created_at, expires_at`,
        [code, normalized, false, expiresAt]
      );

      const row = insertResult.rows[0];
      return res.status(201).json({
        code: row.code,
        original_url: row.original_url,
        short_url: `${BASE_URL}/${row.code}`,
        expires_at: row.expires_at,
        created_at: row.created_at,
      });
    }
  } catch (err: any) {
    console.error('Error in /api/v1/shorten:', err);
    return res.status(500).json({ error: 'Internal server error while creating short URL.' });
  }
});

// Resolve short link details
app.get('/api/v1/links/:code', async (req: Request, res: Response) => {
  const code = req.params.code;
  try {
    const result = await pool.query(
      `SELECT id, code, original_url, click_count, created_at, expires_at
       FROM short_urls WHERE code = $1`,
      [code]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Short link not found' });
    }

    const link = result.rows[0];
    const isExpired = link.expires_at ? new Date(link.expires_at) < new Date() : false;

    return res.json({
      code: link.code,
      original_url: link.original_url,
      short_url: `${BASE_URL}/${link.code}`,
      click_count: parseInt(link.click_count, 10),
      created_at: link.created_at,
      expires_at: link.expires_at,
      is_expired: isExpired,
    });
  } catch (err) {
    console.error('Error fetching link:', err);
    return res.status(500).json({ error: 'Failed to fetch link details' });
  }
});

// Detailed Link Analytics Endpoint
app.get('/api/v1/links/:code/analytics', async (req: Request, res: Response) => {
  const code = req.params.code;
  try {
    const linkRes = await pool.query(
      `SELECT id, code, original_url, click_count, created_at, expires_at
       FROM short_urls WHERE code = $1`,
      [code]
    );

    if (linkRes.rows.length === 0) {
      return res.status(404).json({ error: 'Short link not found' });
    }

    const link = linkRes.rows[0];
    const linkId = link.id;

    // Time-range click stats
    const clicks24hRes = await pool.query(
      `SELECT COUNT(*)::int as count FROM link_clicks 
       WHERE short_url_id = $1 AND clicked_at >= NOW() - INTERVAL '24 hours'`,
      [linkId]
    );
    const clicks7dRes = await pool.query(
      `SELECT COUNT(*)::int as count FROM link_clicks 
       WHERE short_url_id = $1 AND clicked_at >= NOW() - INTERVAL '7 days'`,
      [linkId]
    );

    // Devices breakdown
    const devicesRes = await pool.query(
      `SELECT COALESCE(device, 'Desktop') as name, COUNT(*)::int as value
       FROM link_clicks WHERE short_url_id = $1
       GROUP BY COALESCE(device, 'Desktop') ORDER BY value DESC`,
      [linkId]
    );

    // Browsers breakdown
    const browsersRes = await pool.query(
      `SELECT COALESCE(browser, 'Other') as name, COUNT(*)::int as value
       FROM link_clicks WHERE short_url_id = $1
       GROUP BY COALESCE(browser, 'Other') ORDER BY value DESC LIMIT 5`,
      [linkId]
    );

    // OS breakdown
    const osRes = await pool.query(
      `SELECT COALESCE(os, 'Other') as name, COUNT(*)::int as value
       FROM link_clicks WHERE short_url_id = $1
       GROUP BY COALESCE(os, 'Other') ORDER BY value DESC LIMIT 5`,
      [linkId]
    );

    // Top Referrers
    const referrersRes = await pool.query(
      `SELECT COALESCE(NULLIF(referer, ''), 'Direct / Bookmark') as name, COUNT(*)::int as value
       FROM link_clicks WHERE short_url_id = $1
       GROUP BY COALESCE(NULLIF(referer, ''), 'Direct / Bookmark') ORDER BY value DESC LIMIT 5`,
      [linkId]
    );

    // Clicks over past 7 days timeline
    const timelineRes = await pool.query(
      `SELECT TO_CHAR(d.day, 'YYYY-MM-DD') as date, COALESCE(COUNT(lc.id), 0)::int as count
       FROM generate_series(CURRENT_DATE - INTERVAL '6 days', CURRENT_DATE, '1 day'::interval) d(day)
       LEFT JOIN link_clicks lc ON DATE(lc.clicked_at) = DATE(d.day) AND lc.short_url_id = $1
       GROUP BY d.day ORDER BY d.day ASC`,
      [linkId]
    );

    // Recent 10 clicks log
    const recentClicksRes = await pool.query(
      `SELECT clicked_at, browser, os, device, referer
       FROM link_clicks WHERE short_url_id = $1
       ORDER BY clicked_at DESC LIMIT 10`,
      [linkId]
    );

    return res.json({
      link: {
        code: link.code,
        original_url: link.original_url,
        short_url: `${BASE_URL}/${link.code}`,
        click_count: parseInt(link.click_count, 10),
        created_at: link.created_at,
        expires_at: link.expires_at,
      },
      stats: {
        total_clicks: parseInt(link.click_count, 10),
        clicks_24h: clicks24hRes.rows[0]?.count || 0,
        clicks_7d: clicks7dRes.rows[0]?.count || 0,
        devices: devicesRes.rows,
        browsers: browsersRes.rows,
        os: osRes.rows,
        referrers: referrersRes.rows,
        timeline: timelineRes.rows,
        recent_clicks: recentClicksRes.rows,
      },
    });
  } catch (err) {
    console.error('Error fetching analytics:', err);
    return res.status(500).json({ error: 'Failed to fetch analytics data' });
  }
});

// Short Link Redirect Handler
app.get('/:code', async (req: Request, res: Response) => {
  const code = req.params.code;

  if (['favicon.ico', 'robots.txt'].includes(code)) {
    return res.status(404).end();
  }

  try {
    const result = await pool.query(
      `SELECT id, original_url, expires_at FROM short_urls WHERE code = $1`,
      [code]
    );

    if (result.rows.length === 0) {
      return res.status(404).send(`
        <!DOCTYPE html>
        <html>
          <head><title>404 - Link Not Found</title></head>
          <body style="font-family: sans-serif; text-align: center; padding: 50px; background: #0f172a; color: #f8fafc;">
            <h1>Link Not Found</h1>
            <p>The short link you are trying to visit does not exist or has been removed.</p>
            <a href="${FRONTEND_URL}" style="color: #38bdf8; text-decoration: none; font-weight: bold;">Back to URL Shortener</a>
          </body>
        </html>
      `);
    }

    const link = result.rows[0];

    // Check expiration
    if (link.expires_at && new Date(link.expires_at) < new Date()) {
      return res.status(410).send(`
        <!DOCTYPE html>
        <html>
          <head><title>410 - Link Expired</title></head>
          <body style="font-family: sans-serif; text-align: center; padding: 50px; background: #0f172a; color: #f8fafc;">
            <h1>Link Expired</h1>
            <p>This shortened link reached its expiration date and is no longer available.</p>
            <a href="${FRONTEND_URL}" style="color: #38bdf8; text-decoration: none; font-weight: bold;">Create a new short link</a>
          </body>
        </html>
      `);
    }

    // Log click asynchronously & update count
    const userAgentRaw = req.headers['user-agent'] || '';
    const referer = (req.headers['referer'] || req.headers['referrer'] || '') as string;
    const rawIp = (req.headers['x-forwarded-for'] as string)?.split(',')[0] || req.socket.remoteAddress || '';

    const parser = new UAParser(userAgentRaw);
    const uaResult = parser.getResult();

    const browser = uaResult.browser.name || 'Other';
    const os = uaResult.os.name || 'Other';
    let deviceType = uaResult.device.type || 'desktop';
    if (deviceType === 'mobile') deviceType = 'Mobile';
    else if (deviceType === 'tablet') deviceType = 'Tablet';
    else deviceType = 'Desktop';

    // Asynchronous update to avoid blocking redirect speed
    Promise.all([
      pool.query(`UPDATE short_urls SET click_count = click_count + 1 WHERE id = $1`, [link.id]),
      pool.query(
        `INSERT INTO link_clicks (short_url_id, ip_address, user_agent, referer, browser, os, device)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [link.id, rawIp.slice(0, 64), userAgentRaw.slice(0, 500), referer.slice(0, 500), browser, os, deviceType]
      ),
    ]).catch((err) => console.error('Failed to log click details:', err));

    return res.redirect(307, link.original_url);
  } catch (err) {
    console.error('Error handling redirect:', err);
    return res.status(500).send('Internal Server Error');
  }
});

// Initialize database schema and start server
initDb()
  .then(() => {
    app.listen(PORT, () => {
      console.log(`🚀 Node.js Express server running on port ${PORT}`);
      console.log(`🔗 Base URL: ${BASE_URL}`);
      console.log(`🌐 Allowed CORS Origin: ${FRONTEND_URL}`);
    });
  })
  .catch((err) => {
    console.error('Failed to start server due to database initialization failure:', err);
    process.exit(1);
  });
