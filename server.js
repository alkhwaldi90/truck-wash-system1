// server.js - Render-ready Node/Express app (Arabic UI files in /public)
const express = require('express');
const multer = require('multer');
const sqlite3 = require('sqlite3').verbose();
const cors = require('cors');
const path = require('path');
const bodyParser = require('body-parser');
const fs = require('fs');

const app = express();
const PORT = process.env.PORT || 10000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Ensure uploads dir exists
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// SQLite DB (file in project root)
const DBSOURCE = path.join(__dirname, 'database.sqlite');
const db = new sqlite3.Database(DBSOURCE, (err) => {
  if (err) {
    console.error('Failed to connect to DB:', err.message);
    process.exit(1);
  }
});
db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE,
    password TEXT,
    role TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS sales (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    truck_number TEXT,
    phone TEXT,
    service_type TEXT,
    payment_method TEXT,
    entry_time TEXT,
    exit_time TEXT,
    additions TEXT,
    image TEXT,
    created_at TEXT DEFAULT (datetime('now','localtime'))
  )`);

  // Insert demo users if not exists
  db.get("SELECT COUNT(*) as c FROM users", (err, row) => {
    if (!err && row.c === 0) {
      const insert = 'INSERT INTO users (username, password, role) VALUES (?,?,?)';
      db.run(insert, ['admin', '123456', 'admin']);
      db.run(insert, ['user', '123456', 'staff']);
      console.log('Inserted demo users: admin/user (password 123456)');
    }
  });
});

// Multer for uploads
const storage = multer.diskStorage({
  destination: function (req, file, cb) { cb(null, uploadsDir); },
  filename: function (req, file, cb) { cb(null, Date.now() + path.extname(file.originalname)); }
});
const upload = multer({ storage: storage });

// Authentication (very basic for demo): login route
app.post('/api/login', (req, res) => {
  const { username, password } = req.body;
  db.get('SELECT id, username, role FROM users WHERE username = ? AND password = ?', [username, password], (err, row) => {
    if (err) return res.status(500).json({ error: err.message });
    if (!row) return res.status(401).json({ error: 'invalid_credentials' });
    // Return minimal user info (no JWT to keep simple; Render with HTTPS still OK)
    res.json({ id: row.id, username: row.username, role: row.role });
  });
});

// Add sale
app.post('/api/sales', upload.single('image'), (req, res) => {
  const { truck_number, phone, service_type, payment_method, entry_time, exit_time, additions } = req.body;
  const image = req.file ? '/uploads/' + req.file.filename : null;
  const sql = `INSERT INTO sales (truck_number, phone, service_type, payment_method, entry_time, exit_time, additions, image) VALUES (?,?,?,?,?,?,?,?)`;
  db.run(sql, [truck_number, phone, service_type, payment_method, entry_time, exit_time, additions, image], function(err) {
    if (err) return res.status(500).json({ error: err.message });
    db.get('SELECT * FROM sales WHERE id = ?', [this.lastID], (e, row) => {
      if (e) return res.status(500).json({ error: e.message });
      res.json(row);
    });
  });
});

// List sales with optional query params: q (truck or phone), from, to, service
app.get('/api/sales', (req, res) => {
  const { q, from, to, service } = req.query;
  let conditions = [];
  let params = [];
  if (q) { conditions.push('(truck_number LIKE ? OR phone LIKE ?)'); params.push('%'+q+'%','%'+q+'%'); }
  if (service) { conditions.push('service_type = ?'); params.push(service); }
  if (from) { conditions.push('date(created_at) >= date(?)'); params.push(from); }
  if (to) { conditions.push('date(created_at) <= date(?)'); params.push(to); }
  let where = conditions.length ? ('WHERE ' + conditions.join(' AND ')) : '';
  const sql = `SELECT * FROM sales ${where} ORDER BY created_at DESC`;
  db.all(sql, params, (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// Delete sale
app.delete('/api/sales/:id', (req, res) => {
  const id = req.params.id;
  db.get('SELECT image FROM sales WHERE id = ?', [id], (err, row) => {
    if (row && row.image) {
      const fp = path.join(__dirname, row.image);
      fs.unlink(fp, () => {});
    }
    db.run('DELETE FROM sales WHERE id = ?', [id], function(e) {
      if (e) return res.status(500).json({ error: e.message });
      res.json({ deleted: this.changes });
    });
  });
});

// Export CSV simple
app.get('/api/sales/export/csv', (req, res) => {
  db.all('SELECT * FROM sales ORDER BY created_at DESC', [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    const header = 'id,truck_number,phone,service_type,payment_method,entry_time,exit_time,additions,image,created_at\\n';
    const lines = rows.map(r => [r.id, r.truck_number, r.phone, r.service_type, r.payment_method, r.entry_time, r.exit_time, `"${(r.additions||'').replace(/"/g,'""')}"`, r.image, r.created_at].join(','));
    res.setHeader('Content-Disposition', 'attachment; filename=sales.csv');
    res.setHeader('Content-Type', 'text/csv');
    res.send(header + lines.join('\\n'));
  });
});

// Fallback - serve index.html for SPA routes
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => console.log(`Server listening on ${PORT}`));
