import React, { useState, useEffect, useRef, useCallback } from 'react';
import { View, StyleSheet, Text, TouchableOpacity, ScrollView, ActivityIndicator, useWindowDimensions } from 'react-native';
import Board from './Board';
import GameStatus from './GameStatus';
import Fireworks from './Fireworks';
import VictoryPopup from './VictoryPopup';
import RestartCountdownModal from './RestartCountdownModal';
import { PromotionOverlay } from './PromotionOverlay';
import { PlayerAvatar } from './PlayerAvatar';
import { GameSideHud } from './GameSideHud';
import { MoodTimerBox } from './MoodTimerBox';
import type { AvatarId } from '../constants/avatars';
import { DEFAULT_BG_MUSIC_TRACK_ID, type BgMusicTrackId } from '../constants/bgMusic';
import { DEFAULT_AI_AVATAR_ID, DEFAULT_PLAYER_AVATAR_ID } from '../constants/avatars';
import { colors } from '../constants/colors';
import {
  initializeBoard,
  isValidMove,
  checkWin,
  isBoardFull,
  getWinningCells,
  getFourInARowCellsFromMove,
  resolveBoardSizeFromWindow,
} from '../utils/gameLogic';
import { AUTO_RESTART_DELAY_SEC } from '../services/settings';
import { findBestMove } from '../utils/aiLogic';
import { MASTER_SCORE_THRESHOLD } from '../constants/scoring';
import { AI_MOVE_DELAY_MS, AI_PLAYER, EXPERT_THRESHOLD, HUMAN_PLAYER } from '../constants/game';
import { useGameSounds } from '../hooks/useGameSounds';
import { useGameTimer } from '../hooks/useGameTimer';
import { useScoreProgression } from '../hooks/useScoreProgression';
import { useScreenLayout } from '../hooks/useScreenLayout';
import { useCareer } from '../career/CareerProvider';
import { resolveCareerAiDifficulty } from '../career/careerAiMapping';
import { careerRankKey, getCareerProgressCopy } from '../career/careerLabels';
import type { PromotionResult } from '../types/career';
import { createCareerTranslate } from '../utils/careerI18n';
import { t } from '../utils/i18n';

interface GameProps {
  initialScore?: number;
  onScoreUpdate?: (score: number) => void;
  onStartFreshRun?: (currentScore: number) => Promise<void> | void;
  onLeaderboard?: () => void;
  onSettings?: () => void;
  timerEnabled?: boolean;
  intermediateTopPoolSize?: number;
  expertTopPool?: number;
  language?: 'ko' | 'en';
  bgMusicEnabled?: boolean;
  bgMusicVolume?: number;
  bgMusicTrackId?: BgMusicTrackId;
  playerAvatarId?: AvatarId;
  aiAvatarId?: AvatarId;
  careerModeEnabled?: boolean;
  autoRestartEnabled?: boolean;
  onCareer?: () => void;
}

