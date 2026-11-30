-- Dedicated Zagpay database. All monetary values are integer pesewas.
create extension if not exists pgcrypto with schema extensions;
create schema if not exists bank_private;
revoke all on schema bank_private from public, anon, authenticated;
grant usage on schema bank_private to service_role;
create sequence bank_private.account_numbers start 10000001;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 2 and 80),
  phone text not null unique check (phone ~ '^0[235][0-9]{8}$'),
  created_at timestamptz not null default now()
);
create table public.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  account_number text not null unique default ('ZG' || lpad(nextval('bank_private.account_numbers')::text,10,'0')),
  balance bigint not null default 0 check (balance >= 0),
  currency text not null default 'GHS' check(currency='GHS'),
  created_at timestamptz not null default now()
);
create table bank_private.security (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  pin_hash text not null,
  failed_attempts integer not null default 0,
  locked_until timestamptz
);
create table bank_private.payments (
  id uuid primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  fingerprint text not null,
  kind text not null,
  amount bigint not null,
  created_at timestamptz not null default now()
);
create index payments_owner_date on bank_private.payments(user_id,created_at desc);
create table public.transactions (
  id uuid primary key default gen_random_uuid(),
  payment_id uuid not null references bank_private.payments(id),
  user_id uuid not null references public.profiles(id) on delete cascade,
  recipient_user_id uuid references public.profiles(id) on delete set null,
  recipient text not null,
  account text not null,
  amount bigint not null check(amount>0),
  fee bigint not null default 0 check(fee>=0),
  balance_after bigint not null check(balance_after>=0),
  direction text not null check(direction in ('in','out')),
  kind text not null check(kind in ('opening','transfer','topup','bill','airtime','qr')),
  network text not null,
  provider text not null default '',
  note text not null default '' check(char_length(note)<=120),
  reference text not null,
  status text not null default 'completed',
  created_at timestamptz not null default now(),
  unique(user_id,payment_id)
);
create index transactions_owner_date on public.transactions(user_id,created_at desc,id);
create table public.cards (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.profiles(id) on delete cascade,
  last4 text not null default lpad((floor(random()*10000))::integer::text,4,'0'),
  frozen boolean not null default false,
  online_payments boolean not null default true,
  expires_at date not null default (current_date+interval '3 years')::date
);
create table public.beneficiaries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check(char_length(name) between 2 and 80),
  account text not null check(char_length(account) between 4 and 32),
  network text not null check(network in ('Zagpay','Mobile money','Bank')),
  created_at timestamptz not null default now(),
  unique(user_id,account,network)
);
create table public.preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  show_balance boolean not null default false,
  notifications boolean not null default true
);
create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  transaction_id uuid references public.transactions(id) on delete cascade,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_owner_date on public.notifications(user_id,created_at desc);
create table bank_private.request_limits (
  bucket text primary key, hits integer not null, expires_at timestamptz not null
);

alter table bank_private.security enable row level security;
alter table bank_private.payments enable row level security;
alter table bank_private.request_limits enable row level security;
do $$ declare name text; begin
  foreach name in array array['profiles','accounts','transactions','cards','beneficiaries','preferences','notifications'] loop
    execute format('alter table public.%I enable row level security',name);
    execute format('revoke all on public.%I from anon,authenticated',name);
    execute format('grant select on public.%I to authenticated',name);
    execute format('grant all on public.%I to service_role',name);
    if name='profiles' then
      execute format('create policy own_records on public.%I for select to authenticated using ((select auth.uid())=id)',name);
    else
      execute format('create policy own_records on public.%I for select to authenticated using ((select auth.uid())=user_id)',name);
    end if;
  end loop;
end $$;
grant all on all tables in schema bank_private to service_role;
grant usage,select on all sequences in schema bank_private to service_role;

create function public.bank_rate_limit(p_bucket text,p_max integer,p_seconds integer) returns boolean
language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
  insert into bank_private.request_limits as l(bucket,hits,expires_at)
  values(p_bucket,1,clock_timestamp()+make_interval(secs=>p_seconds))
  on conflict(bucket) do update set
    hits=case when l.expires_at<=clock_timestamp() then 1 else l.hits+1 end,
    expires_at=case when l.expires_at<=clock_timestamp() then excluded.expires_at else l.expires_at end
  returning hits into n;
  return n<=p_max;
end $$;

create function public.bank_snapshot(p_user_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
  'mode','sandbox',
  'profile',(select jsonb_build_object('id',p.id,'fullName',p.full_name,'phone',p.phone,'createdAt',p.created_at) from public.profiles p where p.id=p_user_id),
  'wallet',(select jsonb_build_object(
    'id',a.id,'accountNumber',a.account_number,'balance',a.balance,
    'transactions',coalesce((select jsonb_agg(t order by t.created_at desc,t.id) from (select * from public.transactions where user_id=p_user_id order by created_at desc,id limit 1000) t),'[]'::jsonb),
    'beneficiaries',coalesce((select jsonb_agg(b order by b.name) from public.beneficiaries b where b.user_id=p_user_id),'[]'::jsonb),
    'card',(select to_jsonb(c) from public.cards c where c.user_id=p_user_id),
    'preferences',(select to_jsonb(s) from public.preferences s where s.user_id=p_user_id),
    'notifications',coalesce((select jsonb_agg(n order by n.created_at desc) from (select * from public.notifications where user_id=p_user_id order by created_at desc limit 100) n),'[]'::jsonb)
  ) from public.accounts a where a.user_id=p_user_id)
);
$$;

