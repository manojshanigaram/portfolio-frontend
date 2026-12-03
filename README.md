# Portfolio contact upgrade

Netlify builds the existing static site into public/ and bundles the contact function separately. The existing Render service is not needed after migration.

## Setup
- Rotate any previously exposed Telegram bot token via BotFather. Start the bot in Telegram and obtain your private chat ID via getUpdates. Never commit credentials.
- In Netlify project configuration, add MONGO_URI (same value as Render), TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, scoped to Functions where available. DB_NAME is optional; omit it to use the database selected by the existing URI. Confirm the existing contacts collection.
- Configure MongoDB Atlas network access for Netlify outbound connectivity and use a least-privilege database account.
- Use the Netlify deploy preview to test valid and invalid submissions, check MongoDB and Telegram, and confirm the original site assets and navigation. Configure preview environment variables separately if necessary.
- Merge only after testing; redeploy production and verify before disabling Render.
- Local development: npm install, copy .env.example to .env, fill values, then npx netlify-cli dev.

Messages are saved before Telegram delivery. Failed notifications are recorded in notificationStatus; no automatic retry is implemented. Basic honeypot protection is included, but production abuse may require CAPTCHA or rate limiting. Telegram is awaited with a four-second timeout; serverless and database cold starts may still occur. Free-tier usage limits apply. Visitor contact details are shared with Telegram for notification delivery.
