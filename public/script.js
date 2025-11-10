document.addEventListener("DOMContentLoaded", () => {
  const socket = io();

  socket.on("connect", () => {
    console.log("✅ Conectado al servidor con ID:", socket.id);
  });

  const path = window.location.pathname;

  // ================== index.html ==================
  if (path.endsWith("/") || path.endsWith("/index.html")) {
    const menu = document.getElementById("menu");
    const createForm = document.getElementById("createForm");
    const joinForm = document.getElementById("joinForm");

    // Mostrar formulario de crear
    document.getElementById("showCreateBtn").onclick = () => {
      menu.classList.add("hidden");
      createForm.classList.remove("hidden");
    };

    // Mostrar formulario de unirse
    document.getElementById("showJoinBtn").onclick = () => {
      menu.classList.add("hidden");
      joinForm.classList.remove("hidden");
    };

    // Volver al menú desde crear
    document.getElementById("backFromCreate").onclick = () => {
      createForm.classList.add("hidden");
      menu.classList.remove("hidden");
    };

    // Volver al menú desde unirse
    document.getElementById("backFromJoin").onclick = () => {
      joinForm.classList.add("hidden");
      menu.classList.remove("hidden");
    };

    // Crear sala
    document.getElementById("createBtn").onclick = () => {
      const hostName = document.getElementById("hostName").value.trim();
      const word = document.getElementById("word").value.trim();
      
      if (!hostName || !word) {
        alert("⚠️ Completa todos los campos");
        return;
      }

      console.log("Emit createRoom:", hostName, word);
      socket.emit("createRoom", { hostName, word, maxPlayers: 10 }, (res) => {
        console.log("Respuesta createRoom:", res);
        if (res.ok) {
          // 🔥 Pasamos el nombre del host en la URL
          window.location.href = `/host.html?room=${res.roomId}&name=${encodeURIComponent(hostName)}`;
        } else {
          alert(res.error || "Error al crear la sala");
        }
      });
    };

    // Unirse a sala
    document.getElementById("joinBtn").onclick = () => {
      const roomId = document.getElementById("roomId").value.trim();
      const playerName = document.getElementById("playerName").value.trim();
      
      if (!roomId || !playerName) {
        alert("⚠️ Completa todos los campos");
        return;
      }

      console.log("Emit joinRoom:", roomId, playerName);
      socket.emit("joinRoom", { roomId, playerName }, (res) => {
        console.log("Respuesta joinRoom:", res);
        if (res.ok) {
          // 🔥 Pasamos el nombre del jugador en la URL
          window.location.href = `/player.html?room=${roomId}&name=${encodeURIComponent(playerName)}`;
        } else {
          alert(res.error || "Sala no encontrada");
        }
      });
    };
  }

 // ================== host.html ==================
if (path.endsWith("/host.html")) {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get("room");
  const hostName = params.get("name") || "Anfitrión";
  
  document.getElementById("roomId").innerText = roomId;

  const playersList = document.getElementById("players");
  const startBtn = document.getElementById("startBtn");
  const newGameBtn = document.getElementById("newGameBtn");
  const pregameControls = document.getElementById("pregameControls");
  const ingameControls = document.getElementById("ingameControls");
  const wordDisplay = document.getElementById("wordDisplay");

  socket.emit("joinRoom", { roomId, playerName: hostName, isHost: true }, (res) => {
    console.log("Host joined:", res);
  });

  startBtn.onclick = () => {
    console.log("Emit startGame:", roomId);
    socket.emit("startGame", { roomId }, (res) => {
      console.log("Respuesta startGame:", res);
      if (!res.ok) {
        alert(res.error);
      }
    });
  };

  // 🔥 Nueva partida
  newGameBtn.onclick = () => {
    const newWord = document.getElementById("newWord").value.trim();
    if (!newWord) {
      alert("⚠️ Ingresa una palabra nueva");
      return;
    }

    socket.emit("newGame", { roomId, newWord }, (res) => {
      if (res.ok) {
        document.getElementById("newWord").value = "";
        alert("✅ Nueva partida iniciada");
      } else {
        alert(res.error);
      }
    });
  };

  // 🔥 Cuando el juego inicia, mostrar roles
  socket.on("gameStarted", (data) => {
    console.log("Game started:", data);
    
    // Mostrar la palabra al host
    wordDisplay.textContent = `📌 Palabra: ${data.word}`;
    wordDisplay.classList.remove("hidden");

    // Actualizar lista con roles
    playersList.innerHTML = "";
    data.players.forEach((p) => {
      const li = document.createElement("li");
      
      if (p.role === "HOST") {
        li.className = "host";
        li.textContent = `👑 ${p.name} (Anfitrión)`;
      } else if (p.role === "IMPOSTOR") {
        li.className = "impostor";
        li.textContent = `😈 ${p.name} (IMPOSTOR)`;
      } else {
        li.className = "player";
        li.textContent = `🎬 ${p.name} (Jugador)`;
      }
      
      playersList.appendChild(li);
    });

    // Cambiar controles
    pregameControls.classList.add("hidden");
    ingameControls.classList.remove("hidden");
  });

  socket.on("roomUpdate", (data) => {
    if (data.roomId !== roomId) return;
    console.log("roomUpdate:", data);

    // Si el juego no ha iniciado, mostrar lista normal
    if (!data.started) {
      wordDisplay.classList.add("hidden");
      pregameControls.classList.remove("hidden");
      ingameControls.classList.add("hidden");

      playersList.innerHTML = "";
      data.players.forEach((p) => {
        const li = document.createElement("li");
        li.textContent = p;
        playersList.appendChild(li);
      });
    }
  });
}
  // ================== player.html ==================
  if (path.endsWith("/player.html")) {
    // ================== player.html ==================
if (path.endsWith("/player.html")) {
  const params = new URLSearchParams(window.location.search);
  const roomId = params.get("room");
  const playerName = params.get("name") || "Jugador";

  socket.emit("joinRoom", { roomId, playerName }, (res) => {
    if (!res.ok) {
      alert("Error: " + res.error);
      window.location.href = "/";
    }
  });

  const role = document.getElementById("role");
  const word = document.getElementById("word");
  role.innerText = "⏳ Esperando a que empiece el juego...";
  word.innerText = "";

  socket.on("roleAssigned", (data) => {
    console.log("roleAssigned:", data);

    if (data.role === "IMPOSTOR") {
      role.innerText = "😈 Eres el IMPOSTOR";
      word.innerText = "Tu misión: ¡Adivina la palabra!";
    } else {
      role.innerText = "🎬 Palabra secreta:";
      word.innerText = data.word;
    }
  });

  // 🔥 Resetear cuando hay nueva partida
  socket.on("gameReset", () => {
    role.innerText = "⏳ Esperando nueva partida...";
    word.innerText = "";
  });
}
  }
});