import crypto from "node:crypto";
import jwt from "jsonwebtoken";
import { describe, expect, it, vi } from "vitest";
import { createGoogleVerifier, GoogleUnavailableError } from "./google.js";

const google = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const attacker = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
const CLAIMS = { sub: "1", email: "a@gmail.com", email_verified: true, name: "A" };
const OPTIONS: jwt.SignOptions = {
  algorithm: "RS256",
  keyid: "k1",
  audience: "client-id",
  issuer: "https://accounts.google.com",
  expiresIn: 60,
};
const sign = (claims: object = {}, options: jwt.SignOptions = {}, key = google.privateKey) =>
  jwt.sign({ ...CLAIMS, ...claims }, key, { ...OPTIONS, ...options });

const jwks = vi.fn(async () =>
  Response.json({ keys: [{ ...google.publicKey.export({ format: "jwk" }), kid: "k1", alg: "RS256" }] }),
);

describe("Google ID tokens", () => {
  const verify = createGoogleVerifier("client-id", jwks as never);

  it("accepts a genuine token and fetches the keys once", async () => {
    const expected = { sub: "1", email: "a@gmail.com", name: "A", ownsEmail: true };
    expect(await verify(sign())).toEqual(expected);
    expect(await verify(sign())).toEqual(expected);
    expect(jwks).toHaveBeenCalledTimes(1);
  });

  it("trusts the address only when Google runs the mailbox", async () => {
    expect((await verify(sign({ email: "a@company.com", hd: "company.com" })))?.ownsEmail).toBe(true);
    expect((await verify(sign({ email: "a@company.com" })))?.ownsEmail).toBe(false);
  });

  it.each([
    ["another app's token", sign({}, { audience: "other-app" })],
    ["another issuer", sign({}, { issuer: "https://evil.example" })],
    ["an expired token", sign({}, { expiresIn: -60 })],
    ["a forged signature", sign({}, {}, attacker.privateKey)],
    ["an unknown key", sign({}, { keyid: "k2" })],
    ["an unverified email", sign({ email_verified: false })],
    ["an unsigned token", jwt.sign(CLAIMS, "", { ...OPTIONS, algorithm: "none" })],
    [
      "the public key used as an HMAC secret",
      jwt.sign(CLAIMS, crypto.createSecretKey(Buffer.from(google.publicKey.export({ format: "pem", type: "spki" }))), {
        ...OPTIONS,
        algorithm: "HS256",
      }),
    ],
    ["garbage", "not-a-token"],
  ])("rejects %s", async (_name, token) => {
    expect(await verify(token)).toBeNull();
  });

  it("reports an outage instead of rejecting the person", async () => {
    const offline = createGoogleVerifier("client-id", (async () => new Response("", { status: 500 })) as never);
    await expect(offline(sign())).rejects.toThrow(GoogleUnavailableError);
  });
});
