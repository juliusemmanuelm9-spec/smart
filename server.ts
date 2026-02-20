import express from "express";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";
import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const db = new Database("attendance.db");

// Initialize Database
db.exec(`
  DROP TABLE IF EXISTS attendance;
  DROP TABLE IF EXISTS attendance_sessions;
  DROP TABLE IF EXISTS enrollments;
  DROP TABLE IF EXISTS classes;
  DROP TABLE IF EXISTS courses;
  DROP TABLE IF EXISTS users;

  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    role TEXT CHECK(role IN ('student', 'lecturer', 'admin')) DEFAULT 'student',
    student_id TEXT,
    department TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE courses (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    code TEXT UNIQUE NOT NULL
  );

  CREATE TABLE classes (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    course_code TEXT NOT NULL,
    lecturer_id TEXT NOT NULL,
    lat REAL NOT NULL,
    lng REAL NOT NULL,
    radius REAL DEFAULT 20,
    building TEXT,
    room_number TEXT,
    schedule TEXT,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (lecturer_id) REFERENCES users(id)
  );

  CREATE TABLE enrollments (
    id TEXT PRIMARY KEY,
    student_id TEXT NOT NULL,
    class_id TEXT NOT NULL,
    enrolled_at TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(student_id, class_id),
    FOREIGN KEY (student_id) REFERENCES users(id),
    FOREIGN KEY (class_id) REFERENCES classes(id)
  );

  CREATE TABLE attendance_sessions (
    id TEXT PRIMARY KEY,
    class_id TEXT NOT NULL,
    started_at TEXT DEFAULT CURRENT_TIMESTAMP,
    ended_at TEXT,
    is_active INTEGER DEFAULT 1,
    verification_code TEXT NOT NULL,
    FOREIGN KEY (class_id) REFERENCES classes(id)
  );

  CREATE TABLE attendance (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    student_id TEXT NOT NULL,
    timestamp TEXT DEFAULT CURRENT_TIMESTAMP,
    method TEXT CHECK(method IN ('automatic', 'manual')) DEFAULT 'automatic',
    lat REAL,
    lng REAL,
    distance_meters REAL,
    FOREIGN KEY (session_id) REFERENCES attendance_sessions(id),
    FOREIGN KEY (student_id) REFERENCES users(id)
  );
`);

// Seed initial data
const insertUser = db.prepare("INSERT INTO users (id, name, email, password, role, student_id, department) VALUES (?, ?, ?, ?, ?, ?, ?)");
insertUser.run("1", "Dr. Thomas", "dr.thomas@demo.com", "password123", "lecturer", null, "Computer Science");
insertUser.run("2", "Julius Emmanuel", "julius@demo.com", "password123", "student", "IMC/CSS/2421930", "Computer Science");
insertUser.run("3", "Mussa Chrispin Majaliwa", "mussa@demo.com", "password123", "student", "IMC/CSS/2426336", "Computer Science");
insertUser.run("4", "Jackson Thomas Gervas", "jackson@demo.com", "password123", "student", "IMC/BIT/2424635", "Information Technology");
insertUser.run("5", "Fatima Juma", "fatima@demo.com", "password123", "student", "IMC/CSS/2411920", "Computer Science");
insertUser.run("6", "Michael Chen", "michael@demo.com", "password123", "student", "IMC/BIT/2428008", "Information Technology");
insertUser.run("7", "Grace Mwamba", "grace@demo.com", "password123", "student", "IMC/CSS/2411989", "Computer Science");
insertUser.run("8", "Admin User", "admin@demo.com", "password123", "admin", null, null);

// Also keep the old ones for compatibility if needed, or just redirect them
insertUser.run("l1", "Dr. Smith", "lecturer@uni.edu", "password123", "lecturer", null, "Computer Science");
insertUser.run("s1", "John Student", "student@uni.edu", "password123", "student", "STU001", "Computer Science");
insertUser.run("a1", "Admin User", "admin@uni.edu", "password123", "admin", null, null);

const insertCourse = db.prepare("INSERT INTO courses (id, name, code) VALUES (?, ?, ?)");
insertCourse.run("c1", "Data Structures and Algorithms", "CS201");
insertCourse.run("c2", "Introduction to Programming", "CS101");
insertCourse.run("c3", "Database Systems", "CS301");

