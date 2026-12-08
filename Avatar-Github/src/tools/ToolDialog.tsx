import React, { Suspense } from 'react';
import { Loader2 } from 'lucide-react';
import { Dialog } from '../components/ui/overlays';
import { getTool, type ToolId, type ToolPanelProps } from './registry';

/** Opens one tool in a window; its code loads on first open */
export const ToolDialog: React.FC<{ toolId: ToolId | null; onClose: () => void } & ToolPanelProps> = ({ toolId, onClose, ...panelProps }) => {
  const tool = toolId ? getTool(toolId) : null;
  return (
    <Dialog open={!!tool} onClose={onClose} title={tool?.name ?? ''} wide>
      {tool && (
        <div className="p-6 space-y-5">
          <div className="flex items-start gap-3">
            <span className="w-11 h-11 shrink-0 rounded-2xl bg-slate-50 dark:bg-slate-800 ring-1 ring-slate-200 dark:ring-slate-700 flex items-center justify-center">
              <tool.Icon size={26} />
            </span>
            <p className="text-sm text-slate-600 dark:text-slate-400 pt-0.5">{tool.description}</p>
          </div>
          <Suspense
            fallback={
              <p className="flex items-center gap-2 text-sm text-slate-500">
                <Loader2 className="w-4 h-4 animate-spin" />
                Opening {tool.name}…
              </p>
            }
          >
            <tool.Panel {...panelProps} />
          </Suspense>
        </div>
      )}
    </Dialog>
  );
};
