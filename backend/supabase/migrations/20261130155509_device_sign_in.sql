create table bank_private.device_credentials (
  id text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  public_key text not null,
  counter bigint not null default 0,
  transports jsonb not null default '[]',
  device_type text not null,
  backed_up boolean not null default false,
  origin text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index device_credentials_owner on bank_private.device_credentials(user_id);
create table bank_private.device_challenges (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade,
  purpose text not null check(purpose in ('registration','authentication')),
  challenge text not null,
  origin text not null,
  rp_id text not null,
  expires_at timestamptz not null default (now()+interval '5 minutes'),
  used_at timestamptz
);
create index device_challenges_expiry on bank_private.device_challenges(expires_at);
alter table bank_private.device_credentials enable row level security;
alter table bank_private.device_challenges enable row level security;
create policy backend_access on bank_private.device_credentials for all to service_role using(true) with check(true);
create policy backend_access on bank_private.device_challenges for all to service_role using(true) with check(true);
grant all on bank_private.device_credentials,bank_private.device_challenges to service_role;

create function public.bank_device_command(p_action text,p_data jsonb) returns jsonb language plpgsql security invoker set search_path='' as $$
declare result jsonb; challenge bank_private.device_challenges;
begin
 if p_action='challenge' then
   delete from bank_private.device_challenges where expires_at<now()-interval '1 day';
   insert into bank_private.device_challenges(user_id,purpose,challenge,origin,rp_id)
   values((p_data->>'userId')::uuid,p_data->>'purpose',p_data->>'challenge',p_data->>'origin',p_data->>'rpId') returning * into challenge;
   return to_jsonb(challenge);
 elsif p_action='consume' then
   update bank_private.device_challenges set used_at=now() where id=(p_data->>'id')::uuid and purpose=p_data->>'purpose' and used_at is null and expires_at>now() and (user_id is null or user_id=(p_data->>'userId')::uuid) returning * into challenge;
   return case when challenge.id is null then null else to_jsonb(challenge) end;
 elsif p_action='list' then
   select coalesce(jsonb_agg(to_jsonb(c)),'[]'::jsonb) into result from bank_private.device_credentials c where c.user_id=(p_data->>'userId')::uuid;
   return result;
 elsif p_action='credential' then
   select to_jsonb(c) into result from bank_private.device_credentials c where id=p_data->>'id';return result;
 elsif p_action='register' then
   insert into bank_private.device_credentials(id,user_id,public_key,counter,transports,device_type,backed_up,origin)
   values(p_data->>'id',(p_data->>'userId')::uuid,p_data->>'publicKey',(p_data->>'counter')::bigint,p_data->'transports',p_data->>'deviceType',(p_data->>'backedUp')::boolean,p_data->>'origin');
   return jsonb_build_object('ok',true);
 elsif p_action='counter' then
   update bank_private.device_credentials set counter=greatest(counter,(p_data->>'counter')::bigint),last_used_at=now() where id=p_data->>'id';
   return jsonb_build_object('ok',true);
 else raise exception 'Unknown device command' using errcode='22023';end if;
end $$;
revoke all on function public.bank_device_command(text,jsonb) from public,anon,authenticated;
grant execute on function public.bank_device_command(text,jsonb) to service_role;
