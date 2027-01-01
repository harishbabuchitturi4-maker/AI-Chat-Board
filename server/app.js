import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import chatRoutes from './routes/chatRoutes.js';
import { errorHandler, notFoundHandler } from './middleware/errorMiddleware.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load root nova-ai/.env when running locally; Vercel injects env vars directly
dotenv.config({ path: path.resolve(__dirname, '../.env') });
dotenv.config();

const app = express();

// Required on Vercel / reverse proxies so express-rate-limit reads X-Forwarded-For accurately
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_URL || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

if (process.env.VERCEL_URL) {
  allowedOrigins.push(`https://${process.env.VERCEL_URL}`);
}
if (process.env.VERCEL_PROJECT_PRODUCTION_URL) {
  allowedOrigins.push(`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);
}

app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);

function resolveSiteOrigin(req) {
  const protoHeader = (req.headers['x-forwarded-proto'] || req.protocol || 'https').split(',')[0].trim();
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || 'localhost:5173').split(',')[0].trim();
  return `${protoHeader}://${hostHeader}`;
}

const corsOptionsDelegate = (req, callback) => {
  const origin = req.headers.origin;
  const sameOrigin = resolveSiteOrigin(req);
  const isAllowed =
    !origin ||
    origin === sameOrigin ||
    allowedOrigins.includes(origin) ||
    origin.endsWith('.vercel.app');

  callback(isAllowed ? null : new Error('Origin not allowed by CORS'), {
    origin: isAllowed,
    methods: ['GET', 'POST', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    credentials: true,
  });
};

app.use(cors(corsOptionsDelegate));
app.options('*', cors(corsOptionsDelegate));

app.use(express.json({ limit: '25mb' }));

app.get('/robots.txt', (req, res) => {
  const origin = resolveSiteOrigin(req);
  res.type('text/plain; charset=utf-8');
  res.send(
    [
      'User-agent: *',
      'Allow: /',
      'Disallow: /api/',
      '',
      `Sitemap: ${origin}/sitemap.xml`,
    ].join('\n')
  );
});

app.get('/sitemap.xml', (req, res) => {
  const origin = resolveSiteOrigin(req);
  const lastmod = new Date().toISOString().split('T')[0];
  const pages = [
    { path: '/', changefreq: 'daily', priority: '1.0' },
    { path: '/tools', changefreq: 'weekly', priority: '0.8' },
    { path: '/settings', changefreq: 'monthly', priority: '0.5' },
  ];

  const urlsXml = pages
    .map(
      (page) => `  <url>
    <loc>${origin}${page.path}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>${page.changefreq}</changefreq>
    <priority>${page.priority}</priority>
  </url>`
    )
    .join('\n');

  res.type('application/xml; charset=utf-8');
  res.send(
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlsXml}\n</urlset>`
  );
});

app.use('/api', chatRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
