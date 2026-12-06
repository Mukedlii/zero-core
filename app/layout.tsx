import type { Metadata } from 'next';
import './globals.css';
export const metadata: Metadata = { title: 'ZERO CORE — Autonomous Venture Lab', description: 'AI-powered market research and venture validation workspace.' };
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) { return <html lang="en"><body>{children}</body></html>; }
