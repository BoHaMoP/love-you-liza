const express = require("express");
const Database = require("better-sqlite3");
const fs = require("fs");
const path = require("path");

const PORT = Number(process.env.TASKS_PORT || 8787);
const HOST = process.env.TASKS_HOST || "0.0.0.0";
const API_KEY = process.env.TASKS_API_KEY;
const DATA_DIR = process.env.TASKS_DATA_DIR || path.join(__dirname, "data");
const DB_PATH = path.join(DATA_DIR, "tasks.sqlite");
const BACKUP_DIR = path.join(DATA_DIR, "backups");

if (!API_KEY || API_KEY.length < 32) {
  console.error("Set TASKS_API_KEY to a random secret of at least 32 characters.");
  process.exit(1);
}

fs.mkdirSync(BACKUP_DIR, { recursive: true });
const db = new Database(DB_PATH);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
db.exec(`
  CREATE TABLE IF NOT EXISTS tasks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    text TEXT NOT NULL CHECK(length(text) BETWEEN 1 AND 500),
    creator_id TEXT NOT NULL,
    creator_name TEXT NOT NULL,
    assignee_id TEXT NOT NULL,
    assignee_name TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

const app = express();
app.use(express.json({ limit: "16kb" }));

app.get("/health", (_req, res) => res.json({ ok: true }));

app.use((req, res, next) => {
  const supplied = req.get("X-Tasks-Key") || "";
  if (supplied.length !== API_KEY.length ||
      !require("crypto").timingSafeEqual(Buffer.from(supplied), Buffer.from(API_KEY))) {
    return res.status(401).json({ error: "unauthorized" });
  }
  next();
});

async function backupDatabase() {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const destination = path.join(BACKUP_DIR, `tasks-${stamp}.sqlite`);
  await db.backup(destination);
  const backups = fs.readdirSync(BACKUP_DIR)
    .filter(name => name.endsWith(".sqlite"))
    .sort()
    .reverse();
  for (const old of backups.slice(20)) fs.unlinkSync(path.join(BACKUP_DIR, old));
}

app.get("/tasks", (req, res) => {
  const assigneeId = String(req.query.assignee_id || "");
  if (!["2018997626", "476515161"].includes(assigneeId)) {
    return res.status(400).json({ error: "invalid_assignee" });
  }
  const tasks = db.prepare(
    "SELECT id, text, creator_id, creator_name, assignee_id, assignee_name, created_at FROM tasks WHERE assignee_id = ? ORDER BY id ASC"
  ).all(assigneeId);
  res.json({ tasks });
});

app.post("/tasks", async (req, res) => {
  const { text, creator_id, creator_name, assignee_id, assignee_name } = req.body || {};
  const allowed = ["2018997626", "476515161"];
  if (!allowed.includes(String(creator_id)) ||
      !allowed.includes(String(assignee_id)) ||
      String(creator_id) === String(assignee_id)) {
    return res.status(400).json({ error: "invalid_participants" });
  }
  const cleanText = String(text || "").trim();
  if (!cleanText || cleanText.length > 500) {
    return res.status(400).json({ error: "invalid_text" });
  }
  const result = db.prepare(
    "INSERT INTO tasks (text, creator_id, creator_name, assignee_id, assignee_name) VALUES (?, ?, ?, ?, ?)"
  ).run(cleanText, String(creator_id), String(creator_name || "Участник").slice(0, 40),
    String(assignee_id), String(assignee_name || "Участник").slice(0, 40));
  await backupDatabase();
  const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(result.lastInsertRowid);
  res.status(201).json({ task });
});

app.delete("/tasks/:id", async (req, res) => {
  const id = Number(req.params.id);
  const actorId = String(req.body?.actor_id || "");
  if (!Number.isSafeInteger(id) || id < 1 ||
      !["2018997626", "476515161"].includes(actorId)) {
    return res.status(400).json({ error: "invalid_request" });
  }
  const task = db.prepare("SELECT * FROM tasks WHERE id = ?").get(id);
  if (!task) return res.status(404).json({ error: "not_found" });
  if (task.assignee_id !== actorId) return res.status(403).json({ error: "not_assignee" });
  db.prepare("DELETE FROM tasks WHERE id = ?").run(id);
  await backupDatabase();
  res.json({ deleted: true, task });
});

app.listen(PORT, HOST, () => {
  console.log(`Task API listening on ${HOST}:${PORT}`);
  console.log(`SQLite database: ${DB_PATH}`);
});
