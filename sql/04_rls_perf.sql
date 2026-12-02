-- Те же правила доступа, но проверки «тренер/стажёр/кто я» считаются один раз на запрос, а не на каждую строку
drop policy if exists docs_select on public.docs;
create policy docs_select on public.docs for select to public using (
  (path = 'content/settings')
  or (select public.is_trainer())
  or (path = 'interns/' || (select auth.uid())::text)
  or (path = 'requests/' || (select auth.uid())::text)
  or ((select public.is_intern()) and (
        (col = any (array['content','sims','live','groups']))
     or (path = any (array['interns/' || (select auth.uid())::text,
                           'progress/' || (select auth.uid())::text,
                           'feedback/' || (select auth.uid())::text]))))
);
drop policy if exists docs_trainer_write on public.docs;
create policy docs_trainer_write on public.docs for all to authenticated
  using ((select public.is_trainer())) with check ((select public.is_trainer()));
