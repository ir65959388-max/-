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

## 2. 現在のGit状態・完了済み改修（PR #2）

- **ベースブランチ**：`main`（`6cd1cdf`）
- **作業ブランチ**：`feat/tobariv2-combat-domain-hud-overhaul`
- **Pull Request #2（Open）**：`https://github.com/ir65959388-max/-/pull/2`
- **PR #2 のコミット履歴**：
  - `8b5ea6d` — **Phase D**：`ResourceDisposal.ts`（GPU破棄統一）・`CombatMetrics.ts`・`tsx --test` テスト基盤・11単体テスト
  - `be7b34c` — **Phase A**：`PhysicsAABB.clipCameraPosition`・`PlayerController` スプリングアーム/ショルダーオフセット/インパルス/FOVパンチ・`PostProcessPipeline` 動的戦闘FX・`VfxSystem.spawnTelegraphGlint`/ハザード脈動・`CombatSystem` イベント/Cキー破壊パリィ計測・`GameEngine` スローモーション連動
  - `4758d48` — **Phase B**：`DomainVisuals.ts`（全7領域3D演出・0.65s展開シェーダー・3D押し合いリグ）・`DomainSystem.ts`（`computeInitialClashState`）・`EnemyAI.ts`（`selectEnemyAttack`・予兆グリント・特級ボス第2形態強化）・Phase B単体テスト追加（計14テスト）
  - `ec2ca2f` — **Phase C**：`TacticalCompass.tsx`・`MissionResultModal.tsx`・`HudOverlay.tsx` 刷新（二重ビネット抑止・被弾/低HP警告・敵頭上バー・黒閃収束バー・パリィバナー・呪具/縛りチップ・スキルCD表示）・`index.css` キーフレーム追加
  - `59571aa` — `WORKLOG.md` 更新
- **次作業開始時の運用**：PR #2 を `main` へマージしてから新ブランチを切る（または必要に応じて現状ブランチから分岐・積み増し）。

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
    - セーブ・装備連携：`selectCharacter(charId)`, `equipTool(toolId)`, `buyTool(toolId)`, `upgradeRefinement(charId)`, `toggleVow(vowId)`, `addTestCrystals()`, `setUnlockAllMissionsDebug(enabled)`, `setSfxVolume(vol)`, `resetSave()`
    - ハブ/サンドボックス：`fillDomainGaugeHub()`, `setIrenaWeaponForm(form)`, `setSandboxOption(patch)`, `restorePlayerVitalsSandbox()`, `spawnSandboxEnemy(enemyId)`, `clearSandboxEnemies()`, `dispose()`
- **`src/core/SaveManager.ts`**（約188行）
  - クラス：`SaveManager` (`save`, `getData`, `getGradeName`, `getRefinementLv`, `getRefinementCost`, `selectCharacter`, `equipTool`, `buyTool`, `upgradeRefinement`, `toggleVow`, `addTestCrystals`, `setUnlockAllMissionsDebug`, `setSfxVolume`, `recordMissionVictory`, `resetAll`)
- **`src/core/InputManager.ts`**（約227行）
  - クラス：`InputManager` (`bind`, `unbind`, `setMenuOpen`, `requestPointerLock`, `updateHoldTimers`, `isDown`, `wasPressed`, `wasReleased`, `getHoldTime`, `isMouseDown`, `wasMousePressed`, `consumeWheelDirection`, `consumeLookDelta`, `endFrame`)
- **`src/core/AudioSynth.ts`**（約205行）
  - クラス：`AudioSynth` (`setVolume`, `unlock`, `playSlash`, `playHit`, `playBlackFlash`, `playSkillCast`, `playExplosion`, `playRctBurst`, `playRctTick`, `playGlassShatter`, `playDomainExpand`, `playChaosTransformStart`, `playChaosTransformPulse`, `playTobariDrop`, `playDash`, `playJump`, `playWingFlap`, `playDragonRoar`, `playUiClick`, `playWarning`)

### `src/world/`（エリア・物理・ポストプロセス・帳・残穢）
- **`src/world/PhysicsAABB.ts`**（約287行）
  - 型：`WorldAABB`, `CollisionResult`
  - クラス：`PhysicsAABB` (`reset`, `addBox`, `removeBoxById`, `getBoxes`, `getHalfBound`, `getGroundHeightAt`, `resolveActor`, `findNearbyWallNormal`, `clipCameraPosition`)
- **`src/world/PostProcessPipeline.ts`**（約419行）
  - 型：`ImpactFlashKind` (`'black_flash' | 'parry' | 'dodge' | 'damage' | 'domain' | 'chaos'`), `CombatPostFxState`
  - クラス：`PostProcessPipeline` (`isEnabled`, `setAreaMood`, `triggerImpactFlash`, `updateCombatFx`, `setSize`, `render`, `dispose`)
- **`src/world/AreaBuilder.ts`**（約1,580行） / **`src/world/StageArchitecture.ts`**（約2,133行） / **`src/world/ProceduralTextures.ts`**（約743行）
  - エクスポート（`AreaBuilder.ts`）：`HubStation`, `BuiltAreaResult`, `AreaBuilder.build(...)`
