import type { Metadata } from 'next';
import { Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google';
import './globals.css';
import { ThemeApplier } from '@/components/theme/ThemeApplier';
import { AmbientBackdrop } from '@/components/theme/AmbientBackdrop';
import { CommandPalette } from '@/components/command/CommandPalette';

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ['latin'],
  variable: '--jakarta',
  weight: ['400', '500', '600', '700', '800'],
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  variable: '--jetbrains',
  weight: ['400', '500', '600', '700'],
});

export const metadata: Metadata = {
  title: 'KeyCraft Studio — Gamified Creator & Dev Trainer',
  description:
    'Master Blender 4.x 3D Design, Unreal Engine 5 Blueprints, and VS Code shortcuts in real interactive web sandboxes.',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${plusJakarta.variable} ${jetbrainsMono.variable} dark`}
    >
      <body
        suppressHydrationWarning
        className="font-sans antialiased bg-[#070a14] text-slate-100 min-h-screen selection:bg-cyan-500/30 selection:text-cyan-100 overflow-x-hidden"
      >
        <ThemeApplier />
        <AmbientBackdrop />
        <CommandPalette />
        {children}
      </body>
    </html>
  );
}
