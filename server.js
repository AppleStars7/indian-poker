const express = require('express');
const app = express();
const http = require('http').createServer(app);
const io = require('socket.io')(http);
const path = require('path');

app.use(express.static('public'));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// 게임 상태 관리
const games = new Map();
const waitingPlayers = [];

class Game {
  constructor(player1, player2) {
    this.id = Date.now().toString();
    this.players = {
      [player1.id]: {
        id: player1.id,
        socket: player1.socket,
        chips: 30,
        card: null,
        currentBet: 0,
        folded: false,
        ready: false
      },
      [player2.id]: {
        id: player2.id,
        socket: player2.socket,
        chips: 30,
        card: null,
        currentBet: 0,
        folded: false,
        ready: false
      }
    };
    this.deck = this.createDeck();
    this.pot = 0;
    this.carryOverPot = 0; // 무승부 시 다음 게임으로 이월되는 칩
    this.currentRound = 0;
    this.maxRounds = 20;
    this.currentBetAmount = 0;
    this.lastRaiser = null;
    this.roundStarted = false;
    this.turnPlayer = null;
  }

  createDeck() {
    const deck = [];
    for (let i = 1; i <= 10; i++) {
      deck.push(i, i); // 각 숫자 2장씩
    }
    return this.shuffleDeck(deck);
  }

  shuffleDeck(deck) {
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    return deck;
  }

  dealCards() {
    const playerIds = Object.keys(this.players);
    this.players[playerIds[0]].card = this.deck.pop();
    this.players[playerIds[1]].card = this.deck.pop();
    
    // 각 플레이어 초기화
    Object.values(this.players).forEach(player => {
      player.currentBet = 0;
      player.folded = false;
      player.ready = false;
    });
    
    this.pot = this.carryOverPot;
    this.carryOverPot = 0;
    this.currentBetAmount = 0;
    this.lastRaiser = null;
    this.roundStarted = true;
    
    // 랜덤하게 선 플레이어 결정
    this.turnPlayer = playerIds[Math.floor(Math.random() * 2)];
  }

  placeBet(playerId, amount) {
    const player = this.players[playerId];
    if (!player || player.folded) return false;
    
    const actualBet = Math.min(amount, player.chips);
    player.chips -= actualBet;
    player.currentBet += actualBet;
    this.pot += actualBet;
    
    if (actualBet > 0 && player.currentBet > this.currentBetAmount) {
      this.currentBetAmount = player.currentBet;
      this.lastRaiser = playerId;
    }
    
    return true;
  }

  fold(playerId) {
    const player = this.players[playerId];
    if (!player) return false;
    
    player.folded = true;
    
    // 10 카드 페널티 체크
    if (player.card === 10) {
      const penalty = Math.min(10, player.chips);
      player.chips -= penalty;
      this.pot += penalty;
    }
    
    return true;
  }

  checkBettingComplete() {
    const activePlayers = Object.values(this.players).filter(p => !p.folded);
    
    if (activePlayers.length === 1) {
      return true; // 한 명이 폴드함
    }
    
    // 모든 활성 플레이어가 같은 금액을 베팅했는지 확인
    const allBetsEqual = activePlayers.every(p => p.currentBet === this.currentBetAmount);
    
    // 모든 플레이어가 액션을 취했는지 확인
    const allPlayersActed = activePlayers.every(p => p.currentBet > 0 || p.ready);
    
    return allBetsEqual && allPlayersActed && this.currentBetAmount > 0;
  }

  determineWinner() {
    const activePlayers = Object.values(this.players).filter(p => !p.folded);
    
    if (activePlayers.length === 1) {
      // 한 명만 남음 (상대가 폴드)
      return activePlayers[0];
    }
    
    // 카드 비교
    const [p1, p2] = activePlayers;
    
    if (p1.card > p2.card) {
      return p1;
    } else if (p2.card > p1.card) {
      return p2;
    } else {
      // 무승부
      return null;
    }
  }

  endRound() {
    const winner = this.determineWinner();
    
    const result = {
      winner: winner ? winner.id : null,
      pot: this.pot,
      cards: {}
    };
    
    Object.entries(this.players).forEach(([id, player]) => {
      result.cards[id] = player.card;
    });
    
    if (winner) {
      winner.chips += this.pot;
      this.pot = 0;
    } else {
      // 무승부 - 칩을 다음 라운드로 이월
      this.carryOverPot = this.pot;
      this.pot = 0;
    }
    
    this.currentRound++;
    this.roundStarted = false;
    
    return result;
  }

  checkGameOver() {
    const playersList = Object.values(this.players);
    const losers = playersList.filter(p => p.chips <= 0);
    
    if (losers.length > 0) {
      const winner = playersList.find(p => p.chips > 0);
      return { gameOver: true, winner: winner ? winner.id : null };
    }
    
    if (this.currentRound >= this.maxRounds) {
      // 모든 라운드 종료 - 칩이 더 많은 사람이 승리
      const winner = playersList.reduce((prev, current) => 
        (current.chips > prev.chips) ? current : prev
      );
      return { gameOver: true, winner: winner.id };
    }
    
    return { gameOver: false };
  }

  getNextPlayer(currentPlayerId) {
    const playerIds = Object.keys(this.players);
    const currentIndex = playerIds.indexOf(currentPlayerId);
    return playerIds[(currentIndex + 1) % 2];
  }
}

