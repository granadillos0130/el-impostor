const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

// 🔥 Agregar CORS para Render
const io = new Server(server, {
  cors: {
    origin: "*", // Permite todas las conexiones
    methods: ["GET", "POST"]
  }
});

app.use(express.static(path.join(__dirname, "public")));

const rooms = {};

function makeRoomCode() {
  return Math.floor(1000 + Math.random() * 9000).toString();
}

io.on("connection", (socket) => {
  socket.on("createRoom", ({ hostName, word, maxPlayers }, cb) => {
    let roomId = makeRoomCode();
    while (rooms[roomId]) roomId = makeRoomCode();
    console.log("Nueva sala creada:", roomId);

    rooms[roomId] = {
      hostId: socket.id,
      hostName: hostName || "Anfitrión",
      word,
      maxPlayers,
      players: {},
      started: false,
    };

    socket.join(roomId);
    cb({ ok: true, roomId });
    console.log("Salas activas ahora:", Object.keys(rooms));
  });

  socket.on("joinRoom", ({ roomId, playerName, isHost }, cb) => {
    console.log("Jugador intenta unirse a:", roomId);

    const room = rooms[roomId];
    if (!room) return cb({ ok: false, error: "Sala no encontrada" });
    if (room.started) return cb({ ok: false, error: "La partida ya comenzó" });

    room.players[socket.id] = { name: playerName || "Jugador" };
    socket.join(roomId);

    if (isHost) {
      room.hostId = socket.id;
      console.log(`✅ Host reconectado con nuevo ID: ${socket.id}`);
    }

    io.to(roomId).emit("roomUpdate", {
      roomId,
      players: Object.values(room.players).map((p) => p.name),
      started: room.started,
    });

    cb({ ok: true });
  });

  socket.on("startGame", ({ roomId }, cb) => {
    const room = rooms[roomId];
    if (!room) return cb({ ok: false, error: "Sala no encontrada" });
    if (socket.id !== room.hostId)
      return cb({ ok: false, error: "Solo el anfitrión puede iniciar" });

    room.started = true;
    const playerIds = Object.keys(room.players);
    const impostorId =
      playerIds[Math.floor(Math.random() * playerIds.length)];

    playerIds.forEach((id) => {
      const isImpostor = id === impostorId;
      io.to(id).emit("roleAssigned", {
        role: isImpostor ? "IMPOSTOR" : "PLAYER",
        word: isImpostor ? null : room.word,
      });
    });

    io.to(roomId).emit("roomUpdate", {
      roomId,
      players: Object.values(room.players).map((p) => p.name),
      started: room.started,
    });

    cb({ ok: true });
  });

  socket.on("disconnect", () => {
    for (const roomId of Object.keys(rooms)) {
      const room = rooms[roomId];
      if (room.players[socket.id]) {
        delete room.players[socket.id];

        if (Object.keys(room.players).length === 0) {
          delete rooms[roomId];
          console.log(`🗑️ Sala ${roomId} eliminada`);
        } else {
          io.to(roomId).emit("roomUpdate", {
            roomId,
            players: Object.values(room.players).map((p) => p.name),
            started: room.started,
          });
        }
      }
    }
  });

  socket.on("rejoinRoom", ({ roomId }, cb) => {
    const room = rooms[roomId];
    if (!room) return cb({ ok: false, error: "Sala no encontrada" });
    socket.join(roomId);
    cb({ ok: true });
  });
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => console.log("🚀 Servidor en puerto " + PORT));