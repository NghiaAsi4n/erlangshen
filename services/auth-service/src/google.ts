import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";

/** What a verified Google ID token says about the person. */
export interface GoogleIdentity {
  sub: string;
  email: string;
  name?: string;
  /** Google runs this mailbox, so the address still belongs to this person and can be matched to an account. */
  ownsEmail: boolean;
}

/** Returns null for a token that is forged, expired or not meant for this app; throws if Google is unreachable. */
export type VerifyGoogle = (idToken: string) => Promise<GoogleIdentity | null>;

export class GoogleUnavailableError extends Error {}

const KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const KEYS_MAX_AGE = 60 * 60_000;
/** Limits refetching, because the key id comes from an unverified token. */
const KEYS_MIN_AGE = 60_000;

const claimsSchema = z.object({
  sub: z.string().min(1),
  email: z.string().email(),
  email_verified: z.literal(true),
  name: z.string().optional(),
  hd: z.string().optional(),
});

export function createGoogleVerifier(clientId: string, fetcher: typeof fetch = fetch): VerifyGoogle {
  let keys = new Map<string, crypto.KeyObject>();
  let fetchedAt = 0;

  async function getKey(kid: string): Promise<crypto.KeyObject | undefined> {
    const age = Date.now() - fetchedAt;
    if (age > KEYS_MAX_AGE || (!keys.has(kid) && age > KEYS_MIN_AGE)) {
      try {
        const res = await fetcher(KEYS_URL, { signal: AbortSignal.timeout(5000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const body = (await res.json()) as { keys: Array<crypto.JsonWebKey & { kid: string }> };
        keys = new Map(body.keys.map((jwk) => [jwk.kid, crypto.createPublicKey({ key: jwk, format: "jwk" })]));
        fetchedAt = Date.now();
      } catch (err) {
        throw new GoogleUnavailableError(`Could not load Google's public keys: ${(err as Error).message}`);
      }
    }
    return keys.get(kid);
  }

  return async (idToken) => {
    const kid = jwt.decode(idToken, { complete: true })?.header.kid;
    const key = kid ? await getKey(kid) : undefined;
    if (!key) return null;
    let payload: unknown;
    try {
      payload = jwt.verify(idToken, key, {
        algorithms: ["RS256"],
        audience: clientId,
        issuer: ["https://accounts.google.com", "accounts.google.com"],
      });
    } catch {
      return null;
    }
    const claims = claimsSchema.safeParse(payload);
    if (!claims.success) return null;
    const { sub, email, name, hd } = claims.data;
    return { sub, email, name, ownsEmail: Boolean(hd) || email.toLowerCase().endsWith("@gmail.com") };
  };
}
