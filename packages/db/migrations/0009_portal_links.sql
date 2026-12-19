-- Portal-link route: store the hosted Nedbank application URL and its expiry.
ALTER TABLE loans ADD COLUMN portal_url TEXT;
ALTER TABLE loans ADD COLUMN portal_expires_at TEXT;
