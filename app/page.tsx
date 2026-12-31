import { Workspace } from "@/components/Workspace";

export default function Home() {
  return (
    <>
      <header>
        <div className="eyebrow">Client relations / Product lab</div>
        <h1>
          CRM Workspace <span className="version"> / 04.0</span>
        </h1>
        <small>Independent B2B concept • Synthetic data only • Elham Afsari</small>
      </header>
      <main>
        <div className="intro">
          <div>
            <h2>Business overview</h2>
            <p>Manage relationships, track conversations and stay ahead of follow-ups.</p>
          </div>
          <span className="demo">● DEMO WORKSPACE</span>
        </div>
        <Workspace />
      </main>
    </>
  );
}
