export async function onRequest(context) {
  const path = new URL(context.request.url).pathname

  if (path.startsWith('/api/')) {
    return context.env.BACKEND.fetch(context.request)
  }

  return context.next()
}
