create index device_challenges_owner on bank_private.device_challenges(user_id);
create index notifications_transaction on public.notifications(transaction_id);
create index transactions_payment on public.transactions(payment_id);
create index transactions_recipient on public.transactions(recipient_user_id);
