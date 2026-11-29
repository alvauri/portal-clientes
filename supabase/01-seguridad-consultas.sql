-- =====================================================================
-- Portal de clientes · blindaje de la tabla de consultas (tickets)
-- Se corre una vez en Supabase → SQL Editor. Se puede volver a correr sin problema.
--
-- Qué resuelve:
--   1. Un cliente solo puede crear consultas "Abiertas": no puede marcarlas como
--      "Resuelto" ni inventar otro estado desde el navegador.
--   2. La prioridad solo puede ser Baja, Media o Alta.
--   3. Una consulta solo puede apuntar a un servicio del mismo cliente.
--   4. Asunto y detalle tienen un largo máximo (evita que llenen la base).
--   5. La fecha la pone la base, no el navegador.
-- =====================================================================

-- Largos máximos y valores permitidos («not valid»: se aplica a lo nuevo, no frena por datos viejos)
alter table public.tickets drop constraint if exists tickets_subject_largo;
alter table public.tickets add constraint tickets_subject_largo
  check (char_length(subject) between 1 and 120) not valid;

alter table public.tickets drop constraint if exists tickets_message_largo;
alter table public.tickets add constraint tickets_message_largo
  check (char_length(message) between 1 and 2000) not valid;

alter table public.tickets drop constraint if exists tickets_priority_valida;
alter table public.tickets add constraint tickets_priority_valida
  check (priority in ('Baja', 'Media', 'Alta')) not valid;

-- Lo que llega desde el portal se corrige antes de guardarse
create or replace function public.tickets_antes_de_insertar()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Desde el portal (usuario logueado) siempre entra como "Abierto" y con fecha de ahora.
  -- Desde el panel de Supabase (sin usuario) no se toca nada, para que vos puedas cargar lo que quieras.
  if auth.uid() is not null then
    new.status     := 'Abierto';
    new.created_at := now();
    new.user_id    := auth.uid();

    if new.service_id is not null and not exists (
      select 1 from public.services s
      where s.id = new.service_id and s.user_id = auth.uid()
    ) then
      new.service_id := null;
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists tickets_antes_de_insertar on public.tickets;
create trigger tickets_antes_de_insertar
  before insert on public.tickets
  for each row execute function public.tickets_antes_de_insertar();

-- Recordatorio: RLS tiene que seguir activo y SIN políticas de UPDATE ni DELETE
-- para clientes. Así un cliente puede crear consultas pero no editarlas ni borrarlas.
alter table public.tickets  enable row level security;
alter table public.services enable row level security;
