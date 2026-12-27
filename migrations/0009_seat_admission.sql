-- Existing full admissions retain the booking timestamp. No reservation is rewritten.
ALTER TABLE booked_seats ADD COLUMN checked_in_at DATETIME;
