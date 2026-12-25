CREATE TABLE jobs (id TEXT PRIMARY KEY, room TEXT NOT NULL, token TEXT NOT NULL, phrase TEXT NOT NULL, expires INTEGER NOT NULL, claimed INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE INDEX jobs_queue ON jobs(claimed,expires);
