const { OAuth2Client } = require("google-auth-library");
const crypto = require("crypto");

function base64Url(value) {
  return Buffer.from(value).toString("base64url");
}

function createRawMessage(sender, recipient, code) {
  const boundary = `nova-${crypto.randomBytes(16).toString("hex")}`;
  const text = `Your Nova AI verification code is ${code}. It expires in 10 minutes. If you did not request this, you can ignore this email.`;
  const html = `<p>Your Nova AI verification code is:</p><p style="font-size:28px;font-weight:bold;letter-spacing:8px">${code}</p><p>It expires in 10 minutes. If you did not request this, you can ignore this email.</p>`;
  const message = [
    `From: "Nova AI" <${sender}>`,
    `To: ${recipient}`,
    "Subject: Your Nova AI verification code",
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 7bit",
    "",
    text,
    `--${boundary}`,
    "Content-Type: text/html; charset=UTF-8",
    "Content-Transfer-Encoding: 7bit",
    "",
    html,
    `--${boundary}--`,
  ].join("\r\n");

  return base64Url(message);
}

async function sendOtp(email, code) {
  const { GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, GOOGLE_REFRESH_TOKEN } = process.env;
  const sender = process.env.SENDER || process.env.GOOGLE_USER;
  if (!GOOGLE_CLIENT_ID || !GOOGLE_CLIENT_SECRET || !GOOGLE_REFRESH_TOKEN || !sender) {
    throw new Error("Gmail OAuth environment variables are not configured.");
  }
  if (!/^[^\s]+\.apps\.googleusercontent\.com$/.test(GOOGLE_CLIENT_ID)) {
    const configError = new Error("GOOGLE_CLIENT_ID must be a Google OAuth client ID ending in .apps.googleusercontent.com.");
    configError.code = "GMAIL_OAUTH_INVALID_CLIENT_ID";
    throw configError;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(sender)) {
    throw new Error("The Gmail sender address is invalid.");
  }

  const oauthClient = new OAuth2Client(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET);
  oauthClient.setCredentials({ refresh_token: GOOGLE_REFRESH_TOKEN });
  let accessToken;
  try {
    ({ token: accessToken } = await oauthClient.getAccessToken());
  } catch (error) {
    const reason = error.response?.data?.error || error.code || error.name || "unknown";
    const authError = new Error(`Gmail OAuth token request failed (${reason}).`);
    authError.code = `GMAIL_OAUTH_${reason}`;
    throw authError;
  }

  if (!accessToken) {
    const authError = new Error("Gmail OAuth did not return an access token.");
    authError.code = "GMAIL_OAUTH_NO_ACCESS_TOKEN";
    throw authError;
  }

  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ raw: createRawMessage(sender, email, code) }),
  });

  if (!response.ok) {
    const result = await response.json();
    const reason = result.error?.status || result.error?.errors?.[0]?.reason || `HTTP_${response.status}`;
    const apiError = new Error(`Gmail API rejected the message (${reason}).`);
    apiError.code = `GMAIL_API_${reason}`;
    throw apiError;
  }
}

module.exports = { sendOtp };
