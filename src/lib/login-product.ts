/**
 * The Supabase project is shared by several products and has a single list of
 * logins. Each login says which product it belongs to, so that it opens only
 * that one. The database marks it in app metadata, which only a server can
 * write; a new login is born with the mark in user metadata.
 */
export const LOGIN_PRODUCT = 'cicla_mob'

const LOGIN_PRODUCT_KEY = 'login_product'
/** Every answer of the login service that carries a user. */
const USER_ENDPOINT = /\/auth\/v1\/(token|user|verify|signup)$/
const REFUSED_MESSAGE = 'Este login é de outro sistema e não vale aqui. Use outro e-mail.'

type Metadata = Record<string, unknown> | null | undefined
interface LoginUser {
  app_metadata?: Metadata
  user_metadata?: Metadata
}

/** Logins from before the mark have none and keep working. */
export function belongsToAnotherProduct(user: LoginUser | null | undefined): boolean {
  const product = user?.app_metadata?.[LOGIN_PRODUCT_KEY] ?? user?.user_metadata?.[LOGIN_PRODUCT_KEY]
  return Boolean(product) && product !== LOGIN_PRODUCT
}

function withProduct(init: RequestInit | undefined): RequestInit | undefined {
  if (typeof init?.body !== 'string') return init
  const body = JSON.parse(init.body) as { data?: Record<string, unknown> }
  return { ...init, body: JSON.stringify({ ...body, data: { ...body.data, [LOGIN_PRODUCT_KEY]: LOGIN_PRODUCT } }) }
}

/**
 * The fetch of the Supabase client. It is the one place every login, renewal
 * and session check goes through, so a login of another product is refused as
 * if its password were wrong.
 */
export function createLoginFetch(baseFetch: typeof fetch = (input, init) => fetch(input, init)): typeof fetch {
  return async (input, init) => {
    const { pathname } = new URL(input instanceof Request ? input.url : input)
    if (!USER_ENDPOINT.test(pathname)) return baseFetch(input, init)

    const response = await baseFetch(input, pathname.endsWith('/signup') ? withProduct(init) : init)
    if (!response.ok) return response
    const answer = (await response.clone().json().catch(() => null)) as (LoginUser & { user?: LoginUser }) | null
    if (!belongsToAnotherProduct(answer?.user ?? answer)) return response
    return Response.json({ code: 'login_of_another_product', msg: REFUSED_MESSAGE }, { status: 400 })
  }
}
