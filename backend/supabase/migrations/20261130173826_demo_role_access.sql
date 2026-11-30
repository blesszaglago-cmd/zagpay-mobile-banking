-- Only the backend can read this one role value. No broad Auth-table grants.
create function bank_private.demo_role(p_user_id uuid) returns text
language sql stable security definer set search_path='' as $$
 select case when (select raw_app_meta_data->>'role' from auth.users where id=p_user_id)='admin' then 'admin' else 'customer' end;
$$;
revoke all on function bank_private.demo_role(uuid) from public,anon,authenticated;
grant execute on function bank_private.demo_role(uuid) to service_role;

create or replace function public.demo_snapshot(p_user_id uuid) returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'mode','sandbox',
 'role',bank_private.demo_role(p_user_id),
 'profile',(select jsonb_build_object('id',id,'fullName',full_name,'phone',phone,'createdAt',created_at) from public.profiles where id=p_user_id),
 'wallet',(select jsonb_build_object('id',a.id,'accountNumber',a.account_number,'balance',a.balance,
   'transactions',coalesce((select jsonb_agg(t order by t.created_at desc,t.id) from
     (select * from public.transactions where user_id=p_user_id order by created_at desc,id limit 1000) t),'[]'::jsonb))
   from public.accounts a where a.user_id=p_user_id));
$$;

create or replace function public.demo_onboard(p_user_id uuid,p_full_name text,p_phone text,p_pin text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare operation uuid:=gen_random_uuid(); account_no text;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,0));
 if exists(select 1 from public.accounts where user_id=p_user_id) then return public.demo_snapshot(p_user_id); end if;
 if p_full_name is null or p_phone is null or p_pin is null or char_length(trim(p_full_name)) not between 2 and 80 or p_phone !~ '^0[235][0-9]{8}$' or p_pin !~ '^[0-9]{4}$' then
  raise exception 'Invalid account details' using errcode='22023';
 end if;
 insert into public.profiles(id,full_name,phone) values(p_user_id,trim(p_full_name),p_phone);
 insert into public.accounts(user_id,balance) values(p_user_id,250000) returning account_number into account_no;
 insert into bank_private.security(user_id,pin_hash) values(p_user_id,extensions.crypt(p_pin,extensions.gen_salt('bf',10)));
 insert into bank_private.payments(id,user_id,fingerprint,kind,amount) values(operation,p_user_id,'opening','opening',250000);
 insert into public.transactions(payment_id,user_id,recipient,account,amount,balance_after,direction,kind,network,note,reference)
 values(operation,p_user_id,'Zagpay starter credit',account_no,250000,250000,'in','opening','Zagpay','Demo opening balance','ZAG-'||upper(left(replace(operation::text,'-',''),10)));
 return public.demo_snapshot(p_user_id);
end $$;

