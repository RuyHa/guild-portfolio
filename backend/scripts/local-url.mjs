export function localUrl(value = 'postgresql://postgres:postgres@127.0.0.1:54322/postgres') {
  const u = new URL(value);
  if (u.protocol !== 'postgresql:' || u.hostname !== '127.0.0.1' || u.port !== '54322') throw Error('Only local PostgreSQL 127.0.0.1:54322 is allowed');
  return u.href;
}
