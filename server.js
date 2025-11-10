const express = require("express");
const http = require("http");
const path = require("path");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: "*",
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
      impostorId: null, // 🔥 Guardamos quién es el impostor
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
    
    const playerIds = Object.keys(room.players).filter(id => id !== room.hostId);
    
    if (playerIds.length < 3) {
      return cb({ ok: false, error: "Se necesitan mínimo 3 jugadores (sin contar al anfitrión)" });
    }
    
    const impostorId = playerIds[Math.floor(Math.random() * playerIds.length)];
    room.impostorId = impostorId; // 🔥 Guardamos el impostor

    playerIds.forEach((id) => {
      const isImpostor = id === impostorId;
      io.to(id).emit("roleAssigned", {
        role: isImpostor ? "IMPOSTOR" : "PLAYER",
        word: isImpostor ? null : room.word,
      });
    });

    // 🔥 Enviar info completa al host con roles
    const playersWithRoles = Object.keys(room.players).map(id => ({
      name: room.players[id].name,
      role: id === room.hostId ? "HOST" : (id === impostorId ? "IMPOSTOR" : "PLAYER")
    }));

    io.to(room.hostId).emit("gameStarted", {
      players: playersWithRoles,
      word: room.word
    });

    io.to(roomId).emit("roomUpdate", {
      roomId,
      players: Object.values(room.players).map((p) => p.name),
      started: room.started,
    });

    cb({ ok: true });
  });

  // 🔥 NUEVA PARTIDA
  socket.on("newGame", ({ roomId, newWord }, cb) => {
    const room = rooms[roomId];
    if (!room) return cb({ ok: false, error: "Sala no encontrada" });
    if (socket.id !== room.hostId)
      return cb({ ok: false, error: "Solo el anfitrión puede reiniciar" });

    if (!newWord || newWord.trim() === "") {
      return cb({ ok: false, error: "Debes ingresar una palabra nueva" });
    }

    // Reiniciar estado del juego
    room.word = newWord.trim();
    room.started = false;
    room.impostorId = null;

    // Notificar a todos que se reinició
    const playerIds = Object.keys(room.players).filter(id => id !== room.hostId);
    playerIds.forEach((id) => {
      io.to(id).emit("gameReset");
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