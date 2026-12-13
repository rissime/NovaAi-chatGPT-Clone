const express = require("express");
const router = express.Router();
const authMiddleware = require("../middleware/auth.middleware");
const chatController = require('../controllers/chat.controller')

router.post("/", authMiddleware.authUser /*user authorizied Check */, chatController.authChat);

module.exports = router;
