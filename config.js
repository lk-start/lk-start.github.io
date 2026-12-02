// Настройки подключения ЛК «Старт» к Supabase.
// Где взять: Supabase → Project Settings → API (или Data API).
window.START_CONFIG = {
  // Project URL вашего НОВОГО проекта, например https://abcdefghijkl.supabase.co
  url: 'https://<your-project-ref>.supabase.co',
  // anon / public key нового проекта. Его можно хранить открыто. НЕ вставляйте сюда service_role key!
  anonKey: '<anon-public-key>',
  // Логины превращаются в адреса вида login@start.local. Менять не нужно.
  emailDomain: 'start.local'
};
