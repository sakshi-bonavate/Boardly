require('dotenv').config();
const mongoose = require('mongoose');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const authRoutes = require('./routes/auth');

const app = express();
mongoose.connect(process.env.MONGO_URL)
  .then(() => console.log('MongoDB connected successfully'))
  .catch((err) => console.error('MongoDB connection error:', err));
app.use(cors());
app.use(express.json());
app.use('/api/auth', authRoutes);

const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: ["http://localhost:5173","http://localhost:5174"] , //  React app's address
    methods: ["GET", "POST"]
  }
});

io.on('connection', (socket) => {
  console.log(' A user connected:', socket.id);

  socket.on('draw', (data) => {
  socket.broadcast.emit('draw', data); // send to everyone EXCEPT the sender
   });

  socket.on('disconnect', () => {
    console.log(' A user disconnected:', socket.id);
  });
});

const PORT = 5000;
server.listen(PORT, () => {
  console.log(` Server running on http://localhost:${PORT}`);
});