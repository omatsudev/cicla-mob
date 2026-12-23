-- Convites conferidos e aceitos por funções do banco.
create function public.mob_is_invite_valid(p_token uuid)
returns boolean
language sql
stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.mob_invites
    where token = p_token and used_at is null and expires_at > now()
  )
$$;

create function public.mob_accept_invite(p_token uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_inviter_id uuid;
begin
  if v_user_id is null then
    return false;
  end if;

  select inviter_id into v_inviter_id
  from public.mob_invites
  where token = p_token and used_at is null and expires_at > now()
  for update;

  if v_inviter_id is null or v_inviter_id = v_user_id then
    return false;
  end if;

  insert into public.mob_couple_links (woman_id, man_id)
  values (v_inviter_id, v_user_id)
  on conflict do nothing;

  if not found then
    return false;
  end if;

  update public.mob_invites set used_at = now() where token = p_token;
  return true;
end
$$;

revoke execute on function public.mob_is_invite_valid(uuid) from public;
revoke execute on function public.mob_accept_invite(uuid) from public, anon;
grant execute on function public.mob_is_invite_valid(uuid) to anon, authenticated;
grant execute on function public.mob_accept_invite(uuid) to authenticated;

drop policy "anyone can read" on public.mob_invites;
create policy "mob_invites_owner_read" on public.mob_invites
  for select to authenticated
  using (inviter_id = (select auth.uid()));

drop policy "service role update" on public.mob_invites;

drop policy "mob_couple_links_member" on public.mob_couple_links;
create policy "mob_couple_links_member_read" on public.mob_couple_links
  for select to authenticated
  using ((select auth.uid()) in (woman_id, man_id));
create policy "mob_couple_links_member_delete" on public.mob_couple_links
  for delete to authenticated
  using ((select auth.uid()) in (woman_id, man_id));
