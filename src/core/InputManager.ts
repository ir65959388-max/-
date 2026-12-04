export class InputManager {
  private keysDown = new Set<string>();
  private keysPressed = new Set<string>();
  private keysReleased = new Set<string>();
  private keyHoldTime = new Map<string, number>();

  private mouseDown = new Set<number>();
  private mousePressed = new Set<number>();
  private wheelDirection: -1 | 0 | 1 = 0;
  public lookDeltaX = 0;
  public lookDeltaY = 0;
  public pointerLocked = false;

  private canvas: HTMLElement | null = null;
  private draggingLook = false;
  private lastMouseX = 0;
  private lastMouseY = 0;
  private menuOpen = false;
  private listenersBound = false;

  private onPointerLockChangeCb: ((locked: boolean) => void) | null = null;

  public bind(canvas: HTMLElement, onPointerLockChange?: (locked: boolean) => void): void {
    if (this.listenersBound) return;
    this.canvas = canvas;
    this.onPointerLockChangeCb = onPointerLockChange ?? null;
    this.listenersBound = true;

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleBlur);
    canvas.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mouseup', this.handleMouseUp);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('wheel', this.handleWheel, { passive: true });
    canvas.addEventListener('contextmenu', this.handleContextMenu);
    document.addEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  public unbind(): void {
    if (!this.listenersBound) return;
    this.listenersBound = false;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleBlur);
    if (this.canvas) {
      this.canvas.removeEventListener('mousedown', this.handleMouseDown);
      this.canvas.removeEventListener('contextmenu', this.handleContextMenu);
    }
    window.removeEventListener('mouseup', this.handleMouseUp);
    window.removeEventListener('mousemove', this.handleMouseMove);
    window.removeEventListener('wheel', this.handleWheel);
    document.removeEventListener('pointerlockchange', this.handlePointerLockChange);
  }

  public setMenuOpen(open: boolean): void {
    this.menuOpen = open;
    if (open) {
      this.clearAllInputs();
      if (document.pointerLockElement) {
        try {
          document.exitPointerLock();
        } catch {
          // ignore
        }
      }
    }
  }

  public requestPointerLock(): void {
    if (this.menuOpen || !this.canvas) return;
    try {
      const req = this.canvas.requestPointerLock?.() as unknown as Promise<void> | undefined;
      if (req && typeof req.catch === 'function') {
        req.catch(() => {});
      }
    } catch {
      // fallback drag-look remains active
    }
  }

  private clearAllInputs(): void {
    this.keysDown.clear();
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.keyHoldTime.clear();
    this.mouseDown.clear();
    this.mousePressed.clear();
    this.draggingLook = false;
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
  }

  private handleBlur = (): void => {
    this.clearAllInputs();
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handlePointerLockChange = (): void => {
    this.pointerLocked = document.pointerLockElement === this.canvas;
    this.onPointerLockChangeCb?.(this.pointerLocked);
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (code === 'Tab') {
      e.preventDefault();
    }
    if (code === 'Space' && !this.menuOpen) {
      e.preventDefault();
    }
    if (this.menuOpen && code !== 'KeyM' && code !== 'Escape' && code !== 'KeyB') {
      return;
    }
    if (!this.keysDown.has(code)) {
      this.keysPressed.add(code);
      this.keyHoldTime.set(code, 0);
    }
    this.keysDown.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    const code = e.code;
    if (this.keysDown.has(code)) {
      this.keysReleased.add(code);
    }
    this.keysDown.delete(code);
  };

  private handleMouseDown = (e: MouseEvent): void => {
    if (this.menuOpen) return;
    if (!this.pointerLocked) {
      this.requestPointerLock();
      this.draggingLook = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    }
    if (!this.mouseDown.has(e.button)) {
      this.mousePressed.add(e.button);
    }
    this.mouseDown.add(e.button);
  };

  private handleMouseUp = (e: MouseEvent): void => {
    this.mouseDown.delete(e.button);
    if (this.mouseDown.size === 0) {
      this.draggingLook = false;
    }
  };

  private handleMouseMove = (e: MouseEvent): void => {
    if (this.menuOpen) return;
    if (this.pointerLocked) {
      this.lookDeltaX += e.movementX;
      this.lookDeltaY += e.movementY;
    } else if (this.draggingLook) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.lookDeltaX += dx * 1.4;
      this.lookDeltaY += dy * 1.4;
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (this.menuOpen) return;
    if (Math.abs(e.deltaY) < 4) return;
    this.wheelDirection = e.deltaY > 0 ? 1 : -1;
  };

  public updateHoldTimers(dt: number): void {
    for (const code of this.keysDown) {
      this.keyHoldTime.set(code, (this.keyHoldTime.get(code) ?? 0) + dt);
    }
  }

  public isDown(code: string): boolean {
    return this.keysDown.has(code);
  }

  public wasPressed(code: string): boolean {
    return this.keysPressed.has(code);
  }

  public wasReleased(code: string): boolean {
    return this.keysReleased.has(code);
  }

  public getHoldTime(code: string): number {
    return this.keyHoldTime.get(code) ?? 0;
  }

  public isMouseDown(button: number): boolean {
    return this.mouseDown.has(button);
  }

  public wasMousePressed(button: number): boolean {
    return this.mousePressed.has(button);
  }

  public consumeWheelDirection(): -1 | 0 | 1 {
    const dir = this.wheelDirection;
    this.wheelDirection = 0;
    return dir;
  }

  public consumeLookDelta(): { dx: number; dy: number } {
    const res = { dx: this.lookDeltaX, dy: this.lookDeltaY };
    this.lookDeltaX = 0;
    this.lookDeltaY = 0;
    return res;
  }

  public endFrame(): void {
    for (const code of this.keysReleased) {
      this.keyHoldTime.delete(code);
    }
    this.keysPressed.clear();
    this.keysReleased.clear();
    this.mousePressed.clear();
    this.wheelDirection = 0;
  }
}
