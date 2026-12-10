-- ============================================================================
-- Campulse: Smart University Management System
-- PostgreSQL Database Schema (Supabase Compatible)
-- Course: CSE 4104 - Software Development III | Team: CSE4104-7E-T01
-- ============================================================================

-- Enable UUID generation extension
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================================
-- ENUM TYPES
-- ============================================================================
DO $$ BEGIN
    CREATE TYPE user_role AS ENUM ('student', 'instructor', 'admin');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE session_status AS ENUM ('active', 'closed');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE attendance_status AS ENUM ('present', 'late', 'absent');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE chat_sender AS ENUM ('user', 'assistant');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ============================================================================
-- HELPER TRIGGER FUNCTION FOR updated_at
-- ============================================================================
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ============================================================================
-- TABLE 1: users
-- Stores students, instructors, and administrators with RBAC & auth credentials
-- ============================================================================
CREATE TABLE IF NOT EXISTS users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    google_id VARCHAR(255) UNIQUE,
    university_id VARCHAR(50) UNIQUE,
    full_name VARCHAR(150) NOT NULL CHECK (char_length(trim(full_name)) >= 2),
    email VARCHAR(255) UNIQUE NOT NULL CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
    password_hash TEXT,
    avatar_url TEXT,
    role user_role NOT NULL DEFAULT 'student',
    department VARCHAR(100),
    section VARCHAR(20),
    semester VARCHAR(30),
    profile_metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    token_version INTEGER NOT NULL DEFAULT 1,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT chk_user_auth_method CHECK (password_hash IS NOT NULL OR google_id IS NOT NULL)
);

DROP TRIGGER IF EXISTS trg_users_updated_at ON users;
CREATE TRIGGER trg_users_updated_at
    BEFORE UPDATE ON users
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- TABLE 2: courses
-- Stores university courses assigned to instructors per semester/section
-- ============================================================================
CREATE TABLE IF NOT EXISTS courses (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_code VARCHAR(30) UNIQUE NOT NULL CHECK (char_length(trim(course_code)) >= 3),
    course_title VARCHAR(200) NOT NULL CHECK (char_length(trim(course_title)) >= 3),
    instructor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    semester VARCHAR(50) NOT NULL,
    section VARCHAR(20) NOT NULL,
    department VARCHAR(100) NOT NULL DEFAULT 'CSE',
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- TABLE 3: enrollments
-- Many-to-many junction linking students to courses
-- ============================================================================
CREATE TABLE IF NOT EXISTS enrollments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_enrollments_student_course UNIQUE (student_id, course_id)
);

-- ============================================================================
-- TABLE 4: attendance_sessions
-- Real-time WebSocket attendance sessions hosted by instructors
-- ============================================================================
CREATE TABLE IF NOT EXISTS attendance_sessions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    instructor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    session_token VARCHAR(128) UNIQUE NOT NULL,
    status session_status NOT NULL DEFAULT 'active',
    started_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    expires_at TIMESTAMPTZ NOT NULL,
    closed_at TIMESTAMPTZ,
    CONSTRAINT chk_session_expiry CHECK (expires_at > started_at)
);

-- ============================================================================
-- TABLE 5: attendance_logs
-- Individual verified student check-ins (duplicate-proof per session)
-- ============================================================================
CREATE TABLE IF NOT EXISTS attendance_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    session_id UUID NOT NULL REFERENCES attendance_sessions(id) ON DELETE CASCADE,
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    status attendance_status NOT NULL DEFAULT 'present',
    checked_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_attendance_logs_session_student UNIQUE (session_id, student_id)
);

-- ============================================================================
-- TABLE 6: resumes
-- Student LaTeX CV drafts, structured form data, and compiled PDF URLs
-- ============================================================================
CREATE TABLE IF NOT EXISTS resumes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(200) NOT NULL DEFAULT 'Untitled Resume',
    structured_data JSONB NOT NULL DEFAULT '{}'::jsonb,
    latex_source TEXT NOT NULL,
    pdf_url TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_resumes_updated_at ON resumes;
