# Team Sessions V1

Orbit can run as a lightweight company command center with separate teammate logins.

## What Teammates Can See

- Work streams, projects, goals, tasks, people, notes, task history, and goal plans.
- Their own private Orbit Brain chat history in the browser.
- Their own private Brain Inbox proposals.
- Their own private Orbit Coach notifications and daily brief.

## What Teammates Cannot See

- Personal-area rows such as personal streams, gym tasks, habits, workout logs, and personal goals.
- Another user's Brain Inbox or Coach queue.
- Another user's local Brain chat transcript.

This is intentionally simpler than full enterprise permissions: all active teammates share the company board.

## Supabase Setup

1. Apply the database changes:

   ```bash
   DATABASE_URL='postgresql://postgres:YOUR_PASSWORD@YOUR_SUPABASE_DB/postgres' npm run db:apply
   ```

2. Create teammate auth users in Supabase:

   Supabase Dashboard -> Authentication -> Users -> Add user.

   Use real email addresses and enable auto-confirm.

3. Link teammates to the company owner.

   Run this in the Supabase SQL Editor after replacing the emails:

   ```sql
   do $$
   declare
     v_owner uuid;
     v_member uuid;
   begin
     select id into v_owner from auth.users where email = 'admin@tripzsearch.com';
     select id into v_member from auth.users where email = 'arya@tripzsearch.com';

     insert into public.team_members (owner_id, user_id, role, can_write, active)
     values (v_owner, v_member, 'member', true, true)
     on conflict (owner_id, user_id)
     do update set role = excluded.role, can_write = excluded.can_write, active = true;
   end $$;
   ```

   Repeat for each teammate.

4. Optional: create friendly profile names:

   ```sql
   update public.profiles
      set display_name = 'Arya'
    where id = (select id from auth.users where email = 'arya@tripzsearch.com');
   ```

   Profiles are auto-created on first sign-in, so this can also be done after they log in once.

## Product Behavior

- Owners see all sections, including Personal and Reviews.
- Teammates see the company command center. Personal and Reviews navigation is hidden.
- Rough work captures without a selected stream land in the shared `Operations` stream.
- Scoped captures from a stream or project keep that scope.
- Brain chat includes the current actor, role, and shared company context.
- Daily brief cache is per signed-in user.

## Current Limits

- This is not stream-by-stream permissioning. Every active teammate can see the shared company board.
- Chat transcript privacy is currently browser-local and per-login. Brain Inbox and Coach are stored per user in Supabase.
- Reviews are owner-only until review rows get an explicit company/personal scope column.
