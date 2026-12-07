// A small router for web-standard handlers: (Request) → Response, on Node's HTTP server.
//   '/api/modules/:folder': req => …          any method; req.params.folder is the part of the path
//   '/api/run': { POST: req => … }             only these methods (others get 405)
// The second argument tells who is asking (the IP address), for rate limits.

export type RouteRequest = Request & { params: Record<string, string> };
export type Client = { ip: string };
type Handler = (req: RouteRequest, client: Client) => Response | Promise<Response>;
export type Routes = Record<string, Handler | Partial<Record<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE', Handler>>>;

/** Returns a function that answers a request, or null when no route matches it. */
export function router(routes: Routes) {
  const table = Object.entries(routes).map(([path, handler]) => ({
    pattern: new RegExp(`^${path.replace(/:(\w+)/g, '(?<$1>[^/]+)')}$`),
    handler,
  }));
  return async (req: Request, client: Client): Promise<Response | null> => {
    const { pathname } = new URL(req.url);
    for (const { pattern, handler } of table) {
      const match = pathname.match(pattern);
      if (!match) continue;
      const fn = typeof handler === 'function' ? handler : handler[req.method as keyof typeof handler];
      if (!fn) return new Response('Method not allowed', { status: 405 });
      const params = Object.fromEntries(Object.entries(match.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)]));
      return fn(Object.assign(req, { params }), client);
    }
    return null;
  };
}
