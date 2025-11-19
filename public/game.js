const socket = io();

// 화면 요소
const startScreen = document.getElementById('startScreen');
const waitingScreen = document.getElementById('waitingScreen');
const gameScreen = document.getElementById('gameScreen');

// 버튼
const findGameBtn = document.getElementById('findGameBtn');
const readyBtn = document.getElementById('readyBtn');
const foldBtn = document.getElementById('foldBtn');
const callBtn = document.getElementById('callBtn');
const raiseBtn = document.getElementById('raiseBtn');
const nextRoundBtn = document.getElementById('nextRoundBtn');
const playAgainBtn = document.getElementById('playAgainBtn');

// 게임 정보 요소
const myChipsEl = document.getElementById('myChips');
const opponentChipsEl = document.getElementById('opponentChips');
const potAmountEl = document.getElementById('potAmount');
const currentRoundEl = document.getElementById('currentRound');
const maxRoundsEl = document.getElementById('maxRounds');
const myCardEl = document.getElementById('myCard');
const opponentCardEl = document.getElementById('opponentCard');
const myBetEl = document.getElementById('myBet');
const opponentBetEl = document.getElementById('opponentBet');
const turnIndicator = document.getElementById('turnIndicator');
const readySection = document.getElementById('readySection');
const bettingControls = document.getElementById('bettingControls');
const betAmountInput = document.getElementById('betAmount');
const carryOverNotice = document.getElementById('carryOverNotice');

// 모달
const resultModal = document.getElementById('resultModal');
const gameOverModal = document.getElementById('gameOverModal');
const resultTitle = document.getElementById('resultTitle');
const resultMessage = document.getElementById('resultMessage');
const resultPot = document.getElementById('resultPot');
const resultMyCard = document.getElementById('resultMyCard');
const resultOpponentCard = document.getElementById('resultOpponentCard');
const gameOverTitle = document.getElementById('gameOverTitle');
const gameOverMessage = document.getElementById('gameOverMessage');

// 게임 상태
let gameState = {
  myId: null,
  opponentId: null,
  myChips: 30,
  opponentChips: 30,
  myCard: null,
  opponentCard: null,
  pot: 0,
  currentRound: 0,
  maxRounds: 20,
  isMyTurn: false,
  myCurrentBet: 0,
  opponentCurrentBet: 0,
  currentBetAmount: 0
};

// 화면 전환 함수
function showScreen(screen) {
  [startScreen, waitingScreen, gameScreen].forEach(s => s.classList.remove('active'));
  screen.classList.add('active');
}

// 모달 표시/숨기기
function showModal(modal) {
  modal.classList.add('active');
}

function hideModal(modal) {
  modal.classList.remove('active');
}

// 카드 표시 함수
function displayCard(element, cardValue) {
  if (cardValue === null) {
    element.textContent = '?';
    element.className = 'card card-back';
  } else {
    element.textContent = cardValue;
    element.className = 'card';
    
    // 카드 색상 (높은 숫자는 더 밝게)
    const hue = (cardValue - 1) * 36; // 1=0도, 10=324도 (빨강에서 보라까지)
    element.style.background = `linear-gradient(135deg, hsl(${hue}, 70%, 60%), hsl(${hue + 30}, 70%, 50%))`;
    element.style.color = 'white';
    element.style.textShadow = '0 2px 4px rgba(0,0,0,0.3)';
  }
}