create or replace function public.demo_pay(p_user_id uuid,p_id uuid,p_kind text,p_account text,p_amount bigint,p_note text,p_pin text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare actor public.profiles; sender public.accounts; other public.accounts; recipient_profile public.profiles;
 security_result jsonb; prior bank_private.payments; fingerprint_now text; entry public.transactions;
 reference_now text; recipient_name text; recipient_account text;
begin
 if p_amount is null or p_amount<=0 or p_amount>1000000 or p_kind is null or p_kind not in ('transfer','topup') or p_note is null or char_length(p_note)>120 or p_account is null then
  return jsonb_build_object('ok',false,'code','invalid_payment','error','Check the recipient and amount. The limit is GH₵ 10,000.00.');
 end if;
 if bank_private.demo_role(p_user_id)='admin' then
  return jsonb_build_object('ok',false,'code','customer_required','error','Use a customer account for demo payments.');
 end if;
 perform 1 from bank_private.security where user_id=p_user_id for update;
 fingerprint_now:=encode(extensions.digest(jsonb_build_array(p_user_id,p_kind,p_account,p_amount,p_note)::text,'sha256'),'hex');
 select * into prior from bank_private.payments where id=p_id;
 if found then
  if prior.user_id<>p_user_id or prior.fingerprint<>fingerprint_now then return jsonb_build_object('ok',false,'code','idempotency_conflict','error','This payment reference has already been used for different details.'); end if;
  select * into entry from public.transactions where user_id=p_user_id and payment_id=p_id;
  return jsonb_build_object('ok',true,'transaction',to_jsonb(entry),'replayed',true);
 end if;
 security_result:=bank_private.check_pin(p_user_id,p_pin);
 if not (security_result->>'ok')::boolean then return security_result; end if;
 select * into actor from public.profiles where id=p_user_id;
 select * into sender from public.accounts where user_id=p_user_id;
 if sender.id is null then return jsonb_build_object('ok',false,'code','setup_required','error','Complete your account setup first.'); end if;
 if p_kind='transfer' then
  select a.* into other from public.accounts a join public.profiles p on p.id=a.user_id
   where (a.account_number=p_account or p.phone=p_account) and bank_private.demo_role(p.id)<>'admin';
  if other.id is null then return jsonb_build_object('ok',false,'code','recipient_missing','error','No customer account was found. Check the number.'); end if;
  if other.user_id=p_user_id then return jsonb_build_object('ok',false,'code','self_transfer','error','Choose another customer account.'); end if;
  select * into recipient_profile from public.profiles where id=other.user_id;
  recipient_name:=recipient_profile.full_name; recipient_account:=p_account;
 else
  recipient_name:='Demo top-up'; recipient_account:=sender.account_number;
 end if;
 perform 1 from public.accounts where id=sender.id or id=other.id order by id for update;
 select * into sender from public.accounts where user_id=p_user_id;
 if p_kind='transfer' and sender.balance<p_amount then return jsonb_build_object('ok',false,'code','insufficient_funds','error','Your balance is too low. Choose a smaller amount or top up.'); end if;
 if p_kind='topup' and coalesce((select sum(amount) from bank_private.payments where user_id=p_user_id and kind='topup' and created_at>=date_trunc('day',now())),0)+p_amount>1000000 then
  return jsonb_build_object('ok',false,'code','topup_limit','error','You have reached today’s GH₵ 10,000 demo top-up limit.');
 end if;
 insert into bank_private.payments(id,user_id,fingerprint,kind,amount) values(p_id,p_user_id,fingerprint_now,p_kind,p_amount);
 reference_now:='ZAG-'||upper(left(replace(p_id::text,'-',''),10));
 update public.accounts set balance=balance+case when p_kind='topup' then p_amount else -p_amount end where id=sender.id returning * into sender;
 insert into public.transactions(payment_id,user_id,recipient_user_id,recipient,account,amount,balance_after,direction,kind,network,provider,note,reference)
 values(p_id,p_user_id,other.user_id,recipient_name,recipient_account,p_amount,sender.balance,case when p_kind='topup' then 'in' else 'out' end,p_kind,'Zagpay','Zagpay',p_note,reference_now) returning * into entry;
 if other.id is not null then
  update public.accounts set balance=balance+p_amount where id=other.id returning * into other;
  insert into public.transactions(payment_id,user_id,recipient_user_id,recipient,account,amount,balance_after,direction,kind,network,provider,note,reference)
  values(p_id,other.user_id,p_user_id,actor.full_name,actor.phone,p_amount,other.balance,'in','transfer','Zagpay','Zagpay',p_note,reference_now);
 end if;
 return jsonb_build_object('ok',true,'transaction',to_jsonb(entry),'replayed',false);
end $$;

create or replace function public.demo_admin_overview() returns jsonb
language sql stable security invoker set search_path='' as $$
select jsonb_build_object(
 'totals',jsonb_build_object(
  'customers',(select count(*) from public.profiles p where bank_private.demo_role(p.id)<>'admin'),
  'balance',(select coalesce(sum(a.balance),0) from public.accounts a where bank_private.demo_role(a.user_id)<>'admin'),
  'transfers',(select count(*) from public.transactions where kind='transfer' and direction='out')),
 'customers',coalesce((select jsonb_agg(c order by c."createdAt" desc) from
  (select p.id,p.full_name as "fullName",p.phone,a.account_number as "accountNumber",a.balance,p.created_at as "createdAt"
   from public.profiles p join public.accounts a on a.user_id=p.id
   where bank_private.demo_role(p.id)<>'admin' order by p.created_at desc limit 200) c),'[]'::jsonb),
 'transactions',coalesce((select jsonb_agg(t order by t.created_at desc,t.id) from
  (select t.*,p.full_name as customer_name from public.transactions t join public.profiles p on p.id=t.user_id
   where bank_private.demo_role(p.id)<>'admin' order by t.created_at desc,t.id limit 50) t),'[]'::jsonb));
$$;

revoke all on function public.demo_pay(uuid,uuid,text,text,bigint,text,text),public.demo_admin_overview() from public,anon,authenticated;
grant execute on function public.demo_pay(uuid,uuid,text,text,bigint,text,text),public.demo_admin_overview() to service_role;


revoke all on function public.demo_snapshot(uuid),public.demo_onboard(uuid,text,text,text) from public,anon,authenticated;
grant execute on function public.demo_snapshot(uuid),public.demo_onboard(uuid,text,text,text) to service_role;