- **`src/world/TobariSystem.ts`** / **`src/world/ZaneiSystem.ts`**
  - `TobariSystem` (`start`, `update`, `clear`)
  - `ZaneiSystem` (`setup`, `update`, `clear`)

### `src/combat/`（戦闘・メトリクス・術式・領域・VFX）
- **`src/combat/CombatMetrics.ts`**（約165行）
  - 型：`MissionRank` (`'特級' | 'S' | 'A' | 'B' | 'C'`), `CombatMetricsSnapshot`, `MissionRankEvaluation`
  - クラス：`CombatMetricsTracker` (`reset`, `recordDamageDealt`, `recordDamageTaken`, `recordBlackFlash`, `recordJustDodge`, `recordDestroyParry`, `recordChain`, `recordDomainExpanded`, `recordDomainShattered`, `getSnapshot`, `evaluateRank`)
- **`src/combat/CombatSystem.ts`**（約1,579行）
  - 型：`CombatFeedbackKind`, `CombatFeedbackEvent`, `CombatCallbacks`
  - クラス：`CombatSystem`
    - プロパティ：`metrics` (`CombatMetricsTracker`), `sandbox`, `hp`, `maxHp`, `ce`, `maxCe`, `domainGauge`, `zoneTimer`, `burnoutTimer`, `awakeningTimer`, `chaosTimer`, `chaosTransformTimer`, `hitstopTimer`, `chainCount`, `rctActive`, `destroyParryActiveTimer`, `destroyParryCooldown`
    - 主メソッド：`reconfigure`, `recomputeStats`, `getMissionTimeLimit`, `getCrystalMultiplier`, `getEnemyAggroMultiplier`, `getOvertimeState`, `isRctDisabledByVow`, `isRctUnlocked`, `isLastStandActive`, `getActiveSkills`, `getSkillCooldowns`, `getBlackFlashReady`, `getBlackFlashWindowPct`, `getEquippedToolName`, `getVowStatuses`, `registerHitChain`, `canSpendCe`, `spendCe`, `receivePlayerDamage`, `update`, `switchIrenaWeaponForm`
- **`src/combat/SkillExecutor.ts`**（約703行）
  - 型：`SkillContext` / クラス：`SkillExecutor` (`execute`)
- **`src/combat/DomainVisuals.ts`**（約766行）
  - 型：`DomainPaletteConfig`, `DomainVisualRig`, `DomainClashRig`
  - 関数：`buildDomainVisualRig(theme, center, openBarrier, textures)`, `buildDomainClashRig(center, playerColor, enemyColor)`
- **`src/combat/DomainSystem.ts`**（約372行）
  - 型：`ActiveDomain`, `InitialClashCalc`
  - 純粋関数：`computeInitialClashState(playerSpec, enemyDomain, refinementLv, inZone)`
  - クラス：`DomainSystem` (`captureBaseEnvironment`, `activateEnemyDomain`, `activatePlayerDomain`, `pushClashInput`, `shatterEnemyDomain`, `clearDomain`, `update`, `dispose`)
- **`src/combat/VfxSystem.ts`**（約2,191行）
  - 型：`ProjectileEntity`, `CreatedObjectEntity`, `TelegraphHazard`
  - 主メソッド：`spawnShockwave`, `spawnSparkBurst`, `spawnDebrisBurst`, `spawnMagicSigil`, `spawnTelegraphGlint`, `spawnRctBodySparkles`, `spawnRctPositiveBurst`, `spawnCleaveWeb`, `spawnLightningStrike`, `spawnCraterSlam`, `spawnSonicThrust`, `buildReversalRedMesh`, `spawnChaosReleaseBeam`, `spawnFlamePillar`, `spawnHollowPurpleCannon`, `spawnSlashArc`, `spawnHammerSlamVfx`, `spawnSpearThrustVfx`, `spawnChaosTransformPulse`, `spawnChaosTransformFinish`, `spawnChaosFeatherTrail`, `spawnBlackFlash`, `spawnSpatialCrack`, `spawnBeam`, `spawnExplosion`, `spawnChaosEaterDragon`, `spawnProjectile`, `spawnCreatedSword`, `getOrbitObjects`, `getPlantedObjects`, `popOrbitSword`, `updateOrbitObjects`, `spawnBlinkAfterimage`, `spawnWeaponMorphVfx`, `spawnChainResonanceArc`, `spawnDiveSmashVfx`, `spawnCreatedMonolith`, `spawnCreatedFeather`, `consumeAllCreatedObjects`, `spawnHazard`, `update`, `removeProjectileById`, `removeHazardById`, `clearAll`, `dispose`

### `src/entities/`（プレイヤー・敵AI・式神・モデル）
- **`src/entities/PlayerController.ts`**（約780行）
  - クラス：`PlayerController` (`setCharacter`, `dispose`, `setSpawn`, `setIrenaWeaponForm`, `triggerCameraShake`, `triggerCameraImpulse`, `triggerFovKick`, `triggerFovPunch`, `triggerAirSuspend`, `triggerSwing`, `getForwardVector`, `getCameraAimDirection`, `launchSkyward`, `update`)
