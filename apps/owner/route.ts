/** Which page the address asks for (`#people/<id>`, `#settings`, `#history`). Pure. */
export type Route = { page: 'people'; id: string | null } | { page: 'settings' } | { page: 'history' }

const ID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/
export function readRoute(hash: string): Route {
  const [page, id = ''] = hash.replace(/^#\/?/, '').split('/')
  if (page === 'settings' || page === 'history') return { page }
  return { page: 'people', id: ID.test(id) ? id : null }
}
export const hrefOf = (route: Route) =>
  route.page === 'people' && route.id ? `#people/${route.id}` : `#${route.page}`
