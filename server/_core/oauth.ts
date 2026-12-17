import {
  COOKIE_NAME,
  ONE_YEAR_MS,
  OAUTH_STATE_COOKIE,
  decodeOAuthState,
} from "@shared/const";
import { parse as parseCookieHeader } from "cookie";
import { createHash, randomBytes } from "node:crypto";
import type { Express, Request, Response } from "express";
import * as db from "../db";
import { getSessionCookieOptions } from "./cookies";
import { sdk } from "./sdk";
import { consumeRequestLimit, verifyTurnstile } from "../customerSecurity";
import { getDb } from "../db";
import { customerAccounts } from "../../drizzle/schema";
import { eq } from "drizzle-orm";
import { createCustomerSession } from "../customerSession";
import { getPublicOrigin } from "../publicOrigin";

const GOOGLE_STATE_COOKIE = "__Host-google_oauth_state";
const GOOGLE_PKCE_COOKIE = "__Host-google_oauth_pkce";
const CUSTOMER_FLOW_COOKIE = "__Host-customer_google_flow";
const GOOGLE_OAUTH_COOKIE_OPTIONS = {
  secure: true,
  httpOnly: true,
  sameSite: "lax" as const,
  path: "/",
};

function googleRedirectUri(): string {
  const configured = (process.env.GOOGLE_REDIRECT_URI ||
    `${getPublicOrigin()}/api/oauth/google/callback`).trim();
  let parsed: URL;
  try {
    parsed = new URL(configured);
  } catch {
    throw new Error("GOOGLE_REDIRECT_URI must be a valid absolute URL");
  }
  const localHttp = parsed.protocol === "http:" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname);
  if ((parsed.protocol !== "https:" && !localHttp) || !parsed.hostname || parsed.username || parsed.password ||
      parsed.pathname !== "/api/oauth/google/callback" || parsed.search || parsed.hash) {
    throw new Error("GOOGLE_REDIRECT_URI must use HTTPS and the Google callback path");
  }
  return parsed.toString();
}

function makeGoogleAuthorizationUrl(clientId: string, state: string, verifier: string) {
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  for (const [key, value] of Object.entries({
    client_id: clientId,
    redirect_uri: googleRedirectUri(),
    response_type: "code",
    scope: "openid email profile",
    state,
    code_challenge: challenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  })) url.searchParams.set(key, value);
  return url.toString();
}

function setGoogleFlowCookies(res: Response, state: string, verifier: string, customerFlow: boolean) {
  const maxAge = 10 * 60 * 1000;
  res.cookie(GOOGLE_STATE_COOKIE, state, { ...GOOGLE_OAUTH_COOKIE_OPTIONS, maxAge });
  res.cookie(GOOGLE_PKCE_COOKIE, verifier, { ...GOOGLE_OAUTH_COOKIE_OPTIONS, maxAge });
  if (customerFlow) {
    res.cookie(CUSTOMER_FLOW_COOKIE, state, { ...GOOGLE_OAUTH_COOKIE_OPTIONS, maxAge });
  }
}

function clearGoogleFlowCookies(res: Response) {
  for (const name of [GOOGLE_STATE_COOKIE, GOOGLE_PKCE_COOKIE, CUSTOMER_FLOW_COOKIE]) {
    res.clearCookie(name, GOOGLE_OAUTH_COOKIE_OPTIONS);
  }
}

function getQueryParam(req: Request, key: string): string | undefined {
  const value = req.query[key];
  return typeof value === "string" ? value : undefined;
}

function allowOAuthStart(req: Request, scope: string, maximum: number) {
  const ip = req.ip || req.socket.remoteAddress || "unknown";
  return consumeRequestLimit(`oauth:${scope}:${ip}`, maximum, 15 * 60_000).allowed;
}

