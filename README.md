# Campulse: Smart University Management System

## Team Information

| Role | Name | ID | Assigned Technical Role | Section |
|------|------|----|-------------------------|---------|
| Team Leader | Md Sabbir Hossain | 11230321374 | Backend (Node.js / Express) | 7E |
| Member 1 | Sajib Das | 11230321380 | Frontend Development (React/Next.js) | 7E |
| Member 2 | Arpita Mallick | 11230321429 | AI (OpenRouter / Hugging Face) | 7E |
| Member 3 | Mir Mashrafi Hossain Sahil | 11230321220 | Database (PostgreSQL) | 7A |

---

## Project Description

**Campulse** is a unified, role-based academic portal serving students, instructors, and administrators at **Northern University of Business & Technology Khulna (NUBTK)**. It consolidates fragmented campus workflows—anti-proxy classroom attendance, semester result publishing, AI lecture summarization, LaTeX resume generation, and administrative guidance—into one cohesive full-stack web application.

### Core Capabilities

1. **Role-Based Authentication, Real Google OAuth 2.0 & Student Onboarding**
   Secure bcrypt + JWT authentication, real Google Identity Services (GIS) OAuth 2.0, automatic post-Google-login student academic onboarding (Student ID, Department, Section, Semester), server-side logout revocation (`token_version`), and RBAC workspaces for Students, Instructors, and Administrators.

2. **Anti-Proxy Local-Only WebRTC P2P Attendance & Sustained Presence Timer**
   Instructor-hosted device sessions over Socket.io + Zero-STUN (`iceServers: []`, `typ host`-only) local-LAN WebRTC DataChannels with server-generated per-student challenge nonces. Students on the same classroom Wi-Fi/hotspot must stay connected for the instructor's required timestamp (e.g., 15s–120s) to be automatically marked `Present`; remote home connections are blocked at `0s`.

3. **Instructor Semester Result Posting & Official Student Transcript**
   Instructors publish end-of-semester course grades (NUBTK 4.00 scale) bound strictly to each student's `university_id`. The backend automatically calculates cumulative CGPA, semester GPA, and academic standing; students view a read-only official transcript on their profile.

4. **Visual Activity & Attendance Heatmaps**
   Circular attendance rings, 12-week contribution heatmaps, cohort session bar charts, and NUBTK 75% exam-eligibility indicators.

5. **AI Study Hub (Intelligent Lecture Summarizer)**
   Upload `.pdf`, `.pptx`, `.txt`, or `.md` lecture slides to automatically extract condensed study notes, key definitions, mathematical formulas, and core concepts.

6. **AI & Manual LaTeX Resume Studio**
   Guided academic resume builder and raw `.tex` source editor with live A4 preview, `422` syntax error diagnostics, and downloadable compiled PDFs.

7. **Grounded Campus Administrative Assistant & Scalable Admin Console**
   Conversational virtual assistant grounded in the NUBTK knowledge base, paired with an Admin panel featuring live system telemetry, RBAC role control, Search-by-Student-ID course enrollment, and Knowledge Base CRUD.

---

## Technology Stack

| Layer | Technologies | Purpose |
|-------|--------------|---------|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router v7, Axios, Socket.io Client, WebRTC DataChannel, Google GIS | Editorial component-driven UI, RBAC routing, responsive Desktop/Tablet/Mobile layout, local P2P device pairing |
| **Backend** | Node.js, Express.js, Socket.io | Modular REST APIs, WebRTC P2P signaling & presence verification, unified static SPA serving |
| **Database** | PostgreSQL (Hosted on Supabase) | 10 normalized relational tables (including `semester_results`) with UUID keys, constraints, triggers, and indexes |
| **AI / LLM** | OpenRouter & Hugging Face Inference APIs (+ deterministic fallbacks) | Lecture summarization, LaTeX CV generation, and grounded campus Q&A |
| **LaTeX Pipeline** | Node.js LaTeX validator + PDFKit compiler | Syntax validation and downloadable PDF resume compilation |

---

## Repository Structure

