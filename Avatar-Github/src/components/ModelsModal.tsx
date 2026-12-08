import React from 'react';
import { AlertTriangle, CheckCircle2, Cpu, Download, HardDrive, Loader2, MemoryStick, MonitorSmartphone, RotateCcw } from 'lucide-react';
import { Dialog } from './ui/overlays';
import { aiWorkerClient } from '../services/aiWorkerClient';
import { EMBEDDING_MODEL, downloadBytesFor, formatGb } from '../services/modelConfig';
import { CHAT_MODELS, fitsDevice, isModelDownloaded, type ChatModelSpec } from '../services/modelRegistry';
import type { ModelWorkerState } from '../services/aiWorkerClient';
import type { DeviceReport } from '../services/deviceCheck';
import { MIN_FREE_STORAGE_GB, MIN_MEMORY_GB } from '../services/deviceCheck';
import { useDeviceReport, useModelState } from './onboarding/useSetupState';

interface ModelsModalProps {
  open: boolean;
  onClose: () => void;
}

const toMB = (bytes: number) => Math.round(bytes / 1_000_000);

const Stat: React.FC<{ icon: React.ReactNode; label: string; value: string; ok?: boolean | null }> = ({ icon, label, value, ok }) => (
  <div className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60">
    <span className="text-slate-500 dark:text-slate-400">{icon}</span>
    <span className="min-w-0">
      <span className="block text-[11px] text-slate-500 dark:text-slate-400">{label}</span>
      <span className={`block text-sm font-medium ${ok === false ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-white'}`}>{value}</span>
    </span>
  </div>
);

const check = (ok: boolean | null | undefined) => (ok === null || ok === undefined ? '' : ok ? ' ✓' : ' ✗');

