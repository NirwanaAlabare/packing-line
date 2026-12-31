import { useEffect, useState, type ReactNode } from "react";
import ColorDot from "../../../components/ui/ColorDot";
import {
  CartonGridSkeleton,
  Loading,
  Skeleton,
} from "../../../components/ui/Loading";
import FilterSegment from "../../../components/ui/FilterSegment";
import SearchInput from "../../../components/ui/SearchInput";
import { api } from "../../../lib/api";
import { cn, fmt, pct, sum } from "../../../lib/format";
import { shipDaysOf, shipLabel } from "../../../lib/ship";
import { colorHex } from "../../../store/packingStore";
import {
  CartonModal,
  type Ctn,
  type CtnState,
  type PlRow,
} from "../../leader/tabs/ProgressTab";
import { Scroll } from "../../leader/ui";
import { HPill } from "../ui";

type Ws = { ws: string; color: string; style: string };
type Po = {
  po: string;
  dest: string;
  tgl_shipment: string | null;
  order: number;
  packed: number;
  cartons: number;
  full_cartons: number;
  today: number;
  items: Ws[];
};

/** Pilihan yang ditampilkan: 1 PO, 1 WS · color, atau 1 style (bisa di beberapa PO). */
export type CtnSel = { k: "po" | "ws" | "st"; v: string };

const poKey = (p: { po: string; dest: string }) => `${p.po}\u0001${p.dest}`;
const wsKey = (w: { ws: string; color: string }) => `${w.ws}~${w.color}`;
const sd = (p: Po) => (p.tgl_shipment ? shipDaysOf(p.tgl_shipment) : 9999);
const notFull = (p: Po) => p.packed < p.order;
const KN = { po: "PO", ws: "WS", st: "Style" };
const KC = {
  po: ["#eef0fd", "#5b6be0"],
  ws: ["#e6f5ef", "#2f9e84"],
  st: ["#fff1dc", "#a86d14"],
};
const ERR =
  "shrink-0 rounded-[10px] border border-[#f2c7cc] bg-[#fff6f7] px-3 py-2 text-[12.5px] font-medium text-[#b84652]";

type Hit = CtnSel & { t: string; s: string; key: string };

/** Indeks cari: semua PO, WS · color, dan style dari PO aktif. */
function buildIndex(pos: Po[]): Hit[] {
  const ix: Hit[] = pos.map((p) => ({
    k: "po",
    v: poKey(p),
    t: "PO " + p.po,
    s: [`${p.items.length} WS`, p.dest].filter(Boolean).join(" · "),
    key: `${p.po} ${p.dest}`,
  }));
  const ws = new Map<string, { w: Ws; pos: string[] }>();
  const st = new Map<string, Set<string>>();
  pos.forEach((p) =>
    p.items.forEach((w) => {
      const k = wsKey(w);
      if (!ws.has(k)) ws.set(k, { w, pos: [] });
      ws.get(k)!.pos.push(p.po);
      if (w.style) {
        if (!st.has(w.style)) st.set(w.style, new Set());
        st.get(w.style)!.add(p.po);
      }
    }),
  );
  ws.forEach(({ w, pos: ps }, k) =>
    ix.push({
      k: "ws",
      v: k,
      t: "WS " + w.ws,
      s: `${w.color} · ${w.style} · PO ${ps.join(", ")}`,
      key: `${w.ws} ${w.color} ${ps.join(" ")}`,
    }),
  );
  st.forEach((ps, s) =>
    ix.push({ k: "st", v: s, t: "Style " + s, s: `${ps.size} PO`, key: s }),
  );
  return ix;
}

/** Kelompok yang ditampilkan: PO + WS · color yang disaring (null = semua). */
function groupsOf(sel: CtnSel | null, pos: Po[]): [Po, Set<string> | null][] {
  if (!sel) return [];
  if (sel.k === "po") {
    const p = pos.find((x) => poKey(x) === sel.v);
    return p ? [[p, null]] : [];
  }
  return pos
    .map(
      (p) =>
        [
          p,
          new Set(
            p.items
              .filter((w) =>
                sel.k === "ws" ? wsKey(w) === sel.v : w.style === sel.v,
              )
              .map(wsKey),
          ),
        ] as [Po, Set<string>],
    )
    .filter(([, s]) => s.size > 0);
}

