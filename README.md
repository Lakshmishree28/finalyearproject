# CivicFix – Community Issue Reporting & Resolution Management

A full-stack final-year project MVP built with React + Vite, Node.js 24 built-in SQLite and Express.

## Features
- Citizen, Admin and Staff roles
- Registration and login with bcrypt password hashing and JWT
- Citizen complaint submission and tracking
- Complaint ID generation
- Admin complaint review, rejection, and staff assignment
- Staff task progress updates and resolution notes
- Citizen feedback
- Dashboard summaries
- SQLite persistence and local photo uploads

## Requirements
- Node.js 24 or newer (uses the built-in node:sqlite module)
- npm

## Run locally
1. Open this folder in VS Code.
2. Open Terminal in the project root.
3. Install dependencies:
   ```bash
   npm run install:all
   ```
4. Start both applications:
   ```bash
   npm run dev
   ```
5. Open the Vite URL shown in the terminal (normally http://localhost:5173).

The API runs on http://localhost:5000. SQLite database is created automatically at `server/data/civicfix.db` using Node.js built-in SQLite (no Visual Studio C++ build tools required).

## Demo accounts
The backend seeds these accounts on first run (change passwords before any real deployment):
- Admin: `admin@civicfix.demo` / `Admin123!`
- Staff: `staff@civicfix.demo` / `Staff123!`
- Citizen: `citizen@civicfix.demo` / `Citizen123!`

You can also register a new citizen account.

## Important limitations
This is a demonstrable MVP, not a production government system. It uses a local SQLite database and local uploads. For online deployment, use managed persistent storage/database and private environment variables. Add email notifications, map/geocoding, rate limiting, stronger audit logging, and production security review before real-world use.

## GitHub
Create an empty GitHub repository, then run:
```bash
git init
git add .
git commit -m "Initial CivicFix MVP"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```
Do not commit `.env`, database files, uploads containing personal information, or secrets.
