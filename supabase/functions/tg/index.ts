// Отправка отчётов ЛК «Старт» в Telegram. Токен бота хранится в секрете TG_BOT_TOKEN, в коде сайта его нет.
// Вызывать может только тренер (проверяем по его входу в кабинет).
import { createClient } from "jsr:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const auth = req.headers.get("Authorization") ?? "";
    const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: auth } },
    });
    const { data: isTrainer, error: e1 } = await sb.rpc("is_trainer");
    if (e1 || !isTrainer) return json({ error: "Отправлять отчёты может только тренер" }, 403);

    // Токен: из секрета функции или из зашифрованного хранилища Vault (читает только сервер)
    let token = Deno.env.get("TG_BOT_TOKEN") || "";
    if (!token) {
      const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
      const { data } = await admin.rpc("tg_token");
      token = data || "";
    }
    if (!token) return json({ error: "Не задан токен бота" }, 500);
    const api = (m: string, body?: unknown) =>
      fetch(`https://api.telegram.org/bot${token}/${m}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body ?? {}),
      }).then((r) => r.json());

    const body = await req.json();
    const { action, text } = body;
    let chat_id = body.chat_id;

    if (action === "chats") {
      // Чаты, где бот недавно что-то видел: добавление в группу, /start в личке, сообщения
      const r = await api("getUpdates", { limit: 100, allowed_updates: ["message", "my_chat_member", "channel_post"] });
      if (!r.ok) return json({ error: r.description || "Telegram не ответил" }, 502);
      const chats: Record<string, { id: number; title: string; type: string }> = {};
      for (const u of r.result || []) {
        const c = u.message?.chat || u.my_chat_member?.chat || u.channel_post?.chat;
        if (!c) continue;
        const title = c.title || [c.first_name, c.last_name].filter(Boolean).join(" ") + (c.username ? ` (@${c.username})` : "");
        chats[String(c.id)] = { id: c.id, title, type: c.type };
      }
      const me = await api("getMe");
      return json({ bot: me?.result?.username || "", chats: Object.values(chats) });
    }

    if (action === "send") {
      if (!chat_id) {
        // Чат по умолчанию — из хранилища Vault (личка руководителя)
        const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
        const { data } = await admin.rpc("tg_chat");
        chat_id = data || "";
      }
      if (!chat_id || !text) return json({ error: "Нет чата или текста" }, 400);
      const r = await api("sendMessage", { chat_id, text: String(text).slice(0, 4000), disable_web_page_preview: true });
      if (!r.ok) return json({ error: r.description || "Не удалось отправить" }, 502);
      return json({ ok: true, message_id: r.result?.message_id });
    }

    return json({ error: "Неизвестное действие" }, 400);
  } catch (e) {
    return json({ error: String((e as Error)?.message || e) }, 500);
  }
});
