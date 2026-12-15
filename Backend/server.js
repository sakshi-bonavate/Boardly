const http = require("http");
const path = require("path");
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const { Server } = require("socket.io");

require("dotenv").config({ path: path.join(__dirname, ".env") });
require("./models/db");

const AuthRouter = require("./routes/AuthRouter");
const BoardRouter = require("./routes/BoardRouter");
const RoomRouter = require("./routes/RoomRouter");
const setupBoardSocket = require("./socket/boardSocket");

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
    cors: {
        origin: "*",
        methods: ["GET", "POST", "DELETE"],
    },
});

app.set("io", io);
setupBoardSocket(io);

const PORT = process.env.PORT || 9000;

app.use(bodyParser.json({ limit: "10mb" }));
app.use(cors());
app.use("/auth", AuthRouter);
app.use("/boards", BoardRouter);
app.use("/rooms", RoomRouter);

server.listen(PORT, () => {
    console.log(`I am Listening on ${PORT}`);
});
