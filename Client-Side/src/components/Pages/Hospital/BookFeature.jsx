import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { api, Empty, dateAt } from "../../../shared";
import { Portrait } from "../../../Explore";
export default function BookFeature({ id, doctors, initial }) {
  const [speciality, choose] = useState(initial),
    [date, setDate] = useState(dateAt(1)),
    [slots, set] = useState(null),
    [available, toggle] = useState(false),
    [retry, reload] = useState(0);
  useEffect(() => {
    let live = true;
    set(null);
    api("hospitals/" + id + "/availability?date=" + date)
      .then((v) => live && set(v))
      .catch(() => live && set(false));
    return () => {
      live = false;
    };
  }, [date, id, retry]);
  const list = doctors.filter(
    (d) =>
      (!speciality || d.speciality === speciality) &&
      (!available || slots?.[d._id]?.length),
  );
  return (
    <>
      <div className="filters">
        <label>
          Speciality
          <select value={speciality} onChange={(e) => choose(e.target.value)}>
            <option value="">All specialities</option>
            {[...new Set(doctors.map((x) => x.speciality))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </label>
        <label>
          Visit date · IST
          <input
            type="date"
            min={dateAt(0)}
            max={dateAt(30)}
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
        <label className="consent">
          <input
            type="checkbox"
            checked={available}
            onChange={(e) => toggle(e.target.checked)}
          />
          Only available doctors
        </label>
      </div>
      {slots === false ? (
        <button onClick={() => reload(retry + 1)}>Retry availability</button>
      ) : slots === null ? (
        <p>Checking availability…</p>
      ) : !list.length ? (
        <Empty>
          No matching specialists here. Try another date or speciality.
        </Empty>
      ) : (
        list.map((d) => (
          <article key={d._id} className="card bookingRow">
            <Portrait role="doctor" item={d} />
            <div>
              <Link to={"/details/doctor/" + d._id}>
                <h3>{d.name}</h3>
              </Link>
              <p>
                {d.speciality} · {d.qualification} · {d.experience} years
              </p>
              <strong>₹{d.consultationFee} per visit</strong>
              <div className="times">
                {slots[d._id]?.length
                  ? slots[d._id].map((t) => (
                      <Link
                        key={t}
                        className="btn outline"
                        to={
                          "/book/doctor/" +
                          d._id +
                          "?" +
                          new URLSearchParams({ date, time: t, hospital: id })
                        }
                      >
                        {t}
                      </Link>
                    ))
                  : "No slots for this date"}
              </div>
            </div>
          </article>
        ))
      )}
    </>
  );
}
