import {PhotoEditor} from "./Avatar";
import { useState, useEffect } from "react";
import { api, useApp, Form, Field, Status } from "./shared";
import { ShieldCheck } from "lucide-react";
export function Verification() {
  const { me, refresh, logout } = useApp(),
    [v, set] = useState(),
    [msg, say] = useState(""),
    [busy, lock] = useState(false);
  const load = () =>
    api("verification")
      .then(set)
      .catch((e) => say(e.message));
  useEffect(() => {
    load();
  }, []);
  async function send() {
    lock(true);
    try {
      const x = await api("verification/send", {});
      say(
        x.demo
          ? "Demo mode · Check the local server terminal for your code."
          : "Check your email for a code. It expires in 10 minutes.",
      );
    } catch (e) {
      say(e.message);
    } finally {
      lock(false);
    }
  }
  return (
    <div className="wrap page narrow">
      <PhotoEditor />
      <section className="card pad">
        <ShieldCheck color="#095ebc" />
        <h2>Verify your {me.role} account</h2>
        <p>{me.user.email}</p>
        {v && (
          <>
            <Status value={v.status} />
            {v.reviewNote && <p>Review note · {v.reviewNote}</p>}
            {!v.emailVerified ? (
              <>
                <p>Confirm your email before uploading documents.</p>
                <button disabled={busy} onClick={send}>
                  Send verification code
                </button>
                <Form
                  button="Verify email"
                  submit={async (b) => {
                    await api("verification/confirm", b);
                    say("Email verified");
                    await load();
                  }}
                >
                  <Field
                    name="code"
                    label="Six-digit code"
                    pattern="[0-9]{6}"
                    inputMode="numeric"
                  />
                </Form>
              </>
            ) : v.submission ? (
              <div className="info">
                Your documents are waiting for administrator review.{" "}
                {me.role === "doctor" &&
                  !v.hospitalConfirmed &&
                  "Your hospital must also confirm your affiliation."}
              </div>
            ) : (
              <>
                <p>
                  Upload one PDF, JPG or PNG per item, up to 1,200 KB each. Hide
                  unrelated numbers and details. Use fictional files during
                  testing.
                </p>
                <Form
                  button="Submit for review"
                  submit={async (b) => {
                    const f = new FormData();
                    v.required.forEach((_, i) =>
                      f.append("proof", b["file" + i]),
                    );
                    f.append("consent", b.consent);
                    await api("verification", f);
                    say("Documents submitted.");
                    await load();
                  }}
                >
                  {v.required.map((label, i) => (
                    <Field
                      key={label}
                      type="file"
                      name={"file" + i}
                      label={label}
                      accept="image/jpeg,image/png,application/pdf"
                    />
                  ))}
                  <label className="consent">
                    <input
                      type="checkbox"
                      required
                      name="consent"
                      value="yes"
                    />{" "}
                    I authorise HospiCare administrators to review these files
                    for account verification. Files are removed from the active
                    account after a decision.
                  </label>
                </Form>
              </>
            )}
          </>
        )}
        {msg && <p role="status">{msg}</p>}
        <div className="filters">
          <button
            className="outline"
            onClick={async () => {
              await refresh();
              await load();
            }}
          >
            Refresh status
          </button>
          <button className="plain" onClick={logout}>
            Sign out
          </button>
        </div>
      </section>
    </div>
  );
}
