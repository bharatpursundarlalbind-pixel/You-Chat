import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  Package,
  Smartphone,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandMark } from '../components/BrandMark';
import { PWAInstallButton } from '../components/PWAInstallButton';
import { useTheme } from '../contexts/ThemeContext';
import { useToast } from '../contexts/ToastContext';

export function ApkBuilderPage() {
  const { theme, toggleTheme } = useTheme();
  const { showToast } = useToast();

  const defaultUrl =
    typeof window !== 'undefined' ? window.location.origin : 'https://your-app.vercel.app';
  const [siteUrl, setSiteUrl] = useState(defaultUrl);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);

  const normalizedUrl = useMemo(() => {
    const trimmed = siteUrl.trim().replace(/\/+$/, '');
    if (!trimmed) return defaultUrl;
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed;
    return `https://${trimmed}`;
  }, [siteUrl, defaultUrl]);

  const parsedHost = useMemo(() => {
    try {
      return new URL(normalizedUrl).host;
    } catch {
      return 'your-app.vercel.app';
    }
  }, [normalizedUrl]);

  const isPrivatePreviewUrl =
    normalizedUrl.includes('ais-dev-') || normalizedUrl.includes('localhost');

  const bubblewrapCommand = useMemo(
    () =>
      `npx @bubblewrap/cli init --manifest="${normalizedUrl}/manifest.webmanifest" && npx @bubblewrap/cli build`,
    [normalizedUrl],
  );

  const twaManifestJson = useMemo(
    () =>
      JSON.stringify(
        {
          packageId: 'com.sundarlalbind.youchat',
          host: parsedHost,
          name: 'YOU CHAT',
          launcherName: 'YOU CHAT',
          display: 'standalone',
          themeColor: '#070B14',
          backgroundColor: '#070B14',
          startUrl: '/',
          iconUrl: `${normalizedUrl}/pwa-512x512.png`,
          maskableIconUrl: `${normalizedUrl}/pwa-maskable-512x512.png`,
          webManifestUrl: `${normalizedUrl}/manifest.webmanifest`,
          fallbackType: 'customtabs',
          orientation: 'portrait',
          appVersionName: '1.0.0',
          appVersionCode: 1,
        },
        null,
        2,
      ),
    [normalizedUrl, parsedHost],
  );

  const handleCopy = async (value: string, type: 'url' | 'cmd', msg: string) => {
    try {
      await navigator.clipboard.writeText(value);
      if (type === 'url') {
        setCopiedUrl(true);
        setTimeout(() => setCopiedUrl(false), 2000);
      } else {
        setCopiedCmd(true);
        setTimeout(() => setCopiedCmd(false), 2000);
      }
      showToast(msg, 'success');
    } catch {
      showToast('Copy failed. Please select and copy manually.', 'error');
    }
  };

  const handleDownloadManifestConfig = () => {
    const blob = new Blob([twaManifestJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'twa-manifest.json';
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast('Downloaded twa-manifest.json for YOU CHAT APK', 'success');
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-[#070B14] dark:text-slate-100 flex flex-col">
      <div className="bg-slate-950 border-b border-slate-800 px-4 py-2 text-center">
        <p className="text-xs sm:text-sm font-bold tracking-wide text-white">
          Owner - Sundar Lal Bind
        </p>
      </div>

      <header className="border-b border-slate-200 dark:border-slate-800/80 bg-white/95 dark:bg-[#070B14]/95 backdrop-blur sticky top-0 z-20">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <Link to="/" className="whitespace-nowrap shrink-0">
            <BrandMark size="sm" />
          </Link>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] text-xs font-medium text-slate-700 dark:text-slate-300"
            >
              {theme === 'dark' ? 'Light' : 'Dark'}
            </button>
            <Link
              to="/links"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              All Links
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        <div className="space-y-2">
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400">
            <Package className="w-4 h-4" />
            YOU CHAT ANDROID APK CONVERTER
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 dark:text-white">
            Convert YOU CHAT into an Android .APK File
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400 max-w-2xl">
            Android `.apk` packages are compiled using Trusted Web Activity (TWA) so Google Sign-In, Camera Photos, and Real-Time Chat work seamlessly inside the app.
          </p>
        </div>

        {/* Option 1: Direct Mobile Install */}
        <section className="rounded-2xl border border-emerald-500/30 bg-white dark:bg-[#0D1322] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Smartphone className="w-4 h-4 text-emerald-500" />
              01. Instant Mobile Install (Zero Build Needed)
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
              Install YOU CHAT directly on Android Chrome or iPhone Safari as a full-screen mobile app right now.
            </p>
          </div>
          <PWAInstallButton variant="primary" label="Install Mobile App" />
        </section>

        {/* Public Hosted URL Input */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-4">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white">
              02. Public Website URL for .APK Packaging
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Enter your public live URL (from Vercel, Netlify, or AI Studio Publish) to generate your APK config or build via PWABuilder / GitHub Actions.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <input
              type="url"
              value={siteUrl}
              onChange={(e) => setSiteUrl(e.target.value)}
              placeholder="https://your-youchat-app.vercel.app"
              className="flex-1 px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-[#0A0F1C] text-xs sm:text-sm font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              type="button"
              onClick={() => handleCopy(normalizedUrl, 'url', 'Public URL copied!')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0"
            >
              {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedUrl ? 'Copied URL' : 'Copy URL'}
            </button>
          </div>

          {isPrivatePreviewUrl && (
            <div className="p-3 rounded-xl border border-amber-500/40 bg-amber-500/10 text-xs text-amber-800 dark:text-amber-200">
              Note: Deploy to Vercel, Netlify, or click Publish in AI Studio first so your URL is publicly accessible without a developer login wall before packaging into an `.apk`.
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            {/* Method A: PWABuilder */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A0F1C] space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Method A: 1-Minute Online APK (PWABuilder)
                </h3>
                <ol className="text-xs text-slate-600 dark:text-slate-400 space-y-1.5">
                  <li>1. Copy your public URL above.</li>
                  <li>2. Open PWABuilder, paste your URL, and click Start.</li>
                  <li>3. Click Package For Stores &rarr; Android &rarr; Download APK.</li>
                </ol>
              </div>
              <a
                href="https://www.pwabuilder.com/"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-blue-600 hover:opacity-90 text-white text-xs font-semibold"
              >
                Open PWABuilder.com
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>

            {/* Method B: GitHub Actions / Bubblewrap */}
            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0A0F1C] space-y-3 flex flex-col justify-between">
              <div className="space-y-2">
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Method B: Auto-Build APK on GitHub (Free)
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  Push this project to GitHub, open the <strong>Actions</strong> tab, run <strong>Build Android APK (YOU CHAT)</strong> with your public URL, and download the signed `.apk` artifact.
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleDownloadManifestConfig}
                  className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1322] hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-800 dark:text-slate-100"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download twa-manifest.json
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* CLI Command */}
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1322] p-5 sm:p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <FileCode2 className="w-4 h-4 text-purple-500" />
              03. Terminal Command (If Building Locally with Node + Java)
            </h2>
            <button
              type="button"
              onClick={() => handleCopy(bubblewrapCommand, 'cmd', 'APK build command copied!')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              {copiedCmd ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedCmd ? 'Copied' : 'Copy Command'}
            </button>
          </div>
          <pre className="p-3.5 rounded-xl bg-slate-950 text-slate-100 text-xs font-mono overflow-x-auto">
            {bubblewrapCommand}
          </pre>
          <div className="pt-1 flex justify-end">
            <Link
              to="/register"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline"
            >
              Open YOU CHAT Registration
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </section>
      </main>
    </div>
  );
}
