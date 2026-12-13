require("dotenv").config();
const app = require("./src/app");
const connectDb = require('./src/config/db')
const initalSocketServer = require('./src/sockets/sockets.server')
const httpServer = require('http').createServer(app);



connectDb();
initalSocketServer(httpServer)


httpServer.listen(3000, () => {
  console.log("server is running on port 3000");
});
