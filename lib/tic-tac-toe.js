"use strict";

const WIN_LINES = Object.freeze([
  [0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]
]);

function createTicTacToeState() {
  return { games: new Map(), pendingByUser: new Map() };
}

function releasePlayers(state, game) {
  state.pendingByUser.delete(game.initiatorId);
  state.pendingByUser.delete(game.recipientId);
}

function createTicTacToeInvite(state, token, initiatorId, recipientId) {
  if (!state || !token || !initiatorId || !recipientId || initiatorId === recipientId) {
    throw new TypeError("Two different players and a token are required");
  }
  if (state.pendingByUser.has(initiatorId) || state.pendingByUser.has(recipientId)) return { created:false, reason:"busy" };
  const game = {
    token, initiatorId, recipientId, status:"pending", board:Array(9).fill(null),
    currentPlayerId:null, winnerId:null, loserId:null, moves:0, messages:{}, inviteMessageId:null
  };
  state.games.set(token, game);
  state.pendingByUser.set(initiatorId, token);
  state.pendingByUser.set(recipientId, token);
  return { created:true, game };
}

function acceptTicTacToeInvite(state, token, actorId, random = Math.random) {
  const game = state?.games.get(token);
  if (!game || game.status !== "pending") return { accepted:false, reason:"stale" };
  if (game.recipientId !== actorId) return { accepted:false, reason:"not_recipient" };
  const players = [game.initiatorId, game.recipientId];
  const xPlayerIndex = random() < 0.5 ? 0 : 1;
  const firstPlayerIndex = random() < 0.5 ? 0 : 1;
  game.symbolByPlayer = { [players[xPlayerIndex]]:"X", [players[1-xPlayerIndex]]:"O" };
  game.status = "active";
  game.currentPlayerId = players[firstPlayerIndex];
  return { accepted:true, game };
}

function declineTicTacToeInvite(state, token, actorId) {
  const game = state?.games.get(token);
  if (!game || game.status !== "pending") return { declined:false, reason:"stale" };
  if (game.recipientId !== actorId) return { declined:false, reason:"not_recipient" };
  game.status = "declined";
  releasePlayers(state, game);
  return { declined:true, game };
}

function cancelTicTacToeInvite(state, token, actorId) {
  const game = state?.games.get(token);
  if (!game || game.status !== "pending") return { cancelled:false, reason:"stale" };
  if (game.initiatorId !== actorId) return { cancelled:false, reason:"not_initiator" };
  game.status = "cancelled";
  releasePlayers(state, game);
  return { cancelled:true, game };
}

function getTicTacToeWinner(board) {
  for (const [a,b,c] of WIN_LINES) if (board[a] && board[a]===board[b] && board[a]===board[c]) return board[a];
  return null;
}

function finishTicTacToe(state, game, winnerId, reason) {
  game.status = reason === "draw" ? "draw" : "finished";
  game.winnerId = winnerId || null;
  game.loserId = winnerId ? (winnerId === game.initiatorId ? game.recipientId : game.initiatorId) : null;
  game.finishReason = reason;
  releasePlayers(state, game);
  return game;
}

function makeTicTacToeMove(state, token, actorId, index) {
  const game = state?.games.get(token);
  if (!game || game.status !== "active") return { moved:false, reason:"inactive" };
  if (game.currentPlayerId !== actorId) return { moved:false, reason:"not_turn" };
  if (!Number.isInteger(index) || index<0 || index>8 || game.board[index]!==null) return { moved:false, reason:"invalid_cell" };
  game.board[index] = game.symbolByPlayer[actorId];
  game.moves += 1;
  const winner = getTicTacToeWinner(game.board);
  if (winner) finishTicTacToe(state, game, Object.keys(game.symbolByPlayer).find(id => game.symbolByPlayer[id]===winner), "win");
  else if (game.moves===9) finishTicTacToe(state, game, null, "draw");
  else game.currentPlayerId = actorId===game.initiatorId ? game.recipientId : game.initiatorId;
  return { moved:true, game };
}

function timeoutTicTacToeTurn(state, token, expectedPlayerId) {
  const game = state?.games.get(token);
  if (!game || game.status!=="active" || game.currentPlayerId!==expectedPlayerId) return { finished:false, reason:"stale" };
  finishTicTacToe(state, game, expectedPlayerId===game.initiatorId ? game.recipientId : game.initiatorId, "timeout");
  return { finished:true, game };
}

