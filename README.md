# SimRelay

[simrelay.mohammedk.me](https://simrelay.mohammedk.me)

Send SMS from your own systems through your own Android phone and SIM. No SMS provider, and no cost beyond your normal
SMS plan.

Your system calls one endpoint on your server. The phone stays connected to that server and sends each message with
its SIM. A small dashboard shows what was sent, and lets you set limits and manage the API token.

![The app before connecting, scanning the code, ready to send, and in Arabic](docs/app-screens.png)

It suits a modest number of messages to people who expect them: birthday wishes, reminders, notifications, sign-in
codes. It is not made for bulk marketing. Mobile operators block SIMs that send it.

## Set it up

You need an Android phone with a SIM, and a computer for the server: a small rented one, one you already have, or your
own at home.

**With an AI assistant:** paste the prompt in [DEPLOY_PROMPT.md](DEPLOY_PROMPT.md). It works with any provider, and also
covers the domain.

### By hand, on a server

1. **Server.** Any Linux server with [Docker](https://docs.docker.com/engine/install/) and a public IPv4 address that does
   not change. 512 MB of memory is enough. Open the ports 80 and 443 in its firewall.
2. **Domain.** At the company that manages your domain's DNS, add one record. Your website and e-mail are not affected.

   | Type | Name | Value | TTL |
   | --- | --- | --- | --- |
   | A | `sms` | your server's IPv4 address | automatic |

   At Cloudflare, choose **DNS only**, not **Proxied**. Then wait until `dig +short sms.example.com` answers with your
   server's address. No domain? Use the IP address with dashes and `.sslip.io`, such as `203-0-113-7.sslip.io`. It works
   without any record.
3. **Start it.** The HTTPS certificate is set up for you.

   ```bash
   git clone https://github.com/mohammedkmo/simrelay.git && cd simrelay
   cp .env.example .env        # then set DOMAIN in it, such as DOMAIN=sms.example.com
   docker compose up -d --build
   ```

4. **Sign in at once.** Open `https://sms.example.com` and use the password `simrelay`. The dashboard asks you to choose
   your own before it does anything else. If that password does not work on a new server, see [Security](#security).
5. **Phone.** Choose **Connect phone** in the dashboard and scan the code with the phone's camera. The page that opens has
   the app. If the app is already installed, choose **Scan code** in it.

### On a server that already runs other websites

Use the other Compose file. SimRelay then listens only on `127.0.0.1:8080`, and your web server passes requests on to it:

```bash
docker compose -f docker-compose.proxy.yml up -d --build
```

For Nginx, with a certificate from Certbot for example:

```nginx
server {
    listen 443 ssl;
    server_name sms.example.com;
    ssl_certificate     /etc/letsencrypt/live/sms.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/sms.example.com/privkey.pem;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $remote_addr;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_read_timeout 60s;
    }
}
```

With another web server, set the same headers. `X-Forwarded-For` matters most: it must hold the address that connected to
your web server, and never what the visitor sent. SimRelay uses it to stop people who guess passwords.

### At home, without a domain

The phone and the computer must be on the same network.

```bash
docker build -t simrelay server
docker run -d --name simrelay --restart unless-stopped -p 8080:8080 -v simrelay:/data simrelay
```

Open the dashboard through the computer's network address, such as `http://192.168.1.20:8080`, not `localhost`. There is
no HTTPS this way, so use it only on a network you trust, and do not open the port to the internet.

## Look after it

Run these in the folder with SimRelay in it. If you use the other Compose file, add `-f docker-compose.proxy.yml` after
`docker compose`.

**Update.** This also brings in security updates for the parts SimRelay runs on, so do it every month or so.

```bash
git pull && docker compose build --pull && docker compose pull --ignore-buildable && docker compose up -d
```

**Back up.** The copy holds your messages, so keep it somewhere safe.

```bash
docker compose stop app && docker compose cp app:/data ./backup && docker compose start app
```

**Change the address.** Add the DNS record for the new name first. Then put both names in `.env`, as in
`DOMAIN=new.example.com, sms.example.com`, and run `docker compose up -d`. In the app, choose **Disconnect** and scan a
new code from the dashboard at the new address. Change the address in your own system. When both work, remove the old name
from `.env` and run the command again.

**Forgot the dashboard password.** This prints a temporary one, and you choose your own when you sign in.

```bash
docker compose exec app npm run reset-password
```

## Send a message

```bash
curl -X POST https://your-domain/api/send \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"to": "+9647701234567", "text": "Happy birthday!"}'
```

The answer is `202` with `{"id": "...", "status": "queued"}`. Errors come back as `{"error": "..."}`:

| Status | Meaning |
| --- | --- |
| 400 | The number or the text is not valid |
| 401 | The token is missing or wrong |
| 429 | The queue is full |

A message is sent at most once. If the phone goes silent in the middle of sending, the message is marked as failed
instead of being sent again.

## The phone

- Android 8 or newer, with a SIM that can send SMS. iPhones do not let apps send SMS.
- Keep it charged and online. Accept **Keep running in the background** in the app.
- The app is installed from your own server, not from Google Play, which restricts apps that send SMS. Android may
  therefore block the SMS permission at first: open the app's settings, tap the three dots at the top right, and choose
  **Allow restricted settings**.
- Google is introducing [developer verification](https://developer.android.com/developer-verification) for apps
  installed outside Google Play. In countries where it applies, the APK has to come from a verified developer, or the
  phone's owner has to turn on installing unverified apps.
- Android also takes permissions away from apps it sees as unused, sometimes right after installing. The app has a step,
  **Keep the SMS permission**, that opens the setting to turn this off.
- With two SIMs, choose a default SIM for SMS in the phone's settings.

## Limits

The defaults are 10 a minute and 100 a day, and you can change both in the dashboard. Messages over a limit wait. The
most you can set is 30 a minute, because Android stops an app that sends faster. Long messages count as several: one
SMS holds 160 Latin characters, or 70 when the text has Arabic or emoji.

## Security

**If someone else got in,** or the first password does not work on a new server, run this. It signs everyone out,
disconnects the phone, stops the API token, cancels waiting messages, and prints a temporary password.

```bash
docker compose exec app npm run lock-out
```

- **First password.** Until you have chosen your own, `simrelay` does nothing but let you choose it. On the internet it
  works for 30 minutes after a start. To get another 30, run `docker compose restart app`.
- **Guessing.** After 10 wrong passwords or codes, an address is blocked for 15 minutes. Easy passwords are refused.
- **Secrets.** Passwords, the API token and the phone's key are stored only as hashes. A new token replaces the old one at
  once. A pairing code works once, for 10 minutes.
- **Your phone obeys only your server.** The app accepts plain HTTP only on private networks. There, it makes the server
  prove who it is before every request, so a stranger's computer at the same address on another network gets nothing. It
  also names the server and asks you before it connects.
- **At home there is no encryption.** Someone who listens in on your home network could read your password, the messages
  and the phone's key, and with them send SMS from your number. Use a domain with HTTPS if you do not trust everyone on
  that network.
- **Messages** are kept so the dashboard can show them, and erased after 30 days. They are not encrypted on the server, so
  whoever controls the server can read them.
- **Containers** run without administrator rights, and cannot change their own files.

Give the API token only to your own server. Never put it in a website, a mobile app or a public repository: whoever has it
can send SMS from your number.

Found a security problem? Please report it privately, through **Security → Report a vulnerability** on GitHub.

## Development

```bash
cd server && npm install && npm test && npm start
```

```bash
cd android && ./gradlew testDebugUnitTest publishToServer
```

`publishToServer` builds the APK and puts it in `server/public`, where the server offers it for download. It needs JDK
17 and the Android SDK.

The APK in this repository is signed with the project's own key. Its certificate has this SHA-256 fingerprint:

```text
e404fba12abe01006b84aafc6452dd50645fb9120c535f0efa9af683faf70207
```

The website is in `docs`. When you change the prompt in `DEPLOY_PROMPT.md` or the rules in `server/src/sms.js`, change the
copies there too. `npm test` tells you when they differ.

**Before you publish an APK of your own,** sign it with your own key. Without one it is signed with your computer's debug key, and
people would have to uninstall the app to move to a properly signed version later. Create a key, keep a backup of it,
and describe it in `android/keystore.properties` (ignored by Git) with `storeFile`, `storePassword`, `keyAlias` and
`keyPassword`:

```bash
keytool -genkeypair -keystore android/release.jks -alias simrelay -keyalg RSA -keysize 4096 -validity 10000
```

## License

MIT. The bundled Rubik font is under the [SIL Open Font License](server/public/fonts/OFL.txt). The app reads QR codes
with [ZXing](https://github.com/zxing/zxing), under the Apache License 2.0.
