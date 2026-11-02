-- Local development only (runs after migrations on `supabase start` / `db reset`).
-- The migration points pg_cron at the hosted Edge Function; locally, call the local one instead.
create or replace function private.invoke_push_cron()
returns bigint
language sql
security definer
set search_path = ''
as $$
  select net.http_post(
    url := 'http://host.docker.internal:54321/functions/v1/push',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select value from private.app_config where key = 'cron_secret')
    ),
    body := '{"action":"cron"}'::jsonb,
    timeout_milliseconds := 30000
  )
$$;
