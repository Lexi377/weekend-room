CREATE TABLE rooms (code TEXT PRIMARY KEY, rev INTEGER NOT NULL DEFAULT 0, body TEXT NOT NULL, touched INTEGER NOT NULL);
--> statement-breakpoint
CREATE INDEX rooms_touched ON rooms(touched);
--> statement-breakpoint
CREATE TABLE quota (slot TEXT PRIMARY KEY, n INTEGER NOT NULL, expires INTEGER NOT NULL);
