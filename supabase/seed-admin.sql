-- Run ONCE in the Supabase SQL editor after creating your admin user in
-- Authentication > Users (Add user). Replace the email.
update public.profiles set role = 'admin' where email = 'hasanmunir406@gmail.com';
