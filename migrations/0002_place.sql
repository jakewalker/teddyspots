-- Coarse capture location, e.g. 'Boston, Massachusetts'. Derived once at
-- upload time from the photo's EXIF GPS tags and stored as text.
--
-- Only this string is ever persisted. The raw coordinates are rounded to ~1km
-- in the browser, used once to look up the place name, and then discarded --
-- publishing a child's precise coordinates is not something this site does.
ALTER TABLE posts ADD COLUMN place TEXT NOT NULL DEFAULT '';
