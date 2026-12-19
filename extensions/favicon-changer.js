// Favicon Changer - PenguinMod / TurboWarp extension
// Pick a costume from the dropdown and set it as the page icon (the little icon on the browser tab).
// Load via: Add Extension > Custom Extension > File, and tick "Run extension without sandbox".

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Favicon Changer must run unsandboxed');
  }

  const runtime = Scratch.vm.runtime;

  let removedLinks = null; // the original icon <link>s, saved so we can put them back
  let ourLink = null;

  const MIME = {
    svg: 'image/svg+xml',
    png: 'image/png',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    gif: 'image/gif',
    webp: 'image/webp'
  };

  function findCostume(target, value) {
    const costumes = target.sprite.costumes;
    const key = Scratch.Cast.toString(value);
    let c = costumes.find((x) => x.name === key);
    if (!c && /^\d+$/.test(key)) c = costumes[Number(key) - 1]; // allow a costume number too
    return c || null;
  }

  // draw the costume onto a 64x64 canvas so svgs and big images all turn into a normal png icon
  function costumeToDataUrl(costume) {
    const format = String(costume.dataFormat || costume.asset.dataFormat).toLowerCase();
    const blob = new Blob([costume.asset.data], { type: MIME[format] || 'image/' + format });
    const objectUrl = URL.createObjectURL(blob);

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const size = 64;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const w = img.naturalWidth || size;
        const h = img.naturalHeight || size;
        const scale = Math.min(size / w, size / h);
        const dw = w * scale;
        const dh = h * scale;
        ctx.drawImage(img, (size - dw) / 2, (size - dh) / 2, dw, dh);
        URL.revokeObjectURL(objectUrl);
        resolve(canvas.toDataURL('image/png'));
      };
      img.onerror = () => {
        URL.revokeObjectURL(objectUrl);
        reject(new Error('could not load costume image'));
      };
      img.src = objectUrl;
    });
  }

  function applyIcon(dataUrl) {
    // swap the icon links out for ours (replacing the element updates the tab reliably)
    if (removedLinks === null) {
      removedLinks = Array.from(document.querySelectorAll('link[rel~="icon"]'));
      removedLinks.forEach((l) => l.remove());
    }
    if (ourLink) ourLink.remove();
    ourLink = document.createElement('link');
    ourLink.rel = 'icon';
    ourLink.type = 'image/png';
    ourLink.href = dataUrl;
    document.head.appendChild(ourLink);
  }

  function resetIcon() {
    if (ourLink) {
      ourLink.remove();
      ourLink = null;
    }
    if (removedLinks) {
      removedLinks.forEach((l) => document.head.appendChild(l));
      removedLinks = null;
    }
  }

  class FaviconChanger {
    getInfo() {
      return {
        id: 'faviconchanger',
        name: 'Favicon',
        color1: '#59c059',
        blocks: [
          {
            opcode: 'setIcon',
            blockType: Scratch.BlockType.COMMAND,
            text: 'set page icon to costume [COSTUME]',
            arguments: {
              COSTUME: { type: Scratch.ArgumentType.STRING, menu: 'costumes' }
            }
          },
          {
            opcode: 'resetIcon',
            blockType: Scratch.BlockType.COMMAND,
            text: 'reset page icon'
          }
        ],
        menus: {
          costumes: {
            acceptReporters: true,
            items: 'getCostumes'
          }
        }
      };
    }

    // fills the dropdown with the costumes of the sprite being edited
    getCostumes() {
      const target = runtime.getEditingTarget() || runtime.getTargetForStage();
      if (!target) return [{ text: '(no costumes)', value: '' }];
      const list = target.getCostumes().map((c) => c.name);
      return list.length ? list : [{ text: '(no costumes)', value: '' }];
    }

    async setIcon(args, util) {
      const costume = findCostume(util.target, args.COSTUME);
      if (!costume) return;
      try {
        applyIcon(await costumeToDataUrl(costume));
      } catch (e) {
        console.error('Favicon Changer:', e);
      }
    }

    resetIcon() {
      resetIcon();
    }
  }

  Scratch.extensions.register(new FaviconChanger());
})(Scratch);