io.on('connection', (socket) => {
  console.log('플레이어 연결:', socket.id);

  socket.on('findGame', () => {
    // 대기 중인 플레이어가 있는지 확인
    if (waitingPlayers.length > 0) {
      const opponent = waitingPlayers.shift();
      
      // 새 게임 생성
      const game = new Game(
        { id: opponent.id, socket: opponent },
        { id: socket.id, socket: socket }
      );
      
      games.set(opponent.id, game);
      games.set(socket.id, game);
      
      // 양쪽 플레이어에게 게임 시작 알림
      const playerIds = Object.keys(game.players);
      opponent.emit('gameStart', {
        gameId: game.id,
        opponentId: socket.id,
        yourPosition: 0,
        playerIds: playerIds
      });
      
      socket.emit('gameStart', {
        gameId: game.id,
        opponentId: opponent.id,
        yourPosition: 1,
        playerIds: playerIds
      });
      
      console.log(`게임 시작: ${opponent.id} vs ${socket.id}`);
    } else {
      // 대기 목록에 추가
      waitingPlayers.push(socket);
      socket.emit('waiting');
    }
  });

  socket.on('ready', () => {
    const game = games.get(socket.id);
    if (!game) return;
    
    const player = game.players[socket.id];
    player.ready = true;
    
    // 모든 플레이어가 준비되었는지 확인
    const allReady = Object.values(game.players).every(p => p.ready);
    
    if (allReady && !game.roundStarted) {
      game.dealCards();
      
      // 각 플레이어에게 상대방의 카드만 전송
      Object.entries(game.players).forEach(([playerId, player]) => {
        const opponentId = game.getNextPlayer(playerId);
        const opponentCard = game.players[opponentId].card;
        
        player.socket.emit('roundStart', {
          opponentCard: opponentCard,
          yourChips: player.chips,
          opponentChips: game.players[opponentId].chips,
          pot: game.pot,
          currentRound: game.currentRound + 1,
          maxRounds: game.maxRounds,
          turnPlayer: game.turnPlayer,
          carryOver: game.pot > 0 // 이월된 팟이 있는지
        });
      });
    }
  });

  socket.on('bet', (data) => {
    const game = games.get(socket.id);
    if (!game || !game.roundStarted) return;
    
    const player = game.players[socket.id];
    if (game.turnPlayer !== socket.id) {
      socket.emit('error', { message: '당신의 차례가 아닙니다.' });
      return;
    }
    
    const { action, amount } = data;
    
    if (action === 'fold') {
      game.fold(socket.id);
      
      // 라운드 종료 및 결과 전송
      const result = game.endRound();
      Object.values(game.players).forEach(p => {
        p.socket.emit('roundEnd', result);
      });
      
      // 게임 종료 체크
      const gameOverCheck = game.checkGameOver();
      if (gameOverCheck.gameOver) {
        Object.values(game.players).forEach(p => {
          p.socket.emit('gameOver', { winner: gameOverCheck.winner });
        });
        games.delete(Object.keys(game.players)[0]);
        games.delete(Object.keys(game.players)[1]);
      }
      
    } else if (action === 'call') {
      const callAmount = game.currentBetAmount - player.currentBet;
      game.placeBet(socket.id, callAmount);
      
      // 콜은 베팅 종료를 의미
      const result = game.endRound();
      Object.values(game.players).forEach(p => {
        p.socket.emit('roundEnd', result);
      });
      
      // 게임 종료 체크
      const gameOverCheck = game.checkGameOver();
      if (gameOverCheck.gameOver) {
        Object.values(game.players).forEach(p => {
          p.socket.emit('gameOver', { winner: gameOverCheck.winner });
        });
        games.delete(Object.keys(game.players)[0]);
        games.delete(Object.keys(game.players)[1]);
      }
      
    } else if (action === 'raise') {
      const raiseAmount = amount || 1;
      game.placeBet(socket.id, raiseAmount);
      
      // 턴을 상대방에게 넘김
      game.turnPlayer = game.getNextPlayer(socket.id);
      
      // 게임 상태 업데이트
      Object.entries(game.players).forEach(([playerId, p]) => {
        const opponentId = game.getNextPlayer(playerId);
        p.socket.emit('gameUpdate', {
          yourChips: p.chips,
          opponentChips: game.players[opponentId].chips,
          pot: game.pot,
          currentBetAmount: game.currentBetAmount,
          yourCurrentBet: p.currentBet,
          opponentCurrentBet: game.players[opponentId].currentBet,
          turnPlayer: game.turnPlayer
        });
      });
    }
  });

  socket.on('disconnect', () => {
    console.log('플레이어 연결 해제:', socket.id);
    
    // 대기 목록에서 제거
    const waitingIndex = waitingPlayers.indexOf(socket);
    if (waitingIndex > -1) {
      waitingPlayers.splice(waitingIndex, 1);
    }
    
    // 진행 중인 게임이 있다면 상대방에게 알림
    const game = games.get(socket.id);
    if (game) {
      Object.values(game.players).forEach(player => {
        if (player.socket !== socket) {
          player.socket.emit('opponentDisconnected');
        }
      });
      
      // 게임 삭제
      Object.keys(game.players).forEach(playerId => {
        games.delete(playerId);
      });
    }
  });
});

const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || '0.0.0.0';

http.listen(PORT, HOST, () => {
  console.log(`서버가 포트 ${PORT}에서 실행 중입니다.`);
  console.log(`http://localhost:${PORT} 에서 게임을 시작하세요!`);
});

