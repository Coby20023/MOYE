-- Moyenda Tour Guide - 009: copy the destinations that were hard-coded in destinations.html into the database.
-- Run ONCE, after 008_completion.sql and BEFORE deploying the new destinations.html.
-- It only inserts missing rows (matched by slug); it never overwrites edits you made in the admin dashboard.
insert into public.destinations (name, slug, summary, image_path, status, sort_order) values
  ('Mulanje Mountain', 'mulanje-mountain', 'A massif rising above tea estates, known for its trails, forest and views from the high plateau.', 'assets/images/mulanje-mountain-tea-fields.jpg', 'published', 10),
  ('Michiru Mountain', 'michiru-mountain', 'A hiking destination offering mountain walks and rocky summit scenery.', null, 'published', 20),
  ('Majete Game Reserve', 'majete-game-reserve', 'A reserve for game drives and walking safaris, with the chance to see large mammals in bush and woodland.', 'assets/images/elephant-crossing-road.jpg', 'published', 30),
  ('Liwonde National Park', 'liwonde-national-park', 'Game drives and Shire River boat safaris, with elephants and water birds along the riverbanks.', 'assets/images/elephants-at-waterhole.jpg', 'published', 40),
  ('Lake Malawi National Park', 'lake-malawi-national-park', 'A lakeshore park of clear water and rich birdlife, reached by boat safari.', 'assets/images/elephant-by-lake.jpg', 'published', 50),
  ('Kungoni Cultural Centre', 'kungoni-cultural-centre', 'A centre for traditional dance, music, masks and crafts, where you can meet the performers and learn their stories.', 'assets/images/kungoni-cultural-dance.jpg', 'published', 60)
on conflict (slug) do nothing;
