# Project TOBARI — プロジェクト継続記憶・API完全索引 (`docs/PROJECT_MEMORY.md`)

> このドキュメントは `/compact` 実行や別チャット・AI Studio への引き継ぎ時に、実装済みのモジュール構成・エクスポート関数・設計契約・落とし穴を正確に共有するための技術メモです。

---

## 1. ユーザー方針・開発合意事項

- **音楽・BGM・環境音は自走開発の対象外**：音楽系はユーザーが確認しながら別途調整するため、自走実装では `AudioSynth.ts` への BGM 追加等は行わない。
- **セーブデータの後方互換より品質・改革重視**：既存セーブデータの移行維持に工数を割かず、システム面・戦闘体験の改善を優先する（ただしゼロからの作り直しは禁止、基本操作系・`PhysicsAABB` 基盤は維持）。
- **`GEMINI.md` の技術・検証制約（厳守）**：
  - 外部アセット（`.glb` / `.png` / `.mp3` 等）は一切追加しない。Three.js プロシージャル生成＋Web Audio API で完結させる。
  - 過度な発光・強い Bloom・プラスチック風テカリを禁止（`roughness >= 0.55` 目安、`UnrealBloomPass` は `strength <= 0.36`, `threshold >= 0.88` を上限として抑える）。
  - **ブラウザテスト完全禁止**：開発サーバー常駐、Playwright・headlessブラウザ操作、スクショ取得は実施しない。検証は静的解析・テスト（`npm test` / `npx tsc --noEmit` / `npm run build`）のみ。
- **開発環境・コマンド仕様**：
  - `bun.lock`（`lockfileVersion: 2`）を `bun 1.2.14` が解析できないため、依存インストールは `npm install --no-package-lock --legacy-peer-deps` を使用する。
  - ロジック自動テストは `npm test`（実体：`tsx --test tests/*.test.ts`）。`tsconfig.json` は `types: ["vite/client", "node"]`、`exclude: ["dist"]`。
- **禁止パターン検査の罠**：
  - リポジトリの簡易検査では `rg -n "(@ts-ignore|@ts-expect-error|\bany\b|TODO|FIXME)" src tests` を実行する。
  - `\bany\b` は **コメント内の単独の英単語 `any` にもマッチする** ため、`src/`・`tests/` 内のコメントであっても英語 `any` を記述しないこと。

---

## 2. 現在のGit状態・完了済み改修

- **ベースブランチ**：`main`（PR #2 マージ済み：`093876b`）
- **作業ブランチ**：`feat/tobariv2-arch-combat-endgame-env`
- **Wave 1〜4 コミット履歴**：
  - `37e49cd` — **案4（構造分割・ビルド最適化）**：`CharacterModels.ts` (`entities/models/*`)・`StageArchitecture.ts` (`world/architecture/*`)・`VfxSystem.ts` (`combat/vfx/*`) を役割別モジュールへ分割。`vite.config.ts` へ Rolldown `manualChunks`（`three` / `ui-vendor`）を導入し、`tests/save_manager.test.ts`・`tests/vfx_and_domain.test.ts` を追加。
  - `eec68df` — **案1（全6キャラ戦闘個性・CD調整）**：`CombatSystem.ts` (`getBlackFlashStreak`, `clampCooldowns`)・`SkillExecutor.ts`・`PlayerController.ts` (`isParkourBoostActive`)・`ShikigamiManager.ts` (`hasActiveDivineDog`) を強化し、`characters.json` の全21スキルCD・コストを調整。
  - `870a86f` — **案2（エンドコンテンツ・DPS計測）**：`SaveManager.ts` (`getMissionRecord`, `MissionRecord`)・`missions.json`（全9任務：`m8` 連戦・`m9` 特級ボスラッシュ `MissionWaveSpec` / `WaveStatusHud`）・`DpsTracker.ts` (`DummyDpsSnapshot`)・`GameEngine.ts` (`resetDummyDps`, `spawnBossRushPresetSandbox`)・UI連携を実装。
  - `c3476c6` — **案3（環境演出・品質設定）**：`EnvironmentFx.ts`（エリア別天候パーティクル）・`ImpactDecals.ts`（大技着弾クレーター痕）・`SaveManager` / `PostProcessPipeline` / `GameEngine` へ品質プリセット（`GraphicsQuality`: `high` / `medium` / `low`、`setGraphicsQuality` / `setPostProcessEnabled` / `setUserEnabled`）を追加。

