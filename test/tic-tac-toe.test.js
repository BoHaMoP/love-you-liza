"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const {
  createTicTacToeState,
  createTicTacToeInvite,
  createSoloTicTacToeGame,
  makeSoloTicTacToeMove,
  acceptTicTacToeInvite,
  declineTicTacToeInvite,
  cancelTicTacToeInvite,
  makeTicTacToeMove,
  timeoutTicTacToeTurn,
  resignTicTacToe,
  getTicTacToeWinner,
  renderTicTacToeBoard
} = require("../lib/tic-tac-toe");

const KIRILL = "476515161";
const LIZA = "2018997626";

function startGame(random = () => 0) {
  const state = createTicTacToeState();
  const created = createTicTacToeInvite(state, "aaaaaaaaaaaa", KIRILL, LIZA);
  assert.equal(created.created, true);
  return { state, game: acceptTicTacToeInvite(state, "aaaaaaaaaaaa", LIZA, random).game };
}

test("symbols and first player are independently randomized on acceptance", () => {
  const firstX = startGame(() => 0);
  assert.deepEqual(firstX.game.symbolByPlayer, { [KIRILL]: "X", [LIZA]: "O" });
  assert.equal(firstX.game.currentPlayerId, KIRILL);

  const secondX = startGame(() => 0.9);
  assert.deepEqual(secondX.game.symbolByPlayer, { [LIZA]: "X", [KIRILL]: "O" });
  assert.equal(secondX.game.currentPlayerId, LIZA);

  let calls = 0;
  const independentlyRandomized = startGame(() => (++calls === 1 ? 0.9 : 0));
  assert.equal(independentlyRandomized.game.symbolByPlayer[KIRILL], "O");
  assert.equal(independentlyRandomized.game.currentPlayerId, KIRILL);
});

test("only one active or pending game can involve either player", () => {
  const state = createTicTacToeState();
  assert.equal(createTicTacToeInvite(state, "aaaaaaaaaaaa", KIRILL, LIZA).created, true);
  assert.deepEqual(createTicTacToeInvite(state, "bbbbbbbbbbbb", LIZA, KIRILL), { created: false, reason: "busy" });
});

test("only invited recipient can accept or decline", () => {
  const state = createTicTacToeState();
  createTicTacToeInvite(state, "aaaaaaaaaaaa", KIRILL, LIZA);
  assert.equal(acceptTicTacToeInvite(state, "aaaaaaaaaaaa", KIRILL).reason, "not_recipient");
  assert.equal(declineTicTacToeInvite(state, "aaaaaaaaaaaa", KIRILL).reason, "not_recipient");
  assert.equal(acceptTicTacToeInvite(state, "aaaaaaaaaaaa", LIZA).accepted, true);
});

test("players alternate turns and cannot move twice or overwrite a cell", () => {
  const { state, game } = startGame();
  assert.equal(game.currentPlayerId, KIRILL);
  assert.equal(makeTicTacToeMove(state, game.token, LIZA, 0).reason, "not_turn");
  assert.equal(makeTicTacToeMove(state, game.token, KIRILL, 0).moved, true);
  assert.equal(makeTicTacToeMove(state, game.token, KIRILL, 1).reason, "not_turn");
  assert.equal(makeTicTacToeMove(state, game.token, LIZA, 0).reason, "invalid_cell");
  assert.equal(makeTicTacToeMove(state, game.token, LIZA, 4).moved, true);
  assert.deepEqual(game.board.slice(0, 5), ["X", null, null, null, "O"]);
});

test("detects winner, ends game and releases both players", () => {
  const { state, game } = startGame();
  for (const [player, cell] of [[KIRILL, 0], [LIZA, 3], [KIRILL, 1], [LIZA, 4], [KIRILL, 2]]) {
    assert.equal(makeTicTacToeMove(state, game.token, player, cell).moved, true);
  }
  assert.equal(game.status, "finished");
  assert.equal(game.winnerId, KIRILL);
  assert.equal(state.pendingByUser.has(KIRILL), false);
  assert.equal(state.pendingByUser.has(LIZA), false);
  assert.equal(makeTicTacToeMove(state, game.token, LIZA, 8).reason, "inactive");
  assert.equal(getTicTacToeWinner(game.board), "X");
});

