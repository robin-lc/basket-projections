/**
 * Contract of the JSON files published by the engine (engine/src/basket_engine/export.py) in public/data/.
 * Every file is parsed against these schemas when it is loaded: the types below are inferred from them.
 */
import { z } from "zod";

/** JSON object keys are strings: team ids, seasons ("2025") and positions ("1") come as digit strings. */
const byKey = <T extends z.ZodType>(value: T) => z.record(z.string(), value);

export const zoneSchema = z.enum(["promotion", "playoffs", "playin", "relegation"]);

const leagueLabelsSchema = z.object({
  promotion: z.string(),
  promotion_long: z.string(),
  relegation: z.string(),
  relegation_zone: z.string(),
  promotion_note: z.string(),
  relegation_note: z.string(),
});

export const leagueSchema = z.object({
  key: z.string(),
  name: z.string(),
  de: z.string(),
  le: z.string(),
  labels: leagueLabelsSchema,
  /** the seasons published (year they start in), the current one first; the others are finished and replayed */
  seasons: z.tuple([z.number().int()], z.number().int()),
});
export const leaguesSchema = z.array(leagueSchema).nonempty();

const ratingSchema = z.object({
  global: z.number().int(),
  tir: z.number().int(),
  creation: z.number().int(),
  rebond: z.number().int(),
  defense: z.number().int(),
  minutes_season: z.number().int(),
  fiabilite: z.number(),
  /** rated, but with fewer kept + season minutes than the provisional threshold */
  provisoire: z.boolean(),
});

// ---------- roster.json: players + ratings (rating.py) ----------

const minutesBySeason = byKey(z.number().int());

export const rosterPlayerSchema = z.object({
  id: z.number().int(),
  first_name: z.string(),
  last_name: z.string(),
  number: z.string().nullable(),
  position: z.string(),
  birth_date: z.string().nullable(),
  height_cm: z.number().int().nullable(),
  nationality: z.string(),
  rating: ratingSchema.nullable(),
  data: z.object({
    lnb: minutesBySeason,
    esp: minutesBySeason,
    /** kept minutes of the past seasons (weighted) */
    eff: z.number().int(),
    /** minutes of the current season */
    cur: z.number().int(),
  }),
  gs40: z.number().nullable(),
  fill: z.number(),
  /** not on the official LNB roster yet: licensed in the team (LNB API), found through his career */
  off_roster: z.boolean().optional(),
  /** start of his licence in the team (LNB API) */
  since: z.string().optional(),
  /** end of a licence shorter than the season: medical joker, short contract, departure */
  until: z.string().optional(),
  /** short licence signed during the season: most likely a medical joker (the LNB does not say) */
  joker: z.boolean().optional(),
});

export const rosterSchema = z.object({
  season: z.string(),
  competition: z.string(),
  teams: z.array(
    z.object({
      id: z.number().int(),
      name: z.string(),
      code: z.string(),
      players: z.array(rosterPlayerSchema),
    }),
  ),
  min_threshold: z.number().int(),
  provisional_threshold: z.number().int(),
});

// ---------- teams.json: projections (projection.py) ----------

const stakeSchema = z.object({ zone: zoneSchema, win: z.number(), loss: z.number() });

const fixtureSchema = z.object({
  home: z.number().int(),
  away: z.number().int(),
  time: z.string(),
  p_home: z.number(),
  /** null for games not played yet */
  home_won: z.boolean().nullable(),
  /** by team id: the zone this game moves the most, null when it moves none */
  stakes: byKey(stakeSchema.nullable()),
});

const snapshotPlayerSchema = z.object({
  name: z.string(),
  position: z.string(),
  minutes: z.number().int(),
  rating: ratingSchema.nullable(),
  gs40: z.number().nullable(),
  fill: z.number(),
  /** absent: no minute in his team's last 3 games or more (as of the journée), back when he plays again */
  absent: z.boolean(),
  /** date he became absent (3rd game missed in a row) */
  absent_since: z.string().nullable(),
  /** games missed in a row */
  missed: z.number().int(),
  /** would be in the rotation if he were not absent */
  would_play: z.boolean(),
  inactive: z.boolean(),
  /** end of a licence shorter than the season: counted until then */
  until: z.string().nullable(),
  /** licence over at the journée: gone */
  gone: z.boolean(),
  /** short licence signed during the season: most likely a medical joker */
  joker: z.boolean(),
  espoir: z.boolean(),
});

