-- Migration: 023_restore_realtime_replica_identity.sql
-- 015 reset these tables to REPLICA IDENTITY DEFAULT. DELETE events then carry only the
-- primary key, so Realtime channels filtered on user_id never receive them.

alter table public.receipt_queue replica identity full;
alter table public.subscriptions replica identity full;
alter table public.user_settings replica identity full;
