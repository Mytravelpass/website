# Putting My Travel Pass online

The app is one small server (Node.js, no extra packages) plus a `data/` folder that holds the
database and uploaded documents. It runs the same way on a **cloud server** or on a **physical
server** in your office. Pick one option below.

Before you start, in every option:
1. Copy `.env.example` to `.env` and set at least `APP_URL`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`.
2. After the first start, sign in as admin and connect everything in **Admin › Integrations**
   (Travelport, payments, email, SMS/WhatsApp, webhooks). No restart needed.

---

## Option A — Cloud server (recommended)

Works on AWS (EC2 / Lightsail), Microsoft Azure, Google Cloud, DigitalOcean, Hetzner, Vultr, etc.

**Size:** 1–2 vCPU, 2 GB RAM, 40 GB disk is plenty to start. Choose a region close to your
customers (e.g. Middle East or Europe for Pakistan).

1. Create an **Ubuntu 24.04** server and point your domain (e.g. `app.yourdomain.com`) to its IP.
2. Install Docker:
   ```bash
   curl -fsSL https://get.docker.com | sh
   ```
3. Upload the project folder (or `git clone` it), then:
   ```bash
   cd travel-pass
   cp .env.example .env && nano .env
   docker compose up -d
   ```
4. Add HTTPS with Caddy (automatic certificates):
   ```bash
   sudo apt install -y caddy
   echo 'app.yourdomain.com {
     reverse_proxy 127.0.0.1:3000
     encode gzip
   }' | sudo tee /etc/caddy/Caddyfile
   sudo systemctl reload caddy
   ```
5. Open `https://app.yourdomain.com`. Done.

**Container platforms** (Render, Railway, Fly.io, AWS App Runner, Azure Container Apps,
Google Cloud Run): deploy the included `Dockerfile` and attach a **persistent volume at
`/app/data`**. Without a persistent volume, data is lost on every redeploy.

---

## Option B — Physical server (your office)

Any always-on computer works: a small server, a mini PC (Intel NUC) or a spare desktop.
Recommended: 4 GB RAM, SSD, wired internet, and a **UPS** so short power cuts don't stop it.

1. Install **Ubuntu Server 24.04** and Docker (`curl -fsSL https://get.docker.com | sh`).
2. Copy the project folder to the machine, create `.env`, then `docker compose up -d`.
3. Make it reachable over HTTPS **without opening ports or a fixed IP**, using Cloudflare Tunnel
   (free):
   - Add your domain to Cloudflare → Zero Trust → Networks → Tunnels → Create tunnel.
   - Copy the tunnel token into `.env` as `CLOUDFLARE_TUNNEL_TOKEN=...`
   - In the tunnel, add a public hostname `app.yourdomain.com` → `http://app:3000`
   - Start everything: `docker compose --profile tunnel up -d`
4. Set the machine's BIOS to "power on after power loss" so it restarts by itself.

On a physical server **you** are responsible for backups and hardware, so set up the backups below.

---

## Without Docker (any server)

```bash
# Node.js 22.13 or newer
npm i -g pm2
cp .env.example .env && nano .env
pm2 start server/index.js --name mytravelpass
pm2 save && pm2 startup     # restart automatically after reboot
```
Put Nginx or Caddy in front for HTTPS (same as Option A step 4).

---

## Backups (do this for every option)

Everything important is inside the `data/` folder.

- **Quick:** Admin › System › *Download database backup* (do it weekly).
- **Automatic (daily, keeps 14 days):**
  ```bash
  sudo crontab -e
  # add this line (adjust the path):
  0 3 * * * tar -czf /backups/mtp-$(date +\%F).tar.gz -C /home/ubuntu/travel-pass data && find /backups -name 'mtp-*.tar.gz' -mtime +14 -delete
  ```
- Copy backups off the machine too (cloud storage, another server, or an external drive).
  For a physical server this is essential.

## Updating

```bash
cd travel-pass
# replace the files with the new version (keep .env and data/)
docker compose up -d --build
```
The server finishes open requests before restarting, and the database is upgraded automatically.

## Monitoring

Point a free uptime monitor (UptimeRobot, Better Stack) at `https://app.yourdomain.com/api/health`.
It alerts you by email/WhatsApp if the site ever stops answering.

## Scaling later

One server comfortably handles a busy agency. When you outgrow it:
move the database to PostgreSQL, the search cache to Redis, and uploads to S3-compatible storage,
then run several app servers behind a load balancer. The code is structured for this (see README).
