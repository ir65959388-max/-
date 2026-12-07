import { useEffect, useRef, useState } from 'react';
import type { CutinEvent, FloatingDamageEvent, HudSnapshot, SaveData } from './data';
import { GameEngine } from './core/GameEngine';
import { HudOverlay } from './ui/HudOverlay';
import { HubMenuModal } from './ui/HubMenuModal';
import { FreeBattleDrawer } from './ui/FreeBattleDrawer';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [save, setSave] = useState<SaveData | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [sandboxOpen, setSandboxOpen] = useState(false);
  const [damages, setDamages] = useState<FloatingDamageEvent[]>([]);
  const [cutin, setCutin] = useState<CutinEvent | null>(null);
  const cutinTimerRef = useRef<number>(0);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    const engine = new GameEngine(el, {
      onHudUpdate: (snap) => setHud(snap),
      onSaveUpdate: (s) => setSave(s),
      onFloatingDamage: (ev) => {
        setDamages((prev) => [...prev.slice(-14), ev]);
        window.setTimeout(() => {
          setDamages((prev) => prev.filter((item) => item.id !== ev.id));
        }, 900);
      },
      onCutin: (ev) => {
        setCutin(ev);
        window.clearTimeout(cutinTimerRef.current);
        cutinTimerRef.current = window.setTimeout(() => {
          setCutin((cur) => (cur?.id === ev.id ? null : cur));
        }, 1800);
      },
      onToggleMenu: () => {
        setSandboxOpen(false);
        setMenuOpen((prev) => {
          const next = !prev;
          engine.setMenuOpen(next);
          return next;
        });
      },
      onToggleSandbox: () => {
        setMenuOpen(false);
        setSandboxOpen((prev) => {
          const next = !prev;
          engine.setMenuOpen(next);
          return next;
        });
      },
      onCloseOverlays: () => {
        setMenuOpen(false);
        setSandboxOpen(false);
        engine.setMenuOpen(false);
      },
    });
    engineRef.current = engine;

    return () => {
      window.clearTimeout(cutinTimerRef.current);
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const openMenu = () => {
    setSandboxOpen(false);
    setMenuOpen(true);
    engineRef.current?.setMenuOpen(true);
  };

  const closeMenu = () => {
    setMenuOpen(false);
    engineRef.current?.setMenuOpen(false);
  };

  const toggleSandbox = () => {
    setMenuOpen(false);
    setSandboxOpen((prev) => {
      const next = !prev;
      engineRef.current?.setMenuOpen(next);
      return next;
    });
  };

  const closeSandbox = () => {
    setSandboxOpen(false);
    engineRef.current?.setMenuOpen(false);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#090a0e]">
      {/* Isolated WebGL Viewport Container */}
      <div ref={mountRef} className="h-full w-full" />

      {/* Semantic Action RPG HUD Overlay */}
      <HudOverlay
        hud={hud}
        damages={damages}
        cutin={cutin}
        menuOpen={menuOpen}
        sandboxOpen={sandboxOpen}
        onOpenMenu={openMenu}
        onToggleSandbox={toggleSandbox}
        onSelectWeaponForm={(form) => engineRef.current?.setIrenaWeaponForm(form)}
        onReturnToHub={() => {
          setMenuOpen(false);
          setSandboxOpen(false);
          engineRef.current?.setMenuOpen(false);
          engineRef.current?.loadHub();
        }}
        onResumePointer={() => engineRef.current?.requestPointerLock()}
        onFillDomainHub={() => engineRef.current?.fillDomainGaugeHub()}
      />

      {/* Free Battle Sandbox Drawer (B key) */}
      {hud && (
        <FreeBattleDrawer
          open={sandboxOpen}
          sandbox={hud.sandbox}
          currentAreaId={hud.areaId}
          activeEnemyCount={hud.remainingEnemies}
          onClose={closeSandbox}
          onToggleOption={(patch) => engineRef.current?.setSandboxOption(patch)}
          onRestoreVitals={() => engineRef.current?.restorePlayerVitalsSandbox()}
          onSpawnEnemy={(id) => engineRef.current?.spawnSandboxEnemy(id)}
          onClearEnemies={() => engineRef.current?.clearSandboxEnemies()}
          onResetDummyDps={() => engineRef.current?.resetDummyDps()}
          onSpawnBossRush={() => engineRef.current?.spawnBossRushPresetSandbox()}
          onSpawnVirtualCreations={() => engineRef.current?.spawnVirtualCreationsMax()}
          onSwitchArea={(areaId) => {
            engineRef.current?.loadFreeBattleArea(areaId);
            closeSandbox();
          }}
          onFastTravel={(pos, label) => {
            if (hud.areaId === 'world_tour') {
              engineRef.current?.fastTravelWorldTour(pos, label);
            } else {
              engineRef.current?.fastTravelOpenWorld(pos, label);
            }
            closeSandbox();
          }}
        />
      )}

      {/* Hub Menu: Missions / Characters & Refinement / Cursed Tools Shop / Binding Vows & Settings */}
      {save && (
        <HubMenuModal
          open={menuOpen}
          save={save}
          onClose={closeMenu}
          onStartMission={(id) => {
            setMenuOpen(false);
            setSandboxOpen(false);
            engineRef.current?.startMission(id);
          }}
          onStartOpenWorld={() => {
            setMenuOpen(false);
            setSandboxOpen(false);
            engineRef.current?.launchOpenWorld();
          }}
          onStartWorldTour={() => {
            setMenuOpen(false);
            setSandboxOpen(false);
            engineRef.current?.launchWorldTour();
          }}
          onSelectChar={(id) => engineRef.current?.selectCharacter(id)}
          onSelectAssistChar={(id) => engineRef.current?.selectAssistCharacter(id)}
          onUpgradeRefinement={(id) =>
            engineRef.current?.upgradeRefinement(id) ?? { ok: false, reason: '未初期化' }
          }
          onEquipTool={(id) => engineRef.current?.equipTool(id)}
          onBuyTool={(id) =>
            engineRef.current?.buyTool(id) ?? { ok: false, reason: '未初期化' }
          }
          onToggleVow={(id) => engineRef.current?.toggleVow(id)}
          onToggleRemnant={(id) =>
            engineRef.current?.toggleRemnant(id) ?? { ok: false, reason: '未初期化' }
          }
          onUpgradeLimitBreak={() =>
            engineRef.current?.upgradeLimitBreak() ?? { ok: false, reason: '未初期化' }
          }
          isRemnantUnlocked={(id) => engineRef.current?.isRemnantUnlocked(id) ?? false}
          limitBreakCost={engineRef.current?.getLimitBreakCost() ?? 1200}
          onAddTestCrystals={() => engineRef.current?.addTestCrystals()}
          onToggleUnlockAll={(enabled) => engineRef.current?.setUnlockAllMissionsDebug(enabled)}
          onVolumeChange={(v) => engineRef.current?.setSfxVolume(v)}
          onGraphicsQualityChange={(q) => engineRef.current?.setGraphicsQuality(q)}
          onPostProcessToggle={(enabled) => engineRef.current?.setPostProcessEnabled(enabled)}
          onResetSave={() => engineRef.current?.resetSave()}
        />
      )}
    </div>
  );
}
