export interface IInviteRepository {
  create(inviterId: string): Promise<string | null>
  isValid(token: string): Promise<boolean>
  accept(token: string): Promise<boolean>
}
