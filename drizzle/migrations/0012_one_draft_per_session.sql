delete from public.orders
where submitted_at is null
  and id not in (
    select distinct on (table_session_id) id
    from public.orders
    where submitted_at is null
    order by table_session_id, created_at desc
  );

create unique index if not exists orders_one_draft_per_session
  on public.orders (table_session_id)
  where submitted_at is null;