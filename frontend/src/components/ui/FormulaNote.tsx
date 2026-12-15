/** Kotak keterangan rumus (garis putus-putus). */
export default function FormulaNote({ children }: { children: string }) {
  return <div className="mb-2.5 rounded-[10px] border border-dashed border-line bg-soft px-2.5 py-[7px] text-[11.5px] text-ink2">{children}</div>
}
