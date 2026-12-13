import React, { useState } from 'react';
import { CustomCheckbox } from './Controls';
import { IconCheck, IconClose, IconCopy, IconImport, IconPlay } from './Icons';

export type McpStartupPref = 'always' | 'never' | null;

interface McpModalProps {
  isStartupPrompt: boolean;
  mcpEnabled: boolean;
  serverAvailable: boolean;
  opencodeInstalled: boolean;
  httpUrl: string;
  cliPath: string;
  startupPref: McpStartupPref;
  onStartMcp: (remember: boolean) => Promise<void>;
  onStopMcp: (remember: boolean) => Promise<void>;
  onInstallOpencode: () => Promise<{ ok: boolean; error?: string }>;
  onResetPref: () => void;
  onClose: () => void;
}

export const McpModal: React.FC<McpModalProps> = ({
  isStartupPrompt,
  mcpEnabled,
  serverAvailable,
  opencodeInstalled,
  httpUrl,
  cliPath,
  startupPref,
  onStartMcp,
  onStopMcp,
  onInstallOpencode,
  onResetPref,
  onClose,
}) => {
  const [remember, setRemember] = useState(startupPref !== null);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [installDone, setInstallDone] = useState(false);
  const [installError, setInstallError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const resolvedCli = cliPath || 'dist-mcp/cli.js';
  const resolvedUrl = httpUrl || `${window.location.origin}/mcp`;
  const baseServerUrl = resolvedUrl.replace(/\/mcp$/, '');

  const installPrompt = `Install and enable the VectorFlow MCP server in my OpenCode config (~/.config/opencode/opencode.json or opencode.json):
- Server name: "vectorflow"
- Type: "local"
- Command: ["node", "${resolvedCli}"]
- Environment: { "VECTORFLOW_URL": "${baseServerUrl}" }
(Alternatively, if using remote HTTP MCP: type "remote", url "${resolvedUrl}")
After adding it to mcp.servers (or mcp), connect to VectorFlow and confirm with get_document_overview.`;

  const handleCopyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(installPrompt);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    } catch {
      // Fallback if clipboard API is unavailable
      const ta = document.createElement('textarea');
      ta.value = installPrompt;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedPrompt(true);
      setTimeout(() => setCopiedPrompt(false), 2000);
    }
  };

  const handlePrimary = async () => {
    setBusy(true);
    try {
      await onStartMcp(remember);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const handleSecondary = async () => {
    setBusy(true);
    try {
      await onStopMcp(remember);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  const installLabel = opencodeInstalled ? 'Reinstall to OpenCode' : 'Install to OpenCode';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-[32rem] rounded-[1.25rem] border border-[var(--border-hairline)] bg-[var(--bg-panel)] bg-clip-padding shadow-[var(--shadow-float)] overflow-hidden text-[var(--text-primary)]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Titlebar — text only on left, close button on right */}
        <div className="h-12 px-5 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <span className="text-[1.1667rem] font-semibold text-[var(--text-primary)]">
            {isStartupPrompt ? 'Start VectorFlow MCP?' : 'VectorFlow MCP Connection'}
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 rounded-[0.4167em] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] transition-colors"
          >
            <IconClose />
          </button>
        </div>

        {/* Body */}
        <div className="px-5 divide-y divide-[var(--border-hairline)]">
          {/* Bridge Status */}
          <div className="py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="text-[1rem] font-medium text-[var(--text-primary)]">
                Live OpenCode Bridge
              </div>
              <div className="text-[0.9167rem] text-[var(--text-secondary)] mt-0.5 leading-snug">
                Lets OpenCode read and edit your open document in real time.
              </div>
            </div>
            <span
              className={`shrink-0 min-w-[5.75rem] min-h-[27.55px] justify-center inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.9167rem] font-medium ${
                mcpEnabled
                  ? 'bg-emerald-500/12 text-emerald-500'
                  : 'bg-[var(--bg-hover)] text-[var(--text-secondary)]'
              }`}
            >
              <span
                className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                  mcpEnabled ? 'bg-emerald-500' : 'bg-[var(--text-muted)]'
                }`}
              />
              <span className="[text-box:trim-both_cap_alphabetic]">{mcpEnabled ? 'Running' : 'Stopped'}</span>
            </span>
          </div>

          {/* Install in OpenCode */}
          <div className="py-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[1rem] font-medium text-[var(--text-primary)]">
                OpenCode Setup
              </span>
              <span
                className={`text-[0.9167rem] text-emerald-500 transition-opacity ${
                  opencodeInstalled ? 'opacity-100' : 'opacity-0 pointer-events-none'
                }`}
                aria-hidden={!opencodeInstalled}
              >
                Configured in opencode.json
              </span>
            </div>
            <p className="text-[0.9167rem] text-[var(--text-secondary)] leading-snug m-0">
              {serverAvailable
                ? 'Install into your local OpenCode config, or copy the setup prompt.'
                : 'Paste this prompt into OpenCode to install and connect the VectorFlow MCP server.'}
            </p>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              {serverAvailable && (
                <button
                  type="button"
                  disabled={installing}
                  onClick={async () => {
                    setInstalling(true);
                    setInstallError(null);
                    try {
                      const res = await onInstallOpencode();
                      if (res.ok) {
                        setInstallDone(true);
                        setTimeout(() => setInstallDone(false), 2500);
                      } else {
                        setInstallError(res.error || 'Failed to install');
                      }
                    } finally {
                      setInstalling(false);
                    }
                  }}
                  className={`h-8 ${installDone ? 'pl-[9px]' : 'pl-2.5'} pr-3 rounded-[0.5em] inline-flex items-center gap-1.5 bg-[var(--bg-surface)] hover:bg-[var(--bg-hover)] border border-[var(--border-hairline)] text-[var(--text-primary)] text-[1rem] font-medium transition-colors disabled:opacity-50`}
                >
                  {installDone ? <IconCheck /> : <IconImport />}
                  <span className="inline-grid items-center justify-items-start">
                    <span className="col-start-1 row-start-1 invisible [text-box:trim-both_cap_alphabetic]" aria-hidden="true">
                      {installLabel}
                    </span>
                    <span className="col-start-1 row-start-1 [text-box:trim-both_cap_alphabetic]">
                      {installing
                        ? 'Installing...'
                        : installDone
                          ? 'Installed!'
                          : installLabel}
                    </span>
                  </span>
                </button>
              )}
              <button
                type="button"
                onClick={handleCopyPrompt}
                className={`h-8 ${copiedPrompt ? 'pl-[9px]' : 'pl-2.5'} pr-3 rounded-[0.5em] inline-flex items-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-[1rem] font-medium transition-colors`}
              >
                {copiedPrompt ? <IconCheck /> : <IconCopy />}
                <span className="inline-grid items-center justify-items-start">
                  <span className="col-start-1 row-start-1 invisible [text-box:trim-both_cap_alphabetic]" aria-hidden="true">
                    Copy Prompt
                  </span>
                  <span className="col-start-1 row-start-1 [text-box:trim-both_cap_alphabetic]">
                    {copiedPrompt ? 'Copied!' : 'Copy Prompt'}
                  </span>
                </span>
              </button>
            </div>
            {installError && (
              <div className="text-[0.9167rem] text-red-500">{installError}</div>
            )}
          </div>

          {/* Remember my choice */}
          <div className="py-3.5 flex items-center justify-between gap-2">
            <CustomCheckbox
              checked={remember}
              onChange={setRemember}
              label="Remember my choice on startup"
            />
            {startupPref !== null && (
              <button
                type="button"
                onClick={() => {
                  onResetPref();
                  setRemember(false);
                }}
                className="inline-flex items-center min-h-[1.222rem] text-[0.9167rem] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition-colors [text-box:trim-both_cap_alphabetic]"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[var(--border-hairline)] flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy}
            onClick={handleSecondary}
            className="h-8 px-3 rounded-[0.5em] inline-flex items-center justify-center gap-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] text-[1rem] font-medium transition-colors disabled:opacity-50"
          >
            <span className="[text-box:trim-both_cap_alphabetic]">{mcpEnabled ? 'Stop MCP' : 'Not Now'}</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handlePrimary}
            className={`h-8 ${mcpEnabled ? 'pl-[11px]' : 'pl-[9px]'} pr-3.5 rounded-[0.5em] inline-flex items-center justify-center gap-1.5 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white text-[1rem] font-medium transition-colors disabled:opacity-50`}
          >
            {mcpEnabled ? <IconCheck /> : <IconPlay />}
            <span className="[text-box:trim-both_cap_alphabetic]">{mcpEnabled ? 'Keep Running' : 'Start MCP'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