- **`src/entities/EnemyAI.ts`**（約934行）
  - 型：`EnemyInstance`（`lastAttack`, `windupFlashTimer`, `telegraphWarning`, `telegraphTimer`, `stunTimer`, `shellIntact`, `phase2` を含む）
  - 純粋関数：`selectEnemyAttack(spec, dist, phase2, lastAttack, rand?)`
  - クラス：`EnemyAIManager` (`spawn`, `launchEnemy`, `suspendAirborneEnemy`, `clearNonDummyEnemies`, `getBoss`, `getAliveCombatEnemies`, `getAllTargets`, `applyDamage`, `update`, `clear`)
- **`src/entities/ShikigamiManager.ts`**（約271行）
  - 型：`ShikigamiUnit`, `ShikigamiTarget` / クラス：`ShikigamiManager` (`getTauntPosition`, `spawnDivineDog`, `spawnNue`, `spawnRabbitEscape`, `spawnShadowClone`, `update`, `clear`)
- **`src/entities/CharacterModels.ts`**（約2,538行）

### `src/data/` / `src/ui/` / `tests/`
- **`src/data/types.ts`（約413行）＆ JSONカタログ**：
  - 全6キャラ（`characters.json`）・敵11種（`enemies.json`）・エリア5種（`areas.json`）・任務7種（`missions.json`）・呪具6種（`cursed_tools.json`）・縛り5種（`binding_vows.json`）
  - Phase C 追加型：`EnemyScreenMarker`, `CompassBlip`, `ParryBannerState`, `ActiveVowStatus`、拡張済み `MissionResultState`（`rank`, `rankComment`, `metrics`）、拡張済み `HudSnapshot`（`postProcessActive`, `blackFlashWindowPct`, `equippedToolName`, `activeVows`, `enemyMarkers`, `compassTargets`, `parryBanner`, `damageFlashAlpha`, `camYawDeg`）
- **`src/ui/`**：
  - `HudOverlay.tsx`（約955行）, `TacticalCompass.tsx`, `MissionResultModal.tsx`, `HubMenuModal.tsx`（約667行）, `FreeBattleDrawer.tsx`（約247行）
- **`tests/`（計14件合格）**：
  - `tests/resource_disposal.test.ts`（4件）
  - `tests/physics_aabb.test.ts`（5件）
  - `tests/combat_and_data.test.ts`（5件：`Game data`, `CombatMetricsTracker`, `CombatSystem`, `computeInitialClashState`, `selectEnemyAttack`）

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
6. **スキルCD仕様の現状**：
   - `CombatSystem.ts` は `this.skillCooldowns[i] = sk.cooldown` のデータ駆動および `HudOverlay.tsx` 側の CD プログレス表示まで配線済みだが、`src/data/characters.json` の全21スキルは現状すべて `cooldown: 0` に設定されている（バランス調整時に数値を入れればそのまま機能する）。
7. **巨大ファイル肥大化防止**：
   - `CharacterModels.ts` (2,538行)・`VfxSystem.ts` (2,191行)・`StageArchitecture.ts` (2,133行)・`AreaBuilder.ts` (1,580行)・`CombatSystem.ts` (1,579行)・`GameEngine.ts` (1,330行) は既に大きいため、新機能は `DomainVisuals.ts` / `CombatMetrics.ts` / `TacticalCompass.tsx` のように独立モジュールへ分割する。

---

## 5. 次の開発候補ロードマップ（再開時用）

- **案1：全6キャラの戦闘個性・アクション深掘り（手触り第2弾）**
  - 虎杖（逕庭拳の遅延2段インパクト・黒閃連鎖）、伏黒（式神連携）、五条（無下限押し返し・蒼/赫の吸引/吹っ飛ばし）、宿儺（斬撃連撃・竈チャージ）、甚爾（高速パルクール・呪具連撃）の底上げ＋`characters.json` のスキルCD・コスト調整。
- **案2：やり込み＆エンドコンテンツ拡張**
  - `SaveManager.ts` へ任務ごとの最高評価ランク（`特級/S/A/B/C`）・最速タイム保存を追加し、`HubMenuModal.tsx` に表示。
  - 新任務・ウェーブ制連戦モード（特級呪霊連戦）＋ `FreeBattleDrawer.tsx` / 訓練カカシのリアルタイムDPS・コンボダメージ計測を追加。
- **案3：ステージ環境演出 ＆ グラフィック品質設定**
  - エリア別天候パーティクル（高専の夕暮れ落ち葉・少年院の霧・渋谷の小雨・新宿の灰）と大技着弾クレーター痕＋拠点メニュー設定タブへの品質プリセット（高/中/低・PostProcess ON/OFF）追加。
- **案4：超巨大ファイル分割 ＆ ビルド最適化**
  - `CharacterModels.ts` / `VfxSystem.ts` / `StageArchitecture.ts` の役割別分割・Vite チャンク分割（現状バンドル ~1.22MB 警告の解消）・テストカバレッジ拡張。
