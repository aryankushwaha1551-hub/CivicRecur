const supportEmail = import.meta.env.VITE_SUPPORT_EMAIL?.trim() ?? '';
const hasSupportEmail = /^[a-z0-9._+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(supportEmail);

export function PolicyLinks() {
  return (
    <nav className="policy-links" aria-label="Legal">
      <a href="/privacy">Privacy Policy</a>
      <a href="/terms">Terms of Service</a>
    </nav>
  );
}

function ProjectContact() {
  return <a href={`mailto:${supportEmail}`}>{supportEmail}</a>;
}

export function PoliciesView({ page }: { page: 'privacy' | 'terms' }) {
  const title = page === 'privacy' ? 'Privacy Policy' : 'Terms of Service';
  return (
    <div className="landing-shell">
      <header className="topbar">
        <div className="topbar-left">
          <div className="brand-mark" aria-hidden="true">CR</div>
          <strong>CivicRecur</strong>
        </div>
        <a className="btn btn-sm" href="/">Back to CivicRecur</a>
      </header>
      <main className="landing-main policy-main">
        <article className="card policy-article">
          <header>
            <h1 className="page-title">{title}</h1>
            <p className="page-subtitle">CivicRecur is an independent prototype. It is not an official government grievance portal.</p>
          </header>
          {page === 'privacy' ? <PrivacyPolicy /> : <TermsOfService />}
        </article>
        <PolicyLinks />
      </main>
    </div>
  );
}

function PrivacyPolicy() {
  return (
    <>
      <section>
        <h2 className="card-title">Sign-in and account data</h2>
        <p>Google sign-in is optional. CivicRecur requests the <code>openid</code>, <code>email</code>, and <code>profile</code> scopes. Google can share your account identifier, email address and basic profile information such as your name and profile picture with Supabase Auth. CivicRecur uses this information to sign you in and associate your account with your submissions. The app does not request access to your Gmail, Drive or contacts.</p>
        <p>Supabase Auth also manages email and password accounts. The browser stores a session so you can stay signed in. Officer access requires a separate membership check.</p>
      </section>
      <section>
        <h2 className="card-title">Complaints, storage and hosting</h2>
        <p>When you submit a complaint from your signed-in account, Supabase stores the complaint text, district, category, area, reference number, status and submission time with your account ID. Authorized officers can review complaints and change their status. Supabase records who changed the status and when. Please avoid names, exact addresses, phone numbers and other sensitive details in complaint text.</p>
        <p>Vercel hosts the site and API. Vercel and Supabase process requests and may record technical information such as IP addresses and request logs. CivicRecur’s generation limits use a keyed digest of the request IP address for public AI requests. The public demo uses synthetic data. Files imported for local analysis and complaints entered in the citizen demo are processed separately in the browser.</p>
      </section>
      <section>
        <h2 className="card-title">Gemini processing</h2>
        <p>When live AI analysis is available and requested, the server sends excerpts and reference IDs from the bundled synthetic dataset to Google Gemini. Account information from Google sign-in, signed-in complaints and locally imported files are excluded from these requests. Gemini suggestions are unverified and may be inaccurate.</p>
      </section>
      <section>
        <h2 className="card-title">Account deletion and privacy requests</h2>
        {hasSupportEmail
          ? <p>To request account or complaint deletion, email <ProjectContact /> from the address associated with your account. Include the type of request and leave out complaint details, passwords and sign-in codes.</p>
          : <p>A private support address for account deletion and privacy requests is pending for this preview. Keep account and complaint details out of public posts.</p>}
        <p>CivicRecur handles requests manually. After verifying ownership, the maintainers can review deletion of your Supabase Auth account and linked complaint records. Removing the login alone does not remove linked records. The maintainers can explain which records need to be resolved first and any limits on removal from backups or provider logs.</p>
        <p>You can also remove CivicRecur’s Google access from <a href="https://myaccount.google.com/connections">your Google Account connections</a>. Revoking Google access does not delete the records stored by CivicRecur.</p>
      </section>
    </>
  );
}

function TermsOfService() {
  return (
    <>
      <section>
        <h2 className="card-title">Using the prototype</h2>
        <p>CivicRecur demonstrates complaint submission and analysis. Submitting a complaint here does not file it with a government office or start an official resolution process. Use the relevant official service to file a real grievance, and contact emergency services for urgent help.</p>
      </section>
      <section>
        <h2 className="card-title">Submissions and accounts</h2>
        <p>Submit only information you are allowed to share. Avoid personal information about yourself or others. Do not impersonate anyone, submit abusive or unlawful material, or attempt to access other users’ accounts or restricted areas. You are responsible for activity under your account and should sign out when using a shared device.</p>
      </section>
      <section>
        <h2 className="card-title">Results and availability</h2>
        <p>Analytics and AI suggestions are for demonstration and review. They can be incomplete or wrong and should be checked before anyone acts on them. The maintainers may change, suspend or retire the prototype. CivicRecur does not promise availability, a response to a submission or a resolution.</p>
      </section>
      <section>
        <h2 className="card-title">Privacy and contact</h2>
        <p>Read the <a href="/privacy">Privacy Policy</a> for information about sign-in, storage, AI processing and account deletion.</p>
        {hasSupportEmail && <p>For questions about these terms, email <ProjectContact />.</p>}
      </section>
    </>
  );
}
