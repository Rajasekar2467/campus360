const express = require('express');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../database/db');

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || 'campus360-secret-2026';

const frontendDir = path.join(__dirname, '..', 'frontend');
const uploadDir = path.join(frontendDir, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const upload = multer({ dest: uploadDir, limits: { fileSize: 2 * 1024 * 1024 } });

app.use(cors());
app.use(express.json({ limit: '5mb' }));
app.use(express.static(frontendDir));

// Auth Middleware
function authenticate(req, res, next) {
  const header = req.headers.authorization;
  if (!header) return res.status(401).json({ error: 'Missing token' });
  try {
    req.user = jwt.verify(header.split(' ')[1], JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

function requireProfessor(req, res, next) {
  if (req.user?.role !== 'Professor') return res.status(403).json({ error: 'Professor access required' });
  next();
}

// 1. Login
app.post('/api/auth/login', (req, res) => {
  const { role, identifier, secret } = req.body;
  const cleanId = String(identifier || '').trim().toUpperCase();
  if (!cleanId) return res.status(400).json({ error: 'Identifier is required' });

  if (role === 'Student') {
    const student = db.prepare('SELECT * FROM classroom_students WHERE UPPER(usn) = ? LIMIT 1').get(cleanId);
    const user = {
      id: cleanId,
      name: student ? student.name : cleanId,
      email: `${cleanId.toLowerCase()}@example.edu`,
      role: 'Student',
      department: 'Computer Science & Engineering'
    };
    return res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: '12h' }), user });
  }

  if (role === 'Professor') {
    const prof = db.prepare('SELECT * FROM users WHERE UPPER(id) = ? AND role = ?').get(cleanId, 'Professor');
    if (prof && prof.password !== secret) return res.status(401).json({ error: 'Invalid password' });
    const user = prof
      ? { id: prof.id, name: prof.name, email: prof.email, role: 'Professor', department: prof.department }
      : { id: cleanId, name: cleanId, email: `${cleanId.toLowerCase()}@example.edu`, role: 'Professor', department: 'Faculty' };
    return res.json({ token: jwt.sign(user, JWT_SECRET, { expiresIn: '12h' }), user });
  }

  res.status(400).json({ error: 'Invalid role' });
});

// 2. Bootstrap State
app.get('/api/bootstrap', authenticate, (req, res) => {
  res.json({
    user: req.user,
    buildings: db.prepare('SELECT * FROM buildings').all().map(b => ({ name: b.name, floors: JSON.parse(b.floors), desc: b.description })),
    classrooms: db.prepare('SELECT * FROM classrooms').all().map(c => ({ ...c, features: JSON.parse(c.features) })),
    labs: db.prepare('SELECT * FROM labs').all().map(l => ({ ...l, features: JSON.parse(l.features) })),
    equipment: db.prepare('SELECT * FROM equipment').all(),
    bookings: db.prepare("SELECT * FROM bookings WHERE status != 'Pending' ORDER BY date ASC, start ASC").all(),
    notifications: db.prepare('SELECT * FROM notifications ORDER BY id DESC LIMIT 30').all().map(n => ({ ...n, read: Boolean(n.read) })),
    reports: db.prepare('SELECT * FROM reports ORDER BY rowid DESC').all()
  });
});

// 3. Resources (Professor Only)
app.post('/api/buildings', authenticate, requireProfessor, (req, res) => {
  const { name, floors, desc } = req.body;
  db.prepare('INSERT OR REPLACE INTO buildings VALUES (?, ?, ?)').run(name, JSON.stringify(floors), desc);
  res.json({ ok: true });
});

app.post('/api/classrooms', authenticate, requireProfessor, (req, res) => {
  const { id, name, building, floor, capacity, status = 'Available', features = [] } = req.body;
  db.prepare('INSERT OR REPLACE INTO classrooms VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id, name, building, floor, Number(capacity), status, JSON.stringify(features)
  );
  res.json({ ok: true });
});

app.post('/api/labs', authenticate, requireProfessor, (req, res) => {
  const { id, name, department, building, floor, capacity, status = 'Available', features = [] } = req.body;
  db.prepare('INSERT OR REPLACE INTO labs VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    id, name, department, building, floor, Number(capacity), status, JSON.stringify(features)
  );
  res.json({ ok: true });
});

