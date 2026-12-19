// Hotkey Creator - PenguinMod / TurboWarp extension
// Load via: Add Extension > Custom Extension > File, and tick "Run extension without sandbox".

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Hotkey Creator must run unsandboxed');
  }

  const runtime = Scratch.vm.runtime;

  const down = new Set(); // key codes currently held
  let mods = { ctrl: false, shift: false, alt: false, meta: false };
  let lastEvent = null; // the last hotkey-able key press
  let blocked = []; // parsed combos whose browser action is blocked

  const SPECIAL = {
    space: 'Space', enter: 'Enter', return: 'Enter', esc: 'Escape', escape: 'Escape',
    tab: 'Tab', backspace: 'Backspace', delete: 'Delete', del: 'Delete',
    up: 'ArrowUp', down: 'ArrowDown', left: 'ArrowLeft', right: 'ArrowRight',
    arrowup: 'ArrowUp', arrowdown: 'ArrowDown', arrowleft: 'ArrowLeft', arrowright: 'ArrowRight',
    home: 'Home', end: 'End', pageup: 'PageUp', pagedown: 'PageDown'
  };

  function keyToCode(name) {
    if (/^[a-z]$/.test(name)) return 'Key' + name.toUpperCase();
    if (/^[0-9]$/.test(name)) return 'Digit' + name;
    if (/^f([1-9]|1[0-2])$/.test(name)) return name.toUpperCase();
    return SPECIAL[name] || null;
  }

  // "ctrl+shift+s" -> { ctrl, shift, alt, meta, code }
  function parse(str) {
    const combo = { ctrl: false, shift: false, alt: false, meta: false, code: null };
    String(str).toLowerCase().split('+').map((s) => s.trim()).filter(Boolean).forEach((p) => {
      if (p === 'ctrl' || p === 'control') combo.ctrl = true;
      else if (p === 'shift') combo.shift = true;
      else if (p === 'alt' || p === 'option') combo.alt = true;
      else if (p === 'meta' || p === 'cmd' || p === 'command' || p === 'win') combo.meta = true;
      else combo.code = keyToCode(p);
    });
    return combo;
  }

  function sameMods(combo, m) {
    return combo.ctrl === m.ctrl && combo.shift === m.shift && combo.alt === m.alt && combo.meta === m.meta;
  }

  function matchesEvent(combo, ev) {
    return !!combo.code && !!ev && combo.code === ev.code && sameMods(combo, ev);
  }

  function isTyping(el) {
    if (!el) return false;
    const tag = el.tagName;
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
  }

  function modsFrom(e) {
    return { ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey };
  }

  window.addEventListener(
    'keydown',
    (e) => {
      mods = modsFrom(e);
      down.add(e.code);
      if (isTyping(e.target)) return;

      const ev = Object.assign({ code: e.code }, mods);
      if (blocked.some((c) => matchesEvent(c, ev))) e.preventDefault();
      if (e.repeat) return;

      lastEvent = ev;
      runtime.startHats('hotkeys_whenHotkeyPressed');
    },
    true
  );

  window.addEventListener(
    'keyup',
    (e) => {
      mods = modsFrom(e);
      down.delete(e.code);
      if (e.key === 'Meta') down.clear(); // mac doesnt send keyup for keys held with cmd
    },
    true
  );

  window.addEventListener('blur', () => {
    down.clear();
    mods = { ctrl: false, shift: false, alt: false, meta: false };
  });

  class HotkeyCreator {
    getInfo() {
      return {
        id: 'hotkeys',
        name: 'Hotkeys',
        color1: '#ffab19',
        blocks: [
          {
            opcode: 'whenHotkeyPressed',
            blockType: Scratch.BlockType.HAT,
            text: 'when hotkey [KEYS] pressed',
            isEdgeActivated: false,
            arguments: {
              KEYS: { type: Scratch.ArgumentType.STRING, defaultValue: 'ctrl+s' }
            }
          },
          {
            opcode: 'hotkeyHeld',
            blockType: Scratch.BlockType.BOOLEAN,
            text: 'hotkey [KEYS] held?',
            arguments: {
              KEYS: { type: Scratch.ArgumentType.STRING, defaultValue: 'shift+a' }
            }
          },
          {
            opcode: 'lastHotkey',
            blockType: Scratch.BlockType.REPORTER,
            text: 'last hotkey pressed'
          },
          '---',
          {
            opcode: 'blockBrowser',
            blockType: Scratch.BlockType.COMMAND,
            text: 'block browser action for hotkey [KEYS]',
            arguments: {
              KEYS: { type: Scratch.ArgumentType.STRING, defaultValue: 'ctrl+s' }
            }
          },
          {
            opcode: 'unblockAll',
            blockType: Scratch.BlockType.COMMAND,
            text: 'stop blocking browser hotkeys'
          }
        ]
      };
    }

    whenHotkeyPressed(args) {
      return matchesEvent(parse(args.KEYS), lastEvent);
    }

    hotkeyHeld(args) {
      const combo = parse(args.KEYS);
      return !!combo.code && down.has(combo.code) && sameMods(combo, mods);
    }

    lastHotkey() {
      if (!lastEvent) return '';
      const parts = [];
      if (lastEvent.ctrl) parts.push('ctrl');
      if (lastEvent.shift) parts.push('shift');
      if (lastEvent.alt) parts.push('alt');
      if (lastEvent.meta) parts.push('meta');
      parts.push(lastEvent.code.replace(/^Key|^Digit/, '').toLowerCase());
      return parts.join('+');
    }

    blockBrowser(args) {
      const combo = parse(args.KEYS);
      if (combo.code) blocked.push(combo);
    }

    unblockAll() {
      blocked = [];
    }
  }

  Scratch.extensions.register(new HotkeyCreator());
})(Scratch);