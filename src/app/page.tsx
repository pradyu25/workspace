import Link from "next/link";

export default function Home() {
  return (
    <main className="min-h-screen bg-[#f6f7fb]">
      <section className="mx-auto grid min-h-screen max-w-[1440px] grid-cols-1 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="flex flex-col justify-between px-6 py-8 sm:px-12 lg:px-16 lg:py-12">
          <Link href="/" className="flex items-center gap-3" aria-label="Orbit Workspace home">
            <span className="grid h-10 w-10 place-items-center rounded-xl bg-[#5d5fef] text-sm font-bold text-white shadow-[0_10px_30px_rgba(93,95,239,.28)]">O</span>
            <span className="text-lg font-semibold tracking-tight">Orbit Workspace</span>
          </Link>
          <div className="max-w-xl py-16 lg:py-8">
            <p className="mb-5 text-sm font-semibold uppercase tracking-[0.18em] text-[#5d5fef]">One place for every team</p>
            <h1 className="text-5xl font-semibold leading-[1.05] tracking-[-0.055em] text-[#192238] sm:text-6xl">
              Move work forward, together.
            </h1>
            <p className="mt-7 max-w-lg text-lg leading-8 text-[#667085]">
              Plan projects, coordinate people, and keep decisions, tasks, and communication connected.
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <a href="/workspace" className="rounded-xl bg-[#5d5fef] px-5 py-3 text-sm font-semibold text-white shadow-[0_12px_24px_rgba(93,95,239,.22)] hover:bg-[#4d4fd8]">
                Open workspace
              </a>
              <a href="/login" className="rounded-xl border border-[#dfe3ec] bg-white px-5 py-3 text-sm font-semibold text-[#344054] hover:border-[#cfd4df]">
                Sign in
              </a>
            </div>
          </div>
          <p className="text-xs text-[#98a2b3]">Secure multi-tenant collaboration</p>
        </div>
        <div className="hidden items-center p-8 lg:flex">
          <div className="relative h-[calc(100vh-64px)] w-full overflow-hidden rounded-[28px] bg-[#171a2d] p-8 shadow-2xl">
            <div className="absolute -right-20 -top-20 h-72 w-72 rounded-full bg-[#6c6ff2]/30 blur-3xl" />
            <div className="absolute bottom-12 left-16 h-52 w-52 rounded-full bg-[#2eaec8]/20 blur-3xl" />
            <div className="relative grid h-full grid-cols-[56px_1fr] overflow-hidden rounded-2xl border border-white/10 bg-white/[0.04]">
              <div className="border-r border-white/10 p-3">
                {[0, 1, 2, 3].map((item) => (
                  <div key={item} className={`mb-3 h-8 w-8 rounded-lg ${item === 0 ? "bg-[#7778f6]" : "bg-white/10"}`} />
                ))}
              </div>
              <div className="p-6">
                <div className="mb-8 flex items-center justify-between">
                  <div>
                    <div className="h-2 w-16 rounded bg-white/20" />
                    <div className="mt-3 h-5 w-36 rounded bg-white/80" />
                  </div>
                  <div className="h-9 w-9 rounded-full bg-[#f4bd68]" />
                </div>
                <div className="grid grid-cols-3 gap-4">
                  {["Backlog", "In progress", "Done"].map((column, index) => (
                    <div key={column} className="rounded-xl bg-white/[0.06] p-3">
                      <div className="mb-4 flex items-center gap-2 text-[11px] font-medium text-white/70">
                        <span className={`h-2 w-2 rounded-full ${index === 0 ? "bg-[#a5a7e8]" : index === 1 ? "bg-[#f4bd68]" : "bg-[#74c7a2]"}`} />
                        {column}
                      </div>
                      {[0, 1, 2].slice(0, index === 2 ? 2 : 3).map((card) => (
                        <div key={card} className="mb-3 rounded-lg border border-white/[0.07] bg-white/[0.07] p-3">
                          <div className="mb-3 h-2 w-10 rounded bg-white/20" />
                          <div className="h-2 w-full rounded bg-white/70" />
                          <div className="mt-2 h-2 w-4/5 rounded bg-white/30" />
                          <div className="mt-4 h-6 w-6 rounded-full bg-white/20" />
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
