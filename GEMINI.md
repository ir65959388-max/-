# Project TOBARI — 開発ガイドライン (GEMINI.md)

## 1. プロジェクト概要
- 個人用の現代呪術3DアクションRPG（Vite / React / TypeScript / Three.js / Tailwind CSS）
- 詳細仕様の正本は `public/assets/aistudio/Project_Tobari_Master_Prompt_6c71d756.md` を参照すること
- 直近の実装構成・主要API索引・設計契約・引き継ぎメモは `docs/PROJECT_MEMORY.md` を確認すること
- ガチャなし・全6キャラ（虎杖・伏黒・五条・宿儺・甚爾・いれーな）自由切替、1任務3〜5分のテンポ重視設計を維持する

## 2. 技術・ビジュアル制約
- **外部アセット依存ゼロ**：外部の `.glb` / `.png` / `.mp3` 等は追加せず、Three.jsのプロシージャル生成と Web Audio API（`AudioSynth.ts`）で完結させる
- **質感・ライティング**：過度な発光・強いBloom・プラスチック風のテカリを禁止（roughness高め・metalness控えめ）。静かな夕暮れの高専拠点と、ダーク＆シャープな夜の任務エリア（帳＋`FogExp2`）の対比を守る
- **コード品質**：`any` / `@ts-ignore` / `// TODO` / スタブ実装を禁止。変更後は `npx tsc --noEmit` がエラー0で通ることを確認する
- **パフォーマンス**：ドローコールとメモリリークに注意し、動的に生成したジオメトリ・マテリアルは破棄（`dispose`）する

## 3. 検証・テスト制約（厳守）
- **ブラウザテスト禁止**：動作確認のためのブラウザ起動、headlessブラウザ／Playwright等による自動操作、スクリーンショット撮影、devサーバー常駐テストは一切行わないこと（WebGL・PointerLock環境でのハングや使用枠浪費を防ぐため）
- 検証は型チェック（`npx tsc --noEmit`）やビルド確認などの静的検証までに留め、実機でのプレイ・見た目確認はユーザーに任せる

## 4. 主要ディレクトリ
- `src/data/`：全データ定義JSON（キャラ・敵・エリア・任務・呪具・縛り）と `types.ts`
- `src/core/`：`GameEngine.ts` / `InputManager.ts` / `SaveManager.ts` / `AudioSynth.ts` / `ResourceDisposal.ts`
- `src/world/`：`AreaBuilder.ts` / `StageArchitecture.ts`（`architecture/`） / `EnvironmentFx.ts` / `ProceduralTextures.ts` / `PhysicsAABB.ts` / `PostProcessPipeline.ts` / `TobariSystem.ts` / `ZaneiSystem.ts`
- `src/combat/`：`CombatSystem.ts` / `CombatMetrics.ts` / `DpsTracker.ts` / `SkillExecutor.ts` / `DomainSystem.ts` / `DomainVisuals.ts` / `VfxSystem.ts`（`vfx/`）
- `src/entities/`：`PlayerController.ts` / `EnemyAI.ts` / `CharacterModels.ts`（`models/`） / `ShikigamiManager.ts`
- `src/ui/`：`HudOverlay.tsx` / `TacticalCompass.tsx` / `MissionResultModal.tsx` / `HubMenuModal.tsx` / `FreeBattleDrawer.tsx`
- `tests/` / `docs/`：`tsx --test` 向けロジックテスト一式と引き継ぎドキュメント（`docs/PROJECT_MEMORY.md`）

## 5. 開発・Git運用ルール（AI Studio / Antigravity / GitHub CLI 併用）
- **作業ログ記録（必須）**：1回の作業を完了するごとに、必ずリポジトリ直下の `WORKLOG.md` へ**「何をしたか（作業内容・主な変更ファイル・検証結果）」**と**「自分は誰か（AI Studio / Antigravity / 使用エージェント名・ユーザー名等）」**を所定のフォーマットで先頭へ追記すること
- 変更は最小差分を心がけ、1,000行超のファイル（`VfxSystem.ts` / `CharacterModels.ts` / `StageArchitecture.ts` / `CombatSystem.ts` 等）を編集する際は既存仕様を壊さないこと
- 新規ロジックが大きくなる場合は無理に既存ファイルへ詰め込まず、モジュール分割を提案する
- 応答は日本語、コミットメッセージは Conventional Commits（`feat:` / `fix:` / `style:` / `refactor:` / `docs:`）で簡潔に書く