// UI 업데이트
function updateUI() {
  myChipsEl.textContent = gameState.myChips;
  opponentChipsEl.textContent = gameState.opponentChips;
  potAmountEl.textContent = gameState.pot;
  currentRoundEl.textContent = gameState.currentRound;
  maxRoundsEl.textContent = gameState.maxRounds;
  
  displayCard(myCardEl, gameState.myCard);
  displayCard(opponentCardEl, gameState.opponentCard);
  
  myBetEl.textContent = `베팅: ${gameState.myCurrentBet}`;
  opponentBetEl.textContent = `베팅: ${gameState.opponentCurrentBet}`;
  
  // 턴 표시
  if (gameState.isMyTurn) {
    turnIndicator.textContent = '당신의 차례입니다';
    turnIndicator.classList.remove('opponent-turn');
    bettingControls.style.display = 'flex';
  } else {
    turnIndicator.textContent = '상대방의 차례입니다...';
    turnIndicator.classList.add('opponent-turn');
    bettingControls.style.display = 'none';
  }
  
  // 베팅 금액 입력 최대값 설정
  betAmountInput.max = gameState.myChips;
  if (parseInt(betAmountInput.value) > gameState.myChips) {
    betAmountInput.value = gameState.myChips;
  }
}

// 이벤트 리스너
findGameBtn.addEventListener('click', () => {
  socket.emit('findGame');
  showScreen(waitingScreen);
});

readyBtn.addEventListener('click', () => {
  socket.emit('ready');
  readyBtn.disabled = true;
  readyBtn.textContent = '대기 중...';
});

foldBtn.addEventListener('click', () => {
  if (!gameState.isMyTurn) return;
  
  const confirmFold = confirm('정말 폴드하시겠습니까?' + 
    (gameState.opponentCard === 10 ? '\n\n⚠️ 주의: 10 카드로 폴드하면 10칩 페널티가 있습니다!' : ''));
  
  if (confirmFold) {
    socket.emit('bet', { action: 'fold' });
    bettingControls.style.display = 'none';
  }
});

callBtn.addEventListener('click', () => {
  if (!gameState.isMyTurn) return;
  
  const callAmount = gameState.currentBetAmount - gameState.myCurrentBet;
  
  if (callAmount > gameState.myChips) {
    alert('칩이 부족합니다!');
    return;
  }
  
  socket.emit('bet', { action: 'call' });
  bettingControls.style.display = 'none';
});

raiseBtn.addEventListener('click', () => {
  if (!gameState.isMyTurn) return;
  
  const raiseAmount = parseInt(betAmountInput.value) || 1;
  
  if (raiseAmount > gameState.myChips) {
    alert('칩이 부족합니다!');
    return;
  }
  
  if (raiseAmount <= 0) {
    alert('1 이상의 금액을 베팅해야 합니다!');
    return;
  }
  
  socket.emit('bet', { action: 'raise', amount: raiseAmount });
});

nextRoundBtn.addEventListener('click', () => {
  hideModal(resultModal);
  
  // 준비 버튼 활성화
  readyBtn.disabled = false;
  readyBtn.textContent = '준비 완료';
  readySection.style.display = 'flex';
  turnIndicator.style.display = 'none';
  bettingControls.style.display = 'none';
  
  // 카드 초기화
  gameState.myCard = null;
  gameState.myCurrentBet = 0;
  gameState.opponentCurrentBet = 0;
  updateUI();
});

playAgainBtn.addEventListener('click', () => {
  location.reload();
});

// Socket 이벤트
socket.on('waiting', () => {
  showScreen(waitingScreen);
});

socket.on('gameStart', (data) => {
  gameState.myId = socket.id;
  gameState.opponentId = data.opponentId;
  
  showScreen(gameScreen);
  readySection.style.display = 'flex';
  turnIndicator.style.display = 'none';
  bettingControls.style.display = 'none';
});

