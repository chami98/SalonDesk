-- Sends queued SMS and reminders by calling the app once a minute.
-- Enable the pg_cron and pg_net extensions first (Database > Extensions), then
-- replace both placeholders. CRON_SECRET must match the app's setting.
SELECT cron.schedule(
  'salondesk-tick',
  '* * * * *',
  $$
  SELECT net.http_post(
    url := 'https://YOUR-APP.vercel.app/api/cron',
    headers := jsonb_build_object('Authorization', 'Bearer YOUR_CRON_SECRET'),
    timeout_milliseconds := 55000
  );
  $$
);
