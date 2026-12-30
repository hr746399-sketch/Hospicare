import { useState, useEffect } from "react";
import { api } from "../../Client-Side/src/shared";
const types = {
  patient: ["Photo ID"],
  doctor: ["Medical registration", "Degree", "Photo ID"],
  lab: ["Lab licence", "Signatory ID"],
  hospital: ["Hospital registration", "Signatory ID"],
  ngo: ["NGO registration", "Signatory ID"],
};
export function Review({ x, role, act }) {
  const status = x.verificationStatus || x.approvalStatus;
  const approved = status === "Approved" && x.reviewPassed,
    patient = role === "patient";
  const [note, set] = useState(""),
    [reviewed, tick] = useState(false);
  const decision = (status) =>
    act(
      "accounts/" + role + "/" + x._id,
      { status, note, reviewed, submission: x.submission },
      "PUT",
    );
  return (
    <div>
      <p>
        {x.emailVerified ? "Email confirmed" : "Email confirmation outstanding"}
        {role === "doctor" &&
          (x.hospitalConfirmed
            ? " · Affiliation confirmed"
            : " · Awaiting hospital confirmation")}
      </p>
      {x.latitude != null && (
        <p>
          Coordinates · {x.latitude}, {x.longitude}
        </p>
      )}
      {x.reviewNote && <p>Previous note · {x.reviewNote}</p>}
      {x.submission && (
        <>
          <div className="filters">
            {types[role].map((label, i) => (
              <a
                key={label}
                href={
                  "/api/admin/evidence/" +
                  role +
                  "/" +
                  x._id +
                  "/" +
                  x.submission +
                  "/" +
                  i
                }
                download
              >
                {label} ↓
              </a>
            ))}
          </div>
          <label className="consent">
            <input
              type="checkbox"
              checked={reviewed}
              onChange={(e) => tick(e.target.checked)}
            />
            I checked these documents against the applicant and verified the
            applicable registration with its issuer.
          </label>
        </>
      )}
      {!x.submission && !approved ? (
        <small>Waiting for document submission</small>
      ) : (
        <>
          <label>
            Review note shared with applicant
            <input
              value={note}
              maxLength={400}
              onChange={(e) => set(e.target.value)}
              placeholder="Record checks or explain corrections"
            />
          </label>
          <div className="filters">
            {!approved && (
              <button
                disabled={
                  !note.trim() ||
                  !reviewed ||
                  (role === "doctor" && !x.hospitalConfirmed)
                }
                onClick={() => decision("Approved")}
              >
                Approve
              </button>
            )}
            <button
              className="outline"
              disabled={!note.trim()}
              onClick={() => {
                if (confirm("Confirm account decision?"))
                  decision(
                    approved && patient
                      ? x.disabled
                        ? "Approved"
                        : "Blocked"
                      : "Rejected",
                  );
              }}
            >
              {approved
                ? patient
                  ? x.disabled
                    ? "Unblock"
                    : "Block"
                  : "Revoke listing"
                : "Return for correction"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
export function Audit() {
  const [list, set] = useState([]),
    [error, fail] = useState("");
  useEffect(() => {
    api("audit")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  return (
    <>
      {error ||
        (!list.length
          ? "No review history yet."
          : list.map((x) => (
              <article className="card pad" key={x._id}>
                <strong>
                  {x.role} · {x.decision}
                </strong>
                <p>{x.note}</p>
                <small>
                  {new Date(x.createdAt).toLocaleString()} · Account {x.account}{" "}
                  · Reviewer {x.reviewer}
                </small>
              </article>
            )))}
    </>
  );
}