```text
.
├── frontend/                        # React 19 + Vite 6 + Tailwind CSS v4 Frontend
│   ├── src/
│   │   ├── components/layout/       # AppShell (Sidebar + Mobile Bottom Nav), ProtectedRoute, CampusAssistantDrawer
│   │   ├── components/ui/           # BrandLogo, FormField, ConfirmDialog, ToastContainer, LoadingState, Visualizations
│   │   ├── context/                 # AuthContext (JWT + Socket.io), ToastContext (Toasts + Confirm Dialogs)
│   │   ├── pages/public/            # LandingPage, LoginPage (Google GIS), RegisterPage, UnauthorizedPage
│   │   ├── pages/shared/            # CompleteProfilePage (Onboarding), ProfilePage (+ Transcript), AssistantPage
│   │   ├── pages/student/           # StudentOverviewPage, StudentAttendancePage, StudentStudyHubPage, StudentResumeStudioPage
│   │   ├── pages/instructor/        # InstructorOverviewPage, InstructorLiveSessionsPage, InstructorCoursesPage, InstructorAnalyticsPage
│   │   ├── pages/admin/             # AdminOverviewPage, AdminPeoplePage, AdminCoursesPage, AdminSystemPage
│   │   ├── services/                # api.js (Axios wrappers), socket.js (Socket.io), webrtcPresence.js (Local-Only P2P)
│   │   └── utils/                   # validation.js, format.js
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── backend/                         # Node.js + Express + Socket.io REST & WebSocket API
│   ├── src/                         # config, controllers (+ result.controller.js), middleware, routes, sockets, utils (+ presenceStore.js)
│   ├── scripts/                     # migrate.js, seed.js, test-api.js
│   ├── .env.example
│   └── package.json
├── database/
│   ├── schema.sql                   # PostgreSQL DDL (10 tables incl. semester_results, enums, constraints, indexes, triggers)
│   └── seed.sql                     # Initial NUBTK campus knowledge base seed data
├── screenshots/                     # Live Desktop & Mobile UI screenshots (17 captures)
├── documentation/
│   ├── CSE4104-7E-T01_FrontendProgress.pdf
│   ├── CSE4104-7E-T01_UI_Screenshots.pdf
│   ├── CSE4104-7E-T01_BackendProgress.pdf
│   ├── CSE4104-7E-T01_DatabaseDesign.pdf
│   └── screenshots/
├── postman/
│   └── CSE4104-7E-T01_APICollection.json
├── scripts/
│   └── dev.js                       # Unified full-stack development launcher
├── package.json                     # Root scripts: install:all, dev, build, start, start:unified, test:api
└── README.md
```

---

## Full-Stack Quick Start (Unified)

### 1. Configure Environment
```bash
cp backend/.env.example backend/.env
# Fill in your Supabase DATABASE_URL, DIRECT_URL, JWT_SECRET, and optional GOOGLE_CLIENT_ID in backend/.env
```

### 2. Install Dependencies & Seed Database
```bash
npm run install:all
npm run db:migrate     # Apply database/schema.sql to PostgreSQL
npm run db:seed        # Seed demo users, courses, enrollments, attendance & knowledge base
```

### 3. Run Both Frontend & Backend Together

**Option A — Unified Single-Server Mode (One Port: `http://localhost:5000`)**
```bash
npm run start:unified
# Builds frontend/dist and serves both the React UI and Express + Socket.io API at http://localhost:5000
```

**Option B — Development Mode with Hot Reload (One Terminal)**
```bash
npm run dev
# Launches Backend (:5000) and Vite Frontend (:5173 with automatic /api & /socket.io proxy) together
```

### 4. Seeded Demo Accounts (Password: `Campulse@2026`)
| Role | Name | Email |
|------|------|-------|
| **Student** | Md Sabbir Hossain | `sabbir@campulse.edu.bd` |
| **Instructor** | Dr. Samira Rahman | `samira.rahman@campulse.edu.bd` |
| **Admin** | Nadia Alam | `admin@campulse.edu.bd` |

---

## Core API Endpoints Integrated

| Module | Method | Endpoint | Access |
| :--- | :--- | :--- | :--- |
| Health | `GET` | `/api/health` | Public |
| Auth | `GET` / `POST` | `/api/auth/config`, `/register`, `/login`, `/google`, `/logout`, `/me` | Public / Auth |
| Profile & Results | `GET` / `PUT` | `/api/users/profile`, `/api/users/results` | Authenticated |
| Courses & Grading | `GET` / `POST` | `/api/courses`, `/:id/enroll`, `/:id/students`, `/:id/results` | Auth / Role-based |
| Local P2P Attendance | `POST` / `PATCH` / `GET` | `/api/attendance/sessions`, `/active`, `/:id/close`, `/heatmap/:courseId` + Socket.io/WebRTC P2P | Role-based |
| CV Builder | `POST` / `GET` / `PUT` / `DELETE` | `/api/cv/generate`, `/api/cv/compile`, `/api/cv`, `/api/cv/:id` | Student |
| Summarizer | `POST` / `GET` / `DELETE` | `/api/summarizer/upload`, `/api/summarizer/history`, `/api/summarizer/:id` | Authenticated |
| Assistant | `POST` / `GET` | `/api/assistant/chat`, `/api/assistant/history` | Authenticated |
| Admin | `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/knowledge`, `/api/admin/users`, `/api/admin/users/:id/role`, `/api/admin/users/:id/result`, `/api/admin/stats` | Admin |

---

## UI Preview

| Home / Landing Page | Student Dashboard |
| :---: | :---: |
| ![Home Page](screenshots/01-home-landing-desktop.png) | ![Student Dashboard](screenshots/04-student-dashboard-desktop.png) |

| Instructor P2P Host & Grading | Admin Course Registry (Search by ID) |
| :---: | :---: |
| ![Instructor Grading](screenshots/12-instructor-courses-grading-desktop.png) | ![Admin Course Registry](screenshots/14-admin-course-registry-search-desktop.png) |

---

## License

This project is developed for academic purposes as part of CSE 4104 – Software Development III.
