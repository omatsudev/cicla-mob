import type { SupabaseClient } from '@supabase/supabase-js'
import type { IInviteRepository } from '@/lib/domain/interfaces/IInviteRepository'

export class SupabaseInviteRepository implements IInviteRepository {
  constructor(private readonly supabase: SupabaseClient) {}

  async create(inviterId: string): Promise<string | null> {
    const { data } = await this.supabase
      .from('mob_invites')
      .insert({ inviter_id: inviterId })
      .select('token')
      .single()
    return (data?.token as string | undefined) ?? null
  }

  async isValid(token: string): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('mob_is_invite_valid', { p_token: token })
    return !error && data === true
  }

  /** Links the signed-in user to the inviter and marks the invite as used, in one database transaction. */
  async accept(token: string): Promise<boolean> {
    const { data, error } = await this.supabase.rpc('mob_accept_invite', { p_token: token })
    return !error && data === true
  }
}
