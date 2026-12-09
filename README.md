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

**Campulse** is a unified, role-based academic portal serving students, instructors, and administrators at **Northern University of Business & Technology Khulna (NUBTK)**. It consolidates fragmented campus workflows—real-time attendance tracking, AI lecture summarization, LaTeX resume generation, and administrative guidance—into one cohesive full-stack web application.

### Core Capabilities

1. **Role-Based Authentication & Access Control (JWT + RBAC)**
   Secure bcrypt + JWT authentication with Google OAuth 2.0 support, server-side logout revocation (`token_version`), protected routes, and dedicated portals for Students, Instructors, and Administrators.

2. **Real-Time WebSocket Attendance Engine**
   Instructor-hosted time-bound attendance windows over Socket.io with copyable verification tokens, duplicate-proof student check-ins, and live streaming classroom rosters.

3. **Visual Activity & Attendance Heatmaps**
   Circular attendance rings, 12-week contribution heatmaps, cohort session bar charts, and NUBTK 75% exam-eligibility indicators.

4. **AI Study Hub (Intelligent Lecture Summarizer)**
   Upload `.pdf`, `.pptx`, `.txt`, or `.md` lecture slides to automatically extract condensed study notes, key definitions, mathematical formulas, and core concepts.

5. **AI & Manual LaTeX Resume Studio**
   Guided academic resume builder and raw `.tex` source editor with live A4 preview, `422` syntax error diagnostics, and downloadable compiled PDFs.

6. **Grounded Campus Administrative Assistant**
   Conversational virtual assistant grounded in the NUBTK institutional knowledge base (accessible both as a full-page AI view and as a floating slide-over drawer across the app).

---

## Technology Stack

| Layer | Technologies | Purpose |
|-------|--------------|---------|
| **Frontend** | React 19, Vite 6, Tailwind CSS v4, React Router v7, Axios, Socket.io Client, Lucide Icons | Editorial component-driven UI, RBAC routing, responsive Desktop/Tablet/Mobile layout, live WebSocket updates |
| **Backend** | Node.js, Express.js, Socket.io | Modular REST APIs, real-time attendance rooms, unified static SPA serving |
| **Database** | PostgreSQL (Hosted on Supabase) | 9 normalized relational tables with UUID keys, constraints, triggers, and indexes |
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
│   │   ├── pages/public/            # LandingPage, LoginPage, RegisterPage, UnauthorizedPage
│   │   ├── pages/shared/            # ProfilePage, AssistantPage
│   │   ├── pages/student/           # StudentOverviewPage, StudentAttendancePage, StudentStudyHubPage, StudentResumeStudioPage
│   │   ├── pages/instructor/        # InstructorOverviewPage, InstructorLiveSessionsPage, InstructorCoursesPage, InstructorAnalyticsPage
│   │   ├── pages/admin/             # AdminOverviewPage, AdminPeoplePage, AdminCoursesPage, AdminSystemPage
│   │   ├── services/                # api.js (Axios + 24 endpoint wrappers), socket.js (Socket.io client)
│   │   └── utils/                   # validation.js, format.js
│   ├── .env.example
│   ├── vite.config.js
│   └── package.json
├── backend/                         # Node.js + Express + Socket.io REST & WebSocket API
│   ├── src/                         # config, controllers, middleware, routes, sockets, utils, app.js, server.js
│   ├── scripts/                     # migrate.js, seed.js, test-api.js
│   ├── .env.example
│   └── package.json
├── database/
│   ├── schema.sql                   # PostgreSQL DDL (9 tables, enums, constraints, indexes, triggers)
│   └── seed.sql                     # Initial NUBTK campus knowledge base seed data
├── screenshots/                     # Live Desktop & Mobile UI screenshots (15 captures)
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
# Fill in your Supabase DATABASE_URL, DIRECT_URL, and JWT_SECRET in backend/.env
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
| Auth | `POST` | `/api/auth/register`, `/api/auth/login`, `/api/auth/google` | Public |
| Auth | `POST` / `GET` | `/api/auth/logout`, `/api/auth/me` | Authenticated |
| Users | `GET` / `PUT` | `/api/users/profile` | Authenticated |
| Courses | `GET` / `POST` | `/api/courses`, `/api/courses/:courseId/enroll`, `/api/courses/:courseId/students` | Auth / Role-based |
| Attendance | `POST` / `PATCH` / `GET` | `/api/attendance/sessions`, `/active`, `/:id/close`, `/checkin`, `/heatmap/:courseId` | Role-based + Socket.io |
| CV Builder | `POST` / `GET` / `PUT` / `DELETE` | `/api/cv/generate`, `/api/cv/compile`, `/api/cv`, `/api/cv/:id` | Student |
| Summarizer | `POST` / `GET` / `DELETE` | `/api/summarizer/upload`, `/api/summarizer/history`, `/api/summarizer/:id` | Authenticated |
| Assistant | `POST` / `GET` | `/api/assistant/chat`, `/api/assistant/history` | Authenticated |
| Admin | `GET` / `POST` / `PATCH` / `DELETE` | `/api/admin/knowledge`, `/api/admin/users`, `/api/admin/users/:id/role`, `/api/admin/stats` | Admin |

---

## UI Preview

| Home / Landing Page | Student Dashboard |
| :---: | :---: |
| ![Home Page](screenshots/01-home-landing-desktop.png) | ![Student Dashboard](screenshots/04-student-dashboard-desktop.png) |

| Instructor Dashboard | Admin Overview |
| :---: | :---: |
| ![Instructor Dashboard](screenshots/10-instructor-dashboard-desktop.png) | ![Admin Dashboard](screenshots/12-admin-dashboard-desktop.png) |

---

## License

This project is developed for academic purposes as part of CSE 4104 – Software Development III.