const profileScore = z.number().int().nullable();

const decisiveSchema = z.object({
  journee: z.number().int(),
  opp: z.number().int(),
  home: z.boolean(),
  p_win: z.number(),
  zone: zoneSchema.optional(),
  win: z.number().optional(),
  loss: z.number().optional(),
});

const teamSnapshotSchema = z.object({
  /** players' power + correction */
  power: z.number(),
  power_rel: z.number(),
  /** what the results of the season add to the players' power */
  correction: z.number(),
  players: z.array(snapshotPlayerSchema),
  unrated_rotation: z.number().int(),
  rotation_size: z.number().int(),
  complete: z.boolean(),
  profile: z.object({
    global: profileScore,
    tir: profileScore,
    creation: profileScore,
    rebond: profileScore,
    defense: profileScore,
    attaque: profileScore,
    defense_reb: profileScore,
  }),
  /** mean power of the remaining opponents minus the league mean; null once the season is over */
  sos: z.number().nullable(),
  left: z.number().int(),
  left_home: z.number().int(),
  real_wins: z.number().int(),
  real_losses: z.number().int(),
  wins: z.number(),
  losses: z.number(),
  p_promotion: z.number(),
  p_playoffs: z.number(),
  p_playin: z.number(),
  p_relegation: z.number(),
  /** latest snapshot only */
  decisive: z.array(decisiveSchema).optional(),
});

const snapshotSchema = z.object({
  journee: z.number().int(),
  matches: z.number().int(),
  next: z.array(fixtureSchema),
  teams: byKey(teamSnapshotSchema),
});

const methodSchema = z.object({
  K: z.number().int(),
  rated_min: z.number().int(),
  weights: byKey(z.number()),
  season: z.number().int(),
  age: z.object({ young: z.number(), old: z.number(), up: z.number(), down: z.number() }),
  calib: z.object({ min: z.number().int(), pairs: z.number().int() }),
  /** LNB code of the rated league (coefficient 1): PROA = Betclic Élite, PROB = Élite 2 */
  ref: z.string(),
  lnb_coefs: z.array(
    z.object({
      abbrev: z.string(),
      name: z.string(),
      coef: z.number(),
      calibrated: z.boolean(),
      estimate: z.number(),
    }),
  ),
  pos_gs40: byKey(z.number()),
  rotation: z.array(z.number().int()),
  decisive: z.number().int(),
  /** points: a larger win counts as this one in the correction from the results */
  margin_cap: z.number().int(),
  matches_played: z.number().int(),
});

export const teamsFileSchema = z.object({
  season: z.string(),
  competition: z.string(),
  games: z.number().int(),
  sims: z.number().int(),
  zones: z.object({
    promotion: z.number().int(),
    playoffs: z.number().int(),
    playin: z.number().int(),
    relegation: z.number().int(),
  }),
  calibration: z.object({
    k: z.number(),
    h: z.number(),
    s: z.number(),
    /** points of margin per point of power (k × s) */
    beta: z.number(),
    /** games without surprise the players' power is worth, against the results of the season */
    prior_games: z.number().int(),
    /** points a game's margin is off the expected one (standard deviation) */
    sigma: z.number(),
    home_win: z.number(),
    /** the past seasons replayed to fit the model, and their games */
    seasons: z.array(z.number().int()),
    games: z.number().int(),
    brier: z.number(),
    /** Brier score of always giving the home team its usual win rate */
    brier_home: z.number(),
    /** each replayed season forecast by a model fitted on the others */
    held_out: z.boolean(),
  }),
  /** the next-journée forecasts of the season against the real results */
  accuracy: z.object({
    games: z.number().int(),
    brier: z.number().nullable(),
    brier_home: z.number().nullable(),
  }),
  teams: z.array(z.object({ id: z.number().int(), name: z.string(), code: z.string() })),
  history: z.array(snapshotSchema).nonempty(),
  method: methodSchema,
  absents: z.array(
    /** every absence of the season that changed the projection of a journée (absent and would_play), as episodes */
    z.object({
      name: z.string(),
      team: z.string(),
      position: z.string(),
      rating: z.number().int().nullable(),
      /** when he became absent: 3rd game missed in a row */
      since: z.string(),
      /** first game played again, null: still absent */
      back: z.string().nullable(),
      /** games missed in a row */
      missed: z.number().int(),
      /** his licence ended during the absence */
      gone: z.boolean(),
    }),
  ),
});