socket.on('roundStart', (data) => {
  gameState.opponentCard = data.opponentCard;
  gameState.myCard = null; // 자신의 카드는 모름
  gameState.myChips = data.yourChips;
  gameState.opponentChips = data.opponentChips;
  gameState.pot = data.pot;
  gameState.currentRound = data.currentRound;
  gameState.maxRounds = data.maxRounds;
  gameState.isMyTurn = (data.turnPlayer === socket.id);
  gameState.myCurrentBet = 0;
  gameState.opponentCurrentBet = 0;
  gameState.currentBetAmount = 0;
  
  // 이월 칩 알림
  if (data.carryOver) {
    carryOverNotice.style.display = 'block';
    setTimeout(() => {
      carryOverNotice.style.display = 'none';
    }, 5000);
  }
  
  readySection.style.display = 'none';
  turnIndicator.style.display = 'block';
  
  // 카드 뒤집기 애니메이션
  opponentCardEl.classList.add('flip');
  setTimeout(() => {
    opponentCardEl.classList.remove('flip');
  }, 600);
  
  updateUI();
});

socket.on('gameUpdate', (data) => {
  gameState.myChips = data.yourChips;
  gameState.opponentChips = data.opponentChips;
  gameState.pot = data.pot;
  gameState.currentBetAmount = data.currentBetAmount;
  gameState.myCurrentBet = data.yourCurrentBet;
  gameState.opponentCurrentBet = data.opponentCurrentBet;
  gameState.isMyTurn = (data.turnPlayer === socket.id);
  
  updateUI();
});

socket.on('roundEnd', (data) => {
  // 자신의 카드 공개
  const myId = socket.id;
  gameState.myCard = data.cards[myId];
  
  displayCard(myCardEl, gameState.myCard);
  displayCard(resultMyCard, gameState.myCard);
  displayCard(resultOpponentCard, gameState.opponentCard);
  
  // 카드 뒤집기 애니메이션
  myCardEl.classList.add('flip');
  setTimeout(() => {
    myCardEl.classList.remove('flip');
  }, 600);
  
  let message = '';
  let title = '';
  
  if (data.winner === null) {
    title = '무승부! 🤝';
    message = `양쪽 모두 ${data.cards[myId]} 카드를 가졌습니다.`;
    resultPot.textContent = `${data.pot}칩이 다음 라운드로 이월됩니다.`;
  } else if (data.winner === myId) {
    title = '승리! 🎉';
    message = `당신이 이겼습니다!`;
    resultPot.textContent = `${data.pot}칩을 획득했습니다.`;
    
    // 승리 효과
    document.querySelector('.my-area').classList.add('winner-effect');
    setTimeout(() => {
      document.querySelector('.my-area').classList.remove('winner-effect');
    }, 1000);
  } else {
    title = '패배 😢';
    message = `상대방이 이겼습니다.`;
    resultPot.textContent = `상대방이 ${data.pot}칩을 획득했습니다.`;
    
    // 패배 효과
    document.querySelector('.my-area').classList.add('loser-effect');
    setTimeout(() => {
      document.querySelector('.my-area').classList.remove('loser-effect');
    }, 500);
  }
  
  resultTitle.textContent = title;
  resultMessage.textContent = message;
  
  setTimeout(() => {
    showModal(resultModal);
  }, 1000);
});

socket.on('gameOver', (data) => {
  hideModal(resultModal);
  
  const myId = socket.id;
  
  if (data.winner === myId) {
    gameOverTitle.textContent = '🎊 최종 승리! 🎊';
    gameOverMessage.textContent = '축하합니다! 당신이 게임에서 승리했습니다!';
  } else {
    gameOverTitle.textContent = '😢 게임 종료';
    gameOverMessage.textContent = '아쉽게도 패배했습니다. 다시 도전해보세요!';
  }
  
  setTimeout(() => {
    showModal(gameOverModal);
  }, 500);
});

socket.on('opponentDisconnected', () => {
  alert('상대방의 연결이 끊어졌습니다.');
  location.reload();
});

socket.on('error', (data) => {
  alert(data.message);
});

// 초기 베팅 금액 설정
betAmountInput.addEventListener('input', () => {
  const value = parseInt(betAmountInput.value) || 0;
  if (value < 1) betAmountInput.value = 1;
  if (value > gameState.myChips) betAmountInput.value = gameState.myChips;
});