const insertClass = db.prepare("INSERT INTO classes (id, name, course_code, lecturer_id, lat, lng, radius, building, room_number, schedule) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
insertClass.run("1", "Data Structures and Algorithms", "CS201", "1", -6.8167, 39.2833, 20, "Building B", "Computer Lab 2", "Mon/Wed/Fri 9:00-11:00 AM");
insertClass.run("2", "Introduction to Programming", "CS101", "1", -6.7924, 39.2083, 25, "Main Building", "Room 101", "Tue/Thu 10:00 AM-12:00 PM");
insertClass.run("3", "Database Systems", "CS301", "1", -6.8100, 39.2700, 20, "ICT Building", "Lab 3", "Mon/Wed 2:00-4:00 PM");

const insertEnrollment = db.prepare("INSERT INTO enrollments (id, student_id, class_id) VALUES (?, ?, ?)");
let eid = 1;
[
  [2,1],[2,2],[2,3],
  [3,1],[3,2],
  [4,1],[4,3],
  [5,2],[5,3],
  [6,1],[6,2],
  [7,1],[7,2],[7,3]
].forEach(([sid, cid]) => {
  insertEnrollment.run((eid++).toString(), sid.toString(), cid.toString());
});

const insertSession = db.prepare("INSERT INTO attendance_sessions (id, class_id, started_at, ended_at, is_active, verification_code) VALUES (?, ?, ?, ?, ?, ?)");
const now = new Date().toISOString();
const twoDaysAgo = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000).toISOString();
const fourDaysAgo = new Date(Date.now() - 4 * 24 * 60 * 60 * 1000).toISOString();

