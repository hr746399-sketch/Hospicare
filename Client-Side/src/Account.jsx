import { Link, useSearchParams } from "react-router-dom";
import { api, useApp, Field, Form } from "./shared";
export function Account({ mode, provider = false }) {
  const [params, set] = useSearchParams(),
    { data, refresh, nav, show, admin } = useApp();
  const roles = ["doctor", "hospital", "lab", "ngo"];
  const r = admin ? "admin" : provider
    ? (roles.includes(params.get("role")) ? params.get("role") : "doctor")
    : "patient",
    prefix = provider ? "/provider" : "",
    reg = mode === "register",
    login = mode === "login";
  const next = params.get("next");
  const query =
    "?" + new URLSearchParams({ role: r, ...(next ? { next } : {}) });
  const submit = async (b) => {
    b.role = r;
    if (mode === "forgot") {
      await api("forgot", b);
      show("If registered, check your email for the code.");
      nav(prefix + "/reset" + query + "&email=" + encodeURIComponent(b.email));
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
    nav(prefix + "/login" + query);
  };
  return (
    <div className="wrap page auth">
      <div className="card pad">
        <h2>
          {
            {
              register: r === "patient" ? "Create patient account" : "Create account",
              login: r === "patient" ? "Patient sign in" : provider ? "Provider sign in" : "Welcome back",
              forgot: "Recover account",
              reset: "Reset password",
            }[mode]
          }
        </h2>
        {params.has("googleError") && (
          <p role="alert">
            Google sign-in failed. Use a registered Gmail or Workspace account
            for this account.
          </p>
        )}
        {login && data.googleEnabled && (
          <p>
            <a className="btn outline" href={"/api/google?role=" + r}>
              Continue with Google
            </a>
          </p>
        )}
        <Form
          button={
            {
              register: r === "ngo" ? "Submit listing" : "Register",
              login: "Sign in",
              forgot: "Email a code",
              reset: "Update password",
            }[mode]
          }
          submit={submit}
        >
          {provider && <Field
            name="role"
            label="Account type"
            options={roles.map((v) => [v, v === "ngo" ? "NGO" : v[0].toUpperCase() + v.slice(1)])}
            value={r}
            onChange={(e) => set({ role: e.target.value })}
          />}
          {reg && (
            <>
              <Field
                name="name"
                label={
                  ["hospital", "lab", "ngo"].includes(r)
                    ? "Organisation name"
                    : "Full name"
                }
              />
              <Field name="phone" type="tel" pattern="[+]?[0-9]{10,15}" />
            </>
          )}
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
          {reg && (
            <>
              {r === "admin" && (
                <Field
                  name="secret"
                  type="password"
                  label="First admin setup secret"
                />
              )}
              {["doctor", "hospital", "lab", "ngo"].includes(r) && (
                <Field name="registrationNumber" />
              )}
              {["hospital", "lab", "ngo"].includes(r) && (
                <>
                  <Field name="address" />
                  <Field name="city" />
                  {r !== "ngo" && <Field name="state" />}
                </>
              )}
              {r === "ngo" && <Field name="about" type="area" />}
              {r === "doctor" && (
                <>
                  <Field
                    name="hospitalId"
                    label="Hospital"
                    options={data.hospital.map((h) => [
                      h._id,
                      h.hospitalName + " · " + h.city,
                    ])}
                  />
                  <Field name="speciality" />
                  <Field name="qualification" />
                  <Field
                    name="experience"
                    label="Years of experience"
                    type="number"
                    min="0"
                  />
                  <Field name="consultationFee" type="number" min="0" />
                </>
              )}
              {r === "hospital" && (
                <>
                  <Field name="hospitalType" />
                  <small>
                    Enter the map coordinates of your hospital entrance to
                    enable nearby search.
                  </small>
                  <Field
                    name="latitude"
                    type="number"
                    min="-90"
                    max="90"
                    step="any"
                  />
                  <Field
                    name="longitude"
                    type="number"
                    min="-180"
                    max="180"
                    step="any"
                  />
                  <Field name="contactPersonName" />
                  <Field name="services" optional />
                </>
              )}
              {r === "lab" && (
                <Field name="testsAvailable" label="Tests (comma separated)" />
              )}
              {r !== "admin" && (
                <small>
                  After sign-in, verify your email and submit documents for
                  approval.
                </small>
              )}
            </>
          )}
        </Form>
        {login && (
          <p>
            <Link to={prefix + "/forgot" + query}>Forgot password?</Link>
          </p>
        )}
        <p>
          <Link to={prefix + (login ? "/register" : "/login") + query}>
            {login ? "Create an account" : "Back to sign in"}
          </Link>
        </p>
      </div>
    </div>
  );
}
