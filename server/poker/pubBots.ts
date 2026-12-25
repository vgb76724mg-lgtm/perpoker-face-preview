// Perpoker Face — 1-tap Pub Table House Bots: original British-satire pub regulars (JS47).
// Free play-money Acid Chips only. No real money, no deposits, no cash-outs.
import type { Personality, LineKind } from "./bots.js";

/** Names no house bot may ever take (case-insensitive, plain). */
export const RESERVED_BOT_NAMES = ["gav", "gavin"];
export function isReservedBotName(name: string): boolean {
  return RESERVED_BOT_NAMES.includes(String(name || "").trim().toLowerCase());
}

export type PubPace = "snappy" | "pub" | "chill";
export const PUB_PACE_MS: Record<PubPace, number> = { snappy: 650, pub: 1500, chill: 2900 };
export const PUB_PACE_LABEL: Record<PubPace, string> = { snappy: "Snappy", pub: "Pub Chat", chill: "Chill" };

const L = (o: Partial<Record<LineKind, string[]>>): Record<LineKind, string[]> => ({
  raise: [], allin: [], fold: [], call: [], check: [], win: [], lose: [], bust: [], blind: [], ...o,
});

export const PUB_REGULARS: Personality[] = [
  { key: "pub_kev", name: "Big Kev", avatar: "pub", color: "#2e7d32", tagline: "Steady as the bar stool", style: "disciplined",
    loose: -0.02, aggr: 0.55, bluff: 0.1, sizing: [0.5, 0.85], chaos: 0.06,
    lines: L({
      raise: ["Steady on. I'll raise.", "Right then, raise."], allin: ["All in, and that's my round."],
      fold: ["Nah, not this one.", "Fold. Pint's getting warm."], call: ["Go on then, call."], check: ["Check. No rush."],
      win: ["Lovely. Get that down you!", "Steady wins it."], lose: ["Ah well, next hand."], bust: ["Back in a tick, just topping up."], blind: ["Blind? Easy."],
    }) },
  { key: "pub_brenda", name: "Brenda", avatar: "pub", color: "#d81b60", tagline: "Cheeky, chatty, dangerous", style: "wildcard",
    loose: 0.08, aggr: 0.6, bluff: 0.24, sizing: [0.45, 1.2], chaos: 0.24,
    lines: L({
      raise: ["Ooh, go on then — raise!", "Cheeky raise, love!"], allin: ["All in! Hold my handbag!"],
      fold: ["Not likely, chuck. Fold.", "I'll sit this one out, ta."], call: ["I'll call, cheeky!"], check: ["Check, and pass the crisps."],
      win: ["Get in! Told ya!", "Ooh, lovely jubbly!"], lose: ["Well I never!"], bust: ["Back after a top-up, chuck."], blind: ["Blind as a Friday night!"],
    }) },
  { key: "pub_dave", name: "Dodgy Dave", avatar: "pub", color: "#6d4c41", tagline: "Loose bluffer, shifty eyes", style: "lagBluffer",
    loose: 0.16, aggr: 0.66, bluff: 0.36, sizing: [0.6, 1.3], chaos: 0.26,
    lines: L({
      raise: ["Trust me, mate. Raise.", "Nothing to see here… raise."], allin: ["All in. Totally legit, honest."],
      fold: ["Didn't fancy it anyway.", "Fold. Nothing dodgy going on."], call: ["Call. I've got a feeling."], check: ["Check. Whistle whistle."],
      win: ["Told you it was legit!", "Pleasure doing business."], lose: ["Somebody's been peeking…"], bust: ["Nipping out the back for more chips."], blind: ["Blind? I do that every week."],
    }) },
  { key: "pub_nigel", name: "Posh Nigel", avatar: "pub", color: "#3949ab", tagline: "Tight, grumpy, particular", style: "tagComplainer",
    loose: -0.12, aggr: 0.74, bluff: 0.05, sizing: [0.65, 1.0], chaos: 0.05,
    lines: L({
      raise: ["I shall raise. Do keep up.", "A proper raise, naturally."], allin: ["All in. How frightfully vulgar."],
      fold: ["Dreadful cards. Fold.", "I refuse to play that. Fold."], call: ["I suppose I'll call."], check: ["Check. Obviously."],
      win: ["As expected. Quite.", "Standards, people."], lose: ["Outrageous. Simply outrageous."], bust: ["I shall return, refreshed."], blind: ["Blind? How undignified."],
    }) },
  { key: "pub_pat", name: "Auntie Pat", avatar: "pub", color: "#8e24aa", tagline: "Fearless, never backs down", style: "splashy",
    loose: 0.12, aggr: 0.7, bluff: 0.2, sizing: [0.7, 1.3], chaos: 0.12,
    lines: L({
      raise: ["Come on then, love — raise!", "Auntie's raising, duck."], allin: ["All in! I've seen worse at bingo!"],
      fold: ["Not this time, pet.", "Fold, but I'll be back."], call: ["I'll call, don't you worry."], check: ["Check, duck."],
      win: ["Ooh, get Auntie!", "Lovely, poppet!"], lose: ["Cheeky beggars!"], bust: ["Fetching more chips from me handbag."], blind: ["Blind? I've played blindfolded, duck."],
    }) },
  { key: "pub_sid", name: "Sparky Sid", avatar: "pub", color: "#f9a825", tagline: "Sparky, jumpy, unpredictable", style: "trapper",
    loose: 0.05, aggr: 0.62, bluff: 0.26, sizing: [0.5, 1.4], chaos: 0.3,
    lines: L({
      raise: ["Spark it up — raise!", "Live wire raise!"], allin: ["All in! Mind the sparks!"],
      fold: ["Tripped the switch. Fold.", "Fuse blown. Fold."], call: ["Call, wired in."], check: ["Check. Testing the circuit."],
      win: ["Fully charged!", "Lit up like Blackpool!"], lose: ["Short circuit!"], bust: ["Recharging, back in a jiffy."], blind: ["Blind? Lights out, let's go!"],
    }) },
];

export const PUB_KEYS = new Set(PUB_REGULARS.map((p) => p.key));
export function isPubBotKey(k: string | undefined | null): boolean { return !!k && PUB_KEYS.has(k); }

/** Roster with reserved names stripped, so a bot can never sit down as plain Gav / Gavin. */
export function safePubRoster(): Personality[] {
  return PUB_REGULARS.filter((p) => !isReservedBotName(p.name));
}
