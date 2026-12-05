export type { StageMaterialPalette } from './architecture/StageMaterials';
export { createStageMaterials } from './architecture/StageMaterials';
export {
  buildTraditionalSchoolPavilion,
  buildJapaneseSchool3F,
  buildElevatedSkybridge,
  buildSchoolGym,
  buildDetentionBlock,
  buildWatchtower,
} from './architecture/SchoolBuildings';
export {
  buildShibuyaOverpass,
  buildShibuyaSkyscraper,
  buildShinjukuRuinTower,
  buildRubblePlatform,
  buildUrbanCar,
} from './architecture/UrbanArchitecture';
export type {
  UtilityPoleNode,
  GuardrailRun,
  TrafficSignalPlacement,
  VendingMachinePlacement,
  VerticalSignPlacement,
  StreetDetailsConfig,
} from './architecture/StreetDetails';
export { buildJapaneseStreetDetails } from './architecture/StreetDetails';
