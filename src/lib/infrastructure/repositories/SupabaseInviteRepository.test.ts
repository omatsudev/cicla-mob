import type { SupabaseClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { SupabaseInviteRepository } from './SupabaseInviteRepository'

const TOKEN = '00000000-0000-0000-0000-000000000001'

function repositoryAnswering(answer: { data: unknown; error: unknown }) {
  const rpc = vi.fn().mockResolvedValue(answer)
  return { rpc, repository: new SupabaseInviteRepository({ rpc } as unknown as SupabaseClient) }
}

describe('SupabaseInviteRepository', () => {
  it('checks an invite without reading the invites table', async () => {
    const { rpc, repository } = repositoryAnswering({ data: true, error: null })

    expect(await repository.isValid(TOKEN)).toBe(true)
    expect(rpc).toHaveBeenCalledWith('mob_is_invite_valid', { p_token: TOKEN })
  })

  it('accepts an invite through the database function', async () => {
    const { rpc, repository } = repositoryAnswering({ data: true, error: null })

    expect(await repository.accept(TOKEN)).toBe(true)
    expect(rpc).toHaveBeenCalledWith('mob_accept_invite', { p_token: TOKEN })
  })

  it.each([
    { data: false, error: null },
    { data: null, error: { message: 'invalid input syntax for type uuid' } },
  ])('refuses the invite when the database answers $data', async (answer) => {
    const { repository } = repositoryAnswering(answer)

    expect(await repository.isValid(TOKEN)).toBe(false)
    expect(await repository.accept(TOKEN)).toBe(false)
  })
})
