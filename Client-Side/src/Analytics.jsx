import { useState } from "react";
import { Empty, Title } from "./shared";
export default function Analytics({ visits }) {
  const [month, set] = useState("");
  const selected = visits.filter((v) => v.appointmentDate.startsWith(month));
  const group = (fn) =>
    Object.entries(
      selected.reduce((acc, v) => {
        const key = fn(v);
        acc[key] = (acc[key] || 0) + 1;
        return acc;
      }, Object.create(null)),
    ).sort((a, b) => b[1] - a[1]);
  const completed = selected.filter((v) => v.status === "Completed");
  return (
    <>
      <div className="filters">
        <label>
          Appointment month
          <input
            type="month"
            value={month}
            onChange={(e) => set(e.target.value)}
          />
        </label>
        <button className="outline" onClick={() => set("")}>
          All dates
        </button>
        <button onClick={() => print()}>Print / PDF</button>
      </div>
      {!selected.length ? (
        <Empty>No visits for this period.</Empty>
      ) : (
        <>
          <div className="grid stats">
            {[
              ["Total visits", selected.length],
              [
                "Unique patients",
                new Set(selected.map((v) => v.patientId?._id).filter(Boolean))
                  .size,
              ],
              [
                "Completed fees",
                "₹" +
                  completed
                    .reduce((sum, v) => sum + (v.fee || 0), 0)
                    .toLocaleString("en-IN"),
              ],
            ].map(([label, n]) => (
              <div className="card pad" key={label}>
                <small>{label}</small>
                <h2>{n}</h2>
              </div>
            ))}
          </div>
          <p>
            Fees reflect completed consultations. Payments are settled at the
            facility.
          </p>
          {["Status", "Services"].map((name, i) => (
            <section key={name}>
              <Title>{name}</Title>
              {group(
                i
                  ? (v) => v.test || v.doctorId?.speciality || "Other"
                  : (v) => v.status,
              ).map(([key, n]) => (
                <div className="metric" key={key}>
                  <b>{key}</b>
                  <progress value={n} max={selected.length} />
                  <span>{n}</span>
                </div>
              ))}
            </section>
          ))}
        </>
      )}
    </>
  );
}
