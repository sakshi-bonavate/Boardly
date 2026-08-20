const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:5173", "http://localhost:5174", "http://localhost:3000"],
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  console.log('⚡ A user connected:', socket.id);

  // Relay drawing events
  socket.on('draw', (data) => {
    socket.broadcast.emit('draw', data);
  });

  // Relay clear canvas event
  socket.on('clear-canvas', () => {
    socket.broadcast.emit('clear-canvas');
  });

  // Relay real-time cursor positions
  socket.on('cursor-move', (data) => {
    socket.broadcast.emit('cursor-move', { id: socket.id, ...data });
  });

  socket.on('disconnect', () => {
    console.log('❌ A user disconnected:', socket.id);
    socket.broadcast.emit('user-disconnected', { id: socket.id });
  });
});

const PORT = 5000;
server.listen(PORT, () => {
  console.log(`🚀 Server running on http://localhost:${PORT}`);
});