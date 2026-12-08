import { Constants, type Database } from './database.types.js';

type PlayersTable = Database['public']['Tables']['players'];

// Shortcuts to the generated types so route code reads cleanly.
export type Player = PlayersTable['Row'];
export type PlayerInsert = PlayersTable['Insert'];
export type PlayerUpdate = PlayersTable['Update'];
export type Position = Database['public']['Enums']['player_position'];

// The enum values as a runtime array, generated from the schema: ['GK', 'DEF', 'MID', 'FWD'].
export const POSITIONS: readonly Position[] = Constants.public.Enums.player_position;
