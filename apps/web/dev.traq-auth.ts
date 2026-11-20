import { createHash, randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const origin = 'http://127.0.0.1:5173';
const loginPath = '/auth/traq/login';
const callbackPath = '/auth/traq/callback';
const callback = origin + callbackPath;
const traqApi = 'https://q.trap.jp/api/v3';
const stateCookie = 'walican_dev_oauth';
const sessionCookie = 'walican_dev_session';
const loginSeconds = 10 * 60;
const sessionSeconds = 8 * 60 * 60;

interface TraqClient {
  id?: string;
  secret?: string;
}

function readCookie(req: IncomingMessage, name: string) {
  const prefix = `${name}=`;
  return req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith(prefix))
    ?.slice(prefix.length);
}

function cookie(name: string, value: string, path: string, maxAge: number) {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; HttpOnly; SameSite=Lax`;
}

function remember<T>(
  store: Map<string, T>,
  key: string,
  value: T,
  seconds: number,
) {
  store.set(key, value);
  setTimeout(() => store.delete(key), seconds * 1000).unref();
}

async function getTraqUsername(
  client: Required<TraqClient>,
  code: string,
  verifier: string,
) {
  const tokenResponse = await fetch(`${traqApi}/oauth2/token`, {
    method: 'POST',
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      client_id: client.id,
      client_secret: client.secret,
      code,
      redirect_uri: callback,
      code_verifier: verifier,
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenResponse.ok) throw new Error('traQ token exchange failed');
  const { access_token: token } = await tokenResponse.json();
  if (typeof token !== 'string' || !token)
    throw new Error('Missing traQ token');

  const userResponse = await fetch(`${traqApi}/users/me/oidc`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  });
  if (!userResponse.ok) throw new Error('traQ user lookup failed');
  const { preferred_username: username } = await userResponse.json();
  if (typeof username !== 'string' || !/^[\w-]{1,32}$/.test(username)) {
    throw new Error('Invalid traQ username');
  }
  return username;
}

export function devTraqAuth(client: TraqClient, apiTarget: string): Plugin {
  const logins = new Map<string, { verifier: string; returnTo: string }>();
  const sessions = new Map<string, string>();
  const host = new URL(origin).host;

  return {
    name: 'walican-traq-dev-auth',
    configureServer(server) {
      const { id, secret } = client;
      if (id && secret) {
        const target = new URL(apiTarget);
        if (
          server.config.server.host !== '127.0.0.1' ||
          server.config.server.port !== 5173 ||
          !server.config.server.strictPort ||
          target.protocol !== 'http:' ||
          target.hostname !== '127.0.0.1'
        ) {
          throw new Error(
            'Local traQ OAuth requires the loopback Vite and API addresses.',
          );
        }
      }

      server.middlewares.use((req, res, next) => {
        const url = new URL(req.url || '/', origin);
        delete req.headers['x-forwarded-user'];
        if (url.pathname.startsWith('/api/')) {
          const session = readCookie(req, sessionCookie);
          const username = session && sessions.get(session);
          const site = req.headers['sec-fetch-site'];
          if (
            username &&
            req.headers.host === host &&
            (!req.headers.origin || req.headers.origin === origin) &&
            (!site || site === 'same-origin' || site === 'none')
          ) {
            req.headers['x-forwarded-user'] = username;
          } else if (
            req.method === 'GET' &&
            url.pathname === '/api/auth/session'
          ) {
            res.setHeader('Cache-Control', 'no-store');
            res.setHeader('Content-Type', 'application/json');
            return res.end('null');
          }
          return next();
        }
        if (url.pathname !== loginPath && url.pathname !== callbackPath) {
          return next();
        }

        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('Referrer-Policy', 'no-referrer');
        if (req.headers.host !== host || url.origin !== origin) {
          return respond(
            res,
            400,
            `ローカル版は ${origin}/ から開いてください。`,
          );
        }
        if (req.method !== 'GET')
          return respond(res, 405, 'GET を使用してください。');
        if (!id || !secret) {
          return respond(
            res,
            503,
            'プロジェクト直下の .env に TRAQ_CLIENT_ID と TRAQ_CLIENT_SECRET を設定して、mise run dev を再起動してください。',
          );
        }

        if (url.pathname === loginPath) {
          const state = randomBytes(32).toString('base64url');
          const verifier = randomBytes(32).toString('base64url');
          const returnTo = new URL(
            url.searchParams.get('returnTo') || '/',
            origin,
          );
          remember(
            logins,
            state,
            {
              verifier,
              returnTo: returnTo.origin === origin ? returnTo.href : origin,
            },
            loginSeconds,
          );
          res.setHeader(
            'Set-Cookie',
            cookie(stateCookie, state, callbackPath, loginSeconds),
          );

          const authorize = new URL(`${traqApi}/oauth2/authorize`);
          authorize.search = new URLSearchParams({
            response_type: 'code',
            client_id: id,
            redirect_uri: callback,
            scope: 'openid profile',
            state,
            code_challenge: createHash('sha256')
              .update(verifier)
              .digest('base64url'),
            code_challenge_method: 'S256',
          }).toString();
          return redirect(res, authorize.href);
        }

        const state = url.searchParams.get('state');
        const code = url.searchParams.get('code');
        const login =
          state && state === readCookie(req, stateCookie) && logins.get(state);
        if (!login || !state) {
          return respond(
            res,
            400,
            'ログインの有効期限が切れました。アプリに戻って、もう一度ログインしてください。',
          );
        }
        logins.delete(state);
        const clearState = cookie(stateCookie, '', callbackPath, 0);
        res.setHeader('Set-Cookie', clearState);
        if (!code || url.searchParams.has('error')) {
          return respond(
            res,
            400,
            'traQ の認可が完了しませんでした。アプリに戻って、もう一度ログインしてください。',
          );
        }

        void getTraqUsername({ id, secret }, code, login.verifier)
          .then((username) => {
            const session = randomBytes(32).toString('base64url');
            remember(sessions, session, username, sessionSeconds);
            res.setHeader('Set-Cookie', [
              clearState,
              cookie(sessionCookie, session, '/api', sessionSeconds),
            ]);
            redirect(res, login.returnTo);
          })
          .catch(() =>
            respond(
              res,
              502,
              'traQ のログイン情報を取得できませんでした。Client の設定を確認して、もう一度ログインしてください。',
            ),
          );
      });
    },
  };
}

function respond(res: ServerResponse, status: number, message: string) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.end(message);
}

function redirect(res: ServerResponse, location: string) {
  res.statusCode = 302;
  res.setHeader('Location', location);
  res.end();
}
