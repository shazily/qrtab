ALTER TABLE public.table_sessions ADD COLUMN demo_visit_id uuid;
DROP INDEX public.one_active_session_per_table;
CREATE UNIQUE INDEX one_active_session_per_table ON public.table_sessions(table_id) WHERE status = 'active' AND demo_visit_id IS NULL;
CREATE UNIQUE INDEX one_active_session_per_demo_visit ON public.table_sessions(table_id, demo_visit_id) WHERE status = 'active' AND demo_visit_id IS NOT NULL;