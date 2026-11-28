import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Check, Crown, KeyRound, Loader2, Lock, ShieldCheck } from "lucide-react";
import { Seo } from "../components/layout/Seo";
import { Alert, Badge, Button } from "../components/ui/primitives";
import { pageMeta } from "../content/site";
import {
  ApiError,
  PACK_PRODUCTS,
  PRO,
  claim,
  describeLicense,
  downloadPack,
  forgetLicense,
  formatPrice,
  licensePacks,
  paymentsStatus,
  rememberLicense,
  restoreByEmail,
  startCheckout,
  storedLicenses,
  type PackTemplate,
  type StoredLicense,
} from "../lib/purchases";
import { normalizeLicense } from "./licenseFormat";
import { setEditorStart } from "../features/start/session";
import { inputClass } from "../components/ui/primitives";

// ------------------------------------------------------------ /premium
export function Premium() {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const canceled = new URLSearchParams(useLocation().search).has("canceled");

  useEffect(() => {
    void paymentsStatus().then(setEnabled);
  }, []);

  async function buy(id: string) {
    setBusy(id);
    setError(null);
    try {
      window.location.assign(await startCheckout(id));
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      <Seo {...pageMeta("/premium")} path="/premium" />
      <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Premium packs &amp; Pro</h1>
      <p className="mt-3 max-w-3xl text-muted-strong">
        Everything in PDFQuick Forms is free. If you'd like a head start, premium packs add ready-made, fully editable forms, and Pro adds time-saving tools. Everything here is a{" "}
        <strong>one-time purchase</strong> — no subscription, no account, no recurring charge.
      </p>
      {canceled && (
        <div className="mt-6">
          <Alert tone="info">Checkout was canceled. You weren't charged.</Alert>
        </div>
      )}
      {error && (
        <div className="mt-6">
          <Alert tone="error">{error}</Alert>
        </div>
      )}
      {PRO && (
        <section aria-labelledby="p-pro" className="mt-8 rounded-2xl border-2 border-primary bg-primary-soft/40 p-6 shadow-card sm:p-8" data-testid="pro-card">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h2 id="p-pro" className="flex items-center gap-2 text-2xl font-extrabold text-ink">
              <Crown className="h-6 w-6 text-primary" aria-hidden /> {PRO.name}
            </h2>
            <Badge tone="blue">Best value · Lifetime</Badge>
          </div>
          <p className="mt-2 max-w-2xl text-muted-strong">{PRO.description}</p>
          <div className="mt-5 grid gap-6 md:grid-cols-[1fr_auto] md:items-end">
            <ul className="space-y-1.5 text-sm text-ink" aria-label="Included in Pro">
              {PRO.includes?.map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> {t}
                </li>
              ))}
            </ul>
            <div className="md:w-72">
              <p className="text-4xl font-extrabold text-ink" data-testid="price">
                {formatPrice(PRO.amount, PRO.currency)}
              </p>
              <p className="text-xs text-muted-strong">
                Once, for life. The packs alone are {formatPrice(PACK_PRODUCTS.reduce((n, p) => n + p.amount, 0), PRO.currency)}. Any sales tax or VAT is added at checkout.
              </p>
              <Button size="lg" className="mt-3 w-full" disabled={!enabled || busy !== null} onClick={() => void buy(PRO!.id)} data-testid={`buy-${PRO.id}`}>
                {busy === PRO.id ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Crown className="h-5 w-5" aria-hidden />}
                {enabled === false ? "Purchases aren't available yet" : `Get Pro for ${formatPrice(PRO.amount, PRO.currency)}`}
              </Button>
            </div>
          </div>
        </section>
      )}
      <h2 className="mt-12 text-xl font-bold text-ink">Or buy a single pack</h2>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        {PACK_PRODUCTS.map((p) => (
          <section key={p.id} aria-labelledby={`p-${p.id}`} className="flex flex-col rounded-2xl border border-line bg-surface p-6 shadow-card">
            <div className="flex items-start justify-between gap-3">
              <h3 id={`p-${p.id}`} className="text-xl font-bold text-ink">
                {p.name}
              </h3>
              <Badge tone="blue">One-time</Badge>
            </div>
            <p className="mt-2 text-sm text-muted-strong">{p.description}</p>
            <p className="mt-4 text-3xl font-extrabold text-ink" data-testid="price">
              {formatPrice(p.amount, p.currency)}
            </p>
            <p className="text-xs text-muted-strong">Paid once. Any sales tax or VAT is added at checkout; you may pay in your local currency.</p>
            <ul className="mt-5 space-y-1.5 text-sm text-ink" aria-label="Included templates">
              {p.includes?.map((t) => (
                <li key={t} className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden /> {t}
                </li>
              ))}
            </ul>
            <div className="mt-auto pt-6">
              <Button size="lg" className="w-full" disabled={!enabled || busy !== null} onClick={() => void buy(p.id)} data-testid={`buy-${p.id}`}>
                {busy === p.id ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> : <Lock className="h-5 w-5" aria-hidden />}
                {enabled === false ? "Purchases aren't available yet" : `Buy for ${formatPrice(p.amount, p.currency)}`}
              </Button>
              <p className="mt-2 text-center text-xs text-muted-strong">Secure checkout by Stripe. We never see your card details.</p>
            </div>
          </section>
        ))}
      </div>
      <div className="mt-10 grid gap-4 text-sm text-muted-strong md:grid-cols-3">
        <p className="flex gap-2">
          <ShieldCheck className="h-5 w-5 shrink-0 text-success" aria-hidden /> Your PDFs stay on your device. Buying a pack doesn't change that.
        </p>
        <p className="flex gap-2">
          <KeyRound className="h-5 w-5 shrink-0 text-primary" aria-hidden /> After paying you get a license key. Keep it — it's how you get your templates again on another device.
        </p>
        <p>
          Already bought? <Link to="/purchases" className="font-semibold text-primary underline">Open your purchases</Link>
        </p>
      </div>
    </div>
  );
}

