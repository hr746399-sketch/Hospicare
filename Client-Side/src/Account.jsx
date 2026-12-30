import { Link, useSearchParams } from "react-router-dom";
import { apiRoot, api, useApp, Field, Form } from "./shared";
export function Account({ mode }) {
  const [params] = useSearchParams();
  const {data, refresh, nav, show} = useApp();
  const reg = mode === "register", login = mode === "login";
  const next = params.get("next");
  const query = next ? "?" + new URLSearchParams({next}) : "";
  const submit = async (b) => {
    b.role = "patient";
    if (mode === "forgot") {
      await api("forgot", b);
      show("If registered, check your email for the code.");
      nav("/reset" + query + (query ? "&" : "?") + "email=" + encodeURIComponent(b.email));
      return;
    }
    await api(mode, b);
    if (login) {
      await refresh();
      nav(next && /^\/(book|details)\//.test(next) ? next : "/dashboard");
      return;
    }
    show(
      reg
        ? "Registered. Sign in to continue verification."
        : "Password updated. Please sign in.",
    );
    nav("/login" + query);
  };
  return (
    <div className="wrap page auth">
      <div className="card pad">
        <h2>
          {
            {
              register: "Create patient account",
              login: "Patient sign in",
              forgot: "Recover account",
              reset: "Reset password",
            }[mode]
          }
        </h2>
        {params.has("googleError") && (
          <p role="alert">
            Google sign-in failed. Use a registered Gmail or Workspace account
            for your patient account.
          </p>
        )}
        {login && data.googleEnabled && (
          <p>
            <a className="btn outline" href={apiRoot + "google?role=patient"}>
              Continue with Google
            </a>
          </p>
        )}
        <Form
          button={
            {
              register: "Register",
              login: "Sign in",
              forgot: "Email a code",
              reset: "Update password",
            }[mode]
          }
          submit={submit}
        >
          {reg && <>
            <Field name="name" label="Full name" />
            <Field name="phone" type="tel" pattern="[+]?[0-9]{10,15}" />
          </>}
          <Field
            name="email"
            type="email"
            defaultValue={params.get("email") || ""}
          />
          {mode === "reset" && <Field name="code" label="Email code" />}
          {mode !== "forgot" && (
            <Field
              name="password"
              type="password"
              autoComplete={login ? "current-password" : "new-password"}
              label={
                login
                  ? "Password"
                  : "Password · 10+ characters, A–Z, a–z and 0–9"
              }
            />
          )}
          {reg && <small>After sign-in, verify your email and submit documents for approval.</small>}
        </Form>
        {login && (
          <p>
            <Link to={"/forgot" + query}>Forgot password?</Link>
          </p>
        )}
        <p>
          <Link to={login ? "/register" + query : "/login" + query}>
            {login ? "Create an account" : "Back to sign in"}
          </Link>
        </p>
      </div>
    </div>
  );
}
