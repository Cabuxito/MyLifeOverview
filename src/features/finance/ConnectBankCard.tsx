/** Shown until a bank is connected. The connection itself arrives with the `bank` Edge Function. */
export function ConnectBankCard() {
  return (
    <section className="mx-5 rounded-3xl border border-cyan/30 bg-surface p-5">
      <p className="text-4xl" aria-hidden="true">
        🏦
      </p>
      <h2 className="mt-3 font-display text-xl font-bold">Conecta tu cuenta de Nordea</h2>
      <p className="mt-2 text-sm text-muted">
        MyLife leerá tu saldo y tus movimientos (solo lectura) para mostrarte en qué gastas, ayudarte con un presupuesto mensual
        y darte XP cuando ahorras.
      </p>
      <ol className="mt-4 space-y-2 text-sm">
        <li className="flex gap-3">
          <span className="font-bold text-cyan">1</span> Pulsa «Conectar Nordea» y se abrirá Safari.
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-cyan">2</span> Autoriza el acceso con MitID.
        </li>
        <li className="flex gap-3">
          <span className="font-bold text-cyan">3</span> Vuelve a MyLife: tus movimientos aparecerán aquí.
        </li>
      </ol>
      <button
        type="button"
        disabled
        className="mt-5 w-full rounded-2xl bg-cyan py-3.5 font-semibold text-bg disabled:opacity-40"
      >
        Conectar Nordea
      </button>
      <p className="mt-2 text-center text-xs text-muted">Disponible muy pronto.</p>
    </section>
  )
}