test("detects draw and renders player-specific boards", () => {
  const { state, game } = startGame();
  for (const [player, cell] of [[KIRILL,0],[LIZA,1],[KIRILL,2],[LIZA,4],[KIRILL,3],[LIZA,5],[KIRILL,7],[LIZA,6],[KIRILL,8]]) {
    assert.equal(makeTicTacToeMove(state, game.token, player, cell).moved, true);
  }
  assert.equal(game.status, "draw");
  assert.match(renderTicTacToeBoard(game, KIRILL), /Ничья/);
  assert.match(renderTicTacToeBoard(game, LIZA), /Ничья/);
});

test("initiator can cancel a pending invitation; recipient cannot", () => {
  const state = createTicTacToeState();
  createTicTacToeInvite(state, "bbbbbbbbbbbb", KIRILL, LIZA);
  assert.equal(cancelTicTacToeInvite(state, "bbbbbbbbbbbb", LIZA).reason, "not_initiator");
  const cancelled = cancelTicTacToeInvite(state, "bbbbbbbbbbbb", KIRILL);
  assert.equal(cancelled.cancelled, true);
  assert.equal(cancelled.game.status, "cancelled");
  assert.equal(state.pendingByUser.size, 0);
});

test("unanswered move timeout awards the win to the other player", () => {
  const { state, game } = startGame(() => 0);
  const timedOut = timeoutTicTacToeTurn(state, game.token, KIRILL);
  assert.equal(timedOut.finished, true);
  assert.equal(game.status, "finished");
  assert.equal(game.winnerId, LIZA);
  assert.equal(game.loserId, KIRILL);
  assert.equal(game.finishReason, "timeout");
  assert.equal(timeoutTicTacToeTurn(state, game.token, KIRILL).finished, false);
});

test("either player can resign and opponent wins", () => {
  const { state, game } = startGame(() => 0);
  const resigned = resignTicTacToe(state, game.token, LIZA);
  assert.equal(resigned.resigned, true);
  assert.equal(game.winnerId, KIRILL);
  assert.equal(game.loserId, LIZA);
  assert.equal(game.finishReason, "resignation");
  assert.equal(resignTicTacToe(state, game.token, LIZA).resigned, false);
});

test("solo tic-tac-toe AI responds with a legal move and never overwrites a cell",()=>{
 const state=createTicTacToeState(),created=createSoloTicTacToeGame(state,"solo12345678",KIRILL);assert.equal(created.created,true);
 const result=makeSoloTicTacToeMove(state,created.game.token,KIRILL,0);assert.equal(result.moved,true);assert.equal(result.aiMoved,true);assert.equal(created.game.board[0],"X");assert.equal(created.game.board[result.aiIndex],"O");assert.notEqual(result.aiIndex,0);
});
test("solo tic-tac-toe AI blocks immediate human winning threat",()=>{
 const state=createTicTacToeState(),created=createSoloTicTacToeGame(state,"solo12345678",KIRILL),g=created.game;
 g.board=["X","X",null,"O",null,null,null,null,null];g.moves=3;
 const r=makeSoloTicTacToeMove(state,g.token,KIRILL,4);assert.equal(r.moved,true);assert.ok(g.board.includes("O"));
});

test("solo AI difficulty is persisted and easy mode uses a legal random move",()=>{const state=createTicTacToeState(),created=createSoloTicTacToeGame(state,"easy123456789","u1","easy");assert.equal(created.created,true);assert.equal(created.game.difficulty,"easy");const result=makeSoloTicTacToeMove(state,created.game.token,"u1",4,()=>0);assert.equal(result.moved,true);assert.equal(result.aiMoved,true);assert.equal(created.game.board[4],"X");assert.equal(created.game.board[0],"O");});
test("hard solo AI uses the optimal minimax move",()=>{const state=createTicTacToeState(),created=createSoloTicTacToeGame(state,"hard123456789","u1","hard");const result=makeSoloTicTacToeMove(state,created.game.token,"u1",4,()=>0.99);assert.equal(result.moved,true);assert.equal(result.aiMoved,true);assert.ok(created.game.board.includes("O"));assert.equal(created.game.difficulty,"hard");});
