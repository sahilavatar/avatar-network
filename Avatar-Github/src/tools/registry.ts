import React from 'react';
import { CalculatorIcon, FlashcardsIcon, MergePdfIcon, OcrIcon, SplitPdfIcon } from './ToolIcons';
import type { NoteDoc } from './flashcards';

export type ToolId = 'ocr' | 'merge-pdf' | 'split-pdf' | 'calculator' | 'flashcards';

export interface ToolPanelProps {
  // Adds text to the current Avatar's notebook, as an upload named `name`
  onAddToNotebook: (name: string, text: string) => void;
  avatarName: string;
  // Closes the tool and asks the current Avatar this question; absent while an answer is being written
  onAskAvatar?: (question: string) => void;
  // The current Avatar's notebook files, for tools that study from them
  notebook?: NoteDoc[];
}

export interface ToolSpec {
  id: ToolId;
  name: string;
  // One line under the name in the tool's window
  description: string;
  Icon: React.FC<{ size?: number; className?: string; title?: string }>;
  // Each tool's code (and its libraries) loads only when it is opened
  Panel: React.LazyExoticComponent<React.FC<ToolPanelProps>>;
}

export const TOOLS: ToolSpec[] = [
  {
    id: 'ocr',
    name: 'Scan to text',
    description: 'Turn photos of notes and scanned PDFs into text you can copy or add to a notebook. Runs on your device.',
    Icon: OcrIcon,
    Panel: React.lazy(() => import('./panels/OcrTool'))
  },
  {
    id: 'flashcards',
    name: 'Flashcards',
    description: 'Turn your notes into flashcards, then study the ones you need most. Every card comes from your notes.',
    Icon: FlashcardsIcon,
    Panel: React.lazy(() => import('./panels/FlashcardsTool'))
  },
  {
    id: 'merge-pdf',
    name: 'Merge PDFs',
    description: 'Combine PDFs into one file, in the order you choose. Nothing is uploaded.',
    Icon: MergePdfIcon,
    Panel: React.lazy(() => import('./panels/MergePdfTool'))
  },
  {
    id: 'split-pdf',
    name: 'Split PDF',
    description: 'Keep the pages you need, or save every page as its own PDF. Nothing is uploaded.',
    Icon: SplitPdfIcon,
    Panel: React.lazy(() => import('./panels/SplitPdfTool'))
  },
  {
    id: 'calculator',
    name: 'Scientific calculator',
    description: 'Trig, logs, powers, nCr and constants, with exact fractions and roots. Ask your Avatar to explain any answer.',
    Icon: CalculatorIcon,
    Panel: React.lazy(() => import('./panels/CalculatorTool'))
  }
];

export const getTool = (id: ToolId) => TOOLS.find((t) => t.id === id)!;

/** Saves bytes as a file download */
export function downloadBytes(name: string, bytes: Uint8Array | string, type: string) {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const baseName = (file: string) => file.replace(/\.[^.]+$/, '') || 'document';
