import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

export type MahjongPlayerId = "A" | "B" | "C" | "D";

export type MahjongScores = Record<MahjongPlayerId, number>;

export type MahjongTransfer = {
  id: string;
  from: MahjongPlayerId;
  to: MahjongPlayerId;
  amount: number;
};

export type MahjongGameRecord = {
  id: string;
  endedAt: string;
  scores: MahjongScores;
};

type MahjongState = {
  joined: MahjongPlayerId[];
  started: boolean;
  scores: MahjongScores;
  transfers: MahjongTransfer[];
  games: MahjongGameRecord[];
};

const STORAGE_KEY = "small-circle-mahjong-score-v2";
const EMPTY_SCORES: MahjongScores = { A: 0, B: 0, C: 0, D: 0 };

const INITIAL_STATE: MahjongState = {
  joined: [],
  started: false,
  scores: EMPTY_SCORES,
  transfers: [],
  games: []
};

function normalizeState(value: Partial<MahjongState>): MahjongState {
  return {
    joined: value.joined ?? [],
    started: value.started ?? false,
    scores: value.scores ?? EMPTY_SCORES,
    transfers: value.transfers ?? [],
    games: value.games ?? []
  };
}

export function useMahjongScore() {
  const [state, setState] = useState<MahjongState>(INITIAL_STATE);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (raw) setState(normalizeState(JSON.parse(raw) as Partial<MahjongState>));
      })
      .catch(() => undefined);
  }, []);

  const persist = useCallback(async (next: MahjongState) => {
    setState(next);
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  }, []);

  const toggleJoined = useCallback(async (player: MahjongPlayerId) => {
    if (state.started) return;
    const joined = state.joined.includes(player)
      ? state.joined.filter((id) => id !== player)
      : [...state.joined, player];
    await persist({ ...state, joined });
  }, [persist, state]);

  const startGame = useCallback(async () => {
    if (state.joined.length !== 4) return;
    await persist({ ...state, started: true, scores: { ...EMPTY_SCORES }, transfers: [] });
  }, [persist, state]);

  const recordTransfer = useCallback(async (from: MahjongPlayerId, to: MahjongPlayerId, amount: number) => {
    if (!state.started || from === to || amount <= 0 || !Number.isInteger(amount)) return;
    const next: MahjongState = {
      ...state,
      scores: {
        ...state.scores,
        [from]: state.scores[from] - amount,
        [to]: state.scores[to] + amount
      },
      transfers: [
        { id: `${Date.now()}-${Math.random().toString(16).slice(2)}`, from, to, amount },
        ...state.transfers
      ].slice(0, 100)
    };
    await persist(next);
  }, [persist, state]);

  const endGame = useCallback(async () => {
    if (!state.started) return;
    const record: MahjongGameRecord = {
      id: `${Date.now()}-${Math.random().toString(16).slice(2)}`,
      endedAt: new Date().toISOString(),
      scores: { ...state.scores }
    };
    await persist({
      joined: [],
      started: false,
      scores: { ...EMPTY_SCORES },
      transfers: [],
      games: [record, ...state.games].slice(0, 30)
    });
  }, [persist, state]);

  return { ...state, toggleJoined, startGame, recordTransfer, endGame };
}
