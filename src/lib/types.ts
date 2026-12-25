export type Card = string;
export interface SeatView {
  seat: number; name: string; isBot: boolean; botKey?: string; avatar?: string; stack: number; bet: number;
  inHand: boolean; folded: boolean; allIn: boolean; lastAction: string | null; busted: boolean; connected: boolean;
  hole: Card[]; holeCount: number; handName?: string;
  isBlind?: boolean; blindPref?: boolean;
}
export interface Legal { toCall: number; canCheck: boolean; canCall: boolean; canRaise: boolean; minRaiseTo: number; maxRaiseTo: number; pot: number; currentBet: number }
export interface Summary {
  handNo: number; board: Card[]; showdown: boolean;
  awards: { amount: number; eligible: number[]; winners: number[]; share: number[]; handName?: string }[];
  winners: { seat: number; name: string; amount: number; handName?: string }[];
  revealed: { seat: number; name: string; hole: Card[]; handName: string; category: number; best?: Card[] }[];
  events: { kind: string; seat: number; name: string; detail?: string }[];
  log: string[];
}
export interface TableState {
  phase: "waiting" | "preflop" | "flop" | "turn" | "river" | "showdown"; handNo: number; board: Card[]; pot: number;
  dealer: number; sbSeat: number; bbSeat: number; toAct: number; turnStartedAt: number;
  smallBlind: number; bigBlind: number; escalate: boolean; currentBet: number; startingStack: number;
  seats: (SeatView | null)[]; youSeat: number; legal: Legal | null; hint: string; summary: Summary | null; streetHeld?: boolean;
}
export interface RoomMeta { code: string; mode: "solo" | "online" | "tv"; autoDeal: boolean; isHost: boolean; role: "player" | "tv" | "spectator"; playerId: string | null; humans: number; bots: number; freeSeats: number; emojiOn?: boolean; emojiMax?: number; speed?: "relaxed" | "normal" | "fast"; botDelayMs?: number | null; streetDelayMs?: number | null; dealDelayMs?: number | null; bidTickerOn?: boolean; pubBots?: number; pubCap?: number; pubPace?: "snappy" | "pub" | "chill"; pubBanterOn?: boolean }
export interface EmojiPop { id: number; emoji: string; at: number }
export interface ChatMsg { from: string; text: string; at: number; emote?: boolean }
export interface Banter { id: number; botKey: string; name: string; avatar: string; text: string; seat?: number; kind?: string; holdMs?: number }
