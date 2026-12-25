// Loads the compiled full-fledged NSIS Modern UI 2 Windows Setup Wizard
// (desktop/bin/VybeMusic-Setup-Win64.exe) which contains:
// - Welcome, License, Components, Choose Install Location (Browse...), Progress Bar, Finish pages
// - Native 64-bit VybeMusic.exe standalone desktop app launcher
// - Self-contained local desktop engine (vybe-server.ps1 on 127.0.0.1:47821)
// - Complete compiled Vybe Music frontend bundle (zero remote website dependency!)
// - Native Windows Uninstall.exe & Settings -> Apps registration
//
// Served byte-for-byte unmodified so NSIS's built-in CRC32 integrity check always passes.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

let cachedSetupExe: Buffer | null = null;

function getSetupWizardBuffer(): Buffer {
  if (cachedSetupExe) return cachedSetupExe;
  const exePath = path.resolve(__dirname, '../../desktop/bin/VybeMusic-Setup-Win64.exe');
  const buf = fs.readFileSync(exePath);
  if (buf.length < 100_000 || buf[0] !== 0x4d || buf[1] !== 0x5a) {
    throw new Error('Compiled Windows Setup Wizard binary is missing or invalid');
  }
  cachedSetupExe = buf;
  return cachedSetupExe;
}

// Standard Microsoft PE image checksum helper
export function computePeChecksum(peBuffer: Buffer): number {
  const peOffset = peBuffer.readUInt32LE(0x3c);
  const checksumFieldOffset = peOffset + 24 + 0x40;

  let sum = 0;
  const len = peBuffer.length;

  for (let i = 0; i < len; i += 2) {
    if (i === checksumFieldOffset || i === checksumFieldOffset + 2) {
      continue;
    }
    const word = i + 1 < len ? peBuffer.readUInt16LE(i) : peBuffer[i];
    sum += word;
    sum = (sum & 0xffff) + (sum >>> 16);
  }

  sum = (sum & 0xffff) + (sum >>> 16);
  return (sum + len) >>> 0;
}

export function buildWindowsSetupExe(_originUrl = ''): Buffer {
  // Standalone installer runs 100% locally (127.0.0.1:47821) with zero remote URL patching,
  // preserving the exact NSIS CRC32 integrity checksum byte-for-byte.
  return Buffer.from(getSetupWizardBuffer());
}
