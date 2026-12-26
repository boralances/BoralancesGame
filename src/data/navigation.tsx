import type { ReactNode } from 'react';
import {
  BookOpen,
  Box,
  Boxes,
  BriefcaseBusiness,
  Code2,
  Cpu,
  FlaskConical,
  Home,
  MousePointerClick,
  Rocket,
  ShoppingBag,
  Sliders,
  Trophy,
  Zap,
} from 'lucide-react';
import type { TrackId } from '@/store/useGameStore';

export interface StudioDestination {
  id: string;
  label: string;
  href: string;
  icon: ReactNode;
}

export const COURSE_LABELS: Record<TrackId, string> = {
  blender: 'Blender',
  blueprints: 'Unreal Blueprints',
  coding: 'VS Code',
  writing: 'Typing',
};

/** The one list of studio destinations. The sidebar, drawer and 404 page all read it. */
export function studioNavigation(track: TrackId): { group: string; items: StudioDestination[] }[] {
  return [
    {
      group: 'Workspace',
      items: [
        { id: 'home', label: 'Dashboard', href: '/', icon: <Home className="w-5 h-5" /> },
        { id: 'portfolio', label: 'Portfolio', href: '/portfolio', icon: <Trophy className="w-5 h-5" /> },
        { id: 'jobs', label: 'Studio Jobs', href: '/jobs', icon: <BriefcaseBusiness className="w-5 h-5" /> },
        { id: 'capstone', label: 'Capstone Projects', href: '/capstone', icon: <Rocket className="w-5 h-5" /> },
      ],
    },
    {
      group: 'Create',
      items: [
        { id: 'ide', label: 'KeyCraft IDE', href: '/ide', icon: <Code2 className="w-5 h-5" /> },
        { id: 'sandbox', label: 'Sandbox', href: `/sandbox/${track}`, icon: <FlaskConical className="w-5 h-5" /> },
        { id: 'builder', label: 'Level Builder', href: '/world3d/create', icon: <Boxes className="w-5 h-5" /> },
      ],
    },
    {
      group: 'Practice',
      items: [
        { id: 'world3d', label: '3D Quest 2K', href: '/world3d', icon: <Box className="w-5 h-5" /> },
        { id: 'compute-it', label: 'Compute It!', href: '/compute-it', icon: <Cpu className="w-5 h-5" /> },
        { id: 'writing', label: 'Typing drills', href: '/writing/writing-p1-c1', icon: <BookOpen className="w-5 h-5" /> },
        { id: 'cps', label: 'CPS tester', href: '/cps', icon: <MousePointerClick className="w-5 h-5" /> },
        { id: 'blitz', label: 'Blitz 60s', href: '/blitz', icon: <Zap className="w-5 h-5" /> },
      ],
    },
    {
      group: 'Personal',
      items: [
        { id: 'shop', label: 'Shop & trophies', href: '/shop', icon: <ShoppingBag className="w-5 h-5" /> },
        { id: 'customize', label: 'Customize', href: '/customize', icon: <Sliders className="w-5 h-5" /> },
      ],
    },
  ];
}

export function isActivePath(id: string, pathname: string): boolean {
  switch (id) {
    case 'home':
      return pathname === '/';
    case 'builder':
      return pathname === '/world3d/create';
    case 'world3d':
      return pathname.startsWith('/world3d') && pathname !== '/world3d/create';
    default:
      return pathname === `/${id}` || pathname.startsWith(`/${id}/`);
  }
}
