const express = require("express");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const chatModel = require("../models/chat.model");
const messageModel = require("../models/message.model");
const userModel = require("../models/user.model");
const aiServices = require("../services/ai.service");

const router = express.Router();

router.post("/logout", (req, res) => {
  res.clearCookie("token");
  res.json({ message: "Logged out successfully." });
});

async function authenticateFrontendRequest(req, res, next) {
  const token = req.cookies?.token;
  if (!token) {
    return res.status(401).json({ message: "Please sign in to continue." });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, process.env.JWT_SECRET);
  } catch {
    return res.status(401).json({ message: "Your session is invalid. Please sign in again." });
  }

  const user = await userModel.findById(decoded.id || decoded._id);
  if (!user) {
    return res.status(401).json({ message: "Your account could not be found. Please sign in again." });
  }

  req.user = user;
  return next();
}

function isValidChatId(chatId) {
  return mongoose.Types.ObjectId.isValid(chatId);
}

router.use(authenticateFrontendRequest);

router.get("/me", (req, res) => {
  res.json({
    _id: req.user._id,
    email: req.user.email,
    fullName: req.user.fullName,
  });
});

router.get("/chats", async (req, res) => {
  const chats = await chatModel
    .find({ user: req.user._id })
    .sort({ lastActivity: -1 })
    .select("title lastActivity createdAt")
    .lean();
  res.json({ chats });
});

router.post("/chats", async (req, res) => {
  const title = req.body.title?.trim();
  if (!title) {
    return res.status(400).json({ message: "A chat title is required." });
  }

  const chat = await chatModel.create({ user: req.user._id, title: title.slice(0, 60) });
  res.status(201).json({
    chat: {
      _id: chat._id,
      title: chat.title,
      lastActivity: chat.lastActivity,
    },
  });
});

router.get("/chats/:chatId/messages", async (req, res) => {
  if (!isValidChatId(req.params.chatId)) {
    return res.status(400).json({ message: "Invalid chat ID." });
  }

  const chat = await chatModel.findOne({
    _id: req.params.chatId,
    user: req.user._id,
  }).select("_id");
  if (!chat) {
    return res.status(404).json({ message: "Chat not found." });
  }

  const messages = await messageModel
    .find({ chat: chat._id, user: req.user._id })
    .sort({ createdAt: 1 })
    .select("content role createdAt")
    .lean();
  res.json({ messages });
});

router.post("/chats/:chatId/messages", async (req, res) => {
  const { chatId } = req.params;
  const content = req.body.content?.trim();

  if (!isValidChatId(chatId)) {
    return res.status(400).json({ message: "Invalid chat ID." });
  }
  if (!content) {
    return res.status(400).json({ message: "A message is required." });
  }
  if (content.length > 12000) {
    return res.status(400).json({ message: "Messages must be 12,000 characters or fewer." });
  }

  const chat = await chatModel.findOne({ _id: chatId, user: req.user._id });
  if (!chat) {
    return res.status(404).json({ message: "Chat not found." });
  }

  const history = await messageModel
    .find({ chat: chat._id, user: req.user._id })
    .sort({ createdAt: -1 })
    .limit(20)
    .lean();
  history.reverse();

  const userMessage = await messageModel.create({
    chat: chat._id,
    user: req.user._id,
    content,
    role: "user",
  });
  chat.lastActivity = new Date();
  await chat.save();

  let response;
  try {
    response = await aiServices.generateResponse([
      ...history.map((message) => ({
        role: message.role,
        parts: [{ text: message.content }],
      })),
      { role: "user", parts: [{ text: content }] },
    ]);
  } catch (error) {
    console.error("Frontend chat AI response failed:", error);
    return res.status(502).json({
      message: "The AI service could not respond. Your message is saved; please try again.",
    });
  }

  if (!response?.trim()) {
    return res.status(502).json({
      message: "The AI service returned an empty response. Your message is saved; please try again.",
    });
  }

  const assistantMessage = await messageModel.create({
    chat: chat._id,
    user: req.user._id,
    content: response,
    role: "model",
  });
  chat.lastActivity = assistantMessage.createdAt;
  await chat.save();

  res.json({
    message: {
      _id: assistantMessage._id,
      content: assistantMessage.content,
      role: assistantMessage.role,
      createdAt: assistantMessage.createdAt,
    },
  });
});

router.delete("/chats/:chatId", async (req, res) => {
  if (!isValidChatId(req.params.chatId)) {
    return res.status(400).json({ message: "Invalid chat ID." });
  }

  const chat = await chatModel.findOneAndDelete({
    _id: req.params.chatId,
    user: req.user._id,
  });
  if (!chat) {
    return res.status(404).json({ message: "Chat not found." });
  }
  await messageModel.deleteMany({ chat: chat._id, user: req.user._id });
  res.json({ message: "Chat deleted successfully." });
});

module.exports = router;