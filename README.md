# NovaAi-chatGPT-Clone

A ChatGPT-inspired AI chatbot featuring intelligent responses, persistent chat history, and contextual memory of the last 20 conversations.

## Gmail OTP sign-in

The sign-in and account creation forms send a six-digit, one-time code to the user's email. Codes expire after 10 minutes, can be resent once per minute, and allow five verification attempts.

Configure these server-side values in `backend/.env`:

- `GOOGLE_CLIENT_ID`
- `GOOGLE_CLIENT_SECRET`
- `GOOGLE_REFRESH_TOKEN`
- `SENDER` or `GOOGLE_USER` (the Gmail address authorized for sending)

Enable the Gmail API in the Google Cloud project and authorize the refresh token with the `https://www.googleapis.com/auth/gmail.send` scope. If logs show `GMAIL_OAUTH_disabled_client`, re-enable the OAuth client in Google Cloud or create a replacement and update the matching client ID, secret, and refresh token in `backend/.env`. If logs show `GMAIL_OAUTH_invalid_grant`, the refresh token is expired or revoked; generate a new one with the required scope. Keep these credentials only in the backend environment; never put them in frontend code. Start the backend with `cd backend` and `npm start`.
