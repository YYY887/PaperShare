-- Run against the application's MySQL database after the users table exists.
-- Username: mytx; password: mytx666 (bcrypt).
-- Replace the placeholder email for a new account if needed.
-- Re-running resets the password and enables administrator access for mytx.
-- An email collision with a different username leaves that account unchanged.
-- This file contains one statement for clients that run only one at a time.

INSERT INTO `users` (
    `username`, `email`, `hashed_password`, `avatar`, `openid`,
    `points`, `is_active`, `is_admin`, `reject_count`, `banned_until`,
    `created_at`, `updated_at`
)
VALUES (
    'mytx', 'mytx@example.com',
    '$2b$12$jGGx3wLUur0jqcTQdOGWRuqo8FOJDRYMIHiDqEWKrqv8fz1jw5RlK',
    '', NULL, 0, 1, 1, 0, NULL, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
)
ON DUPLICATE KEY UPDATE
    `hashed_password` = IF(`username` = 'mytx',
        '$2b$12$jGGx3wLUur0jqcTQdOGWRuqo8FOJDRYMIHiDqEWKrqv8fz1jw5RlK',
        `hashed_password`),
    `is_active` = IF(`username` = 'mytx', 1, `is_active`),
    `is_admin` = IF(`username` = 'mytx', 1, `is_admin`),
    `updated_at` = IF(`username` = 'mytx', CURRENT_TIMESTAMP, `updated_at`);
