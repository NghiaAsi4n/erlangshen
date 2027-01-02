# Deployment

Docker Compose runs PostgreSQL, the gateway and the four services in production mode. The website and the desktop
app are built and published separately. This repository does not contain a cloud deployment.

## Start the stack

```bash
cp .env.example .env   # then fill in every empty password and secret
docker compose up -d --build --wait
```

Compose refuses to start while a required value is missing. Only the gateway and PostgreSQL get a host port, both on the
loopback address by default.

To check that data survives new containers, set `ADMIN_EMAIL` and `ADMIN_PASSWORD` and run
`python scripts/verify_persistence.py`. It recreates the containers.

`infra/postgres/init.sql` runs only on an empty volume. A `pgdata` volume from before the schemas existed has to be
recreated, which **deletes its data**: back it up first.

## Website

```bash
npm ci
npm run build:contracts
npm run build:web
npm run start --workspace=@erlangshen/web
```

Set `NEXT_PUBLIC_API_URL` before the build, because Next.js writes it into the bundle.

## Production checklist

- [ ] `NODE_ENV` is `production`, so the public development accounts do not exist.
- [ ] `JWT_SECRET`, `INTERNAL_SERVICE_SECRET` and the four database passwords are generated separately.
- [ ] `ADMIN_EMAIL` is set, with `ADMIN_PASSWORD` or a Google account of that address.
- [ ] `GOOGLE_CLIENT_ID` is set, and the public web address is one of its authorized origins.
- [ ] TLS ends at a reverse proxy in front of the gateway (8080) and the website (3000).
- [ ] `CORS_ORIGINS` lists the public web address, and `TRUST_PROXY` is `true` behind that proxy.
- [ ] At least one AI key is set, and `VIETQR_*` if payments are accepted.
- [ ] PostgreSQL is backed up. Compose does not do this.
- [ ] Desktop installers are signed and published with their SHA-256 checksums through `/api/v1/admin/releases`.
