"use strict";

const WIN_LINES = Object.freeze([
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6]
]);

function createTicTacToeState() {
  return { games: new Map(), pendingByUser: new Map() };
}

function createTicTacToeInvite(state, token, initiatorId, recipientId) {
  if (!state || !token || !initiatorId || !recipientId || initiatorId === recipientId) {
    throw new TypeError("Two different players and a token are required");
  }
  if (state.pendingByUser.has(initiatorId) || state.pendingByUser.has(recipientId)) {
    return { created: false, reason: "busy" };
  }
  const game = {
    token, initiatorId, recipientId, status: "pending",
    board: Array(9).fill(null), currentPlayerId: null,
    winnerId: null, moves: 0, messages: {}
  };
  state.games.set(token, game);
  state.pendingByUser.set(initiatorId, token);
  state.pendingByUser.set(recipientId, token);
  return { created: true, game };
}

function acceptTicTacToeInvite(state, token, actorId, random = Math.random) {
  const game = state?.games.get(token);
  if (!game || game.status !== "pending") return { accepted: false, reason: "stale" };
  if (game.recipientId !== actorId) return { accepted: false, reason: "not_recipient" };
  const players = [game.initiatorId, game.recipientId];
  const xPlayerIndex = random() < 0.5 ? 0 : 1;
  const firstPlayerIndex = random() < 0.5 ? 0 : 1;
  game.symbolByPlayer = {
    [players[xPlayerIndex]]: "X",
    [players[1 - xPlayerIndex]]: "O"
  };
  game.status = "active";
  game.currentPlayerId = players[firstPlayerIndex];
  return { accepted: true, game };
}

function declineTicTacToeInvite(state, token, actorId) {
  const game = state?.games.get(token);
  if (!game || game.status !== "pending") return { declined: false, reason: "stale" };
  if (game.recipientId !== actorId) return { declined: false, reason: "not_recipient" };
  game.status = "declined";
  state.pendingByUser.delete(game.initiatorId);
  state.pendingByUser.delete(game.recipientId);
  return { declined: true, game };
}

function getTicTacToeWinner(board) {
  for (const [a, b, c] of WIN_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return null;
}

function makeTicTacToeMove(state, token, actorId, index) {
  const game = state?.games.get(token);
  if (!game || game.status !== "active") return { moved: false, reason: "inactive" };
  if (game.currentPlayerId !== actorId) return { moved: false, reason: "not_turn" };
  if (!Number.isInteger(index) || index < 0 || index > 8 || game.board[index] !== null) {
    return { moved: false, reason: "invalid_cell" };
  }
  const symbol = game.symbolByPlayer[actorId];
  game.board[index] = symbol;
  game.moves += 1;
  const winner = getTicTacToeWinner(game.board);
  if (winner) {
    game.status = "finished";
    game.winnerId = Object.keys(game.symbolByPlayer).find(playerId => game.symbolByPlayer[playerId] === winner);
    state.pendingByUser.delete(game.initiatorId);
    state.pendingByUser.delete(game.recipientId);
  } else if (game.moves === 9) {
    game.status = "draw";
    state.pendingByUser.delete(game.initiatorId);
    state.pendingByUser.delete(game.recipientId);
  } else {
    game.currentPlayerId = actorId === game.initiatorId ? game.recipientId : game.initiatorId;
  }
  return { moved: true, game };
}

function renderTicTacToeBoard(game, viewerId) {
  const cells = game.board.map((value, index) => value === "X" ? "❌" : value === "O" ? "⭕" : String(index + 1));
  const board = [0, 1, 2].map(row => cells.slice(row * 3, row * 3 + 3).join("  ")).join("\n");
  if (game.status === "pending") return "🎮 Крестики-нолики\n\nТебя пригласили сыграть! Прими приглашение ❤️";
  if (game.status === "finished") return `🎮 Крестики-нолики\n\n${board}\n\n${game.winnerId === viewerId ? "🏆 Ты победил!" : "Игра окончена. Победил соперник!"}`;
  if (game.status === "draw") return `🎮 Крестики-нолики\n\n${board}\n\n🤝 Ничья! Хорошая игра.`;
  const symbol = game.symbolByPlayer[viewerId] === "X" ? "❌" : "⭕";
  const turn = game.currentPlayerId === viewerId ? "Твой ход" : "Ход соперника";
  return `🎮 Крестики-нолики\n\n${board}\n\nТы играешь за ${symbol}. ${turn}.`;
}

module.exports = {
  createTicTacToeState,
  createTicTacToeInvite,
  acceptTicTacToeInvite,
  declineTicTacToeInvite,
  makeTicTacToeMove,
  getTicTacToeWinner,
  renderTicTacToeBoard
};
