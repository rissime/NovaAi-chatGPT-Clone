const express = require("express");
const chatModel = require("../models/chat.model");

async function authChat(req, res) {
  const { title } = req.body;
  const user = req.user;
  const chat = await chatModel.create({
    user: user._id,
    title,
  });
  res.status(201).json({
    message: "Chat created is successfully",
    chat: {
      _id: chat._id,
      title: chat.title,
      lastActivity: chat.lastActivity,
      user :chat.user
    },
  });
}

module.exports = {
  authChat,
};