---

## 3. モジュール別・主要エクスポート関数＆API完全索引

### `src/core/`（エンジン・永続化・入力・音声・破棄）
- **`src/core/ResourceDisposal.ts`**（約142行）
  - 型：`DisposeOptions`, `DisposeStats`
  - 関数：`disposeObject3D(root, opts?)`, `removeAndDispose(parent, child, opts?)`, `disposeTextureRecord(record)`
- **`src/core/GameEngine.ts`**（約1,330行）
  - 型：`EngineListeners`
  - クラス：`GameEngine`
    - 遷移・モード：`loadHub()`, `startMission(missionId)`, `loadFreeBattleArea(areaId)`, `setMenuOpen(open)`, `requestPointerLock()`
    - セーブ・装備・品質設定連携：`selectCharacter(charId)`, `equipTool(toolId)`, `buyTool(toolId)`, `upgradeRefinement(charId)`, `toggleVow(vowId)`, `addTestCrystals()`, `setUnlockAllMissionsDebug(enabled)`, `setSfxVolume(vol)`, `setGraphicsQuality(quality)`, `setPostProcessEnabled(enabled)`, `resetSave()`
    - ハブ/サンドボックス：`fillDomainGaugeHub()`, `setIrenaWeaponForm(form)`, `setSandboxOption(patch)`, `restorePlayerVitalsSandbox()`, `spawnSandboxEnemy(enemyId)`, `spawnBossRushPresetSandbox()`, `resetDummyDps()`, `clearSandboxEnemies()`, `dispose()`
- **`src/core/SaveManager.ts`**
  - クラス：`SaveManager` (`save`, `getData`, `getGradeName`, `getRefinementLv`, `getRefinementCost`, `getMissionRecord`, `selectCharacter`, `equipTool`, `buyTool`, `upgradeRefinement`, `toggleVow`, `addTestCrystals`, `setUnlockAllMissionsDebug`, `setSfxVolume`, `setGraphicsQuality`, `setPostProcessEnabled`, `recordMissionVictory`, `resetAll`)
- **`src/core/InputManager.ts`**（約227行）
  - クラス：`InputManager` (`bind`, `unbind`, `setMenuOpen`, `requestPointerLock`, `updateHoldTimers`, `isDown`, `wasPressed`, `wasReleased`, `getHoldTime`, `isMouseDown`, `wasMousePressed`, `consumeWheelDirection`, `consumeLookDelta`, `endFrame`)
- **`src/core/AudioSynth.ts`**（約205行）
  - クラス：`AudioSynth` (`setVolume`, `unlock`, `playSlash`, `playHit`, `playBlackFlash`, `playSkillCast`, `playExplosion`, `playRctBurst`, `playRctTick`, `playGlassShatter`, `playDomainExpand`, `playChaosTransformStart`, `playChaosTransformPulse`, `playTobariDrop`, `playDash`, `playJump`, `playWingFlap`, `playDragonRoar`, `playUiClick`, `playWarning`)

### `src/world/`（エリア・物理・ポストプロセス・環境・帳・残穢）
- **`src/world/PhysicsAABB.ts`**（約287行）
  - 型：`WorldAABB`, `CollisionResult`
  - クラス：`PhysicsAABB` (`reset`, `addBox`, `removeBoxById`, `getBoxes`, `getHalfBound`, `getGroundHeightAt`, `resolveActor`, `findNearbyWallNormal`, `clipCameraPosition`)
- **`src/world/PostProcessPipeline.ts`**
  - 型：`ImpactFlashKind` (`'black_flash' | 'parry' | 'dodge' | 'damage' | 'domain' | 'chaos'`), `CombatPostFxState`
  - クラス：`PostProcessPipeline` (`isEnabled`, `setUserEnabled`, `setAreaMood`, `triggerImpactFlash`, `updateCombatFx`, `setSize`, `render`, `dispose`)
