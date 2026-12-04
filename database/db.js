const { DatabaseSync } = require('node:sqlite');
const path = require('path');

const db = new DatabaseSync(path.join(__dirname, 'campus360.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL,
    department TEXT,
    password TEXT
  );

  CREATE TABLE IF NOT EXISTS buildings (
    name TEXT PRIMARY KEY,
    floors TEXT NOT NULL,
    description TEXT
  );

  CREATE TABLE IF NOT EXISTS classrooms (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    building TEXT NOT NULL,
    floor TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    status TEXT DEFAULT 'Available',
    features TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS labs (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    department TEXT NOT NULL,
    building TEXT NOT NULL,
    floor TEXT NOT NULL,
    capacity INTEGER NOT NULL,
    status TEXT DEFAULT 'Available',
    features TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS equipment (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    category TEXT NOT NULL,
    location TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    status TEXT DEFAULT 'Working',
    icon TEXT DEFAULT '🧰'
  );

  CREATE TABLE IF NOT EXISTS bookings (
    id TEXT PRIMARY KEY,
    resource TEXT NOT NULL,
    type TEXT NOT NULL,
    requestedBy TEXT NOT NULL,
    className TEXT,
    date TEXT NOT NULL,
    start TEXT NOT NULL,
    end TEXT NOT NULL,
    purpose TEXT NOT NULL,
    status TEXT DEFAULT 'Approved'
  );

  CREATE TABLE IF NOT EXISTS notifications (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    title TEXT NOT NULL,
    message TEXT NOT NULL,
    time TEXT NOT NULL,
    read INTEGER DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    equipmentId TEXT,
    equipment TEXT NOT NULL,
    description TEXT NOT NULL,
    photo TEXT,
    by TEXT NOT NULL,
    date TEXT NOT NULL,
    status TEXT DEFAULT 'Reported'
  );

  CREATE TABLE IF NOT EXISTS classroom_students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    classroomId TEXT NOT NULL,
    semester INTEGER NOT NULL,
    section TEXT NOT NULL,
    name TEXT NOT NULL,
    usn TEXT NOT NULL,
    UNIQUE(classroomId, semester, section, usn)
  );
`);

const roomCount = db.prepare('SELECT COUNT(*) as c FROM classrooms').get().c;

if (roomCount === 0) {
  const today = new Date().toISOString().slice(0, 10);
  const tmrw = new Date(Date.now() + 86400000).toISOString().slice(0, 10);

  const insB = db.prepare('INSERT INTO buildings VALUES (?, ?, ?)');
  insB.run('Main Block', JSON.stringify(['Ground Floor', 'First Floor', 'Second Floor', 'Third Floor']), 'Classrooms · CSE Labs · Offices');
  insB.run('Science Block', JSON.stringify(['Ground Floor', 'First Floor', 'Second Floor', 'Third Floor']), 'Physics Lab · Seminar Hall');
  insB.run('Technology Block', JSON.stringify(['Ground Floor', 'First Floor', 'Second Floor']), 'Electronics Lab · Workshops');

  const insR = db.prepare('INSERT INTO classrooms VALUES (?, ?, ?, ?, ?, ?, ?)');
  const rooms = [
    ['CR-101', 'Classroom 101', 'Main Block', 'Ground Floor', 60, 'Available', ['Projector', 'Smart board', 'AC']],
    ['CR-206', 'Classroom 206', 'Main Block', 'Second Floor', 45, 'Occupied', ['Projector', 'Whiteboard']],
    ['CR-302', 'Seminar Hall 1', 'Science Block', 'Third Floor', 120, 'Available', ['Audio system', 'Projector', 'AC']],
    ['CR-112', 'Classroom 112', 'Main Block', 'First Floor', 50, 'Available', ['Smart board', 'Whiteboard']],
    ['CR-210', 'Seminar Room 2', 'Science Block', 'Second Floor', 35, 'Maintenance', ['Projector', 'AC']]
  ];
  for (const r of rooms) {
    insR.run(r[0], r[1], r[2], r[3], r[4], r[5], JSON.stringify(r[6]));
  }

  const insL = db.prepare('INSERT INTO labs VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
  const labs = [
    ['LAB-01', 'Computer Science Lab', 'CSE', 'Main Block', 'Second Floor', 40, 'Available', ['40 computers', 'LAN', 'Projector']],
    ['LAB-02', 'Electronics Lab', 'ECE', 'Technology Block', 'First Floor', 30, 'Occupied', ['Oscilloscopes', 'Power supplies', 'Workstations']],
    ['LAB-03', 'Physics Lab', 'Basic Science', 'Science Block', 'Ground Floor', 25, 'Available', ['Optics kits', 'Measurement tools']]
  ];
  for (const l of labs) {
    insL.run(l[0], l[1], l[2], l[3], l[4], l[5], l[6], JSON.stringify(l[7]));
  }

  const insE = db.prepare('INSERT INTO equipment VALUES (?, ?, ?, ?, ?, ?, ?)');
  const eqList = [
    ['EQ-001', 'Desktop Computer', 'Computing', 'CSE Lab', 40, 'Working', '🖥️'],
    ['EQ-002', 'Digital Oscilloscope', 'Electronics', 'Electronics Lab', 8, 'Working', '📟'],
    ['EQ-003', 'Projector', 'AV Equipment', 'Main Block', 6, 'Working', '📽️'],
    ['EQ-004', '3D Printer', 'Prototyping', 'Innovation Lab', 2, 'Damaged', '🖨️'],
    ['EQ-005', 'Microscope', 'Science', 'Physics Lab', 10, 'Working', '🔬'],
    ['EQ-006', 'Power Supply Unit', 'Electronics', 'Electronics Lab', 12, 'Working', '🔌']
  ];
  for (const e of eqList) {
    insE.run(e[0], e[1], e[2], e[3], e[4], e[5], e[6]);
  }

  const insBk = db.prepare('INSERT INTO bookings VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  insBk.run('BK-1001', 'Classroom 101', 'Classroom', 'Sai Charan Reddy', 'CSE 3rd Sem C', today, '10:00', '11:00', 'Project discussion', 'Approved');
  insBk.run('BK-1003', 'Seminar Hall 1', 'Classroom', 'Faculty', 'All Departments', tmrw, '14:00', '16:00', 'Department meeting', 'Approved');

  const insN = db.prepare('INSERT INTO notifications (title, message, time, read) VALUES (?, ?, ?, ?)');
  insN.run('Booking approved', 'Your request for Classroom 101 was approved.', 'Today · 9:15 AM', 0);
  insN.run('Equipment update', '3D Printer EQ-004 is marked as damaged.', 'Today · 8:40 AM', 0);
  insN.run('Booking reminder', 'Your project discussion starts at 10:00 AM.', 'Today · 8:00 AM', 0);

  db.prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?)').run(
    'FAC-101', 'Dr. Ramesh Kumar', 'ramesh.k@example.edu', 'Professor', 'Computer Science & Engineering', 'admin123'
  );

  db.prepare('INSERT INTO classroom_students (classroomId, semester, section, name, usn) VALUES (?, ?, ?, ?, ?)').run(
    'CR-101', 3, 'C', 'Sai Charan Reddy YS', '1VE25CS142'
  );
}

module.exports = db;