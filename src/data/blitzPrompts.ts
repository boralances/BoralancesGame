export type BlitzTrack = 'Blender' | 'UE5 Blueprints' | 'VS Code';

export interface BlitzPrompt {
  id: string;
  track: BlitzTrack;
  prompt: string;
  /** Shortcut tokens as used in lib/keymap: "Mod" is Ctrl on Windows and Command on a Mac. */
  keys: string[];
  /** Only when a Mac uses a different shortcut. */
  macKeys?: string[];
}

type Row = [prompt: string, keys: string, macKeys?: string];

/**
 * Default shortcuts of Blender 4, Unreal Engine 5 and VS Code.
 * Left out: shortcuts a browser never hands to a page (Ctrl+N, Ctrl+T, Ctrl+W) and ones macOS takes for itself.
 */
const BLENDER: Row[] = [
  ['Move the selection', 'G'],
  ['Rotate the selection', 'R'],
  ['Scale the selection', 'S'],
  ['Open the Add menu', 'Shift+A'],
  ['Duplicate the selection', 'Shift+D'],
  ['Delete the selection', 'X'],
  ['Switch between Object Mode and Edit Mode', 'Tab'],
  ['Toggle X-Ray', 'Alt+Z'],
  ['Open the shading pie menu', 'Z'],
  ['Clear the location', 'Alt+G'],
  ['Clear the rotation', 'Alt+R'],
  ['Clear the scale', 'Alt+S'],
  ['Edit Mode: extrude', 'E'],
  ['Edit Mode: inset faces', 'I'],
  ['Edit Mode: bevel edges', 'Mod+B'],
  ['Edit Mode: add a loop cut', 'Mod+R'],
  ['Edit Mode: knife tool', 'K'],
  ['Edit Mode: fill a face', 'F'],
  ['Edit Mode: unwrap for textures', 'U'],
  ['Edit Mode: separate the selection', 'P'],
  ['Edit Mode: select linked geometry under the pointer', 'L'],
  ['Edit Mode: vertex select', '1'],
  ['Edit Mode: edge select', '2'],
  ['Edit Mode: face select', '3'],
  ['Numpad: front view', 'Numpad1'],
  ['Numpad: right view', 'Numpad3'],
  ['Numpad: top view', 'Numpad7'],
  ['Select everything', 'A'],
  ['Deselect everything', 'Alt+A'],
  ['Box select', 'B'],
  ['Circle select', 'C'],
  ['Hide the selection', 'H'],
  ['Show hidden objects again', 'Alt+H'],
  ['Move to a collection', 'M'],
  ['Toggle proportional editing', 'O'],
  ['Join the selected objects', 'Mod+J'],
  ['Open the Apply menu', 'Mod+A'],
  ['Set a parent', 'Mod+P'],
  ['Clear the parent', 'Alt+P'],
  ['Open the Snap pie menu', 'Shift+S'],
  ['Toggle snapping', 'Shift+Tab'],
  ['Repeat the last action', 'Shift+R'],
  ['Show or hide the sidebar', 'N'],
  ['Show or hide the toolbar', 'T'],
  ['Play the animation', 'Space'],
  ['Rename the active object', 'F2'],
  ['Render the image', 'F12'],
];

const UNREAL: Row[] = [
  ['Hold this and click the graph: Branch', 'B'],
  ['Hold this and click the graph: Delay', 'D'],
  ['Hold this and click the graph: Sequence', 'S'],
  ['Hold this and click the graph: For Each Loop', 'F'],
  ['Hold this and click the graph: Gate', 'G'],
  ['Hold this and click the graph: MultiGate', 'M'],
  ['Hold this and click the graph: Do N', 'N'],
  ['Hold this and click the graph: Do Once', 'O'],
  ['Hold this and click the graph: Event BeginPlay', 'P'],
  ['Put the selected nodes in a comment', 'C'],
  ['Straighten the selected wires', 'Q'],
  ['Align the selected nodes to the top', 'Shift+W'],
  ['Align the selected nodes to the left', 'Shift+A'],
  ['Align the selected nodes to the bottom', 'Shift+S'],
  ['Align the selected nodes to the right', 'Shift+D'],
  ['Compile the Blueprint', 'F7'],
  ['Toggle a breakpoint on the selected node', 'F9'],
  ['Rename the selected item', 'F2'],
  ['Find in this Blueprint', 'Mod+F'],
  ['Play in the editor', 'Alt+P'],
  ['Delete the selected nodes', 'Delete'],
  ['Undo', 'Mod+Z'],
];

const CODE: Row[] = [
  ['Select the next match as well', 'Mod+D'],
  ['Select every match', 'Mod+Shift+L'],
  ['Toggle a line comment', 'Mod+/'],
  ['Delete the line', 'Mod+Shift+K'],
  ['Move the line up', 'Alt+Up'],
  ['Move the line down', 'Alt+Down'],
  ['Copy the line up', 'Shift+Alt+Up'],
  ['Copy the line down', 'Shift+Alt+Down'],
  ['Insert a line below', 'Mod+Enter'],
  ['Insert a line above', 'Mod+Shift+Enter'],
  ['Select the line', 'Mod+L'],
  ['Outdent the line', 'Shift+Tab'],
  ['Format the file', 'Shift+Alt+F'],
  ['Go to a file by name', 'Mod+P'],
  ['Open the command palette', 'Mod+Shift+P'],
  ['Go to a symbol in the file', 'Mod+Shift+O'],
  ['Find in the file', 'Mod+F'],
  ['Replace in the file', 'Mod+H', 'Alt+Mod+F'],
  ['Find in all files', 'Mod+Shift+F'],
  ['Show or hide the side bar', 'Mod+B'],
  ['Open the Explorer', 'Mod+Shift+E'],
  ['Open the Problems panel', 'Mod+Shift+M'],
  ['Rename a symbol', 'F2'],
  ['Go to the definition', 'F12'],
  ['Peek the definition', 'Alt+F12'],
  ['Go to the next problem', 'F8'],
  ['Start debugging', 'F5'],
  ['Toggle a breakpoint', 'F9'],
  ['Debugger: step over', 'F10'],
  ['Toggle word wrap', 'Alt+Z'],
  ['Save the file', 'Mod+S'],
  ['Redo', 'Mod+Y', 'Mod+Shift+Z'],
];

const build = (track: BlitzTrack, prefix: string, rows: Row[]): BlitzPrompt[] =>
  rows.map(([prompt, keys, macKeys], i) => ({
    id: prefix + (i + 1),
    track,
    prompt,
    keys: keys.split('+'),
    ...(macKeys && { macKeys: macKeys.split('+') }),
  }));

export const BLITZ_POOL: BlitzPrompt[] = [
  ...build('Blender', 'b', BLENDER),
  ...build('UE5 Blueprints', 'u', UNREAL),
  ...build('VS Code', 'c', CODE),
];