function resignTicTacToe(state, token, actorId) {
  const game = state?.games.get(token);
  if (!game || game.status!=="active") return { resigned:false, reason:"inactive" };
  if (actorId!==game.initiatorId && actorId!==game.recipientId) return { resigned:false, reason:"not_player" };
  finishTicTacToe(state, game, actorId===game.initiatorId ? game.recipientId : game.initiatorId, "resignation");
  return { resigned:true, game };
}


function createSoloTicTacToeGame(state,token,userId,difficulty="hard"){
 if(state.pendingByUser.has(userId))return{created:false,reason:"busy"};
 const game={token,initiatorId:userId,recipientId:"ai",mode:"solo",difficulty:["easy","medium","hard"].includes(difficulty)?difficulty:"hard",status:"active",board:Array(9).fill(null),symbolByPlayer:{[userId]:"X",ai:"O"},currentPlayerId:userId,winnerId:null,loserId:null,moves:0};
 state.games.set(token,game);state.pendingByUser.set(userId,token);return{created:true,game};
}
function minimax(board,player,depth=0){
 const winner=getTicTacToeWinner(board);
 if(winner==="O")return{score:10-depth};if(winner==="X")return{score:depth-10};if(board.every(Boolean))return{score:0};
 let best={score:player==="O"?-Infinity:Infinity,index:-1};
 for(let i=0;i<9;i++)if(board[i]===null){board[i]=player;const r=minimax(board,player==="O"?"X":"O",depth+1);board[i]=null;if(player==="O"?r.score>best.score:r.score<best.score)best={score:r.score,index:i};}
 return best;
}
function makeSoloTicTacToeMove(state,token,actorId,index,random=Math.random){
 const game=state.games.get(token);if(!game||game.mode!=="solo"||game.status!=="active")return{moved:false,reason:"inactive"};
 if(actorId!==game.initiatorId)return{moved:false,reason:"not_player"};
 if(game.currentPlayerId!==actorId)return{moved:false,reason:"not_turn"};
 if(!Number.isInteger(index)||index<0||index>8||game.board[index]!==null)return{moved:false,reason:"invalid_cell"};
 game.board[index]="X";game.moves++;
 let winner=getTicTacToeWinner(game.board);
 if(winner){finishTicTacToe(state,game,actorId,"win");return{moved:true,game,aiMoved:false};}
 if(game.moves===9){finishTicTacToe(state,game,null,"draw");return{moved:true,game,aiMoved:false};}
 const available=game.board.map((v,i)=>v===null?i:-1).filter(i=>i>=0);const best=minimax(game.board,"O").index;const aiMove=game.difficulty==="easy"?available[Math.floor(random()*available.length)]:game.difficulty==="medium"&&random()<0.45?available[Math.floor(random()*available.length)]:best;
 if(aiMove>=0){game.board[aiMove]="O";game.moves++;}
 winner=getTicTacToeWinner(game.board);
 if(winner)finishTicTacToe(state,game,"ai","win");
 else if(game.moves===9)finishTicTacToe(state,game,null,"draw");
 else game.currentPlayerId=actorId;
 return{moved:true,game,aiMoved:aiMove>=0,aiIndex:aiMove};
}
function renderTicTacToeBoard(game, viewerId) {
  const cells = game.board.map((v,i)=>v==="X"?"❌":v==="O"?"⭕":String(i+1));
  const board=[0,1,2].map(row=>cells.slice(row*3,row*3+3).join("  ")).join("\n");
  if (game.status==="pending") return "🎮 Крестики-нолики\n\nТебя пригласили сыграть! Прими приглашение ❤️";
  if (game.status==="finished") {
    const result = game.finishReason==="timeout" ? "⌛ Время на ход вышло." : game.finishReason==="resignation" ? "🏳️ Один из игроков сдался." : "🏆 Игра окончена.";
    return `🎮 Крестики-нолики\n\n${board}\n\n${result}\n${game.winnerId===viewerId?"🏆 Ты победил!":"Победил соперник."}`;
  }
  if (game.status==="draw") return `🎮 Крестики-нолики\n\n${board}\n\n🤝 Ничья! Хорошая игра.`;
  const symbol=game.symbolByPlayer[viewerId]==="X"?"❌":"⭕";
  return `🎮 Крестики-нолики\n\n${board}\n\nТы играешь за ${symbol}. ${game.currentPlayerId===viewerId?"Твой ход (30 секунд).":"Ход соперника."}`;
}

module.exports = {
  createTicTacToeState, createTicTacToeInvite, createSoloTicTacToeGame, makeSoloTicTacToeMove, acceptTicTacToeInvite,
  declineTicTacToeInvite, cancelTicTacToeInvite, makeTicTacToeMove,
  timeoutTicTacToeTurn, resignTicTacToe, getTicTacToeWinner, renderTicTacToeBoard
};
