-- Milestone 5: every minute, pg_cron asks the `push` Edge Function to send due reminders.
-- The cron secret is read inside Postgres, so it never appears in the job definition or in logs.

create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron;

create or replace function private.invoke_push_cron()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'https://mhpjzhwgpkbvpciwooka.supabase.co/functions/v1/push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from private.app_config where key = 'cron_secret')
    ),
    body := '{"action":"cron"}'::jsonb,
    timeout_milliseconds := 30000
  )
$$;

select cron.schedule('mylife-send-reminders', '* * * * *', 'select private.invoke_push_cron()');
