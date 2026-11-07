-- End-to-end check of the reminder pipeline: pg_cron → push Edge Function → encrypted web push → endpoint.
-- The subscription points at the function's own `?sink=1` URL (answers 201), so everything except Apple's
-- push service is exercised. Keys below are throwaway test values.
--
-- 1) Create the fixture (a reminder due in 2 seconds):
insert into auth.users (id, email, aud, role)
values ('00000000-0000-4000-8000-00000000e2e1', 'e2e-selftest@test.invalid', 'authenticated', 'authenticated');
insert into public.push_subscriptions (user_id, endpoint, p256dh, auth, user_agent)
values ('00000000-0000-4000-8000-00000000e2e1',
        'https://mhpjzhwgpkbvpciwooka.supabase.co/functions/v1/push?sink=1',
        'BL-7z9Rt-C7-wMsCUvsOe6zPqkwo1SwDJeERk0KcaTKMmJuKQY03F4SaAXuWId6FXX8Eyqwq9ZXGrqSwtYTqJLQ',
        'xR_B-AGX-Y-vZwftClfIPA', 'e2e-selftest');
insert into public.reminders (user_id, title, body, kind, fire_at, timezone, url)
values ('00000000-0000-4000-8000-00000000e2e1', 'Self-test', 'E2E', 'once', now() + interval '2 seconds',
        'Europe/Copenhagen', '/');

-- 2) After the next full minute, expect the latest response body to be
--    {"reminders":{"claimed":1,"sent":1,"failed":0,"removed":0,"errors":[]},"chests":{"claimed":0,…}} and the
--    reminder inactive:
select status_code, content, created from net._http_response order by created desc limit 1;
select active, next_fire_at, last_fired_at from public.reminders where title = 'Self-test';

-- 3) Clean up:
delete from auth.users where id = '00000000-0000-4000-8000-00000000e2e1';
