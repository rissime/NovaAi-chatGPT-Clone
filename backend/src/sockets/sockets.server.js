const { Server } = require("socket.io");
const cookie = require("cookie");
const jwt = require("jsonwebtoken");
const userModel = require("../models/user.model");
const messageModel = require("../models/message.model");
const aiServices = require("../services/ai.service");

function initalSocketServer(httpServer) {
  const io = new Server(httpServer, {});

  io.use(async (socket, next) => {
    const cookies = cookie.parseCookie(socket.handshake.headers?.cookie || "");
    if (!cookies) {
      return next(new Error("Authentiction Error : No token is Found"));
    }
    try {
      const decoded = jwt.verify(cookies.token, process.env.JWT_SECRET);
      const user = await userModel.findOne(decoded._id);
      socket.user = user;

      next();
    } catch (err) {
      next(new Error("Authenticatio Error: Token is uncorrect"));
    }
  });

  io.on("connection", (socket) => {
    /*Ai-integration(user Send MEssage) */

    socket.on("ai-message", async (messagePayLoad) => {
      /*messagePayLoad = {chat: chatId, content: prompt} */
      console.log(messagePayLoad);

      /*user message save in data base for history */

      await messageModel.create({
        chat: messagePayLoad.chat,
        user: socket.user._id,
        content: messagePayLoad.content,
        role: "user",
      });
       const chatHistory = (await messageModel.find({
            chat : messagePayLoad.chat
       }).sort({createdAt: -1}).limit(20).lean()).reverse()/*20 message ko yaad rakhegay upto 20 its avaliable in databse but ai not read it */

      const response = await aiServices.generateResponse(
        chatHistory.map(item =>{
          return{
            role : item.role,
            parts: [{ text : item.content}]
          }
        }),
       
      );

      await messageModel.create({
        chat: messagePayLoad.chat,
        user: socket.user._id,
        content: response,
        role: "model",
      });

      /* ai sed mesaage to user */
      socket.emit("ai-response", {
        content: response,
        chat: messagePayLoad.chat,
      });
    });
  });
}
module.exports = initalSocketServer;
