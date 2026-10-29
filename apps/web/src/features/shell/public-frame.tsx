export function Brand() {
  return <div className="brand" aria-label="BIQUEDIR"><span className="brand-mark" aria-hidden="true">B</span>BIQUEDIR</div>;
}

export function PublicFrame({ children }: { children: React.ReactNode }) {
  return <main className="shell"><Brand />{children}<footer>Organization management with BIQUEDIR</footer></main>;
}
