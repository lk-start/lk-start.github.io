// Настройки подключения ЛК «Старт» к Supabase.
// Где взять: Supabase → Project Settings → API (или Data API).
window.START_CONFIG = {
  // Project URL вашего НОВОГО проекта, например https://abcdefghijkl.supabase.co
  url: 'https://sbzbrohptccomjtfjgxw.supabase.co',
  // anon / public key нового проекта. Его можно хранить открыто. НЕ вставляйте сюда service_role key!
  anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InNiemJyb2hwdGNjb21qdGZqZ3h3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTYyMTc4NDAsImV4cCI6MjExMTc5Mzg0MH0.t-iUHxm-2J9o7PMWRH0yPR-mp5h9UCHi3cQa08wEUr8',
  // Логины превращаются в адреса вида login@start.local. Менять не нужно.
  emailDomain: 'start.local'
};
