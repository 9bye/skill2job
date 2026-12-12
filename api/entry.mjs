import { handleRequest } from '../server.mjs';

export default function handler(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const route = url.searchParams.get('__s2j_route') ?? req.query?.__s2j_route;
  if (url.pathname === '/api/entry' && typeof route === 'string' && route.startsWith('/') && !route.startsWith('//')) {
    url.pathname = route;
  }
  url.searchParams.delete('__s2j_route');
  req.url = url.pathname + url.search;
  return handleRequest(req, res);
}