/** One chat model: its requirements, and download / use / remove for this device */
const ModelCard: React.FC<{ spec: ChatModelSpec; model: ModelWorkerState; device: DeviceReport | null }> = ({ spec, model, device }) => {
  const [busyError, setBusyError] = React.useState<string | null>(null);
  const active = spec.key === model.chatModelKey;
  const comingSoon = spec.status !== 'available';
  const downloaded = isModelDownloaded(spec.key);
  const fits = device ? fitsDevice(spec, device) : true;
  const ready = active && model.status === 'ready';
  const loading = active && model.status === 'loading';
  const failed = active && model.status === 'error';
  const cpuOnly = device ? !device.webgpu : false;
  const bytes = downloadBytesFor(spec, device?.webgpu ?? true, device?.shaderF16 ?? true);
  const gpuOnly = !spec.builds.some((b) => b.device === 'wasm');

  const use = async () => {
    setBusyError(null);
    try {
      await aiWorkerClient.switchChatModel(spec.key);
      if (aiWorkerClient.getState().status === 'idle') await aiWorkerClient.start();
    } catch (err) {
      setBusyError(err instanceof Error ? err.message : String(err));
    }
  };
  const remove = async () => {
    if (!window.confirm(`Remove ${spec.label} from this device? You can download it again later.`)) return;
    await aiWorkerClient.removeModel(spec.key);
    setBusyError(null);
  };

  return (
    <div className={`rounded-2xl border p-4 space-y-3 ${comingSoon ? 'border-dashed border-slate-200 dark:border-slate-700 opacity-80' : active ? 'border-accent-300 dark:border-accent-800' : 'border-slate-200 dark:border-slate-700'}`}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-semibold text-slate-900 dark:text-white">{spec.label}</h4>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-medium bg-accent-50 dark:bg-accent-950/60 text-accent-700 dark:text-accent-300">
              {spec.tier === 'quality' ? 'Quality' : 'Standard'}
              {comingSoon ? ' · coming soon' : active ? ' · in use' : ''}
            </span>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">{spec.description}</p>
          {spec.accuracy && <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">Measured: {spec.accuracy}</p>}
        </div>
        {comingSoon ? null : ready ? (
          <span className="flex items-center gap-1 text-sm font-medium text-emerald-700 dark:text-emerald-400 shrink-0">
            <CheckCircle2 className="w-4 h-4" />
            Ready
          </span>
        ) : loading ? (
          <span className="flex items-center gap-1.5 text-sm text-slate-600 dark:text-slate-300 shrink-0">
            <Loader2 className="w-4 h-4 animate-spin" />
            {model.progressPct}%
          </span>
        ) : (
          <button
            type="button"
            onClick={use}
            className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold shrink-0 cursor-pointer ${
              fits && !cpuOnly
                ? 'bg-accent-600 hover:bg-accent-700 text-white'
                : 'border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {failed ? <RotateCcw className="w-4 h-4" /> : <Download className="w-4 h-4" />}
            {failed ? 'Retry' : downloaded ? `Use ${spec.label}` : fits && !cpuOnly ? 'Download' : 'Download anyway'}
          </button>
        )}
      </div>

      <dl className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
        <div>
          <dt className="text-slate-400">Download</dt>
          <dd className="text-slate-700 dark:text-slate-200">
            ≈ {formatGb(bytes)}{downloaded ? ', already on this device' : ', one time'}
            {downloaded ? '' : check(device?.storageFreeGb == null ? null : device.storageFreeGb >= (bytes / 1e9) * 1.3)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">{gpuOnly ? 'Needs' : 'Best on'}</dt>
          <dd className="text-slate-700 dark:text-slate-200">
            {gpuOnly ? 'WebGPU with fp16 support' : 'Chrome, Edge or Safari 26+ (WebGPU)'}
            {check(device ? (gpuOnly ? device.webgpu && device.shaderF16 : device.webgpu) : null)}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Memory</dt>
          <dd className="text-slate-700 dark:text-slate-200">
            {spec.minMemoryGb >= 16 ? '16 GB RAM recommended' : '8 GB RAM recommended'}
            {check(device?.memoryGb == null ? null : device.memoryGb >= Math.min(spec.minMemoryGb, 8))}
          </dd>
        </div>
      </dl>

      {loading && (
        <div role="status" aria-live="polite">
          <div className="flex justify-between text-xs text-slate-500 mb-1">
            <span className="truncate">{model.stageMessage}</span>
            {model.totalBytes > 0 && (
              <span className="tabular-nums shrink-0">
                {toMB(model.loadedBytes)} / {toMB(model.totalBytes)} MB
              </span>
            )}
          </div>
          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div className="h-full rounded-full bg-accent-500 transition-all" style={{ width: `${model.progressPct}%` }} />
          </div>
        </div>
      )}
      {ready && model.device && (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Running on {model.device === 'webgpu' ? 'your graphics chip (WebGPU)' : 'the CPU (WASM)'} · {model.dtype}
        </p>
      )}
      {(failed || busyError) && (
        <p className="flex items-start gap-1.5 text-xs text-rose-600 dark:text-rose-400" role="alert">
          <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
          {busyError ?? model.errorMessage}
        </p>
      )}
      {downloaded && !comingSoon && !loading && (
        <button type="button" onClick={remove} className="text-xs text-slate-500 hover:text-rose-600 underline cursor-pointer">
          Remove from this device
        </button>
      )}
    </div>
  );
};

export const ModelsModal: React.FC<ModelsModalProps> = ({ open, onClose }) => {
  const model = useModelState();
  const device = useDeviceReport();


  return (
    <Dialog open={open} onClose={onClose} title="Models" wide>
      <div className="p-6 space-y-6">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Avatar Network runs AI models inside your browser. They download once from Hugging Face, stay cached on this device, and
          never send your notes anywhere.
        </p>

        <section aria-label="This device">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400 mb-2">This device</h3>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <Stat
              icon={<MonitorSmartphone className="w-4 h-4" />}
              label="Graphics (WebGPU)"
              value={!device ? 'Checking…' : device.webgpu ? 'Available' : 'Not available'}
              ok={device?.webgpu}
            />
            <Stat icon={<Cpu className="w-4 h-4" />} label="CPU cores" value={device?.cores ? String(device.cores) : 'Unknown'} />
            <Stat
              icon={<MemoryStick className="w-4 h-4" />}
              label="Memory"
              value={device?.memoryGb ? `${device.memoryGb >= 8 ? '8+ ' : `${device.memoryGb} `}GB` : 'Not reported'}
              ok={device?.memoryGb == null ? null : device.memoryGb >= MIN_MEMORY_GB}
            />
            <Stat
              icon={<HardDrive className="w-4 h-4" />}
              label="Space for this site"
              value={device?.storageFreeGb != null ? `${device.storageFreeGb} GB` : 'Not reported'}
              ok={device?.storageFreeGb == null ? null : device.storageFreeGb >= MIN_FREE_STORAGE_GB}
            />
          </div>
          {device && (
            <p
              className={`mt-2 text-xs ${device.tier === 'ready' ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-300'}`}
            >
              {device.tier === 'ready'
                ? `This device can run ${model.chatLabel} on its graphics chip.`
                : device.tier === 'slow'
                  ? `${device.reason} It works, but answers take about a minute each. Chrome or Edge on a laptop with a graphics chip, or Safari 26+ on a Mac, is much faster.`
                  : `${device.reason} Avatar Network’s AI needs a laptop or desktop with Chrome, Edge or Safari.`}
            </p>
          )}
        </section>

        <section aria-label="Supported models" className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-400">Supported models</h3>
          {CHAT_MODELS.map((m) => (
            <ModelCard key={m.key} spec={m} model={model} device={device} />
          ))}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Every model downloads with {EMBEDDING_MODEL.label}, the search model that finds passages in your notes ({toMB(EMBEDDING_MODEL.bytes)} MB, shared).
          </p>
        </section>

        <p className="text-xs text-slate-500 dark:text-slate-400">
          Files are stored for this website only. <a href="privacy.html" className="underline hover:text-slate-700 dark:hover:text-slate-200">How your data is handled</a>
        </p>
      </div>
    </Dialog>
  );
};