- **`src/world/EnvironmentFx.ts`**（308行）：エリア別天候パーティクル（落ち葉・霧・小雨・灰）＆品質連動
- **`src/world/AreaBuilder.ts`** / **`src/world/StageArchitecture.ts`**（26行、実体は `src/world/architecture/`：`SchoolBuildings.ts`, `StageMaterials.ts`, `StreetDetails.ts`, `UrbanArchitecture.ts`） / **`src/world/ProceduralTextures.ts`**
  - エクスポート（`AreaBuilder.ts`）：`HubStation`, `BuiltAreaResult`, `AreaBuilder.build(...)`
- **`src/world/TobariSystem.ts`** / **`src/world/ZaneiSystem.ts`**
  - `TobariSystem` (`start`, `update`, `clear`)
  - `ZaneiSystem` (`setup`, `update`, `clear`)

### `src/combat/`（戦闘・メトリクス・術式・領域・VFX）
- **`src/combat/CombatMetrics.ts`**（約165行）
  - 型：`MissionRank` (`'特級' | 'S' | 'A' | 'B' | 'C'`), `CombatMetricsSnapshot`, `MissionRankEvaluation`
  - クラス：`CombatMetricsTracker` (`reset`, `recordDamageDealt`, `recordDamageTaken`, `recordBlackFlash`, `recordJustDodge`, `recordDestroyParry`, `recordChain`, `recordDomainExpanded`, `recordDomainShattered`, `getSnapshot`, `evaluateRank`)
- **`src/combat/DpsTracker.ts`**（71行）：訓練カカシのリアルタイムDPS・総ダメージ・最大コンボ計測（`getSnapshot` → `DummyDpsSnapshot`）
- **`src/combat/CombatSystem.ts`**
  - 型：`CombatFeedbackKind`, `CombatFeedbackEvent`, `CombatCallbacks`
  - クラス：`CombatSystem`
    - プロパティ：`metrics` (`CombatMetricsTracker`), `sandbox`, `hp`, `maxHp`, `ce`, `maxCe`, `domainGauge`, `zoneTimer`, `burnoutTimer`, `awakeningTimer`, `chaosTimer`, `chaosTransformTimer`, `hitstopTimer`, `chainCount`, `rctActive`, `destroyParryActiveTimer`, `destroyParryCooldown`
    - 主メソッド：`reconfigure`, `recomputeStats`, `clampCooldowns`, `getBlackFlashStreak`, `getMissionTimeLimit`, `getCrystalMultiplier`, `getEnemyAggroMultiplier`, `getOvertimeState`, `isRctDisabledByVow`, `isRctUnlocked`, `isLastStandActive`, `getActiveSkills`, `getSkillCooldowns`, `getBlackFlashReady`, `getBlackFlashWindowPct`, `getEquippedToolName`, `getVowStatuses`, `registerHitChain`, `canSpendCe`, `spendCe`, `receivePlayerDamage`, `update`, `switchIrenaWeaponForm`
- **`src/combat/SkillExecutor.ts`**
  - 型：`SkillContext` / クラス：`SkillExecutor` (`execute`)
- **`src/combat/DomainVisuals.ts`**（約766行）
  - 型：`DomainPaletteConfig`, `DomainVisualRig`, `DomainClashRig`
  - 関数：`buildDomainVisualRig(theme, center, openBarrier, textures)`, `buildDomainClashRig(center, playerColor, enemyColor)`
- **`src/combat/DomainSystem.ts`**（約372行）
  - 型：`ActiveDomain`, `InitialClashCalc`
  - 純粋関数：`computeInitialClashState(playerSpec, enemyDomain, refinementLv, inZone)`
  - クラス：`DomainSystem` (`captureBaseEnvironment`, `activateEnemyDomain`, `activatePlayerDomain`, `pushClashInput`, `shatterEnemyDomain`, `clearDomain`, `update`, `dispose`)