create function public.bank_onboard(p_user_id uuid,p_full_name text,p_phone text,p_pin text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare operation uuid:=gen_random_uuid(); entry uuid; account_id text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
  if exists(select 1 from public.accounts where user_id=p_user_id) then return public.bank_snapshot(p_user_id); end if;
  if p_phone !~ '^0[235][0-9]{8}$' or char_length(trim(p_full_name)) not between 2 and 80 or p_pin !~ '^[0-9]{4}$' then
    raise exception 'Invalid account details' using errcode='22023';
  end if;
  insert into public.profiles(id,full_name,phone) values(p_user_id,trim(p_full_name),p_phone);
  insert into public.accounts(user_id,balance) values(p_user_id,250000) returning account_number into account_id;
  insert into bank_private.security(user_id,pin_hash) values(p_user_id,extensions.crypt(p_pin,extensions.gen_salt('bf',10)));
  insert into public.cards(user_id) values(p_user_id);
  insert into public.preferences(user_id) values(p_user_id);
  insert into bank_private.payments(id,user_id,fingerprint,kind,amount) values(operation,p_user_id,'opening','opening',250000);
  insert into public.transactions(payment_id,user_id,recipient,account,amount,balance_after,direction,kind,network,note,reference)
  values(operation,p_user_id,'Zagpay starter credit',account_id,250000,250000,'in','opening','Zagpay','Sandbox opening balance','ZAG-'||upper(left(replace(operation::text,'-',''),10))) returning id into entry;
  insert into public.notifications(user_id,transaction_id,title,body) values(p_user_id,entry,'Welcome to Zagpay','Your sandbox account is ready.');
  return public.bank_snapshot(p_user_id);
end $$;

create function bank_private.check_pin(p_user_id uuid,p_pin text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare security_row bank_private.security; count_now integer;
begin
  select * into security_row from bank_private.security where user_id=p_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','setup_required','error','Complete your account setup first.'); end if;
  if security_row.locked_until>clock_timestamp() then return jsonb_build_object('ok',false,'code','pin_locked','error','Too many incorrect PINs. Please wait one minute.'); end if;
  if p_pin !~ '^[0-9]{4}$' or extensions.crypt(p_pin,security_row.pin_hash)<>security_row.pin_hash then
    count_now:=case when security_row.locked_until is not null then 1 else security_row.failed_attempts+1 end;
    update bank_private.security set failed_attempts=count_now,locked_until=case when count_now>=3 then clock_timestamp()+interval '1 minute' else null end where user_id=p_user_id;
    return jsonb_build_object('ok',false,'code',case when count_now>=3 then 'pin_locked' else 'pin_invalid' end,'error',case when count_now>=3 then 'Too many incorrect PINs. Please wait one minute.' else 'That PIN is incorrect. Please try again.' end);
  end if;
  update bank_private.security set failed_attempts=0,locked_until=null where user_id=p_user_id;
  return jsonb_build_object('ok',true);
end $$;

create function public.bank_pay(p_user_id uuid,p_id uuid,p_kind text,p_network text,p_recipient text,p_account text,p_amount bigint,p_note text,p_provider text,p_pin text,p_save boolean default false) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare actor public.profiles; sender public.accounts; other public.accounts; recipient_profile public.profiles;
  security_result jsonb; prior bank_private.payments; fingerprint text; entry public.transactions;
  reference_now text; chosen_recipient text:=trim(p_recipient); chosen_account text:=trim(p_account);
begin
  if p_amount<=0 or p_amount>1000000 or p_kind not in ('transfer','topup','bill','airtime','qr') or p_network not in ('Zagpay','Mobile money','Bank','Card')
     or char_length(p_note)>120 or char_length(p_provider)>60 or char_length(chosen_recipient) not between 2 and 80 or char_length(chosen_account) not between 4 and 32 then
    return jsonb_build_object('ok',false,'code','invalid_payment','error','Check the recipient and amount. The limit is GH₵ 10,000.00.');
  end if;
  -- Serialize commands from one customer, including PIN attempt counts and idempotency checks.
  perform 1 from bank_private.security where user_id=p_user_id for update;
  fingerprint:=encode(extensions.digest(jsonb_build_array(p_user_id,p_kind,p_network,chosen_recipient,chosen_account,p_amount,p_note,p_provider)::text,'sha256'),'hex');
  select * into prior from bank_private.payments where id=p_id;
  if found then
    if prior.user_id<>p_user_id or prior.fingerprint<>fingerprint then return jsonb_build_object('ok',false,'code','idempotency_conflict','error','This payment reference has already been used for different details.'); end if;
    select * into entry from public.transactions where user_id=p_user_id and payment_id=p_id;
    return jsonb_build_object('ok',true,'transaction',to_jsonb(entry),'replayed',true);
  end if;
  security_result:=bank_private.check_pin(p_user_id,p_pin);
  if not (security_result->>'ok')::boolean then return security_result; end if;
  select * into actor from public.profiles where id=p_user_id;
  select * into sender from public.accounts where user_id=p_user_id;
  if sender.id is null then return jsonb_build_object('ok',false,'code','setup_required','error','Complete your account setup first.'); end if;
  if p_kind='transfer' and p_network='Zagpay' then
    select a.* into other from public.accounts a join public.profiles p on p.id=a.user_id where a.account_number=chosen_account or p.phone=chosen_account;
    if other.id is null then return jsonb_build_object('ok',false,'code','recipient_missing','error','This Zagpay account could not be found. Check the number.'); end if;
    if other.user_id=p_user_id then return jsonb_build_object('ok',false,'code','self_transfer','error','Choose another Zagpay account.'); end if;
    select * into recipient_profile from public.profiles where id=other.user_id;
    chosen_recipient:=recipient_profile.full_name;
  end if;
  -- Consistent row lock order prevents opposite-direction transfers deadlocking.
  perform 1 from public.accounts where id=sender.id or id=other.id order by id for update;
  select * into sender from public.accounts where user_id=p_user_id;
  if p_network='Card' and exists(select 1 from public.cards where user_id=p_user_id and (frozen or not online_payments)) then
    return jsonb_build_object('ok',false,'code','card_unavailable','error','Your card is paused. Check your card settings.');
  end if;
  if p_kind<>'topup' and sender.balance<p_amount then return jsonb_build_object('ok',false,'code','insufficient_funds','error','Your balance is too low. Choose a smaller amount or top up.'); end if;
  if p_kind='topup' and coalesce((select sum(amount) from bank_private.payments where user_id=p_user_id and kind='topup' and created_at>=date_trunc('day',now())),0)+p_amount>1000000 then
    return jsonb_build_object('ok',false,'code','topup_limit','error','You have reached today’s GH₵ 10,000 sandbox top-up limit.');
  end if;
  insert into bank_private.payments(id,user_id,fingerprint,kind,amount) values(p_id,p_user_id,fingerprint,p_kind,p_amount);
  reference_now:='ZAG-'||upper(left(replace(p_id::text,'-',''),10));
  update public.accounts set balance=balance+case when p_kind='topup' then p_amount else -p_amount end where id=sender.id returning * into sender;
  insert into public.transactions(payment_id,user_id,recipient_user_id,recipient,account,amount,balance_after,direction,kind,network,provider,note,reference)
  values(p_id,p_user_id,other.user_id,chosen_recipient,chosen_account,p_amount,sender.balance,case when p_kind='topup' then 'in' else 'out' end,p_kind,p_network,p_provider,p_note,reference_now) returning * into entry;
  insert into public.notifications(user_id,transaction_id,title,body) values(p_user_id,entry.id,case when p_kind='topup' then 'Top-up completed' else 'Payment completed' end,chosen_recipient);
  if other.id is not null then
    update public.accounts set balance=balance+p_amount where id=other.id returning * into other;
    insert into public.transactions(payment_id,user_id,recipient_user_id,recipient,account,amount,balance_after,direction,kind,network,provider,note,reference)
    values(p_id,other.user_id,p_user_id,actor.full_name,actor.phone,p_amount,other.balance,'in',p_kind,p_network,p_provider,p_note,reference_now);
    insert into public.notifications(user_id,transaction_id,title,body) select other.user_id,t.id,'Money received',actor.full_name from public.transactions t where t.user_id=other.user_id and t.payment_id=p_id;
  end if;
  if p_save and p_kind='transfer' then
    insert into public.beneficiaries(user_id,name,account,network) values(p_user_id,chosen_recipient,chosen_account,p_network)
    on conflict(user_id,account,network) do update set name=excluded.name;
  end if;
  return jsonb_build_object('ok',true,'transaction',to_jsonb(entry),'replayed',false);
end $$;

create function public.bank_change_pin(p_user_id uuid,p_old_pin text,p_new_pin text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare result jsonb;
begin
  if p_new_pin !~ '^[0-9]{4}$' then return jsonb_build_object('ok',false,'error','Choose a four-digit PIN.','code','invalid_pin'); end if;
  result:=bank_private.check_pin(p_user_id,p_old_pin);
  if not (result->>'ok')::boolean then return result; end if;
  update bank_private.security set pin_hash=extensions.crypt(p_new_pin,extensions.gen_salt('bf',10)) where user_id=p_user_id;
  return jsonb_build_object('ok',true);
end $$;

-- Private routines and credentials are never callable by customer API keys.
revoke all on all functions in schema bank_private from public,anon,authenticated;
grant execute on all functions in schema bank_private to service_role;
do $$ declare f record; begin
  for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname like 'bank_%' loop
    execute format('revoke all on function %s from public,anon,authenticated',f.signature);
    execute format('grant execute on function %s to service_role',f.signature);
  end loop;
end $$;

alter publication supabase_realtime add table public.accounts,public.transactions,public.notifications,public.preferences,public.cards;
