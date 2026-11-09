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

**Campulse** is a unified, role-based academic portal that serves students, instructors, and administrators. It brings together tools that are usually scattered across paper processes and third-party services, and uses AI to make everyday academic tasks faster.

### Problem

University students and faculty face fragmented workflows in daily academic life:

- Students lack accessible tools to quickly produce industry-standard resumes for competitive internships.
- Students struggle to condense dense slide decks during exam preparation.
- Newcomers get disoriented navigating sprawling departmental administrations.
- Instructors lose lecture minutes to manual, paper-based roll calls and proxy attendance.

Generic LMS platforms mostly host documents passively, paper and static-form attendance is slow and easy to game, external resume builders often paywall LaTeX formatting, and campus websites are static and hard to search for urgent procedural questions.

### Solution

Campulse replaces these siloed tools with one centralized ecosystem:

- **Attendance** moves from an error-prone manual ledger to authenticated, real-time database logging over WebSockets.
- **Campus queries** shift from waiting in line at administrative offices to instant answers from an AI assistant.
- **Exam preparation** shifts from manual note transcription to AI-accelerated key-concept extraction.
- **Resume creation** requires no LaTeX expertise, since AI maps profile data into clean, compiled LaTeX templates.

### Expected Outcomes

- **Students:** internship-ready resumes with zero LaTeX knowledge, concise slide summaries for rapid exam review, real-time personal attendance tracking, and 24/7 administrative guidance.
- **Faculty:** 5–10 minutes of recovered teaching time per lecture by replacing manual roll calls with instant automated verification, plus transparent attendance visualization.
- **AI benefits:** far less time spent on document drafting and summarization, no formatting errors in CV preparation, and instant, accurate guidance on institutional rules.

---

## Proposed Features

1. **Role-Based Authentication & Access Control**
   Secure JWT-based authentication with distinct permissions and dashboards for students, instructors, and administrators.

2. **AI-Assisted & Manual LaTeX CV Builder**
   A dual-input module: auto-generate clean, LaTeX-compiled resumes with AI, or manually edit structured forms with a real-time preview. Output is downloadable as PDF.

3. **Real-Time Socket-Based Attendance Tracker**
   An instructor-hosted session over WebSockets that enables instantaneous, proxy-resistant check-ins from authenticated student clients.

4. **Visual Activity & Attendance Heatmaps**
   Interactive, contribution-style heatmaps showing session attendance, trends, and participation rates for individual students and entire course cohorts.

5. **Intelligent Lecture Summarizer & Concept Extractor**
   A document parser that processes uploaded lecture slides/PDFs to highlight key formulas, core definitions, and condensed study summaries.

6. **Campus Administrative & Navigation Assistant**
   A conversational agent that answers questions about campus locations, administrative procedures, academic calendars, and portal features.

---

## Technology Stack

| Layer | Technologies | Purpose |
|-------|--------------|---------|
| **Frontend** | React.js, Tailwind CSS | Component-driven UI, state management, modern responsive layout |
| **Backend** | Node.js, Express.js | REST API endpoints, business logic, authentication handling |
| **Real-Time** | Socket.io / native WebSockets | Low-latency bidirectional communication for live attendance |
| **Database** | PostgreSQL | Relational schema for student profiles, course enrollments, role-based permissions, and attendance logs |
| **AI / LLM** | OpenRouter & Hugging Face Inference APIs | Document summarization, LaTeX generation, and conversational retrieval |
| **LaTeX Pipeline** | Node.js LaTeX engine or headless compiler | Rendering `.tex` source into downloadable PDFs |
| **Deployment** | Vercel (app), Supabase (database) | Hosting and managed PostgreSQL |

---

## License

This project is developed for academic purposes as part of CSE 4104 – Software Development III.