- **`src/combat/VfxSystem.ts`**（939行、サブモジュール `src/combat/vfx/`：`IrenaVfx.ts`, `SkillVfx.ts`, `ImpactDecals.ts`, `VfxTypes.ts`）
  - 型：`ProjectileEntity`, `CreatedObjectEntity`, `TelegraphHazard`
  - 主メソッド：`spawnShockwave`, `spawnSparkBurst`, `spawnDebrisBurst`, `spawnMagicSigil`, `spawnTelegraphGlint`, `spawnRctBodySparkles`, `spawnRctPositiveBurst`, `spawnCleaveWeb`, `spawnLightningStrike`, `spawnCraterSlam`, `spawnSonicThrust`, `buildReversalRedMesh`, `spawnChaosReleaseBeam`, `spawnFlamePillar`, `spawnHollowPurpleCannon`, `spawnSlashArc`, `spawnHammerSlamVfx`, `spawnSpearThrustVfx`, `spawnChaosTransformPulse`, `spawnChaosTransformFinish`, `spawnChaosFeatherTrail`, `spawnBlackFlash`, `spawnSpatialCrack`, `spawnBeam`, `spawnExplosion`, `spawnChaosEaterDragon`, `spawnProjectile`, `spawnCreatedSword`, `getOrbitObjects`, `getPlantedObjects`, `popOrbitSword`, `updateOrbitObjects`, `spawnBlinkAfterimage`, `spawnWeaponMorphVfx`, `spawnChainResonanceArc`, `spawnDiveSmashVfx`, `spawnCreatedMonolith`, `spawnCreatedFeather`, `consumeAllCreatedObjects`, `spawnHazard`, `update`, `removeProjectileById`, `removeHazardById`, `clearAll`, `dispose`

### `src/entities/`（プレイヤー・敵AI・式神・モデル）
- **`src/entities/PlayerController.ts`**
  - クラス：`PlayerController` (`setCharacter`, `dispose`, `setSpawn`, `setIrenaWeaponForm`, `isParkourBoostActive`, `triggerCameraShake`, `triggerCameraImpulse`, `triggerFovKick`, `triggerFovPunch`, `triggerAirSuspend`, `triggerSwing`, `getForwardVector`, `getCameraAimDirection`, `launchSkyward`, `update`)
- **`src/entities/EnemyAI.ts`**（約934行）
  - 型：`EnemyInstance`（`lastAttack`, `windupFlashTimer`, `telegraphWarning`, `telegraphTimer`, `stunTimer`, `shellIntact`, `phase2` を含む）
  - 純粋関数：`selectEnemyAttack(spec, dist, phase2, lastAttack, rand?)`
  - クラス：`EnemyAIManager` (`spawn`, `launchEnemy`, `suspendAirborneEnemy`, `clearNonDummyEnemies`, `getBoss`, `getAliveCombatEnemies`, `getAllTargets`, `applyDamage`, `update`, `clear`)
- **`src/entities/ShikigamiManager.ts`**
  - 型：`ShikigamiUnit`, `ShikigamiTarget` / クラス：`ShikigamiManager` (`hasActiveDivineDog`, `getTauntPosition`, `spawnDivineDog`, `spawnNue`, `spawnRabbitEscape`, `spawnShadowClone`, `update`, `clear`)
- **`src/entities/CharacterModels.ts`**（294行、サブモジュール `src/entities/models/`：`EnemyModels.ts`, `IrenaModel.ts`, `ModelPrimitives.ts`）

### `src/data/` / `src/ui/` / `tests/` / `vite.config.ts`
- **`src/data/types.ts` ＆ JSONカタログ**：
  - 全6キャラ（`characters.json`：全21スキルCD・コスト調整済み）・敵11種（`enemies.json`）・エリア5種（`areas.json`）・任務9種（`missions.json`：`m8` 連戦・`m9` 特級ボスラッシュ追加）・呪具6種（`cursed_tools.json`）・縛り5種（`binding_vows.json`）
  - 追加型：`GraphicsQuality`, `MissionRecord`, `MissionWaveSpec`, `DummyDpsSnapshot`, `WaveStatusHud`, `EnemyScreenMarker`, `CompassBlip`, `ParryBannerState`, `ActiveVowStatus`、拡張済み `MissionResultState` / `HudSnapshot`
