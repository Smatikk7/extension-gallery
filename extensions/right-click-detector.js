// Right Click Detector - TurboWarp extension
// Load it in TurboWarp via: Add Extension > Custom Extension > File
// and tick "Run extension without sandbox" (needed to listen for mouse events)

(function (Scratch) {
  'use strict';

  if (!Scratch.extensions.unsandboxed) {
    throw new Error('Right Click Detector must run unsandboxed');
  }

  const runtime = Scratch.vm.runtime;
  const canvas = runtime.renderer.canvas;

  let rightDown = false;
  let blockMenu = true;

  canvas.addEventListener('mousedown', (e) => {
    if (e.button === 2) {
      rightDown = true;
      runtime.startHats('rightclickdetector_whenRightClicked');

      // figure out which sprite is under the cursor
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      const drawableID = runtime.renderer.pick(x, y);
      if (drawableID !== null && drawableID !== -1) {
        const target = runtime.targets.find(
          (t) => t.drawableID === drawableID && !t.isStage
        );
        if (target) {
          // only runs the hat on that sprite (or that clone)
          runtime.startHats('rightclickdetector_whenSpriteRightClicked', null, target);
        }
      }
    }
  });

  // listen on window so letting go outside the stage still counts
  window.addEventListener('mouseup', (e) => {
    if (e.button === 2) rightDown = false;
  });

  canvas.addEventListener('contextmenu', (e) => {
    if (blockMenu) e.preventDefault();
  });

  class RightClickDetector {
    getInfo() {
      return {
        id: 'rightclickdetector',
        name: 'Right Click',
        color1: '#ff4d6d',
        blocks: [
          {
            opcode: 'whenRightClicked',
            blockType: Scratch.BlockType.HAT,
            text: 'when stage right clicked',
            isEdgeActivated: false
          },
          {
            opcode: 'whenSpriteRightClicked',
            blockType: Scratch.BlockType.HAT,
            text: 'when this sprite right clicked',
            isEdgeActivated: false
          },
          {
            opcode: 'isRightDown',
            blockType: Scratch.BlockType.BOOLEAN,
            text: 'right mouse down?'
          },
          {
            opcode: 'setBlockMenu',
            blockType: Scratch.BlockType.COMMAND,
            text: 'block browser right click menu [STATE]',
            arguments: {
              STATE: {
                type: Scratch.ArgumentType.STRING,
                menu: 'onOff',
                defaultValue: 'on'
              }
            }
          }
        ],
        menus: {
          onOff: {
            acceptReporters: true,
            items: ['on', 'off']
          }
        }
      };
    }

    whenRightClicked() {
      return true;
    }

    whenSpriteRightClicked() {
      return true;
    }

    isRightDown() {
      return rightDown;
    }

    setBlockMenu(args) {
      blockMenu = Scratch.Cast.toString(args.STATE).toLowerCase() === 'on';
    }
  }

  Scratch.extensions.register(new RightClickDetector());
})(Scratch);