// ------------------------------------------------------------ /thank-you (also served at /purchase/success)
type ThanksState =
  | { kind: "loading" }
  | { kind: "pending" }
  | { kind: "no-session" }
  | { kind: "done"; lic: StoredLicense; receiptUrl: string | null }
  | { kind: "error"; message: string };

export function PurchaseSuccess() {
  const sessionId = new URLSearchParams(useLocation().search).get("session_id") ?? "";
  const [state, setState] = useState<ThanksState>(() => (sessionId ? { kind: "loading" } : { kind: "no-session" }));
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    (async () => {
      for (let attempt = 0; attempt < 10 && !cancelled; attempt++) {
        try {
          const r = await claim(sessionId);
          if (r.status === "paid") {
            const lic = { key: r.licenseKey, productId: r.productId, productName: r.productName, packId: r.packId, pro: r.pro, packs: r.packs, addedAt: Date.now() };
            rememberLicense(lic);
            if (!cancelled) setState({ kind: "done", lic, receiptUrl: r.receiptUrl });
            return;
          }
          if (!cancelled) setState({ kind: "pending" });
        } catch (e) {
          if (!cancelled) setState({ kind: "error", message: (e as Error).message });
          return;
        }
        await new Promise((r) => setTimeout(r, 2500));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  const primaryBtn = "inline-flex h-11 items-center rounded-xl bg-primary px-5 font-semibold text-white hover:bg-primary-hover";
  const secondaryBtn = "inline-flex h-11 items-center rounded-xl border border-line bg-surface px-5 font-semibold text-ink hover:bg-slate-50";

  return (
    <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
      <Seo title="Thank you for your purchase | PDFQuick Forms" description="Your purchase is confirmed." path="/thank-you" />

      {state.kind === "loading" && (
        <p className="flex items-center gap-2 text-muted-strong" role="status">
          <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> Confirming your payment…
        </p>
      )}

      {state.kind === "pending" && (
        <div className="space-y-4">
          <h1 className="text-3xl font-extrabold tracking-tight text-ink">Thank you for your order!</h1>
          <Alert tone="info" title="Your payment is still processing">
            Some payment methods take a little while to confirm. Keep this page open, or come back to this link later. Your license key appears here as soon as the payment clears.
          </Alert>
        </div>
      )}

      {state.kind === "error" && (
        <div className="space-y-4">
          <Alert tone="error" title="We couldn't confirm this purchase">{state.message}</Alert>
          <p className="text-sm text-muted-strong">
            If you were charged, your purchase is safe. Recover your key by email on{" "}
            <Link to="/purchases" className="font-semibold text-primary underline">Your purchases</Link>, or{" "}
            <Link to="/contact" className="font-semibold text-primary underline">contact us</Link>.
          </p>
        </div>
      )}

      {state.kind === "no-session" && (
        <div className="space-y-6 text-center">
          <ThanksBadge />
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Thank you for supporting PDFQuick Forms!</h1>
          <p className="text-muted-strong">Your purchases are saved in this browser. Open them any time, or recover a key with the email you used at checkout.</p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/purchases" className={primaryBtn}>Open my purchases</Link>
            <Link to="/create-fillable-pdf" className={secondaryBtn}>Create a form</Link>
          </div>
        </div>
      )}

      {state.kind === "done" && (
        <div className="space-y-8">
          <div className="text-center">
            <ThanksBadge />
            <h1 className="mt-4 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">Thank you for your purchase!</h1>
            <p className="mt-2 text-muted-strong">
              Your <strong className="text-ink">{state.lic.productName}</strong> is unlocked and ready to use{state.lic.pro ? " in this browser" : ""}. Stripe emails your receipt.
            </p>
          </div>

          <div className="rounded-2xl border border-line bg-surface p-5 shadow-card">
            <p className="flex items-center gap-2 text-sm font-semibold text-ink">
              <KeyRound className="h-4 w-4 text-primary" aria-hidden /> Your license key
            </p>
            <p className="mt-2 break-all rounded-lg bg-slate-50 p-3 font-mono text-lg font-bold tracking-wider text-ink" data-testid="license-key">
              {state.lic.key}
            </p>
            <p className="mt-2 text-xs text-muted-strong">It's saved in this browser. Copy it somewhere safe to use your templates on another device.</p>
            <Button
              variant="secondary"
              size="sm"
              className="mt-3"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(state.lic.key);
                  setCopied(true);
                } catch {
                  /* clipboard blocked: key is visible to copy manually */
                }
              }}
            >
              {copied ? "Copied!" : "Copy key"}
            </Button>
          </div>

          <div>
            <h2 className="text-lg font-bold text-ink">What's next</h2>
            <ol className="mt-3 space-y-3">
              {(state.lic.pro
                ? [
                    ["Open every pack", "All premium packs are under Your purchases. Pick any template to open it in the editor."],
                    ["Use the Pro tools", "Batch fill is in the Fill tool. Your brand (logo, name, color) is in the editor's Add panel. Ads are off."],
                    ["On another device?", "Add your license key under Your purchases there to turn Pro on."],
                  ]
                : [
                ["Open your templates", "Find the pack under Your purchases and click Show templates."],
                ["Make it yours", "Pick a template to open it in the editor, then change fields, labels and layout."],
                ["Download and share", "Download a fillable PDF that people can complete in most PDF readers."],
              ]).map(([t, d], i) => (
                <li key={t} className="flex gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">{i + 1}</span>
                  <span>
                    <span className="block font-semibold text-ink">{t}</span>
                    <span className="block text-sm text-muted-strong">{d}</span>
                  </span>
                </li>
              ))}
            </ol>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link to="/purchases" className={primaryBtn}>Open my templates</Link>
            {state.receiptUrl && (
              <a href={state.receiptUrl} target="_blank" rel="noopener noreferrer" className={secondaryBtn}>
                View receipt
              </a>
            )}
          </div>

          <p className="flex items-start gap-2 border-t border-line pt-6 text-sm text-muted-strong">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" aria-hidden />
            <span>
              One-time purchase: you won't be charged again. Questions, or want a refund within 14 days?{" "}
              <Link to="/contact" className="font-semibold text-primary underline">Contact us</Link>.
            </span>
          </p>
        </div>
      )}
    </div>
  );
}

