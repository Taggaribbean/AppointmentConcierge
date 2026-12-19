// Studio AI — slot banner pubblicitario (versione gratuita).
// Spazio riservato ai banner da cui il titolare della piattaforma guadagna:
// l'account in piano "free" vede il placeholder, l'account con upgrade
// "no_ads" non vede nulla. Niente ad-network reale: solo infrastruttura
// predisposta (formati standard 728x90 leaderboard / 300x250 rettangolo).
export type StudioAdFormat = "leaderboard" | "rectangle";

const FORMAT_CLS: Record<StudioAdFormat, string> = {
  leaderboard: "mx-auto aspect-[728/90] w-full max-w-[728px]",
  rectangle: "mx-auto aspect-[300/250] w-full max-w-[300px]",
};

const FORMAT_LABEL: Record<StudioAdFormat, string> = {
  leaderboard: "728 × 90",
  rectangle: "300 × 250",
};

export function StudioAdSlot({ format = "leaderboard" }: { format?: StudioAdFormat }) {
  return (
    <div
      data-testid="studio-ad-slot"
      data-ad-format={format}
      role="complementary"
      aria-label="Spazio pubblicitario"
      className={`${FORMAT_CLS[format]} flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 py-3 text-center`}
    >
      <span className="text-[11px] font-semibold uppercase tracking-widest text-slate-400">
        Pubblicità — il tuo banner qui
      </span>
      <span className="text-xs text-slate-400">Formato {FORMAT_LABEL[format]}</span>
    </div>
  );
}
