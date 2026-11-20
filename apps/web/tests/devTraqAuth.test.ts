import { equal, ok } from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { createServer, get } from 'node:http';
import { test } from 'node:test';
import type { Connect, ViteDevServer } from 'vite';
import { devTraqAuth } from '../dev.traq-auth.ts';

test('The local proxy forwards only the traQ user verified by OAuth', async (context) => {
  const host = '127.0.0.1:5173';
  const callback = `http://${host}/auth/traq/callback`;
  let challenge: string | null = null;
  const traq = context.mock.method(
    globalThis,
    'fetch',
    async (url: string, options: RequestInit) => {
      if (url === 'https://q.trap.jp/api/v3/oauth2/token') {
        const form = new URLSearchParams(String(options.body));
        equal(form.get('code'), 'authorization-code');
        equal(form.get('client_secret'), 'example-secret');
        equal(form.get('redirect_uri'), callback);
        const verifier = form.get('code_verifier');
        ok(verifier);
        equal(
          createHash('sha256').update(verifier).digest('base64url'),
          challenge,
        );
        return Response.json({ access_token: 'example-token' });
      }
      equal(url, 'https://q.trap.jp/api/v3/users/me/oidc');
      equal(
        new Headers(options.headers).get('authorization'),
        'Bearer example-token',
      );
      return Response.json({ preferred_username: 'verified-user' });
    },
  );

  let middleware: Connect.NextHandleFunction | undefined;
  const serverConfig = {
    config: { server: { host: '127.0.0.1', port: 5173, strictPort: true } },
    middlewares: {
      use(handler: Connect.NextHandleFunction) {
        middleware = handler;
      },
    },
  } as ViteDevServer;
  const plugin = devTraqAuth(
    { id: 'example-client', secret: 'example-secret' },
    'http://127.0.0.1:3000',
  );
  const hook = plugin.configureServer;
  ok(typeof hook === 'function');
  const configure = hook.bind({} as ThisParameterType<typeof hook>);
  await configure(serverConfig);
  ok(middleware);
  const serve = middleware;
  const server = createServer((req, res) => {
    serve(req, res, () => res.end(req.headers['x-forwarded-user'] || ''));
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  context.after(() => server.close());
  const address = server.address();
  ok(address && typeof address === 'object');
  const port = address.port;

  function request(path: string, headers: Record<string, string> = {}) {
    return new Promise<{
      status?: number;
      location?: string;
      cookie?: string;
      body: string;
    }>((resolve, reject) => {
      get(
        { hostname: '127.0.0.1', port, path, headers: { host, ...headers } },
        (res) => {
          let body = '';
          res.setEncoding('utf8');
          res.on('data', (chunk: string) => {
            body += chunk;
          });
          res.on('end', () =>
            resolve({
              status: res.statusCode,
              location: res.headers.location,
              cookie: res.headers['set-cookie']?.at(-1)?.split(';')[0],
              body,
            }),
          );
          res.on('error', reject);
        },
      ).on('error', reject);
    });
  }

  const forgedHeader = { 'x-forwarded-user': 'somebody-else' };
  equal((await request('/api/auth/session', forgedHeader)).body, 'null');
  equal((await request('/api/me/rooms', forgedHeader)).body, '');
  const login = await request('/auth/traq/login?returnTo=%2Frooms%2Ftrip');
  equal(login.status, 302);
  ok(login.location && login.cookie);
  const authorize = new URL(login.location);
  equal(
    authorize.href.split('?')[0],
    'https://q.trap.jp/api/v3/oauth2/authorize',
  );
  equal(authorize.searchParams.get('scope'), 'openid profile');
  equal(authorize.searchParams.get('redirect_uri'), callback);
  challenge = authorize.searchParams.get('code_challenge');
  ok(challenge);
  const callbackPath = `/auth/traq/callback?code=authorization-code&state=${authorize.searchParams.get('state')}`;
  equal((await request(callbackPath)).status, 400);
  equal(traq.mock.callCount(), 0);

  const signedIn = await request(callbackPath, { cookie: login.cookie });
  equal(signedIn.status, 302);
  equal(signedIn.location, `http://${host}/rooms/trip`);
  ok(signedIn.cookie);
  equal((await request(callbackPath, { cookie: login.cookie })).status, 400);
  equal(traq.mock.callCount(), 2);
  const session = { ...forgedHeader, cookie: signedIn.cookie };
  equal((await request('/api/auth/session', session)).body, 'verified-user');
  equal(
    (
      await request('/api/me/rooms', {
        ...session,
        'sec-fetch-site': 'cross-site',
      })
    ).body,
    '',
  );
});
