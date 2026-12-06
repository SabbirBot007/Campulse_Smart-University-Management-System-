-- ============================================================================
-- Campulse: Initial Seed Data (NUBTK Campus Knowledge Base & Sample Records)
-- Note: For live demo users with real bcrypt hashes, run `npm run db:seed`
--       from the `backend/` folder, which inserts users, courses, enrollments,
--       historical attendance logs, and institutional knowledge base entries.
-- ============================================================================

INSERT INTO campus_knowledge_base (category, title, content)
SELECT * FROM (VALUES
    (
        'Registrar',
        'Office of the Registrar Location & Hours',
        'The Office of the Registrar at Northern University of Business & Technology Khulna (NUBTK) is located on the 2nd Floor of the Academic Building (Room 201). Office hours are Sunday to Thursday, 9:00 AM - 4:30 PM. Services include transcript requests, course registration assistance, and student ID verification.'
    ),
    (
        'Calendar',
        'Academic Calendar Fall 2026 - Course Add/Drop Deadline',
        'For Fall 2026, classes begin on September 6, 2026. The deadline for course add/drop without financial penalty is September 20, 2026. Mid-term examinations run from October 25 to November 2, 2026, and Final examinations begin December 15, 2026.'
    ),
    (
        'Navigation',
        'Department of Computer Science & Engineering (CSE)',
        'The Department of CSE faculty rooms and computer laboratories (Lab 01 - Lab 04) are situated on the 4th Floor of the Engineering Wing. The CSE Department Coordinator office is in Room 402.'
    ),
    (
        'Navigation',
        'Central Library & Study Commons',
        'The NUBTK Central Library is located on the 3rd Floor of the Main Building. Students can borrow up to 4 textbooks for 14 days using their university ID card. Silent study rooms and IEEE digital journal terminals are open from 8:30 AM to 6:00 PM.'
    ),
    (
        'Administrative',
        'Attendance Requirement Policy',
        'University regulations require a minimum of 75% class attendance in every registered course to remain eligible for final examinations. Students can monitor real-time attendance percentages and streaks via the Campulse Attendance Heatmap.'
    )
) AS v(category, title, content)
WHERE NOT EXISTS (
    SELECT 1 FROM campus_knowledge_base k WHERE k.title = v.title
);