// ---------- elo.json: Elo ratings from the results alone (elo.py) ----------

const eloSnapshotSchema = z.object({
  journee: z.number().int(),
  matches: z.number().int(),
  /** by team id */
  ratings: byKey(z.number()),
  /** the games of the next journée, in the order of the same snapshot of teams.json */
  next: z.array(z.object({ home: z.number().int(), away: z.number().int(), p_home: z.number() })),
});

const eloGameSchema = z.object({
  journee: z.number().int(),
  time: z.string(),
  home: z.number().int(),
  away: z.number().int(),
  /** home points minus away points */
  margin: z.number().int(),
  /** the home team's chances just before the game */
  p_home: z.number(),
  /** points won by the home team, and lost by the away one */
  change: z.number(),
});

export const eloFileSchema = z.object({
  /** mean rating of the league */
  start: z.number(),
  /** rating gap that multiplies the odds of a win by 10 */
  scale: z.number(),
  params: z.object({
    k: z.number(),
    /** home advantage, in rating points */
    home: z.number(),
    /** share of its gap to the mean a club keeps from a season to the next */
    carry: z.number(),
    /** points below the mean a club new to the league starts at */
    promoted: z.number(),
    /** points above the mean a club coming down from the league above starts at; null: no league above */
    relegated: z.number().nullable(),
    /** a larger win moves the ratings more */
    margin: z.boolean(),
  }),
  /** points: the win that moves the ratings by K when the margin counts */
  usual_margin: z.number().int(),
  /** the ratings start level at the beginning of this season */
  first_season: z.number().int(),
  /** the past seasons forecast game by game: the ones of teams.json's calibration */
  backtest: z.object({
    seasons: z.array(z.number().int()),
    games: z.number().int(),
    brier: z.number(),
    held_out: z.boolean(),
  }),
  /** the next-journée forecasts of the season against the real results, as teams.json's accuracy */
  accuracy: z.object({ games: z.number().int(), brier: z.number().nullable() }),
  /** by team id: the clubs that were not in the league last season */
  newcomers: byKey(z.enum(["promoted", "relegated"])),
  history: z.array(eloSnapshotSchema).nonempty(),
  /** every game played, by time: added to the first ratings of the history, they lead to the latest */
  games: z.array(eloGameSchema),
});

export type Zone = z.infer<typeof zoneSchema>;
export type EloFile = z.infer<typeof eloFileSchema>;
export type League = z.infer<typeof leagueSchema>;
export type Rating = z.infer<typeof ratingSchema>;
export type Roster = z.infer<typeof rosterSchema>;
export type RosterPlayer = z.infer<typeof rosterPlayerSchema>;
export type TeamsFile = z.infer<typeof teamsFileSchema>;
export type Snapshot = TeamsFile["history"][number];
export type TeamSnapshot = z.infer<typeof teamSnapshotSchema>;
export type SnapshotPlayer = z.infer<typeof snapshotPlayerSchema>;
export type Fixture = z.infer<typeof fixtureSchema>;
export type Decisive = z.infer<typeof decisiveSchema>;
export type Method = z.infer<typeof methodSchema>;
export type Absent = TeamsFile["absents"][number];