/** Karton dari baris packing list (hanya yang berisi WS terpilih kalau ada filter). */
function cartonsOf(rows: PlRow[], ws: Set<string> | null): Ctn[] {
  const nums = [...new Set(rows.map((r) => r.no_carton))].sort((a, b) => a - b);
  return nums
    .map((n): Ctn => {
      const slots = rows.filter((r) => r.no_carton === n);
      const filled = sum(slots, (r) => Math.min(r.filled, r.qty));
      const target = sum(slots, (r) => r.qty);
      return {
        n,
        slots,
        filled,
        target,
        type: slots[0].tipe_pack,
        st:
          target > 0 && filled >= target
            ? "full"
            : filled > 0
              ? "part"
              : "empty",
      };
    })
    .filter((c) => !ws || c.slots.some((s) => ws.has(wsKey(s))));
}

/** Tab Karton (data asli): PO yang perlu perhatian + cari PO / WS / style -> grid karton per PO. */
export default function CartonTab({
  sel: sel0,
  onSel,
}: {
  sel: CtnSel | null;
  onSel: (s: CtnSel) => void;
}) {
  const [pos, setPos] = useState<Po[] | null>(null);
  const [cart, setCart] = useState<Record<string, PlRow[]>>({});
  const [error, setError] = useState("");
  const [f, setF] = useState<"all" | CtnState>("all");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<{ pk: string; n: number } | null>(null);

  // PO aktif (progress + input hari ini + daftar WS), diperbarui tiap 10 detik
  useEffect(() => {
    let live = true;
    const load = () =>
      api<{ rows: Po[] }>("/report/progress/pos")
        .then((res) => live && (setPos(res.rows), setError("")))
        .catch(
          (e) =>
            live &&
            setError(
              e instanceof Error ? e.message : "Gagal mengambil data PO",
            ),
        );
    void load();
    const id = window.setInterval(load, 10_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, []);

  const all = pos ?? [];
  const noIn = all
    .filter((p) => notFull(p) && !p.today)
    .sort((a, b) => sd(a) - sd(b));
  const urg = all
    .filter((p) => sd(p) <= 7 && notFull(p))
    .sort((a, b) => sd(a) - sd(b));
  // pilihan default: PO paling dekat shipment yang belum full
  const def = urg[0] ?? all[0];
  const valid =
    sel0 && (sel0.k !== "po" || all.some((p) => poKey(p) === sel0.v))
      ? sel0
      : null;
  const sel: CtnSel | null = valid ?? (def ? { k: "po", v: poKey(def) } : null);
  const groups = groupsOf(sel, all);
  const need = groups.map(([p]) => poKey(p));
  const needKey = need.join("\u0002");

  // isi karton tiap PO yang ditampilkan, diperbarui tiap 10 detik
  useEffect(() => {
    if (!needKey) return;
    let live = true;
    const keys = needKey.split("\u0002");
    const load = () =>
      Promise.all(
        keys.map((k) => {
          const [po, dest] = k.split("\u0001");
          return api<{ rows: PlRow[] }>(
            `/report/progress/cartons?po=${encodeURIComponent(po)}&dest=${encodeURIComponent(dest)}`,
          ).then((r) => [k, r.rows] as const);
        }),
      )
        .then(
          (xs) =>
            live &&
            (setCart((o) => ({ ...o, ...Object.fromEntries(xs) })),
            setError("")),
        )
        .catch(
          (e) =>
            live &&
            setError(
              e instanceof Error ? e.message : "Gagal mengambil data karton",
            ),
        );
    void load();
    const id = window.setInterval(load, 10_000);
    return () => {
      live = false;
      window.clearInterval(id);
    };
  }, [needKey]);

  const qq = q.trim().toLowerCase();
  const hits =
    qq && pos
      ? buildIndex(all)
          .filter(
            (e) =>
              e.key.toLowerCase().includes(qq) ||
              e.t.toLowerCase().includes(qq),
          )
          .slice(0, 8)
      : [];
  const pick = (s: CtnSel) => {
    onSel(s);
    setQ("");
  };
  const selLbl = !sel
    ? "-"
    : sel.k === "po"
      ? "PO " + sel.v.split("\u0001")[0]
      : sel.k === "ws"
        ? "WS " + sel.v.replace("~", " · ")
        : "Style " + sel.v;

  const sections = groups.map(([p, ws]) => {
    const rows = cart[poKey(p)];
    return { p, ws, rows, cs: rows ? cartonsOf(rows, ws) : [] };
  });
  const allC = sections.flatMap((x) => x.cs);
  const cnt = (k: CtnState) => allC.filter((c) => c.st === k).length;
  const openSec = open && sections.find((x) => poKey(x.p) === open.pk);
  const openC = openSec?.cs.find((c) => c.n === open?.n);

  const chip = (p: Po, extra: ReactNode) => (
    <button
      key={poKey(p)}
      type="button"
      onClick={() => pick({ k: "po", v: poKey(p) })}
      className="flex items-center gap-1 rounded-lg border border-line bg-white px-2 py-1 text-xs whitespace-nowrap hover:border-pri"
    >
      <b>{p.po}</b>
      {extra}
    </button>
  );
  const hp = (p: Po) => (p.tgl_shipment ? <HPill n={sd(p)} /> : null);

  return (
    <>
      {error && <div className={ERR}>{error}</div>}
      <div className="grid shrink-0 grid-cols-1 gap-2 md:grid-cols-2">
        <div className="rounded-xl border border-[#f6d6d6] bg-[#fff4f4] p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink">
            ⚠ Belum ada input hari ini{" "}
            <span className="text-[11px] font-semibold text-mute">{noIn.length} PO</span>
          </div>
          <div className="flex max-h-[68px] flex-wrap gap-1.5 overflow-auto">
            {noIn.map((p) =>
              chip(
                p,
                <>
                  {hp(p)}{" "}
                  <small className="text-mute">{pct(p.packed, p.order)}%</small>
                </>,
              ),
            )}
            {pos && !noIn.length && (
              <em className="text-xs text-mute">
                Semua PO aktif sudah ada input hari ini
              </em>
            )}
            {!pos && (
              <>
                <Loading text="" className="p-1 text-pri" />
                <span className="flex gap-1.5">
                  {[56, 72, 64, 80].map((w) => (
                    <Skeleton
                      key={w}
                      className="h-[26px] rounded-lg!"
                      style={{ width: w }}
                    />
                  ))}
                </span>
              </>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-[#f5e2bf] bg-[#fff8ec] p-2.5">
          <div className="mb-1.5 flex items-center gap-1.5 text-xs font-bold text-ink">
            ⏰ Mendekati shipment (≤ H-7) belum full{" "}
            <span className="text-[11px] font-semibold text-mute">
              {urg.length} PO
            </span>
          </div>
          <div className="flex max-h-[68px] flex-wrap gap-1.5 overflow-auto">
            {urg.map((p) =>
              chip(
                p,
                <>
                  {hp(p)}{" "}
                  <small className="text-bad">−{fmt(p.order - p.packed)}</small>
                </>,
              ),
            )}
            {pos && !urg.length && (
              <em className="text-xs text-mute">Tidak ada</em>
            )}
            {!pos && (
              <>
                <Loading text="" className="p-1 text-pri" />
                <span className="flex gap-1.5">
                  {[56, 72, 64, 80].map((w) => (
                    <Skeleton
                      key={w}
                      className="h-[26px] rounded-lg!"
                      style={{ width: w }}
                    />
                  ))}
                </span>
              </>
            )}
          </div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2.5">
        <div className="relative w-[340px] max-w-full">
          <SearchInput
            value={q}
            onChange={setQ}
            placeholder="Cari PO, worksheet, atau style…"
            className="h-[38px] w-full"
            inputClassName="w-full"
          />
          {qq && (
            <div className="absolute top-[42px] right-0 left-0 z-20 overflow-hidden rounded-xl border border-line bg-white shadow-[0_8px_24px_rgba(30,40,70,.14)]">
              {hits.map((e) => (
                <button
                  key={e.k + e.v}
                  type="button"
                  onMouseDown={(ev) => {
                    ev.preventDefault();
                    pick(e);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-soft"
                >
                  <span
                    className="rounded-md px-1.5 py-px text-[10px] font-bold"
                    style={{ background: KC[e.k][0], color: KC[e.k][1] }}
                  >
                    {KN[e.k]}
                  </span>
                  <b className="whitespace-nowrap">{e.t}</b>
                  <small className="truncate text-mute">{e.s}</small>
                </button>
              ))}
              {!hits.length && (
                <div className="p-3 text-center text-xs text-mute">
                  Tidak ditemukan
                </div>
              )}
            </div>
          )}
        </div>
        <span className="text-xs text-ink2">
          Menampilkan: <b className="text-ink">{selLbl}</b>
        </span>
        <div className="ml-auto">
          <FilterSegment
            value={f}
            onChange={setF}
            options={[
              { key: "all", label: "Semua", count: allC.length },
              { key: "full", label: "Full", count: cnt("full") },
              { key: "part", label: "Sebagian", count: cnt("part") },
              { key: "empty", label: "Belum", count: cnt("empty") },
            ]}
          />
        </div>
      </div>

      <Scroll className="flex flex-col gap-3">
        {sections.map(({ p, ws, rows, cs }) => {
          const shown = cs.filter((c) => f === "all" || c.st === f);
          const slots = cs
            .flatMap((c) => c.slots)
            .filter((s) => !ws || ws.has(wsKey(s)));
          const pk = sum(slots, (s) => Math.min(s.filled, s.qty));
          const tt = sum(slots, (s) => s.qty);
          const multi = p.items.length > 1;
          return (
            <div key={poKey(p)}>
              <div className="sticky top-0 z-[2] mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 bg-white text-xs text-ink2">
                <b className="text-[13px] text-ink [overflow-wrap:anywhere]">
                  PO {p.po}
                </b>
                {ws ? (
                  p.items
                    .filter((w) => ws.has(wsKey(w)))
                    .map((w) => (
                      <span key={wsKey(w)} className="flex items-center gap-1">
                        <ColorDot color={colorHex(w.color)} size={7} /> WS{" "}
                        {w.ws} · {w.color}
                      </span>
                    ))
                ) : (
                  <span>{p.items.length} WS</span>
                )}
                {p.dest && <span>✈ {p.dest}</span>}
                {p.tgl_shipment && (
                  <span className="flex items-center gap-1">
                    {shipLabel(p.tgl_shipment)}{" "}
                    <HPill n={sd(p)} done={!notFull(p)} />
                  </span>
                )}
                <span className="num ml-auto">
                  <b className="text-ink">{fmt(pk)}</b>/{fmt(tt)} pcs ·{" "}
                  {pct(pk, tt)}%
                </span>
              </div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(64px,1fr))] gap-[7px] p-[3px]">
                {shown.map((c) => (
                  <button
                    key={c.n}
                    type="button"
                    title={c.type}
                    onClick={() => setOpen({ pk: poKey(p), n: c.n })}
                    className={cn(
                      "relative flex h-[52px] flex-col items-center justify-center overflow-hidden rounded-[10px] border-[1.5px] text-[13.5px] leading-[1.15] font-bold",
                      c.st === "full" &&
                        "border-[#c6e7da] bg-[#e8f6f0] text-[#2f9e84]",
                      c.st === "part" &&
                        "border-[#f5e0bb] bg-[#fff7ea] text-[#9a6a1d]",
                      c.st === "empty" &&
                        "border-[#e6e9ef] bg-[#fafbfc] text-ink2",
                    )}
                  >
                    #{c.n}
                    <small className="text-[9.5px] font-semibold opacity-80">
                      {c.st === "full"
                        ? "✓ full"
                        : c.filled
                          ? `${c.filled}/${c.target}`
                          : "kosong"}
                    </small>
                    {multi && (
                      <span className="mt-0.5 flex justify-center gap-0.5">
                        {[...new Set(c.slots.map((s) => s.color))].map((w) => (
                          <span
                            key={w}
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ background: colorHex(w) }}
                          />
                        ))}
                      </span>
                    )}
                    {c.st === "part" && (
                      <i
                        className="absolute bottom-0 left-0 h-1 bg-[#efb45f]"
                        style={{ width: `${pct(c.filled, c.target)}%` }}
                      />
                    )}
                  </button>
                ))}
                {rows && !shown.length && (
                  <div className="col-span-full p-5 text-center text-mute">
                    Tidak ada karton di filter ini
                  </div>
                )}
                {!rows && <CartonGridSkeleton n={16} />}
              </div>
            </div>
          );
        })}
        {pos && !sections.length && (
          <div className="p-[30px] text-center text-mute">Tidak ada PO</div>
        )}
        {!pos && !error && <CartonGridSkeleton />}
      </Scroll>

      {openSec && openC && (
        <CartonModal p={openSec.p} c={openC} onClose={() => setOpen(null)} />
      )}
    </>
  );
}
