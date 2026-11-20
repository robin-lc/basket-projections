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
  /** stats of the other leagues come from Proballers pages (Élite 2), or LNB data only (Betclic Élite) */
  proballers: z.boolean(),
  /** out of the rotation after this many team games without playing; null: absences entered by hand only */
  inactive_after: z.number().int().nullable(),
  labels: leagueLabelsSchema,
});
export const leaguesSchema = z.array(leagueSchema).nonempty();

const ratingSchema = z.object({
  global: z.number().int(),
  tir: z.number().int(),
  creation: z.number().int(),
  rebond: z.number().int(),
  defense: z.number().int(),
  minutes_2026: z.number().int(),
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
    ext: minutesBySeason,
    page: z.boolean(),
    /** kept minutes of the past seasons (weighted) */
    eff: z.number().int(),
    /** minutes of the current season */
    cur: z.number().int(),
  }),
  gs40: z.number().nullable(),
  fill: z.number(),
  /** not on the official LNB roster yet: added from his career */
  off_roster: z.boolean().optional(),
  /** signed during the season, on this date */
  since: z.string().optional(),
});

export const rosterSchema = z.object({
  season: z.string(),
  competition: z.string(),
  teams: z.array(
    z.object({ id: z.number().int(), name: z.string(), code: z.string(), players: z.array(rosterPlayerSchema) }),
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
  absent: z.boolean(),
  inactive: z.boolean(),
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
  power: z.number(),
  power_rel: z.number(),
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
  /** Proballers leagues and their estimated coefficients (empty when the league uses LNB data only) */
  leagues: z.array(
    z.object({
      name: z.string(),
      country: z.string().nullable(),
      /** division (1, 2...) or a kind of league ("universitaire", "jeunes"...) */
      level: z.union([z.number().int(), z.string()]).nullable(),
      coef: z.number(),
    }),
  ),
  unknown_fallback: byKey(z.number()).nullable(),
  pos_gs40: byKey(z.number()),
  rotation: z.array(z.number().int()),
  decisive: z.number().int(),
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
    home_win: z.number(),
    r2: z.number(),
    team_seasons: z.number().int(),
  }),
  teams: z.array(z.object({ id: z.number().int(), name: z.string(), code: z.string() })),
  history: z.array(snapshotSchema).nonempty(),
  method: methodSchema,
  absents: z.array(
    z.object({
      name: z.string(),
      reason: z.string(),
      start: z.string(),
      end: z.string(),
      source: z.string(),
      team: z.string(),
      position: z.string(),
    }),
  ),
});

export type Zone = z.infer<typeof zoneSchema>;
export type League = z.infer<typeof leagueSchema>;
export type Rating = z.infer<typeof ratingSchema>;
export type Roster = z.infer<typeof rosterSchema>;
export type RosterPlayer = z.infer<typeof rosterPlayerSchema>;
export type TeamsFile = z.infer<typeof teamsFileSchema>;
export type Snapshot = TeamsFile["history"][number];
export type TeamSnapshot = z.infer<typeof teamSnapshotSchema>;
export type SnapshotPlayer = z.infer<typeof snapshotPlayerSchema>;
export type Fixture = z.infer<typeof fixtureSchema>;
export type Stake = z.infer<typeof stakeSchema>;
export type Decisive = z.infer<typeof decisiveSchema>;
export type Method = z.infer<typeof methodSchema>;
export type Absent = TeamsFile["absents"][number];
