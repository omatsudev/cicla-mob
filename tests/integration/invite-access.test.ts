import { readFileSync } from 'node:fs'
import { PGlite } from '@electric-sql/pglite'
import { beforeEach, describe, expect, it } from 'vitest'

const WOMAN = '00000000-0000-0000-0000-00000000000a'
const MAN = '00000000-0000-0000-0000-00000000000b'
const STRANGER = '00000000-0000-0000-0000-00000000000c'

const SUPABASE_STUB = `
  do $$ begin create role anon; create role authenticated; exception when duplicate_object then null; end $$;
  create schema auth;
  grant usage on schema auth to anon, authenticated;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable
    as $$ select nullif(current_setting('test.user_id', true), '')::uuid $$;
  create table public.mob_couple_links (
    id uuid primary key default gen_random_uuid(),
    woman_id uuid not null unique references auth.users (id),
    man_id uuid not null unique references auth.users (id)
  );
  alter table public.mob_couple_links enable row level security;
  create policy "mob_couple_links_member" on public.mob_couple_links
    for all using (auth.uid() in (woman_id, man_id)) with check (auth.uid() in (woman_id, man_id));
`

const readMigration = (name: string) => readFileSync(`supabase/migrations/${name}`, 'utf8')

describe('invite access rules', () => {
  let db: PGlite
  let token: string

  async function signInAs(userId: string | null) {
    await db.exec(`reset role; set test.user_id = '${userId ?? ''}'; set role ${userId ? 'authenticated' : 'anon'};`)
  }

  async function call(name: string, inviteToken: string) {
    const { rows } = await db.query<{ result: boolean }>(`select public.${name}($1) as result`, [inviteToken])
    return rows[0]?.result
  }

  beforeEach(async () => {
    db = new PGlite()
    await db.exec(SUPABASE_STUB)
    await db.exec(readMigration('003_invites.sql'))
    await db.exec('grant all on all tables in schema public to anon, authenticated;')
    await db.exec(readMigration('013_invite_access.sql'))
    await db.exec(`insert into auth.users values ('${WOMAN}'), ('${MAN}'), ('${STRANGER}');`)
    await signInAs(WOMAN)
    const { rows } = await db.query<{ token: string }>(
      'insert into public.mob_invites (inviter_id) values ($1) returning token',
      [WOMAN],
    )
    token = rows[0]!.token
  })

  it('links the couple once, with a valid invite', async () => {
    await signInAs(null)
    expect(await call('mob_is_invite_valid', token)).toBe(true)

    await signInAs(MAN)
    expect(await call('mob_accept_invite', token)).toBe(true)
    const { rows } = await db.query('select woman_id, man_id from public.mob_couple_links')
    expect(rows).toEqual([{ woman_id: WOMAN, man_id: MAN }])

    await signInAs(STRANGER)
    expect(await call('mob_is_invite_valid', token)).toBe(false)
    expect(await call('mob_accept_invite', token)).toBe(false)
  })

  it('refuses a link created without an invite', async () => {
    await signInAs(STRANGER)
    await expect(
      db.query('insert into public.mob_couple_links (woman_id, man_id) values ($1, $2)', [WOMAN, STRANGER]),
    ).rejects.toThrow(/row-level security/)
  })

  it('hides invites from everyone but their owner', async () => {
    for (const visitor of [null, STRANGER]) {
      await signInAs(visitor)
      expect((await db.query('select * from public.mob_invites')).rows).toEqual([])
    }
    await signInAs(WOMAN)
    expect((await db.query('select * from public.mob_invites')).rows).toHaveLength(1)
  })

  it('refuses an expired invite', async () => {
    await db.exec(`reset role; update public.mob_invites set expires_at = now() - interval '1 minute';`)
    await signInAs(MAN)
    expect(await call('mob_accept_invite', token)).toBe(false)
  })
})
