import {
  ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ChevronsUp, Compass, CornerLeftUp, CornerRightUp, CornerUpLeft, CornerUpRight, Crosshair, Flag, Footprints, Gem,
  MoveDown, MoveLeft, MoveRight, MoveUp, Navigation, Ruler, ScanLine, ShieldCheck, Shuffle, Undo2, WandSparkles, type LucideIcon,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import type { WorldAction } from '@/data/world3dLevels';

const ICONS: Record<WorldAction, LucideIcon> = {
  move: ArrowUp, turnLeft: CornerUpLeft, turnRight: CornerUpRight, jump: ChevronsUp, collect: Gem, turnAround: Undo2,
  safeMove: ShieldCheck, jumpGap: WandSparkles, scan: ScanLine, navigate: Navigation, followLeft: CornerLeftUp, followRight: CornerRightUp,
  rangeFinder: Ruler, faceNorth: MoveUp, faceEast: MoveRight, faceSouth: MoveDown, faceWest: MoveLeft, strafeLeft: ArrowLeft, strafeRight: ArrowRight,
  reverse: ArrowDown, traverse: Footprints, avoid: Shuffle, faceGoal: Flag, faceGem: Crosshair, survey: Compass,
};

/** One colour per family of commands: walk, turn, jump, collect, look. */
const WALK = '#38bdf8';
const TURN = '#a78bfa';
const JUMP = '#fbbf24';
const COLLECT = '#34d399';
const LOOK = '#2dd4bf';
const FAMILY: Partial<Record<WorldAction, string>> = {
  jump: JUMP, jumpGap: JUMP, collect: COLLECT, scan: LOOK, rangeFinder: LOOK, survey: LOOK,
  turnLeft: TURN, turnRight: TURN, turnAround: TURN, faceNorth: TURN, faceEast: TURN, faceSouth: TURN, faceWest: TURN, faceGoal: TURN, faceGem: TURN, avoid: TURN,
};

export const commandIcon = (type: WorldAction) => ICONS[type];
export const commandColor = (type: WorldAction) => FAMILY[type] ?? WALK;
export const commandVars = (type: WorldAction) => ({ '--family': commandColor(type) }) as CSSProperties;
