-- =====================================================================
-- Portal de clientes · aviso por Telegram cuando entra una consulta nueva
-- Se corre una vez en Supabase → SQL Editor, DESPUÉS de:
--   1. Activar la extensión pg_net (Database → Extensions → pg_net).
--   2. Guardar el token del bot y tu chat_id en el Vault (ver README).
-- Se puede volver a correr sin problema.
--
-- Qué manda: nombre del cliente, servicio, prioridad y asunto. El detalle de la
-- consulta NO sale de Supabase: lo leés en la tabla tickets.
-- Si Telegram falla, la consulta del cliente se guarda igual.
-- =====================================================================

create extension if not exists pg_net with schema extensions;

create or replace function public.tickets_avisar_por_telegram()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_token    text;
  v_chat_id  text;
  v_cliente  text;
  v_servicio text;
  v_prioridad text;
  v_texto    text;
begin
  select decrypted_secret into v_token
    from vault.decrypted_secrets where name = 'telegram_bot_token';
  select decrypted_secret into v_chat_id
    from vault.decrypted_secrets where name = 'telegram_chat_id';

  -- Sin datos del bot no se avisa, pero la consulta se guarda igual.
  if v_token is null or v_chat_id is null then
    return new;
  end if;

  select coalesce(u.raw_user_meta_data ->> 'full_name', u.email)
    into v_cliente
    from auth.users u where u.id = new.user_id;

  select s.title into v_servicio
    from public.services s where s.id = new.service_id;

  v_prioridad := case new.priority
    when 'Alta' then '🔴 Urgente'
    when 'Baja' then 'Puede esperar'
    else 'Normal'
  end;

  v_texto := 'Nueva consulta en el portal' || chr(10) || chr(10)
    || 'Cliente: '   || coalesce(v_cliente, 'sin nombre') || chr(10)
    || 'Sobre: '     || coalesce(v_servicio, 'consulta general') || chr(10)
    || 'Prioridad: ' || v_prioridad || chr(10)
    || 'Asunto: '    || new.subject;

  -- Texto plano (sin parse_mode): lo que escriba el cliente no puede romper el mensaje.
  perform net.http_post(
    url     := 'https://api.telegram.org/bot' || v_token || '/sendMessage',
    body    := jsonb_build_object('chat_id', v_chat_id, 'text', v_texto),
    headers := '{"Content-Type": "application/json"}'::jsonb
  );

  return new;
exception when others then
  -- Nunca frenar la consulta del cliente por un problema con el aviso.
  raise warning 'Aviso de Telegram no enviado: %', sqlerrm;
  return new;
end;
$$;

-- Nadie desde el navegador puede llamar a esta función directamente.
revoke all on function public.tickets_avisar_por_telegram() from public, anon, authenticated;

drop trigger if exists tickets_avisar_por_telegram on public.tickets;
create trigger tickets_avisar_por_telegram
  after insert on public.tickets
  for each row execute function public.tickets_avisar_por_telegram();