export function registerOAuthRoutes(app: Express) {
  // Verify the bot challenge in a POST body. Do not put short-lived security
  // tokens in query strings, browser history, proxy logs or referrer headers.
  app.post("/api/oauth/google/customer-login", async (req: Request, res: Response) => {
    if (!allowOAuthStart(req, "customer", 8)) {
      res.status(429).json({ error: "Too many login attempts. Please try again later." });
      return;
    }
    const token = typeof req.body?.turnstileToken === "string" ? req.body.turnstileToken : "";
    if (!token || !(await verifyTurnstile(token, req.ip))) {
      res.status(403).json({ error: "Turnstile verification failed" });
      return;
    }
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) {
      res.status(503).json({ error: "Google login is not configured" });
      return;
    }
    try {
      const state = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      setGoogleFlowCookies(res, state, verifier, true);
      res.setHeader("Cache-Control", "no-store");
      res.json({ url: makeGoogleAuthorizationUrl(clientId, state, verifier) });
    } catch (error) {
      console.error("[Google OAuth] Could not start customer login", error instanceof Error ? error.message : "unknown error");
      res.status(500).json({ error: "Google login could not be started" });
    }
  });

  app.get("/api/oauth/google/login", (req: Request, res: Response) => {
    if (!allowOAuthStart(req, "admin", 10)) {
      res.status(429).json({ error: "Too many login attempts. Please try again later." });
      return;
    }
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId || !process.env.GOOGLE_CLIENT_SECRET) {
      res.status(503).json({ error: "Google login is not configured" });
      return;
    }
    try {
      const state = randomBytes(32).toString("base64url");
      const verifier = randomBytes(32).toString("base64url");
      setGoogleFlowCookies(res, state, verifier, false);
      res.setHeader("Cache-Control", "no-store");
      res.redirect(302, makeGoogleAuthorizationUrl(clientId, state, verifier));
    } catch (error) {
      console.error("[Google OAuth] Could not start admin login", error instanceof Error ? error.message : "unknown error");
      res.status(503).json({ error: "Google login could not be started" });
    }
  });

  app.get("/api/oauth/google/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    const providerError = getQueryParam(req, "error");
    const cookieValues = parseCookieHeader(req.headers.cookie ?? "");
    const expectedState = cookieValues[GOOGLE_STATE_COOKIE];
    const codeVerifier = cookieValues[GOOGLE_PKCE_COOKIE];
    const customerFlow = Boolean(
      expectedState && cookieValues[CUSTOMER_FLOW_COOKIE] === expectedState
    );
    clearGoogleFlowCookies(res);
    res.setHeader("Cache-Control", "no-store");

    if (providerError) {
      const destination = customerFlow ? "/account" : "/admin2010";
      const reason = providerError === "access_denied" ? "cancelled" : "failed";
      res.redirect(302, `${destination}?authError=${reason}`);
      return;
    }
    if (!code || !state || !expectedState || !codeVerifier || state !== expectedState) {
      const destination = customerFlow ? "/account" : "/admin2010";
      res.redirect(302, `${destination}?authError=failed`);
      return;
    }

    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    if (!clientId || !clientSecret) {
      res.status(503).json({ error: "Google login is not configured" });
      return;
    }

    try {
      const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
        method: "POST",
        headers: { "content-type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          redirect_uri: googleRedirectUri(),
          grant_type: "authorization_code",
          code_verifier: codeVerifier,
        }),
        signal: AbortSignal.timeout(12_000),
      });
      if (!tokenResponse.ok)
        throw new Error(
          `Google token exchange failed (${tokenResponse.status})`
        );
      const tokenData = (await tokenResponse.json()) as {
        access_token?: string;
      };
      if (!tokenData.access_token)
        throw new Error("Google access token missing");

      const profileResponse = await fetch(
        "https://openidconnect.googleapis.com/v1/userinfo",
        {
          headers: { authorization: `Bearer ${tokenData.access_token}` },
          signal: AbortSignal.timeout(12_000),
        }
      );
      if (!profileResponse.ok)
        throw new Error(
          `Google profile lookup failed (${profileResponse.status})`
        );
      const profile = (await profileResponse.json()) as {
        sub?: string;
        name?: string;
        email?: string;
        email_verified?: boolean;
      };
      if (!profile.sub || !profile.email || profile.email_verified !== true) {
        res.status(403).json({ error: "A verified Google email is required" });
        return;
      }

      if (customerFlow) {
        const database = await getDb();
        if (!database) {
          res.status(503).json({ error: "Database unavailable" });
          return;
        }
        const email = profile.email.toLowerCase();
        const [existing] = await database
          .select()
          .from(customerAccounts)
          .where(eq(customerAccounts.email, email))
          .limit(1);
        let customerId: number;
        if (existing) {
          customerId = existing.id;
          await database
            .update(customerAccounts)
            .set({
              googleSub: profile.sub,
              emailVerifiedAt: existing.emailVerifiedAt || new Date(),
            })
            .where(eq(customerAccounts.id, existing.id));
        } else {
          const [created] = await database
            .insert(customerAccounts)
            .values({
              email,
              name: profile.name || null,
              googleSub: profile.sub,
              emailVerifiedAt: new Date(),
            })
            .$returningId();
          customerId = created.id;
        }
        await createCustomerSession(customerId, res);
        res.redirect(302, "/account?profile=required");
        return;
      }
      const openId = `google:${profile.sub}`;
      await db.upsertUser({
        openId,
        name: profile.name || profile.email,
        email: profile.email,
        loginMethod: "google",
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(openId, {
        name: profile.name || profile.email,
        expiresInMs: ONE_YEAR_MS,
      });
      res.cookie(COOKIE_NAME, sessionToken, {
        ...getSessionCookieOptions(req),
        maxAge: ONE_YEAR_MS,
      });
      res.redirect(302, "/admin2010");
    } catch (error) {
      console.error(
        "[Google OAuth] Callback failed",
        error instanceof Error ? error.message : "unknown error"
      );
      res.status(502).json({ error: "Google login failed" });
    }
  });

  app.get("/api/oauth/callback", async (req: Request, res: Response) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");

    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }

    // CSRF guard: the nonce in `state` must match the one-time cookie that
    // startLogin set in the browser that began this login. An attacker can
    // forge `state`, but cannot plant this cookie in the victim's browser.
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader(req.headers.cookie ?? "")[
      OAUTH_STATE_COOKIE
    ];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, {
      path: "/",
      secure: true,
      sameSite: "none",
    });

    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);

      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }

      await db.upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: new Date(),
      });

      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS,
      });

      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, {
        ...cookieOptions,
        maxAge: ONE_YEAR_MS,
      });

      res.redirect(302, "/");
    } catch (error) {
      console.error(
        "[OAuth] Callback failed",
        error instanceof Error ? error.message : "unknown error"
      );
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}