function ThanksBadge() {
  return (
    <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
      <Check className="h-8 w-8" strokeWidth={3} aria-hidden />
    </span>
  );
}

// ------------------------------------------------------------ /purchases
export function Purchases() {
  const navigate = useNavigate();
  const [licenses, setLicenses] = useState<StoredLicense[]>(() => storedLicenses());
  const [keyInput, setKeyInput] = useState("");
  const [email, setEmail] = useState("");
  const [msg, setMsg] = useState<{ tone: "error" | "success" | "info"; text: string } | null>(null);
  const [packs, setPacks] = useState<Record<string, PackTemplate[]>>({});
  const [busy, setBusy] = useState<string | null>(null);

  async function addKey() {
    const key = normalizeLicense(keyInput);
    if (!key) return setMsg({ tone: "error", text: "That doesn't look like a license key (PQF-XXXXX-XXXXX-XXXXX-XXXXX)." });
    setBusy("add");
    try {
      const d = await describeLicense(key);
      rememberLicense({ key, productId: d.productId, productName: d.productName, packId: d.packId, pro: d.pro, packs: d.packs, addedAt: Date.now() });
      setLicenses(storedLicenses());
      setKeyInput("");
      setMsg({ tone: "success", text: `Added ${d.productName}.` });
    } catch (e) {
      setMsg({ tone: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function open(l: StoredLicense, packId: string) {
    const id = `${l.key}:${packId}`;
    setBusy(id);
    setMsg(null);
    try {
      const p = await downloadPack(packId, l.key);
      setPacks((x) => ({ ...x, [id]: p.templates }));
    } catch (e) {
      setMsg({ tone: "error", text: e instanceof ApiError && e.status === 403 ? e.message : (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <Seo title="Your purchases | PDFQuick Forms" description="Your premium template packs." path="/purchases" />
      <h1 className="text-3xl font-extrabold tracking-tight text-ink">Your purchases</h1>
      <p className="mt-2 text-muted-strong">Premium packs and Pro you've bought, saved in this browser. No account needed.</p>
      {msg && (
        <div className="mt-4">
          <Alert tone={msg.tone}>{msg.text}</Alert>
        </div>
      )}

      <ul className="mt-6 space-y-4">
        {licenses.length === 0 && <li className="rounded-2xl border border-dashed border-line p-5 text-sm text-muted-strong">No purchases in this browser yet.</li>}
        {licenses.map((l) => (
          <li key={l.key} className="rounded-2xl border border-line bg-surface p-5 shadow-card" data-testid="license-row">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="font-semibold text-ink">{l.productName}</p>
                <p className="font-mono text-xs text-muted-strong">{l.key}</p>
              </div>
              <div className="flex gap-2">
                {!l.pro && l.packId && (
                  <Button size="sm" onClick={() => void open(l, l.packId!)} disabled={busy !== null}>
                    {busy === `${l.key}:${l.packId}` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null} Show templates
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (!window.confirm("Remove this license from this browser? Keep a copy of the key if you want to use it again.")) return;
                    forgetLicense(l.key);
                    setLicenses(storedLicenses());
                  }}
                >
                  Remove
                </Button>
              </div>
            </div>
            {l.pro && (
              <div className="mt-3">
                <p className="text-sm text-muted-strong">Pro is on in this browser: batch fill, your brand, no ads, and every pack:</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {licensePacks(l).map((packId) => (
                    <Button key={packId} size="sm" variant="secondary" onClick={() => void open(l, packId)} disabled={busy !== null} data-testid={`open-${packId}`}>
                      {busy === `${l.key}:${packId}` ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                      {PACK_PRODUCTS.find((p) => p.packId === packId)?.name ?? packId}
                    </Button>
                  ))}
                </div>
              </div>
            )}
            {licensePacks(l).filter((packId) => packs[`${l.key}:${packId}`]).map((packId) => (
              <ul key={packId} className="mt-4 grid gap-2 sm:grid-cols-2" aria-label={`${PACK_PRODUCTS.find((p) => p.packId === packId)?.name ?? l.productName} templates`}>
                {packs[`${l.key}:${packId}`]!.map((t) => (
                  <li key={t.id}>
                    <button
                      type="button"
                      className="h-full w-full rounded-xl border border-line p-3 text-left hover:border-primary/40 hover:bg-primary-soft"
                      onClick={() => {
                        setEditorStart({ kind: "templateData", title: t.title, pages: t.pages, elements: t.elements });
                        navigate("/editor");
                      }}
                    >
                      <span className="block text-sm font-semibold text-ink">{t.title}</span>
                      <span className="block text-xs text-muted-strong">{t.description}</span>
                    </button>
                  </li>
                ))}
              </ul>
            ))}
          </li>
        ))}
      </ul>

      <section className="mt-10 rounded-2xl border border-line bg-surface p-5" aria-labelledby="add-key">
        <h2 id="add-key" className="font-bold text-ink">Add a license key</h2>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="lic" className="sr-only">License key</label>
          <input id="lic" className={`${inputClass} font-mono`} placeholder="PQF-XXXXX-XXXXX-XXXXX-XXXXX" value={keyInput} onChange={(e) => setKeyInput(e.target.value)} />
          <Button onClick={() => void addKey()} disabled={busy !== null}>Add</Button>
        </div>
      </section>

      <section className="mt-6 rounded-2xl border border-line bg-surface p-5" aria-labelledby="restore">
        <h2 id="restore" className="font-bold text-ink">Lost your key?</h2>
        <p className="mt-1 text-sm text-muted-strong">Enter the email you used at checkout and we'll send your license keys.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <label htmlFor="restore-email" className="sr-only">Email</label>
          <input id="restore-email" type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
          <Button
            variant="secondary"
            disabled={busy !== null || !email}
            onClick={async () => {
              setBusy("restore");
              try {
                setMsg({ tone: "success", text: (await restoreByEmail(email)).message });
              } catch (e) {
                setMsg({ tone: "error", text: (e as Error).message });
              } finally {
                setBusy(null);
              }
            }}
          >
            Email my keys
          </Button>
        </div>
      </section>
    </div>
  );
}
