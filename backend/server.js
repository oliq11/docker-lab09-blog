const express = require('express');
const { Pool } = require('pg');
const { createClient } = require('redis');
const client = require('prom-client');

const app = express();
app.use(express.json());

client.collectDefaultMetrics();
const httpRequests = new client.Counter({
  name: 'http_requests_total',
  help: 'Liczba zadan HTTP',
  labelNames: ['method', 'route', 'status'],
});
app.use((req, res, next) => {
  res.on('finish', () => {
    const route = req.route ? req.route.path : req.path;
    httpRequests.inc({ method: req.method, route, status: res.statusCode });
  });
  next();
});

const pool = new Pool({
  host: process.env.DB_HOST || 'db',
  database: process.env.DB_NAME || 'blog',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'secret',
});

const cache = createClient({ url: `redis://${process.env.REDIS_HOST || 'cache'}:6379` });
cache.on('error', (err) => console.error('Redis error:', err.message));

app.get('/api/posts', async (req, res) => {
  try {
    const q = (req.query.q || '').toString().trim();
    if (q) {
      const found = await pool.query(
        'SELECT id, title, content, created_at::text FROM posts WHERE title ILIKE $1 OR content ILIKE $1 ORDER BY created_at DESC',
        [`%${q}%`]
      );
      return res.json({ source: 'search', query: q, posts: found.rows });
    }
    const cached = await cache.get('posts');
    if (cached) {
      return res.json({ source: 'cache', posts: JSON.parse(cached) });
    }
    const result = await pool.query(
      'SELECT id, title, content, created_at::text FROM posts ORDER BY created_at DESC'
    );
    await cache.setEx('posts', 60, JSON.stringify(result.rows));
    res.json({ source: 'database', posts: result.rows });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  }
});

app.post('/api/posts', async (req, res) => {
  try {
    const { title, content } = req.body;
    const result = await pool.query(
      'INSERT INTO posts (title, content) VALUES ($1, $2) RETURNING id',
      [title, content]
    );
    await cache.del('posts');
    res.status(201).json({ id: result.rows[0].id, message: 'Post created' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'internal error' });
  }
});

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/metrics', async (req, res) => {
  res.set('Content-Type', client.register.contentType);
  res.end(await client.register.metrics());
});

cache.connect().then(() => {
  app.listen(5000, '0.0.0.0', () => console.log('Backend listening on 5000'));
});