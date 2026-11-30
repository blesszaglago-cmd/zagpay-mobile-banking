create or replace function bank_private.check_pin(p_user_id uuid,p_pin text) returns jsonb
language plpgsql security invoker set search_path='' as $$
declare security_row bank_private.security; count_now integer;
begin
  select * into security_row from bank_private.security where user_id=p_user_id for update;
  if not found then return jsonb_build_object('ok',false,'code','setup_required','error','Complete your account setup first.'); end if;
  if security_row.locked_until>clock_timestamp() then return jsonb_build_object('ok',false,'code','pin_locked','error','Too many incorrect PINs. Please wait one minute.'); end if;
  if p_pin is null or p_pin !~ '^[0-9]{4}$' or extensions.crypt(p_pin,security_row.pin_hash)<>security_row.pin_hash then
    count_now:=case when security_row.locked_until is not null then 1 else security_row.failed_attempts+1 end;
    update bank_private.security set failed_attempts=count_now,locked_until=case when count_now>=3 then clock_timestamp()+interval '1 minute' else null end where user_id=p_user_id;
    return jsonb_build_object('ok',false,'code',case when count_now>=3 then 'pin_locked' else 'pin_invalid' end,'error',case when count_now>=3 then 'Too many incorrect PINs. Please wait one minute.' else 'That PIN is incorrect. Please try again.' end);
  end if;
  update bank_private.security set failed_attempts=0,locked_until=null where user_id=p_user_id;
  return jsonb_build_object('ok',true);
end $$;


create policy backend_access on bank_private.security for all to service_role using(true) with check(true);
create policy backend_access on bank_private.payments for all to service_role using(true) with check(true);
create policy backend_access on bank_private.request_limits for all to service_role using(true) with check(true);

grant usage on schema vault to service_role;
grant select on vault.decrypted_secrets to service_role;
create function public.bank_mail_settings() returns jsonb language sql stable security invoker set search_path='' as $$
  select decrypted_secret::jsonb from vault.decrypted_secrets where name='zagpay_mail_config' limit 1;
$$;
revoke all on function public.bank_mail_settings() from public,anon,authenticated;
grant execute on function public.bank_mail_settings() to service_role;
