-- Ordered changes to the party size only. Keep the existing booking's deletion
-- lifecycle, without copying names, ticket codes or released seat numbers.
-- An empty history on a legacy cancellation means that its size is unknown.
ALTER TABLE bookings ADD COLUMN seat_changes TEXT NOT NULL DEFAULT '[]'
  CHECK (json_valid(seat_changes) AND json_type(seat_changes) = 'array');