const Game: React.FC<GameProps> = ({
  initialScore = 0,
  onScoreUpdate,
  onStartFreshRun,
  onLeaderboard,
  onSettings,
  timerEnabled = false,
  intermediateTopPoolSize = 4,
  expertTopPool = 3,
  language = 'ko',
  bgMusicEnabled = false,
  bgMusicVolume = 0.2,
  bgMusicTrackId = DEFAULT_BG_MUSIC_TRACK_ID,
  playerAvatarId = DEFAULT_PLAYER_AVATAR_ID,
  aiAvatarId = DEFAULT_AI_AVATAR_ID,
  careerModeEnabled = false,
  autoRestartEnabled = false,
  onCareer,
}) => {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions();
  const { isWideLayout, boardColumnWidth, boardCenterWidth, sidePanelWidth } =
    useScreenLayout();
  const { careerState, loaded: careerLoaded, recordMatchResult } = useCareer();
  const ct = createCareerTranslate(language);

  const [board, setBoard] = useState<number[][]>(() =>
    initializeBoard(resolveBoardSizeFromWindow(screenWidth, screenHeight)),
  );
  const [currentPlayer, setCurrentPlayer] = useState<number>(HUMAN_PLAYER);
  const [winner, setWinner] = useState<number | null>(null);
  const [lastMove, setLastMove] = useState<{ row: number; col: number } | null>(null);
  const [vsAI, setVsAI] = useState<boolean>(true);
  const [aiThinking, setAiThinking] = useState<boolean>(false);
  const [winningCells, setWinningCells] = useState<{ row: number; col: number }[] | null>(null);
  const [threatCells, setThreatCells] = useState<{ row: number; col: number }[] | null>(null);
  const [restartCountdown, setRestartCountdown] = useState<number | null>(null);
  const [boardSize, setBoardSize] = useState<{ width: number; height: number }>({ width: 300, height: 300 });
  const [boardCenterTrigger, setBoardCenterTrigger] = useState(0);
  const [showPromotionOverlay, setShowPromotionOverlay] = useState(false);
  const [promotedRank, setPromotedRank] = useState<PromotionResult['promoted']>(null);

  const gameGenerationRef = useRef(0);
  const recordedCareerGenerationRef = useRef(-1);

  const aiTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const threatTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const handleRestartRef = useRef<(opts?: { forceHumanStart?: boolean }) => void>(() => {});
  const boardRef = useRef<number[][]>(
    initializeBoard(resolveBoardSizeFromWindow(screenWidth, screenHeight)),
  );
  const currentPlayerRef = useRef<number>(HUMAN_PLAYER);
  const lastMoveRef = useRef<{ row: number; col: number } | null>(null);
  const controlsScrollRef = useRef<ScrollView | null>(null);
  const handleTimeUpRef = useRef<() => void>(() => {});

  const {
    totalScore,
    aiDifficulty,
    isMaster,
    isExpert,
    seg1Fill,
    seg2Fill,
    showFireworks,
    fireworksNonce,
    showVictoryPopup,
    popupText,
    popupScoreGain,
    showExpertToast,
    awardHumanWin,
    resetCelebration,
  } = useScoreProgression({
    initialScore,
    language,
    winner,
    vsAI,
    onScoreUpdate,
    onStartFreshRun,
    playWowSound: () => playWowSoundRef.current(),
  });

  const playWowSoundRef = useRef<() => void>(() => {});
  const { playStoneSound, playWowSound, resetWinnerSound } = useGameSounds({
    bgMusicEnabled,
    bgMusicVolume,
    bgMusicTrackId,
    winner,
    vsAI,
    totalScore,
  });
  playWowSoundRef.current = playWowSound;

  const cancelPendingAI = () => {
    if (aiTimeoutRef.current) {
      clearTimeout(aiTimeoutRef.current);
      aiTimeoutRef.current = null;
    }
    setAiThinking(false);
  };

  useEffect(() => { boardRef.current = board; }, [board]);
  useEffect(() => { currentPlayerRef.current = currentPlayer; }, [currentPlayer]);
  useEffect(() => { lastMoveRef.current = lastMove; }, [lastMove]);

  const makeMove = useCallback((row: number, col: number, player: number, boardState: number[][]) => {
    const newBoard = boardState.map((r) => [...r]);
    newBoard[row][col] = player;

    playStoneSound();
    setLastMove({ row, col });

    if (checkWin(newBoard, row, col, player)) {
      if (threatTimeoutRef.current) {
        clearTimeout(threatTimeoutRef.current);
        threatTimeoutRef.current = null;
      }
      setThreatCells(null);
      setBoard(newBoard);
      setWinner(player);
      setWinningCells(getWinningCells(newBoard, row, col, player));
      if (vsAI && player === HUMAN_PLAYER) {
        awardHumanWin();
      }
      return true;
    }

    if (isBoardFull(newBoard)) {
      setBoard(newBoard);
      setWinner(0);
      return true;
    }

    setBoard(newBoard);
    setCurrentPlayer(player === HUMAN_PLAYER ? AI_PLAYER : HUMAN_PLAYER);

    const shouldShowThreat = player === AI_PLAYER;
    if (shouldShowThreat) {
      const fourCells = getFourInARowCellsFromMove(newBoard, row, col, player);
      if (fourCells) {
        if (threatTimeoutRef.current) {
          clearTimeout(threatTimeoutRef.current);
        }
        setThreatCells(fourCells);
        threatTimeoutRef.current = setTimeout(() => {
          setThreatCells(null);
          threatTimeoutRef.current = null;
        }, 2000);
      }
    }

    return false;
  }, [vsAI, playStoneSound, awardHumanWin]);

  const handleTimeUp = useCallback(() => {
    const currentBoard = boardRef.current;
    const player = currentPlayerRef.current;

    if (vsAI && player === AI_PLAYER) {
      return;
    }

    const emptyPositions: { row: number; col: number }[] = [];
    const currentBoardSize = currentBoard.length;
    for (let row = 0; row < currentBoardSize; row++) {
      for (let col = 0; col < currentBoardSize; col++) {
        if (isValidMove(currentBoard, row, col)) {
          emptyPositions.push({ row, col });
        }
      }
    }

    if (emptyPositions.length > 0) {
      const randomIndex = Math.floor(Math.random() * emptyPositions.length);
      const { row, col } = emptyPositions[randomIndex];
      makeMove(row, col, player, currentBoard);
    } else {
      setWinner(0);
    }
  }, [vsAI, makeMove]);

  handleTimeUpRef.current = handleTimeUp;

  const {
    timeLeft,
    isAITurnForTimer,
    showMoodTimer,
    showTimerWarning,
    timerMood,
    resetTimerForTurn,
    pauseTimer,
  } = useGameTimer({
    timerEnabled,
    winner,
    vsAI,
    currentPlayer,
    aiThinking,
    onTimeUp: () => handleTimeUpRef.current(),
  });

  const makeAIMove = useCallback(() => {
    const turnToken = gameGenerationRef.current;
    setAiThinking(true);

    aiTimeoutRef.current = setTimeout(() => {
      aiTimeoutRef.current = null;
      if (turnToken !== gameGenerationRef.current) {
        setAiThinking(false);
        return;
      }
      if (currentPlayerRef.current !== AI_PLAYER) {
        setAiThinking(false);
        return;
      }

      const liveBoard = boardRef.current;
      const aiMoveOptions = {
        expertTopK: expertTopPool,
        intermediateTopPoolSize,
      };
      const { row, col } = findBestMove(liveBoard, AI_PLAYER, aiDifficulty, aiMoveOptions);
      makeMove(row, col, AI_PLAYER, liveBoard);
      setAiThinking(false);
    }, AI_MOVE_DELAY_MS);
  }, [aiDifficulty, expertTopPool, intermediateTopPoolSize, makeMove]);

  const handleCellPress = (row: number, col: number) => {
    if (winner !== null || aiThinking || !isValidMove(board, row, col)) {
      return;
    }
    if (vsAI && currentPlayer !== HUMAN_PLAYER) {
      return;
    }

    makeMove(row, col, currentPlayer, board);
  };

  const handleRestart = ({ forceHumanStart = false }: { forceHumanStart?: boolean } = {}) => {
    gameGenerationRef.current += 1;
    setShowPromotionOverlay(false);
    setPromotedRank(null);
    cancelPendingAI();

    const shouldAIStart = !forceHumanStart && vsAI && winner === AI_PLAYER;
    const nextStartingPlayer = shouldAIStart ? AI_PLAYER : HUMAN_PLAYER;

    const nextBoardSize = resolveBoardSizeFromWindow(screenWidth, screenHeight);
    setBoard(initializeBoard(nextBoardSize));
    setCurrentPlayer(nextStartingPlayer);
    setWinner(null);
    setWinningCells(null);
    setThreatCells(null);
    if (threatTimeoutRef.current) {
      clearTimeout(threatTimeoutRef.current);
      threatTimeoutRef.current = null;
    }
    setRestartCountdown(null);
    setLastMove(null);
    resetWinnerSound();
    resetCelebration();
    setBoardCenterTrigger((prev) => prev + 1);
    resetTimerForTurn(!vsAI || nextStartingPlayer === HUMAN_PLAYER);
  };

  handleRestartRef.current = handleRestart;

  useEffect(() => {
    if (winner === null || !autoRestartEnabled || showPromotionOverlay) {
      setRestartCountdown(null);
      return;
    }

    let remaining = AUTO_RESTART_DELAY_SEC;
    setRestartCountdown(remaining);

    const tick = setInterval(() => {
      remaining -= 1;
      if (remaining <= 0) {
        clearInterval(tick);
        setRestartCountdown(null);
        handleRestartRef.current();
      } else {
        setRestartCountdown(remaining);
      }
    }, 1000);

    return () => {
      clearInterval(tick);
      setRestartCountdown(null);
    };
  }, [winner, autoRestartEnabled, showPromotionOverlay]);

  useEffect(() => {
    return () => {
      if (threatTimeoutRef.current) {
        clearTimeout(threatTimeoutRef.current);
      }
    };
  }, []);

  const toggleAIMode = () => {
    setVsAI(!vsAI);
    handleRestart({ forceHumanStart: true });
  };

  const scrollControlsToStart = () => {
    controlsScrollRef.current?.scrollTo({ x: 0, animated: true });
  };

  const scrollControlsToEnd = () => {
    controlsScrollRef.current?.scrollToEnd({ animated: true });
  };

  useEffect(() => {
    if (vsAI && currentPlayer === AI_PLAYER && winner === null && !aiThinking) {
      pauseTimer();
      makeAIMove();
    }
  }, [currentPlayer, vsAI, winner, aiThinking, makeAIMove, pauseTimer]);

  useEffect(() => {
    if (winner === null || !vsAI || !careerModeEnabled || !careerLoaded) {
      return;
    }

    if (recordedCareerGenerationRef.current === gameGenerationRef.current) {
      return;
    }

    recordedCareerGenerationRef.current = gameGenerationRef.current;

    const isDraw = winner === 0;
    const won = winner === HUMAN_PLAYER;
    const result = recordMatchResult({
      won,
      aiDifficulty: resolveCareerAiDifficulty(aiDifficulty, expertTopPool),
      isDraw,
    });

    if (result?.promoted) {
      setPromotedRank(result.promoted);
      setShowPromotionOverlay(true);
    }
  }, [
    aiDifficulty,
    careerLoaded,
    careerModeEnabled,
    expertTopPool,
    recordMatchResult,
    vsAI,
    winner,
  ]);

  const careerBadge =
    vsAI && careerModeEnabled && careerLoaded
      ? getCareerProgressCopy(ct, careerState).primary
      : null;

  const promotionTitle =
    promotedRank === 'ceo' ? ct('ceoReached.title') : ct('promoted.title');
  const promotionSubtitle =
    promotedRank === 'ceo'
      ? ct('ceoReached.subtitle')
      : promotedRank
        ? ct('promoted.subtitle', { rank: ct(careerRankKey(promotedRank)) })
        : '';

  const activeBoardWidth = isWideLayout ? boardCenterWidth : boardColumnWidth;

  const turnStatusText =
    winner === null
      ? currentPlayer === HUMAN_PLAYER
        ? t(language, 'currentTurnBlack')
        : t(language, 'currentTurnWhite')
      : winner === 0
        ? t(language, 'draw')
        : winner === HUMAN_PLAYER
          ? t(language, 'blackWins')
          : t(language, 'whiteWins');

  const isHumanTurn = winner === null && currentPlayer === HUMAN_PLAYER;
  const isOpponentTurn = winner === null && currentPlayer === AI_PLAYER;

  const mobileAvatarSlot = (role: 'human' | 'opponent') => {
    const isHuman = role === 'human';
    return (
      <View
        style={[
          styles.mobileAvatarSlot,
          (isHuman ? isHumanTurn : isOpponentTurn) && styles.avatarSlotActive,
        ]}
      >
        <PlayerAvatar avatarId={isHuman ? playerAvatarId : aiAvatarId} size="xs" />
        <Text style={styles.avatarLabel} numberOfLines={1}>
          {isHuman
            ? vsAI
              ? t(language, 'playerLabel')
              : 'P1'
            : vsAI
              ? t(language, 'aiLabel')
              : t(language, 'player2Label')}
        </Text>
      </View>
    );
  };

  const mobileHeaderBlock = (
    <View style={styles.mobileHeader}>
      {mobileAvatarSlot('human')}
      <View style={styles.mobileHeaderCenter}>
        <GameStatus
          currentPlayer={currentPlayer}
          winner={winner}
          onRestart={handleRestart}
          onLeaderboard={onLeaderboard}
          language={language}
          compact
        />
      </View>
      {mobileAvatarSlot('opponent')}
    </View>
  );

  const scoreBannerBlock = (
    <View style={[styles.scoreBanner, careerBadge && styles.scoreBannerWithCareer]}>
      <View style={styles.scoreBannerContent}>
        <View style={styles.scoreInfoBlock}>
          <View style={styles.scoreRow}>
            <View style={styles.scoreMain}>
              <Text style={styles.scoreLabel}>{t(language, 'score')}</Text>
              <Text style={[styles.scoreValue, isMaster && { color: '#D97706' }, isExpert && !isMaster && { color: '#E63946' }]}>
                {totalScore}
              </Text>
              <Text style={styles.scoreThreshold}> / {isMaster ? MASTER_SCORE_THRESHOLD : EXPERT_THRESHOLD}</Text>
              {isMaster ? (
                <View style={[styles.expertBadge, { backgroundColor: '#D97706' }]}>
                  <Text style={styles.expertBadgeText}>{t(language, 'masterBadge')}</Text>
                </View>
              ) : isExpert ? (
                <View style={styles.expertBadge}>
                  <Text style={styles.expertBadgeText}>{t(language, 'expertAutoBadge')}</Text>
                </View>
              ) : null}
            </View>
            {careerBadge ? (
              <TouchableOpacity
                style={styles.careerBadgeInline}
                onPress={onCareer}
                disabled={!onCareer}
                accessibilityRole="button"
              >
                <Text style={styles.careerBadgeText} numberOfLines={1}>
                  {careerBadge}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <View style={styles.scoreBarOuter}>
            <View style={[styles.scoreBarSegment, { flex: 80 }]}>
              <View style={styles.scoreBarTrack}>
                <View style={[styles.scoreBarFill, { width: `${seg1Fill * 100}%`, backgroundColor: '#457B9D' }]} />
              </View>
            </View>
            <View style={styles.scoreMilestoneDivider} />
            <View style={[styles.scoreBarSegment, { flex: 20 }]}>
              <View style={[styles.scoreBarTrack, { backgroundColor: isExpert ? '#FECACA' : '#E5E7EB' }]}>
                <View style={[styles.scoreBarFill, { width: `${seg2Fill * 100}%`, backgroundColor: '#E63946' }]} />
              </View>
            </View>
          </View>

          <View style={styles.scoreLabelRow}>
            <Text style={styles.scoreMilestoneLabel}>0</Text>
            <Text style={[styles.scoreMilestoneLabel, { position: 'absolute', left: '78%' }]}>80</Text>
            <Text style={[styles.scoreMilestoneLabel, { position: 'absolute', right: 0 }]}>{MASTER_SCORE_THRESHOLD}</Text>
          </View>
        </View>
        {showMoodTimer && (
          <MoodTimerBox
            timeLeft={timeLeft}
            isAITurnForTimer={isAITurnForTimer}
            showTimerWarning={showTimerWarning}
            timerMood={timerMood}
            language={language}
          />
        )}
      </View>
    </View>
  );

  const controlsBlock = (
    <View style={styles.switchesContainer}>
      <View style={styles.controlsWrapper}>
        <TouchableOpacity style={styles.arrowButton} onPress={scrollControlsToStart}>
          <Text style={styles.arrowText}>‹</Text>
        </TouchableOpacity>
        <ScrollView
          ref={controlsScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.controlBar}
        >
          <View style={styles.inlineGroup}>
            <Text style={styles.controlLabel}>{t(language, 'modeLabel')}</Text>
            <View style={styles.chipGroup}>
              <TouchableOpacity
                style={[styles.chip, vsAI && styles.chipActive]}
                onPress={() => { if (!vsAI) toggleAIMode(); }}
              >
                <Text style={[styles.chipText, vsAI && styles.chipTextActive]}>AI</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.chip, !vsAI && styles.chipActive]}
                onPress={() => { if (vsAI) toggleAIMode(); }}
              >
                <Text style={[styles.chipText, !vsAI && styles.chipTextActive]}>2P</Text>
              </TouchableOpacity>
            </View>
          </View>
          {onSettings && (
            <View style={styles.inlineGroup}>
              <Text style={styles.controlLabel}>{t(language, 'settingsLabel')}</Text>
              <View style={styles.chipGroup}>
                <TouchableOpacity style={styles.chip} onPress={onSettings}>
                  <Text style={styles.chipText}>{t(language, 'openSettings')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        </ScrollView>
        <TouchableOpacity style={styles.arrowButton} onPress={scrollControlsToEnd}>
          <Text style={styles.arrowText}>›</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  const boardBlock = (
    <View
      style={styles.boardWrapper}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        setBoardSize({ width, height });
      }}
    >
      <Board
        board={board}
        onCellPress={handleCellPress}
        lastMove={lastMove}
        winningCells={winningCells}
        threatCells={threatCells}
        centerTrigger={boardCenterTrigger}
        availableWidth={activeBoardWidth}
        availableHeight={boardSize.height}
      />
      <Fireworks
        key={fireworksNonce}
        visible={showFireworks}
        width={boardSize.width}
        height={boardSize.height}
      />
      <VictoryPopup
        visible={showVictoryPopup}
        winner={winner}
        text={popupText}
        subtitle={popupScoreGain != null && popupScoreGain > 0 ? `+${popupScoreGain}` : undefined}
        duration={popupText ? 4500 : 3000}
        language={language}
      />
      <RestartCountdownModal
        visible={
          autoRestartEnabled &&
          winner !== null &&
          !showPromotionOverlay &&
          restartCountdown != null &&
          restartCountdown > 0
        }
        seconds={restartCountdown}
        language={language}
      />
      {aiThinking && vsAI && (
        <View style={styles.aiThinkingOverlay} pointerEvents="none">
          <ActivityIndicator size="small" color="#457B9D" />
          <Text style={styles.aiThinkingText}>{t(language, 'aiThinking')}</Text>
        </View>
      )}
    </View>
  );

  const expertToastBlock = showExpertToast ? (
    <View style={styles.expertToast} pointerEvents="none">
      <Text style={styles.expertToastText}>{t(language, 'expertSwitchToast')}</Text>
    </View>
  ) : null;

  const promotionOverlayBlock = (
    <PromotionOverlay
      visible={showPromotionOverlay}
      title={promotionTitle}
      subtitle={promotionSubtitle}
      isCeo={promotedRank === 'ceo'}
      playerAvatarId={playerAvatarId}
      onComplete={() => {
        setShowPromotionOverlay(false);
        setPromotedRank(null);
      }}
    />
  );

  if (isWideLayout) {
    return (
      <View style={[styles.container, styles.containerLandscape]}>
        <View style={[styles.wideSidePanel, styles.wideSidePanelLeft, { width: sidePanelWidth }]}>
          <GameSideHud
            role="player"
            side="left"
            avatarId={playerAvatarId}
            label={vsAI ? t(language, 'playerLabel') : 'P1'}
            stoneBadge="⚫"
            isActiveTurn={isHumanTurn}
            statusText={turnStatusText}
            careerBadge={careerBadge}
            onCareerPress={onCareer}
            showScore={vsAI}
            totalScore={totalScore}
            isMaster={isMaster}
            isExpert={isExpert}
            seg1Fill={seg1Fill}
            seg2Fill={seg2Fill}
            showMoodTimer={showMoodTimer}
            timeLeft={timeLeft}
            isAITurnForTimer={isAITurnForTimer}
            showTimerWarning={showTimerWarning}
            timerMood={timerMood}
            showActions
            onRestart={handleRestart}
            onLeaderboard={onLeaderboard}
            onSettings={onSettings}
            vsAI={vsAI}
            onToggleMode={toggleAIMode}
            language={language}
          />
        </View>

        <View style={styles.landscapeCenter}>
          {boardBlock}
        </View>

        <View style={[styles.wideSidePanel, styles.wideSidePanelRight, { width: sidePanelWidth }]}>
          <GameSideHud
            role="opponent"
            side="right"
            avatarId={aiAvatarId}
            label={vsAI ? t(language, 'aiLabel') : t(language, 'player2Label')}
            stoneBadge="⚪"
            isActiveTurn={isOpponentTurn}
            statusText={vsAI && aiThinking ? t(language, 'aiThinking') : undefined}
            aiThinking={vsAI && aiThinking}
            language={language}
          />
        </View>

        {expertToastBlock}
        {promotionOverlayBlock}
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {mobileHeaderBlock}
      {vsAI && scoreBannerBlock}
      {controlsBlock}
      {boardBlock}
      {expertToastBlock}
      {promotionOverlayBlock}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    justifyContent: 'flex-start',
    alignItems: 'center',
    paddingTop: 0,
    paddingBottom: 20,
    paddingHorizontal: 0,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
  },
  containerLandscape: {
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingBottom: 0,
    backgroundColor: colors.background,
  },
  wideSidePanel: {
    backgroundColor: colors.surfaceMuted,
    paddingTop: 19,
  },
  wideSidePanelLeft: {
    borderRightWidth: 1,
    borderRightColor: colors.borderMuted,
  },
  wideSidePanelRight: {
    borderLeftWidth: 1,
    borderLeftColor: colors.borderMuted,
  },
  landscapeCenter: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 4,
    paddingTop: 15,
  },
  landscapeSidebar: {
    flex: 38,
    borderRightWidth: 1,
    borderRightColor: 'rgba(0,0,0,0.08)',
    backgroundColor: 'rgba(255,255,255,0.85)',
  },
  landscapeSidebarContent: {
    flexGrow: 1,
    paddingBottom: 12,
  },
  landscapeBoardColumn: {
    flex: 62,
    justifyContent: 'center',
    alignItems: 'center',
  },
  scoreBanner: {
    alignSelf: 'stretch',
    marginHorizontal: 16,
    marginTop: 19,
    marginBottom: 2,
    paddingVertical: 8,
    paddingHorizontal: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 10,
  },
  scoreBannerWithCareer: {
    paddingVertical: 6,
  },
  careerBadgeInline: {
    flexShrink: 1,
    maxWidth: '42%',
    marginLeft: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.goldTint,
    borderWidth: 1,
    borderColor: colors.goldMuted,
  },
  careerBadgeRow: {
    alignSelf: 'center',
    marginBottom: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
    backgroundColor: colors.goldTint,
    borderWidth: 1,
    borderColor: colors.goldMuted,
  },
  careerBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#92650A',
  },
  scoreBannerContent: {
    flexDirection: 'row',
    alignItems: 'stretch',
    justifyContent: 'space-between',
    gap: 8,
  },
  scoreInfoBlock: {
    flex: 1,
    minWidth: 0,
  },
  scoreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
    gap: 8,
  },
  scoreMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  scoreLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#374151',
    marginRight: 6,
  },
  scoreValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1D4ED8',
  },
  scoreThreshold: {
    fontSize: 13,
    color: '#6B7280',
    marginRight: 8,
  },
  scoreBarOuter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 2,
  },
  scoreBarSegment: {
    height: 8,
  },
  scoreBarTrack: {
    flex: 1,
    height: 8,
    backgroundColor: '#E5E7EB',
    borderRadius: 3,
    overflow: 'hidden',
  },
  scoreBarFill: {
    height: '100%',
    borderRadius: 3,
  },
  scoreMilestoneDivider: {
    width: 2,
    height: 14,
    backgroundColor: '#9CA3AF',
    marginHorizontal: 2,
    borderRadius: 1,
  },
  scoreLabelRow: {
    flexDirection: 'row',
    marginTop: 2,
    position: 'relative',
  },
  scoreMilestoneLabel: {
    fontSize: 10,
    color: '#9CA3AF',
  },
  expertBadge: {
    backgroundColor: '#E63946',
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  expertBadgeText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: '#fff',
  },
  boardWrapper: {
    flex: 1,
    position: 'relative',
    alignSelf: 'stretch',
    justifyContent: 'center',
    minHeight: 0,
    marginTop: 15,
  },
  aiThinkingOverlay: {
    position: 'absolute',
    top: 8,
    right: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.85)',
    borderRadius: 20,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  aiThinkingText: {
    fontSize: 12,
    color: '#457B9D',
    fontWeight: '600',
  },
  switchesContainer: {
    alignSelf: 'stretch',
    marginHorizontal: 16,
    marginTop: 19,
    marginBottom: 6,
    paddingVertical: 4,
    paddingHorizontal: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.7)',
    borderRadius: 10,
  },
  controlsWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  controlBar: {
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  arrowButton: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  arrowText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#334155',
    lineHeight: 16,
  },
  inlineGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlLabel: {
    fontSize: 13,
    fontWeight: 'bold',
    color: '#374151',
  },
  chipGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderColor: '#cbd5e1',
    backgroundColor: '#f8fafc',
    borderRadius: 999,
    paddingVertical: 4,
    paddingHorizontal: 10,
    minWidth: 44,
    alignItems: 'center',
  },
  chipDisabled: {
    opacity: 0.35,
  },
  chipActive: {
    borderColor: '#457B9D',
    backgroundColor: '#457B9D',
  },
  chipActiveExpert: {
    borderColor: '#E63946',
    backgroundColor: '#E63946',
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  chipTextActive: {
    color: '#ffffff',
  },
  expertToast: {
    position: 'absolute',
    bottom: 28,
    left: 24,
    right: 24,
    backgroundColor: 'rgba(30, 64, 175, 0.94)',
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    zIndex: 10000,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    elevation: 8,
  },
  expertToastText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
    textAlign: 'center',
  },
  avatarSlotActive: {
    backgroundColor: colors.goldTint,
    borderWidth: 1,
    borderColor: colors.goldMuted,
  },
  avatarLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: colors.textSecondary,
    maxWidth: 52,
    textAlign: 'center',
  },
  mobileHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    alignSelf: 'stretch',
    paddingHorizontal: 8,
    paddingTop: 19,
    paddingBottom: 2,
    gap: 4,
  },
  mobileHeaderCenter: {
    flex: 1,
    minWidth: 0,
  },
  mobileAvatarSlot: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: 4,
    paddingHorizontal: 4,
    borderRadius: 10,
    width: 60,
    marginTop: 15,
  },
});

export default Game;
