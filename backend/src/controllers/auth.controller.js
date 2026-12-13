const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const otpModel = require("../models/otp.model");
const userModel = require("../models/user.model");
const emailService = require("../services/email.service");

const OTP_TTL_MS = 10 * 60 * 1000;
const RESEND_DELAY_MS = 60 * 1000;
const MAX_ATTEMPTS = 5;

function hashOtp(email, purpose, code) {
  return crypto
    .createHmac("sha256", process.env.JWT_SECRET)
    .update(`${email}:${purpose}:${code}`)
    .digest("hex");
}

function validEmail(email) {
  return typeof email === "string" &&
    email.length <= 254 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

async function sendOtp(req, res) {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const purpose = req.body.purpose;
  const fullName = typeof req.body.fullName === "string" ? req.body.fullName.trim() : "";

  if (!validEmail(email)) {
    return res.status(400).json({ message: "Enter a valid email address." });
  }
  if (purpose !== "login" && purpose !== "register") {
    return res.status(400).json({ message: "Choose sign in or account creation." });
  }

  let nameParts;
  if (purpose === "register") {
    const parts = fullName.split(/\s+/).filter(Boolean);
    if (parts.length < 2 || fullName.length > 100) {
      return res.status(400).json({ message: "Enter your first and last name." });
    }
    nameParts = { firstName: parts[0], lastName: parts.slice(1).join(" ") };
  }

  const existingUser = await userModel.findOne({ email }).select("_id");
  if (purpose === "register" && existingUser) {
    return res.status(409).json({ message: "An account with this email already exists. Sign in instead." });
  }
  if (purpose === "login" && !existingUser) {
    return res.status(404).json({ message: "No account was found for this email." });
  }

  const existingChallenge = await otpModel.findOne({ email, purpose });
  if (existingChallenge && Date.now() - existingChallenge.lastSentAt.getTime() < RESEND_DELAY_MS) {
    return res.status(429).json({ message: "Please wait a minute before requesting another code." });
  }

  const code = crypto.randomInt(100000, 1000000).toString();
  const now = new Date();
  await otpModel.findOneAndUpdate(
    { email, purpose },
    {
      codeHash: hashOtp(email, purpose, code),
      fullName: nameParts,
      attempts: 0,
      expiresAt: new Date(now.getTime() + OTP_TTL_MS),
      lastSentAt: now,
    },
    { upsert: true, runValidators: true, setDefaultsOnInsert: true }
  );

  try {
    await emailService.sendOtp(email, code);
  } catch (error) {
    await otpModel.deleteOne({ email, purpose });
    const errorCode = error.code || error.name || "unknown error";
    console.error("Gmail OTP delivery failed:", errorCode);
    const message = errorCode === "GMAIL_OAUTH_disabled_client"
      ? "The Google OAuth client is disabled. Re-enable it or replace its credentials in the backend environment."
      : errorCode === "GMAIL_OAUTH_INVALID_CLIENT_ID"
        ? "The configured Google client ID is invalid. Add the OAuth client ID ending in .apps.googleusercontent.com to the backend environment."
      : "The verification email could not be sent. Please try again later.";
    return res.status(503).json({ message });
  }

  return res.json({ message: "A verification code has been sent to your email." });
}

async function verifyOtp(req, res) {
  const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
  const code = typeof req.body.code === "string" ? req.body.code.trim() : "";
  const purpose = req.body.purpose;

  if (!validEmail(email) || !/^\d{6}$/.test(code) || (purpose !== "login" && purpose !== "register")) {
    return res.status(400).json({ message: "Enter your email and the 6-digit verification code." });
  }

  const challenge = await otpModel.findOne({ email, purpose });
  if (!challenge || challenge.expiresAt.getTime() <= Date.now()) {
    if (challenge) await otpModel.deleteOne({ _id: challenge._id });
    return res.status(400).json({ message: "This code has expired. Request a new one." });
  }

  const suppliedHash = Buffer.from(hashOtp(email, purpose, code), "hex");
  const expectedHash = Buffer.from(challenge.codeHash, "hex");
  if (suppliedHash.length !== expectedHash.length || !crypto.timingSafeEqual(suppliedHash, expectedHash)) {
    const attempts = challenge.attempts + 1;
    if (attempts >= MAX_ATTEMPTS) {
      await otpModel.deleteOne({ _id: challenge._id });
      return res.status(429).json({ message: "Too many incorrect codes. Request a new one." });
    }
    await otpModel.updateOne({ _id: challenge._id }, { $inc: { attempts: 1 } });
    return res.status(400).json({ message: `Incorrect code. ${MAX_ATTEMPTS - attempts} attempts remaining.` });
  }

  const consumedChallenge = await otpModel.findOneAndDelete({
    _id: challenge._id,
    codeHash: challenge.codeHash,
    expiresAt: { $gt: new Date() },
  });
  if (!consumedChallenge) {
    return res.status(400).json({ message: "This code has already been used or expired. Request a new one." });
  }

  let user;
  if (purpose === "register") {
    try {
      user = await userModel.create({
        email,
        fullName: consumedChallenge.fullName,
      });
    } catch (error) {
      if (error.code === 11000) {
        return res.status(409).json({ message: "An account with this email already exists. Sign in instead." });
      }
      throw error;
    }
  } else {
    user = await userModel.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "No account was found for this email." });
    }
  }

  const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });

  return res.json({
    message: purpose === "register" ? "Account created successfully." : "Signed in successfully.",
    _id: user._id,
    email: user.email,
    fullName: user.fullName,
  });
}

module.exports = { sendOtp, verifyOtp };
