import React, { useState } from 'react';
import { Check, Copy, Download, ExternalLink, Laptop, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'header' | 'lock';
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({ variant = 'header' }) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);
  const [copied, setCopied] = useState(false);

  if (isInstalled) return null;

  const isInIframe =
    typeof window !== 'undefined' &&
    (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

  const currentUrl = typeof window !== 'undefined' ? window.location.origin : '';

  const handleCopyUrl = async () => {
    if (!currentUrl) return;
    try {
      await navigator.clipboard.writeText(currentUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const handlePrimaryClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'lock' ? (
        <button
          type="button"
          onClick={handlePrimaryClick}
          className="w-full py-2 px-3 bg-[#171107] hover:bg-[#241A09] border border-[#FF9900]/70 hover:border-[#FFD400] text-[#FFD400] font-mono text-[11px] font-bold tracking-wider flex items-center justify-center gap-2 cursor-pointer transition-colors"
        >
          <Download className="w-3.5 h-3.5" />
          <span>{isInstallable ? 'INSTALL ON THIS PC' : 'INSTALL APP ON PC'}</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handlePrimaryClick}
          title="Install IRIDIUM663 Terminal on your PC or phone"
          className="bb-keycap flex items-center gap-1 px-2 py-1 bg-[#241604] border border-[#FF9900] hover:bg-[#FF9900] text-[#FFD400] hover:text-black font-mono text-[10px] font-bold rounded-xs cursor-pointer whitespace-nowrap shrink-0 transition-colors"
        >
          <Download className="w-3 h-3 shrink-0" />
          <span>INSTALL</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-[95] bg-black/75 flex items-center justify-center p-4"
          onClick={() => setShowGuide(false)}
        >
          <div
            className="w-full max-w-[460px] bg-[#07090D] border border-[#FF9900]/80 shadow-2xl p-5 font-mono text-[#E2E8F0]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#2B313C] pb-2.5 mb-3.5">
              <span className="text-[12px] font-bold text-[#FF9900] tracking-wider flex items-center gap-2">
                <Laptop className="w-4 h-4" />
                <span>INSTALL IRIDIUM663 ON YOUR PC</span>
              </span>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                aria-label="Close install instructions"
                className="text-[#94A3B8] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="text-[12px] font-sans text-[#CBD5E1] space-y-2 leading-relaxed list-decimal list-inside">
                <li>Tap the <strong>Share</strong> button in Safari.</li>
                <li>Select <strong>Add to Home Screen</strong>.</li>
                <li>Tap <strong>Add</strong> to launch full-screen.</li>
              </ol>
            ) : (
              <div className="space-y-3.5 text-[11.5px] font-sans text-[#CBD5E1] leading-relaxed">
                {isInIframe && (
                  <div className="p-2.5 bg-[#1C1406] border border-[#B45309] text-[#FDE047] text-[11px] leading-snug">
                    Browsers hide the one-click Install button while the app is inside a preview frame. Open this app in its own Chrome or Edge tab first to install it as a standalone desktop app.
                  </div>
                )}

                <div className="p-3 bg-[#0C1016] border border-[#2B313C] space-y-2">
                  <div className="font-mono text-[10.5px] font-bold text-[#FFD400]">
                    OPTION 1: DESKTOP APP WINDOW (CHROME / EDGE)
                  </div>
                  <ol className="list-decimal list-inside space-y-1 text-[11px]">
                    <li>Open the app URL in its own Chrome or Edge browser tab.</li>
                    <li>
                      Click the <strong>Install</strong> icon on the right side of the address bar, or open{' '}
                      <strong>Menu → Cast, save, and share → Install page as app</strong>.
                    </li>
                  </ol>
                  {currentUrl && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <a
                        href={currentUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#FF9900] hover:bg-[#FFAA22] text-black font-mono text-[10.5px] font-bold cursor-pointer"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>OPEN IN NEW TAB</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => void handleCopyUrl()}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 bg-[#151A22] hover:bg-[#1E242E] border border-[#3B4252] text-[#E2E8F0] font-mono text-[10.5px] font-bold cursor-pointer"
                      >
                        {copied ? <Check className="w-3 h-3 text-[#00D26A]" /> : <Copy className="w-3 h-3" />}
                        <span>{copied ? 'COPIED' : 'COPY URL'}</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="p-3 bg-[#0C1016] border border-[#2B313C] space-y-1.5">
                  <div className="font-mono text-[10.5px] font-bold text-[#38BDF8]">
                    OPTION 2: FULL LOCAL PC INSTALL (SOURCE + SCRIPTS)
                  </div>
                  <p className="text-[11px]">
                    Download or clone the project from your <strong>GitHub</strong> repository, then double-click{' '}
                    <span className="font-mono text-[#FFD400]">install-and-start-windows.bat</span> (Windows) or run{' '}
                    <span className="font-mono text-[#FFD400]">./install-and-start-mac-linux.sh</span> (Mac/Linux).
                  </p>
                </div>
              </div>
            )}

            <button
              type="button"
              onClick={() => setShowGuide(false)}
              className="mt-4 w-full py-2 bg-[#1E242E] hover:bg-[#2B313C] border border-[#3B4252] text-white font-bold text-[11px] cursor-pointer transition-colors"
            >
              CLOSE
            </button>
          </div>
        </div>
      )}
    </>
  );
};
