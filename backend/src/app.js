const cookieParser = require("cookie-parser");
const express = require("express");
const authRouter = require('../src/routes/auth.routes')
const chatRouter = require('../src/routes/chat.routes')
const frontendRouter = require('../src/routes/frontend.routes')



const path = require('path');


const app = express();

/*Predefine middleware */
app.use(express.json());
app.use(cookieParser());

/* middleware */
app.use('/api/auth/',authRouter)
app.use("/api/chat/", chatRouter)
app.use("/api/frontend/", frontendRouter)



const frontend = path.join(__dirname, '../../frontend/src');

app.use(express.static(path.join(frontend, 'public')));

app.get('/', (req, res) => {
  res.sendFile(path.join(frontend, 'views', 'dashboard','dashboard.html'));
});
module.exports = app;