insertSession.run("1", "1", now, null, 1, "742856");
insertSession.run("2", "2", twoDaysAgo, new Date(Date.now() - 2 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString(), 0, "381920");
insertSession.run("3", "3", fourDaysAgo, new Date(Date.now() - 4 * 24 * 60 * 60 * 1000 + 2 * 60 * 60 * 1000).toISOString(), 0, "529174");

const insertAttendance = db.prepare("INSERT INTO attendance (id, session_id, student_id, timestamp, method, lat, lng, distance_meters) VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
let aid = 1;
insertAttendance.run((aid++).toString(), "1", "2", new Date(Date.now() - 10 * 60 * 1000).toISOString(), "automatic", -6.8165, 39.2831, 12.3);
insertAttendance.run((aid++).toString(), "1", "3", new Date(Date.now() - 8 * 60 * 1000).toISOString(), "automatic", -6.8168, 39.2835, 15.7);
insertAttendance.run((aid++).toString(), "1", "4", new Date(Date.now() - 5 * 60 * 1000).toISOString(), "manual", -6.8166, 39.2832, 18.1);
insertAttendance.run((aid++).toString(), "2", "2", twoDaysAgo, "automatic", -6.7922, 39.2081, 9.8);
insertAttendance.run((aid++).toString(), "2", "3", twoDaysAgo, "automatic", -6.7925, 39.2085, 14.2);
insertAttendance.run((aid++).toString(), "2", "5", twoDaysAgo, "manual", -6.7924, 39.2083, 0.0);
insertAttendance.run((aid++).toString(), "3", "2", fourDaysAgo, "automatic", -6.8099, 39.2698, 8.5);
insertAttendance.run((aid++).toString(), "3", "5", fourDaysAgo, "automatic", -6.8102, 39.2701, 11.3);
insertAttendance.run((aid++).toString(), "3", "7", fourDaysAgo, "manual", -6.8101, 39.2699, 16.7);

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ server });

  app.use(express.json());

  // API Routes
  app.get("/api/me", (req, res) => {
    const email = req.query.email as string || "student@uni.edu";
    const user = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    res.json(user);
  });

  app.get("/api/classes", (req, res) => {
    const lecturerId = req.query.lecturer_id as string;
    const classes = db.prepare(`
      SELECT cl.*, c.name as course_name, c.code as course_code
      FROM classes cl
      JOIN courses c ON cl.course_code = c.code
      WHERE cl.lecturer_id = ?
    `).all(lecturerId);
    res.json(classes);
  });

  app.post("/api/classes", (req, res) => {
    const { name, course_code, lecturer_id, latitude, longitude, radius, building, room, schedule } = req.body;
    
    // Ensure course exists or create it
    let course = db.prepare("SELECT id FROM courses WHERE code = ?").get(course_code) as any;
    if (!course) {
      const courseId = `c_${Date.now()}`;
      db.prepare("INSERT INTO courses (id, name, code) VALUES (?, ?, ?)").run(courseId, name, course_code);
    }

    const classId = `cl_${Date.now()}`;
    db.prepare(`
      INSERT INTO classes (id, name, course_code, lecturer_id, lat, lng, radius, building, room_number, schedule)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(classId, name, course_code, lecturer_id, latitude, longitude, radius, building, room, schedule);
    
    res.json({ success: true });
  });

  app.get("/api/sessions/active", (req, res) => {
    const lecturerId = req.query.lecturer_id as string;
    const sessions = db.prepare(`
      SELECT s.*, c.name as class_name, c.course_code,
             (SELECT COUNT(*) FROM attendance r WHERE r.session_id=s.id) AS present
      FROM attendance_sessions s
      JOIN classes c ON c.id=s.class_id
      WHERE c.lecturer_id=? AND s.is_active=1
    `).all(lecturerId);
    res.json(sessions);
  });

  app.post("/api/sessions/start", (req, res) => {
    const { class_id } = req.body;
    const code = Math.floor(100000 + Math.random() * 900000).toString();
    const sessionId = `s_${Date.now()}`;
    db.prepare("INSERT INTO attendance_sessions (id, class_id, verification_code, started_at) VALUES (?, ?, ?, ?)")
      .run(sessionId, class_id, code, new Date().toISOString());
    res.json({ success: true, sessionId, code });
  });

  app.post("/api/sessions/stop", (req, res) => {
    const { session_id } = req.body;
    db.prepare("UPDATE attendance_sessions SET is_active=0, ended_at=? WHERE id=?")
      .run(new Date().toISOString(), session_id);
    res.json({ success: true });
  });

  app.get("/api/classes/active", (req, res) => {
    const sessions = db.prepare(`
      SELECT s.id as session_id, s.verification_code, cl.*, cl.name as course_name, cl.course_code, u.name as lecturer_name
      FROM attendance_sessions s
      JOIN classes cl ON s.class_id = cl.id
      JOIN users u ON cl.lecturer_id = u.id
      WHERE s.is_active = 1
    `).all();
    res.json(sessions);
  });

  app.post("/api/attendance", (req, res) => {
    const { session_id, student_id, lat, lng } = req.body;
    
    const session = db.prepare("SELECT class_id FROM attendance_sessions WHERE id = ?").get(session_id) as any;
    if (!session) return res.status(404).json({ error: "Session not found" });

    const classData = db.prepare("SELECT * FROM classes WHERE id = ?").get(session.class_id) as any;
    
    const dist = Math.sqrt(Math.pow(lat - classData.lat, 2) + Math.pow(lng - classData.lng, 2)) * 111320;
    
    const id = `att_${Date.now()}`;
    db.prepare("INSERT INTO attendance (id, session_id, student_id, timestamp, distance_meters) VALUES (?, ?, ?, ?, ?)")
      .run(id, session_id, student_id, new Date().toISOString(), dist);
    
    const student = db.prepare("SELECT name FROM users WHERE id = ?").get(student_id) as any;
    if (student) {
      broadcast({ type: "ATTENDANCE_MARKED", session_id, student_name: student.name, timestamp: new Date().toISOString() });
    }

    res.json({ success: true });
  });

  app.get("/api/attendance/recent", (req, res) => {
    const lecturerId = req.query.lecturer_id as string;
    const records = db.prepare(`
      SELECT a.*, u.name AS student_name, u.id AS student_id,
             c.name AS class_name, c.course_code
      FROM attendance a
      JOIN users u ON u.id=a.student_id
      JOIN attendance_sessions s ON s.id=a.session_id
      JOIN classes c ON c.id=s.class_id
      WHERE c.lecturer_id=?
      ORDER BY a.timestamp DESC LIMIT 10
    `).all(lecturerId);
    res.json(records);
  });

  app.get("/api/attendance/session/:session_id", (req, res) => {
    const records = db.prepare(`
      SELECT a.*, u.name as student_name
      FROM attendance a
      JOIN users u ON a.student_id = u.id
      WHERE a.session_id = ?
    `).all(req.params.session_id);
    res.json(records);
  });

  app.get("/api/stats/lecturer/:id", (req, res) => {
    const totalStudents = db.prepare(`
      SELECT COUNT(DISTINCT student_id) as count FROM attendance a
      JOIN attendance_sessions s ON s.id = a.session_id
      JOIN classes c ON c.id = s.class_id
      WHERE c.lecturer_id = ?
    `).get(req.params.id) as any;

    const totalSessions = db.prepare(`
      SELECT COUNT(*) as count FROM attendance_sessions s
      JOIN classes c ON c.id = s.class_id
      WHERE c.lecturer_id = ?
    `).get(req.params.id) as any;

    const totalClasses = db.prepare(`
      SELECT COUNT(*) as count FROM classes WHERE lecturer_id = ?
    `).get(req.params.id) as any;

    res.json({
      totalStudents: totalStudents.count,
      totalSessions: totalSessions.count,
      totalClasses: totalClasses.count
    });
  });

  app.get("/api/stats/student/:id", (req, res) => {
    const stats = db.prepare(`
      SELECT c.name, COUNT(a.id) as attended
      FROM courses c
      LEFT JOIN classes cl ON cl.course_code = c.code
      LEFT JOIN attendance_sessions s ON s.class_id = cl.id
      LEFT JOIN attendance a ON a.session_id = s.id AND a.student_id = ?
      GROUP BY c.id
    `).all(req.params.id);
    res.json(stats);
  });

  app.post("/api/classes/:id/location", (req, res) => {
    const { lat, lng, radius } = req.body;
    db.prepare("UPDATE classes SET lat = ?, lng = ?, radius = ? WHERE id = ?").run(lat, lng, radius, req.params.id);
    res.json({ success: true });
  });

  // WebSocket handling
  const clients = new Set<WebSocket>();
  wss.on("connection", (ws) => {
    clients.add(ws);
    ws.on("close", () => clients.delete(ws));
  });

  function broadcast(data: any) {
    const msg = JSON.stringify(data);
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(msg);
      }
    });
  }

  // Vite integration
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(__dirname, "dist")));
    app.get("*", (req, res) => {
      res.sendFile(path.join(__dirname, "dist", "index.html"));
    });
  }

  const PORT = 3000;
  server.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