CREATE TRIGGER trg_resumes_updated_at
    BEFORE UPDATE ON resumes
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- TABLE 7: lecture_summaries
-- AI-extracted summaries, definitions, and formulas from lecture slides/PDFs
-- ============================================================================
CREATE TABLE IF NOT EXISTS lecture_summaries (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    course_id UUID REFERENCES courses(id) ON DELETE SET NULL,
    original_filename VARCHAR(255) NOT NULL,
    file_url TEXT NOT NULL,
    summary_markdown TEXT NOT NULL,
    extracted_definitions JSONB NOT NULL DEFAULT '[]'::jsonb,
    extracted_formulas JSONB NOT NULL DEFAULT '[]'::jsonb,
    extracted_concepts JSONB NOT NULL DEFAULT '[]'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- TABLE 8: chat_history
-- Persistent conversational history for the Campus Administrative Assistant
-- ============================================================================
CREATE TABLE IF NOT EXISTS chat_history (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    sender chat_sender NOT NULL,
    message TEXT NOT NULL CHECK (char_length(trim(message)) >= 1),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ============================================================================
-- TABLE 9: campus_knowledge_base
-- Institutional rules, campus locations, and academic calendar managed by Admin
-- ============================================================================
CREATE TABLE IF NOT EXISTS campus_knowledge_base (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category VARCHAR(80) NOT NULL CHECK (char_length(trim(category)) >= 2),
    title VARCHAR(200) NOT NULL CHECK (char_length(trim(title)) >= 3),
    content TEXT NOT NULL CHECK (char_length(trim(content)) >= 5),
    updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP TRIGGER IF EXISTS trg_knowledge_updated_at ON campus_knowledge_base;
CREATE TRIGGER trg_knowledge_updated_at
    BEFORE UPDATE ON campus_knowledge_base
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- TABLE 10: semester_results
-- Official per-semester course results posted by instructors, bound to Student ID
-- ============================================================================
CREATE TABLE IF NOT EXISTS semester_results (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    student_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    university_id VARCHAR(50) NOT NULL,
    course_id UUID NOT NULL REFERENCES courses(id) ON DELETE CASCADE,
    instructor_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
    semester VARCHAR(50) NOT NULL,
    credits NUMERIC(3,1) NOT NULL DEFAULT 3.0 CHECK (credits > 0 AND credits <= 6.0),
    grade_letter VARCHAR(5) NOT NULL,
    grade_point NUMERIC(3,2) NOT NULL CHECK (grade_point >= 0.00 AND grade_point <= 4.00),
    remarks TEXT,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT uq_semester_results_student_course_sem UNIQUE (student_id, course_id, semester)
);

DROP TRIGGER IF EXISTS trg_semester_results_updated_at ON semester_results;
CREATE TRIGGER trg_semester_results_updated_at
    BEFORE UPDATE ON semester_results
    FOR EACH ROW
    EXECUTE FUNCTION update_updated_at_column();

-- ============================================================================
-- PERFORMANCE INDEXES (Foreign Keys & Query Filters)
-- ============================================================================
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_department ON users(department);

CREATE INDEX IF NOT EXISTS idx_courses_instructor_id ON courses(instructor_id);
CREATE INDEX IF NOT EXISTS idx_courses_semester_dept ON courses(semester, department);

CREATE INDEX IF NOT EXISTS idx_enrollments_student_id ON enrollments(student_id);
CREATE INDEX IF NOT EXISTS idx_enrollments_course_id ON enrollments(course_id);

CREATE INDEX IF NOT EXISTS idx_attendance_sessions_course_id ON attendance_sessions(course_id);
CREATE INDEX IF NOT EXISTS idx_attendance_sessions_status ON attendance_sessions(status);
CREATE INDEX IF NOT EXISTS idx_attendance_sessions_instructor_id ON attendance_sessions(instructor_id);

CREATE INDEX IF NOT EXISTS idx_attendance_logs_session_id ON attendance_logs(session_id);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_student_id ON attendance_logs(student_id);
CREATE INDEX IF NOT EXISTS idx_attendance_logs_checked_in_at ON attendance_logs(checked_in_at);

CREATE INDEX IF NOT EXISTS idx_resumes_student_id ON resumes(student_id);
CREATE INDEX IF NOT EXISTS idx_lecture_summaries_user_id ON lecture_summaries(user_id);
CREATE INDEX IF NOT EXISTS idx_lecture_summaries_course_id ON lecture_summaries(course_id);
CREATE INDEX IF NOT EXISTS idx_chat_history_user_id_created ON chat_history(user_id, created_at);
CREATE INDEX IF NOT EXISTS idx_campus_kb_category ON campus_knowledge_base(category);
CREATE INDEX IF NOT EXISTS idx_semester_results_student_id ON semester_results(student_id);
CREATE INDEX IF NOT EXISTS idx_semester_results_university_id ON semester_results(university_id);
CREATE INDEX IF NOT EXISTS idx_semester_results_course_id ON semester_results(course_id);
