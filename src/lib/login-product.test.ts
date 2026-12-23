import { createClient } from '@supabase/supabase-js'
import { describe, expect, it, vi } from 'vitest'
import { belongsToAnotherProduct, createLoginFetch, LOGIN_PRODUCT } from './login-product'

describe('belongsToAnotherProduct', () => {
  it.each([
    [undefined, undefined, false],
    [LOGIN_PRODUCT, undefined, false],
    [undefined, LOGIN_PRODUCT, false],
    ['salon_app', undefined, true],
    [undefined, 'salon_app', true],
    // What the server wrote wins over what the person can edit.
    ['salon_app', LOGIN_PRODUCT, true],
  ])('app metadata %s, user metadata %s: %s', (app, user, expected) => {
    expect(belongsToAnotherProduct({ app_metadata: { login_product: app }, user_metadata: { login_product: user } })).toBe(expected)
  })
})

/** The real Supabase client, with only the network replaced. */
function clientAnswering(appMetadata: Record<string, unknown>) {
  const user = { id: 'user-1', aud: 'authenticated', email: 'ana@example.com', app_metadata: appMetadata, user_metadata: {} }
  const session = { access_token: 'header.e30.signature', refresh_token: 'refresh', token_type: 'bearer', expires_in: 3600, user }
  const network = vi.fn<typeof fetch>(async (input) => Response.json(String(input).endsWith('/user') ? user : session))
  const client = createClient('https://project.supabase.co', 'key', {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: createLoginFetch(network) },
  })
  return { client, network }
}

describe('Supabase client with the login fetch', () => {
  const credentials = { email: 'ana@example.com', password: 'uma-senha-boa' }

  it.each([{}, { login_product: LOGIN_PRODUCT }])('lets in a login marked with %o', async (appMetadata) => {
    const { client } = clientAnswering(appMetadata)
    expect((await client.auth.signInWithPassword(credentials)).error).toBeNull()
    expect((await client.auth.getUser('token')).data.user?.id).toBe('user-1')
  })

  it('refuses a login of another product, new or already open', async () => {
    const { client } = clientAnswering({ login_product: 'salon_app' })
    const { data, error } = await client.auth.signInWithPassword(credentials)
    expect(data.session).toBeNull()
    expect(error).toMatchObject({ status: 400, message: expect.stringContaining('outro sistema') })
    expect((await client.auth.getSession()).data.session).toBeNull()
    expect((await client.auth.getUser('token')).data.user).toBeNull()
  })

  it('marks a new login and keeps the other data', async () => {
    const { client, network } = clientAnswering({})
    await client.auth.signUp({ ...credentials, options: { data: { name: 'Ana' } } })
    const body = JSON.parse(String(network.mock.calls[0]?.[1]?.body))
    expect(body).toMatchObject({ email: 'ana@example.com', data: { name: 'Ana', login_product: LOGIN_PRODUCT } })
  })

  it('leaves other calls alone', async () => {
    const { client, network } = clientAnswering({ login_product: 'salon_app' })
    network.mockResolvedValue(Response.json([{ id: 1 }]))
    expect((await client.from('items').select()).data).toEqual([{ id: 1 }])
  })
})
