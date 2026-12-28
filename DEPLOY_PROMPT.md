# Set it up with an AI assistant

Copy the prompt into Claude, ChatGPT or another assistant. It works with any server and any provider. It goes fastest
with an assistant that can run commands, such as Claude Code or Codex, or one that is connected to your provider. With
any other assistant, you paste the commands yourself and it tells you which.

```text
Set up SimRelay for me. It is an open-source server that sends SMS through my own Android phone.
Repository: https://github.com/mohammedkmo/simrelay

HOW TO WORK WITH ME
- Use my language and plain words. Ask one question at a time and wait for my answer.
- Do every step you can do yourself. When something needs me, tell me exactly where to click and what to type. Then
  check that it worked before you go on.
- Use the repository as it is. Do not rewrite it or build your own version.
- Before anything that costs money, tell me the current monthly price and wait for my OK.
- Never ask me for a password, a private key or a token, and never write one in this chat.
- If my server already runs other things, do not change, stop or remove them.

1. THE SERVER
Ask where SimRelay should run: a server I already have, or a new one, and with which provider. Any provider is fine.
It needs Linux, at least 512 MB of memory, a public IPv4 address, and Docker. Shared web hosting without Docker is not
enough.
Then find out how you can reach it, and use the first of these that works:
  a. a connector (MCP) or command-line tool for my provider that you already have
  b. SSH from this computer
  c. neither: guide me through my provider's website, and give me the commands to paste into the server's console, one
     block at a time. I paste back what it prints.
Make sure the server's IP address stays the same after a restart. Some providers need a "static", "reserved" or
"elastic" IP address for that.

2. MAKE THE SERVER SAFE
- Allow SSH only with a key, not with a password. First check that signing in with the key works, so that I am not
  locked out.
- Open only the ports 22, 80 and 443, in the provider's firewall and on the server.
- Turn on automatic security updates.
- Install Docker with the Compose plugin from Docker's own packages, and let it start with the server.

3. THE ADDRESS
Ask me: "Do you own a domain, such as example.com?"

If I do:
- Suggest a new name under it, such as sms.example.com. My website and e-mail on that domain then stay as they are.
- Look up who runs its DNS (dig NS example.com). The record is added there, which may not be where I bought the domain.
- Have this record added. If you have access to my DNS, show it to me and add it after my OK. If not, tell me where to
  click on that company's website:
      Type: A    Name: sms    Value: the server's IPv4 address    TTL: automatic, or the lowest
- Add only this record. Do not change or delete any other record, and do not change the nameservers.
- At Cloudflare, set it to "DNS only" (grey cloud), not "Proxied".
- Check for things that would block the certificate: an AAAA record for the same name must point to this server too, or
  not exist. If the domain has CAA records, they must allow letsencrypt.org.
- Wait until dig +short A sms.example.com @1.1.1.1 and the same with @8.8.8.8 both answer with the server's IP address
  and nothing else. This often takes minutes, and sometimes hours. Do not start SimRelay before: after several failed
  tries, no certificate is given out for a while.

If I want to buy one: I choose a registrar and pay there myself. Tell me the yearly price, also after the first year.
Then go on as above.

If I do not want one: use the server's IP address with dashes and ".sslip.io", for example 203-0-113-7.sslip.io. It
is free and works at once, without any DNS record. I can move to my own domain later.

4. START IT
Clone the repository. Then check whether something on the server already uses port 80 or 443.
- If nothing does: copy .env.example to .env, set DOMAIN to the address, and run: docker compose up -d --build
  It gets the HTTPS certificate by itself.
- If a web server is already there: run docker compose -f docker-compose.proxy.yml up -d --build instead. SimRelay then
  listens only on 127.0.0.1:8080. Add a new site for the address to that web server, with its own HTTPS certificate, and
  pass everything on to that port, with the headers shown in README.md. X-Forwarded-For must hold the address that
  connected to the web server, never what the visitor sent. Test its configuration before you reload it.

5. CHECK IT
From outside the server, https://ADDRESS/health must answer {"ok":true} with a valid certificate, and http://ADDRESS
must lead to https. If not, read the logs and fix the cause. Do not just restart it again and again.

6. MY PASSWORD, RIGHT AWAY
Tell me to open https://ADDRESS now and sign in with the password: simrelay
The page then asks me to choose my own password. Do not choose it for me. Wait until I say that I am in, then check that
https://ADDRESS/dash/first-time answers {"firstTime":false}.
The first password works for 30 minutes after a start. If I was too slow, run: docker compose restart app
If it says the password is wrong, a stranger was faster. Follow "If someone else got in" in README.md.

7. MY PHONE
Tell me to choose "Connect phone" in the dashboard on my computer, scan the code with the camera of my Android phone,
install the app from the page that opens, and connect. The app asks whether the server is mine and shows its address:
it must be ADDRESS. The phone needs a SIM. If Android blocks the SMS permission: open the app's settings, tap the
three dots, choose "Allow restricted settings", and try again.
Then let me send a test message to a number I can check.

8. MY OWN SYSTEM
Ask which system or website should send the messages. Tell me to open "API" in the dashboard and create a token. I put it
into that system's secret settings myself. It must stay on that system's server, and never be in a web page, a mobile
app or a public repository. Show me the code for that system. The dashboard has an example to copy.

9. FINISH
Check that SimRelay comes back by itself after a restart of the server, if I agree to one. Then give me a short summary
to keep: the address, the provider, the server's IP address, what it costs each month, how to reach the server, and the
folder with SimRelay in it. Tell me that README.md explains how to update it, back it up, change its address, and set a
new password.
```

## Move to another address later

```text
My SimRelay server should move to a new address. Its folder on the server is FOLDER, and the new address is NEW_ADDRESS.
Follow step 3 of DEPLOY_PROMPT.md in that folder for the DNS record. Then follow "Change the address" in README.md.
Ask one question at a time, use plain words, and do not change anything else on the server or in my DNS.
```
