import { DatabaseSync } from "node:sqlite";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.join(here, "../data");
fs.mkdirSync(dataDir, { recursive: true });

// Node.js 24 includes SQLite, so no separate native addon or C++ build tools are needed.
export const db = new DatabaseSync(path.join(dataDir, "civicfix.db"));

db.exec(`
CREATE TABLE IF NOT EXISTS users (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 name TEXT NOT NULL,
 email TEXT NOT NULL UNIQUE,
 password TEXT NOT NULL,
 role TEXT NOT NULL CHECK(role IN ('citizen','admin','staff')),
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS complaints (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 complaint_code TEXT UNIQUE NOT NULL,
 citizen_id INTEGER NOT NULL,
 category TEXT NOT NULL,
 title TEXT NOT NULL,
 description TEXT NOT NULL,
 address TEXT NOT NULL,
 latitude REAL,
 longitude REAL,
 photo TEXT,
 status TEXT NOT NULL DEFAULT 'Submitted',
 priority TEXT NOT NULL DEFAULT 'Normal',
 assigned_staff_id INTEGER,
 rejection_reason TEXT,
 resolution_note TEXT,
 resolution_photo TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(citizen_id) REFERENCES users(id),
 FOREIGN KEY(assigned_staff_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS updates (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 complaint_id INTEGER NOT NULL,
 user_id INTEGER NOT NULL,
 status TEXT NOT NULL,
 note TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP,
 FOREIGN KEY(complaint_id) REFERENCES complaints(id),
 FOREIGN KEY(user_id) REFERENCES users(id)
);
CREATE TABLE IF NOT EXISTS feedback (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 complaint_id INTEGER NOT NULL UNIQUE,
 citizen_id INTEGER NOT NULL,
 rating INTEGER NOT NULL CHECK(rating BETWEEN 1 AND 5),
 comment TEXT,
 created_at TEXT DEFAULT CURRENT_TIMESTAMP
);
`);

const count = db.prepare("SELECT COUNT(*) AS n FROM users").get().n;
if (!count) {
  const insert = db.prepare("INSERT INTO users(name,email,password,role) VALUES(?,?,?,?)");
  insert.run("CivicFix Administrator","admin@civicfix.demo",bcrypt.hashSync("Admin123!",10),"admin");
  insert.run("Field Staff","staff@civicfix.demo",bcrypt.hashSync("Staff123!",10),"staff");
  insert.run("Demo Citizen","citizen@civicfix.demo",bcrypt.hashSync("Citizen123!",10),"citizen");
}
