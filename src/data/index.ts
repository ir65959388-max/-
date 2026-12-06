import charactersRaw from './characters.json';
import cursedToolsRaw from './cursed_tools.json';
import bindingVowsRaw from './binding_vows.json';
import areasRaw from './areas.json';
import enemiesRaw from './enemies.json';
import missionsRaw from './missions.json';
import remnantsRaw from './remnants.json';
import type {
  AreaSpec,
  BindingVowSpec,
  CharacterSpec,
  CursedToolSpec,
  EnemySpec,
  MissionSpec,
  RemnantSpec,
} from './types';

export const CHARACTERS = charactersRaw as unknown as CharacterSpec[];
export const CURSED_TOOLS = cursedToolsRaw as unknown as CursedToolSpec[];
export const BINDING_VOWS = bindingVowsRaw as unknown as BindingVowSpec[];
export const AREAS = areasRaw as unknown as AreaSpec[];
export const ENEMIES = enemiesRaw as unknown as EnemySpec[];
export const MISSIONS = missionsRaw as unknown as MissionSpec[];
export const REMNANTS = remnantsRaw as unknown as RemnantSpec[];

export function getCharacterById(id: string): CharacterSpec {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

export function getCursedToolById(id: string): CursedToolSpec {
  return CURSED_TOOLS.find((t) => t.id === id) ?? CURSED_TOOLS[0];
}

export function getBindingVowById(id: string): BindingVowSpec | undefined {
  return BINDING_VOWS.find((v) => v.id === id);
}

export function getRemnantById(id: string): RemnantSpec | undefined {
  return REMNANTS.find((r) => r.id === id);
}

export function getAreaById(id: string): AreaSpec {
  return AREAS.find((a) => a.id === id) ?? AREAS[0];
}

export function getEnemyById(id: string): EnemySpec {
  return ENEMIES.find((e) => e.id === id) ?? ENEMIES[0];
}

export function getMissionById(id: string): MissionSpec {
  return MISSIONS.find((m) => m.id === id) ?? MISSIONS[0];
}

export * from './types';