- **`src/ui/`**：
  - `HudOverlay.tsx`, `TacticalCompass.tsx`, `MissionResultModal.tsx`, `HubMenuModal.tsx`, `FreeBattleDrawer.tsx`
- **`vite.config.ts`**：
  - Rolldown `manualChunks` 設定（`three` / `ui-vendor` 分割）により単一チャンク肥大化を解消
- **`tests/`（計43件合格）**：
  - `tests/resource_disposal.test.ts` / `tests/physics_aabb.test.ts` / `tests/combat_and_data.test.ts` / `tests/save_manager.test.ts` / `tests/vfx_and_domain.test.ts`

---

## 4. 重要な設計契約・罠・ハマりどころ（絶対忘れないこと）

1. **共有テクスチャ保護ルール**：
   - `disposeObject3D` の `disposeTextures` はデフォルト `false`。
   - `ProceduralTextureSet`（`textures.contactShadow` 等）および `VfxSystem` の `starTex` / `mistTex` は全インスタンスで共有されているため、個別オブジェクトや敵・エフェクト破棄時に `dispose` してはならない。破棄するのは `GameEngine.dispose()`（`disposeTextureRecord`）および `VfxSystem.dispose()` のみ。
2. **時間軸分離（`rawDt` vs `dt`）**：
   - `GameEngine.stepSimulation(rawDt)` では、ヒットストップ減算・`slowMoTimer`・`damageFlashAlpha`・`parryBannerTimer`・`postProcess.updateCombatFx`・`hudThrottle` を **実時間 `rawDt`** で進める。
   - プレイヤー／敵／式神／VFX／領域／ミッション経過時間は **`dt = rawDt * timeScale`** で進める（スローモーション中も HUD 更新とポストエフェクト減衰を止めないため）。
3. **二重ビネット抑止**：
   - `HudOverlay.tsx` の静的 CSS ビネットは `!hud.postProcessActive` のときだけ描画し、WebGL 側の `PostProcessPipeline` ビネットと二重にならないようにしている。
4. **領域環境キャプチャの順序契約**：
   - エリア構築・切替時は必ず `this.domain.clearDomain()` → `this.areaBuilder.build(...)` → `this.domain.captureBaseEnvironment()` の順で呼ぶ（順番が逆だと元の背景色・フォグ濃度の復元が壊れる）。
5. **コンパス相対角の座標系（Three.js XZ右手系・`-Z` 北）**：
   - `camera.getWorldDirection` から水平前方向 `(fx, fz)`、右方向 `(rx, rz) = (-fz, fx)` を取り、方位角 `camYawDeg = ((radToDeg(atan2(fx, -fz)) % 360) + 360) % 360`、ターゲット相対角 `atan2(dx * rx + dz * rz, dx * fx + dz * fz)` とする（`0°` = 正面、`+90°` = 右、`-90°` = 左）。
6. **スキルCD仕様**：
   - `src/data/characters.json` の全21スキルに CD・コストが設定済みで、`CombatSystem.clampCooldowns()` により安全にクランプされる。
7. **巨大ファイル肥大化防止**：
   - `CharacterModels.ts` (`entities/models/*`)・`StageArchitecture.ts` (`world/architecture/*`)・`VfxSystem.ts` (`combat/vfx/*`) は役割別モジュールへ分割済み。`AreaBuilder.ts`・`CombatSystem.ts`・`GameEngine.ts` も新機能は独立モジュール（`EnvironmentFx.ts`, `DpsTracker.ts` 等）へ切り出す方針を維持する。

---

## 5. 次の開発候補（メンテナンス・磨き込みメモ）

- **実機プレイ・手触り微調整**：ブラウザ／実機での全6キャラ（特に `m8`/`m9` ウェーブ連戦・`characters.json` スキルCD・品質プリセット `high`/`medium`/`low`）のバランスと描画負荷確認。
- **残存大型ファイルの段階的整理**：必要に応じて `AreaBuilder.ts` / `CombatSystem.ts` / `GameEngine.ts` のさらなる責務分離。
- **UI/UX 細部の磨き込み**：任務記録（`MissionRecord`）や DPS 計測（`DpsTracker`）の視認性・フィードバック微調整。
