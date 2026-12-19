// Custom Right Click Menu - TurboWarp extension
// Load via: Add Extension > Custom Extension > File, and tick "Run extension without sandbox".
// Made to pair with right-click-detector.js (use its hat blocks to open the menu).

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Custom Right Click Menu must run unsandboxed');
  }

  const runtime = Scratch.vm.runtime;
  const canvas = runtime.renderer.canvas;

  let items = []; // { label } or { separator: true }
  let menuEl = null;
  let lastClicked = '';
  let lastClientX = 0;
  let lastClientY = 0;
  let colors = { bg: '#222222', text: '#ffffff', hover: '#ff4d6d' };

  // keep track of the pointer so "show menu at mouse" knows where to go
  const track = (e) => {
    lastClientX = e.clientX;
    lastClientY = e.clientY;
  };
  window.addEventListener('mousemove', track, true);
  window.addEventListener('mousedown', track, true);

  // close the menu when clicking anywhere outside it
  window.addEventListener(
    'mousedown',
    (e) => {
      if (menuEl && !menuEl.contains(e.target)) hideMenu();
    },
    true
  );
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideMenu();
  });
  window.addEventListener('blur', () => hideMenu());
  window.addEventListener('resize', () => hideMenu());

  // stop the browser menu from popping up while ours is open
  canvas.addEventListener('contextmenu', (e) => {
    if (menuEl) e.preventDefault();
  });

  function toHex(value) {
    const c = Scratch.Cast.toRgbColorObject(value);
    const h = (n) => Math.max(0, Math.min(255, Math.round(n))).toString(16).padStart(2, '0');
    return '#' + h(c.r) + h(c.g) + h(c.b);
  }

  function hideMenu() {
    if (menuEl) {
      menuEl.remove();
      menuEl = null;
    }
  }

  function showMenu(clientX, clientY) {
    hideMenu();
    if (items.length === 0) return;

    const menu = document.createElement('div');
    menu.style.cssText =
      'position:fixed;z-index:2147483647;min-width:150px;padding:4px 0;' +
      'border-radius:6px;box-shadow:0 4px 16px rgba(0,0,0,.45);' +
      'font:14px system-ui,sans-serif;user-select:none;' +
      'background:' + colors.bg + ';color:' + colors.text + ';';
    menu.addEventListener('contextmenu', (e) => e.preventDefault());

    items.forEach((item) => {
      if (item.separator) {
        const sep = document.createElement('div');
        sep.style.cssText = 'height:1px;margin:4px 0;background:' + colors.text + ';opacity:.25;';
        menu.appendChild(sep);
        return;
      }
      const row = document.createElement('div');
      row.textContent = item.label;
      row.style.cssText = 'padding:7px 16px;cursor:pointer;white-space:nowrap;';
      row.addEventListener('mouseenter', () => (row.style.background = colors.hover));
      row.addEventListener('mouseleave', () => (row.style.background = 'transparent'));
      row.addEventListener('click', () => {
        lastClicked = item.label;
        hideMenu();
        runtime.startHats('custommenu_whenAnyItemClicked');
        runtime.startHats('custommenu_whenItemClicked');
      });
      menu.appendChild(row);
    });

    document.body.appendChild(menu);

    // keep the menu fully on screen
    const w = menu.offsetWidth;
    const h = menu.offsetHeight;
    menu.style.left = Math.max(0, Math.min(clientX, window.innerWidth - w)) + 'px';
    menu.style.top = Math.max(0, Math.min(clientY, window.innerHeight - h)) + 'px';
    menuEl = menu;
  }

  class CustomRightClickMenu {
    getInfo() {
      return {
        id: 'custommenu',
        name: 'Custom Menu',
        color1: '#4d7cff',
        blocks: [
          {
            opcode: 'clearItems',
            blockType: Scratch.BlockType.COMMAND,
            text: 'clear menu items'
          },
          {
            opcode: 'addItem',
            blockType: Scratch.BlockType.COMMAND,
            text: 'add menu item [LABEL]',
            arguments: {
              LABEL: { type: Scratch.ArgumentType.STRING, defaultValue: 'Option' }
            }
          },
          {
            opcode: 'addSeparator',
            blockType: Scratch.BlockType.COMMAND,
            text: 'add menu separator'
          },
          '---',
          {
            opcode: 'showAtMouse',
            blockType: Scratch.BlockType.COMMAND,
            text: 'show menu at mouse'
          },
          {
            opcode: 'showAtXY',
            blockType: Scratch.BlockType.COMMAND,
            text: 'show menu at x: [X] y: [Y]',
            arguments: {
              X: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 },
              Y: { type: Scratch.ArgumentType.NUMBER, defaultValue: 0 }
            }
          },
          {
            opcode: 'hideMenuBlock',
            blockType: Scratch.BlockType.COMMAND,
            text: 'hide menu'
          },
          '---',
          {
            opcode: 'whenAnyItemClicked',
            blockType: Scratch.BlockType.HAT,
            text: 'when any menu item clicked',
            isEdgeActivated: false
          },
          {
            opcode: 'whenItemClicked',
            blockType: Scratch.BlockType.HAT,
            text: 'when menu item [LABEL] clicked',
            isEdgeActivated: false,
            arguments: {
              LABEL: { type: Scratch.ArgumentType.STRING, defaultValue: 'Option' }
            }
          },
          {
            opcode: 'clickedItem',
            blockType: Scratch.BlockType.REPORTER,
            text: 'clicked menu item'
          },
          {
            opcode: 'isOpen',
            blockType: Scratch.BlockType.BOOLEAN,
            text: 'menu open?'
          },
          '---',
          {
            opcode: 'setColors',
            blockType: Scratch.BlockType.COMMAND,
            text: 'set menu background [BG] text [TEXT] hover [HOVER]',
            arguments: {
              BG: { type: Scratch.ArgumentType.COLOR, defaultValue: '#222222' },
              TEXT: { type: Scratch.ArgumentType.COLOR, defaultValue: '#ffffff' },
              HOVER: { type: Scratch.ArgumentType.COLOR, defaultValue: '#ff4d6d' }
            }
          }
        ]
      };
    }

    clearItems() {
      items = [];
    }

    addItem(args) {
      items.push({ label: Scratch.Cast.toString(args.LABEL) });
    }

    addSeparator() {
      items.push({ separator: true });
    }

    showAtMouse() {
      showMenu(lastClientX, lastClientY);
    }

    showAtXY(args) {
      const rect = canvas.getBoundingClientRect();
      const sx = Scratch.Cast.toNumber(args.X);
      const sy = Scratch.Cast.toNumber(args.Y);
      const cx = rect.left + ((sx + runtime.stageWidth / 2) / runtime.stageWidth) * rect.width;
      const cy = rect.top + ((runtime.stageHeight / 2 - sy) / runtime.stageHeight) * rect.height;
      showMenu(cx, cy);
    }

    hideMenuBlock() {
      hideMenu();
    }

    whenAnyItemClicked() {
      return true;
    }

    whenItemClicked(args) {
      return lastClicked === Scratch.Cast.toString(args.LABEL);
    }

    clickedItem() {
      return lastClicked;
    }

    isOpen() {
      return menuEl !== null;
    }

    setColors(args) {
      colors = { bg: toHex(args.BG), text: toHex(args.TEXT), hover: toHex(args.HOVER) };
    }
  }

  Scratch.extensions.register(new CustomRightClickMenu());
})(Scratch);