app.post('/api/equipment', authenticate, requireProfessor, (req, res) => {
  const { id, name, category, location, quantity, status = 'Working', icon = '🧰' } = req.body;
  db.prepare('INSERT OR REPLACE INTO equipment VALUES (?, ?, ?, ?, ?, ?, ?)').run(
    id, name, category, location, Number(quantity), status, icon
  );
  res.json({ ok: true });
});

// 4. Bookings
app.post('/api/bookings', authenticate, requireProfessor, (req, res) => {
  const { resource, type, className, date, start, end, purpose } = req.body;
  if (end <= start) return res.status(400).json({ error: 'End time must be later than start time.' });

  const conflict = db.prepare(`
    SELECT id FROM bookings WHERE resource = ? AND date = ? AND status = 'Approved' AND ? < end AND ? > start
  `).get(resource, date, start, end);
  if (conflict) return res.status(409).json({ error: 'Resource already booked for that time.' });

  const id = 'BK-' + Date.now();
  db.prepare('INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)').run(
    id, resource, type || 'Classroom', req.user.name, className || '', date, start, end, purpose, 'Approved'
  );
  db.prepare('INSERT INTO notifications (title, message, time, read) VALUES (?, ?, ?, 0)').run(
    'New class schedule', `${purpose} at ${resource}, ${date} ${start}-${end}.`, 'Just now'
  );
  res.status(201).json({ id, status: 'Approved' });
});

app.patch('/api/bookings/:id/cancel', authenticate, requireProfessor, (req, res) => {
  db.prepare("UPDATE bookings SET status = 'Rejected' WHERE id = ?").run(req.params.id);
  res.json({ ok: true });
});

// 5. Reports
app.post('/api/reports', authenticate, upload.single('photo'), (req, res) => {
  const { equipmentId, description } = req.body;
  const eq = db.prepare('SELECT * FROM equipment WHERE id = ?').get(equipmentId);
  const photoUrl = req.file ? `/uploads/${req.file.filename}` : '';
  const id = 'RP-' + (1001 + db.prepare('SELECT COUNT(*) as c FROM reports').get().c);
  const today = new Date().toISOString().slice(0, 10);

  db.prepare('INSERT INTO reports VALUES (?, ?, ?, ?, ?, ?, ?, ?)').run(
    id, equipmentId, eq ? eq.name : 'Equipment', description, photoUrl, req.user.name, today, 'Reported'
  );
  if (eq) db.prepare("UPDATE equipment SET status = 'Damaged' WHERE id = ?").run(equipmentId);
  res.status(201).json({ id });
});

app.patch('/api/reports/:id/status', authenticate, requireProfessor, (req, res) => {
  const { status } = req.body;
  const rep = db.prepare('SELECT * FROM reports WHERE id = ?').get(req.params.id);
  if (!rep) return res.status(404).json({ error: 'Report not found' });

  db.prepare('UPDATE reports SET status = ? WHERE id = ?').run(status, req.params.id);
  if (status === 'Resolved' && rep.equipmentId) {
    db.prepare("UPDATE equipment SET status = 'Working' WHERE id = ?").run(rep.equipmentId);
  }
  res.json({ ok: true });
});

// 6. Students & Notifications
app.get('/api/classrooms/:classroomId/students', authenticate, (req, res) => {
  const { semester = 1, section = 'A' } = req.query;
  res.json(db.prepare('SELECT id, name, usn FROM classroom_students WHERE classroomId = ? AND semester = ? AND section = ?').all(
    req.params.classroomId, Number(semester), section
  ));
});

app.post('/api/classrooms/:classroomId/students', authenticate, requireProfessor, (req, res) => {
  const { semester, section, name, usn } = req.body;
  db.prepare('INSERT INTO classroom_students (classroomId, semester, section, name, usn) VALUES (?, ?, ?, ?, ?)').run(
    req.params.classroomId, Number(semester), section, name.trim(), usn.trim().toUpperCase()
  );
  res.status(201).json({ ok: true });
});

app.patch('/api/notifications/read-all', authenticate, (req, res) => {
  db.prepare('UPDATE notifications SET read = 1').run();
  res.json({ ok: true });
});

app.listen(PORT, () => console.log(`CAMPUS360 running at http://localhost:${PORT}`));