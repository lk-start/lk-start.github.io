-- 08. Начальные данные для пустой установки (PROJECT_CONTEXT.md, раздел 10)
insert into public.docs(path, data) values
 ('content/settings', '{"dirs":[{"id":"kc","name":"КЦ"},{"id":"bp","name":"БП"},{"id":"soft","name":"Софт"},{"id":"softplus","name":"Софт+"},{"id":"hard","name":"Хард"}],"brand":{"name":"Старт","sub":"ЛК стажёра"},"allowApply":true}')
on conflict (path) do nothing;
