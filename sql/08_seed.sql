-- 08. Начальные данные для пустой установки (PROJECT_CONTEXT.md, раздел 10)
insert into public.docs(path, data) values
 ('content/settings', '{"dirs":[{"id":"softplus","name":"Софт+"}],"brand":{"name":"Старт","sub":"ЛК стажёра"},"allowApply":true}')
on conflict (path) do nothing;
