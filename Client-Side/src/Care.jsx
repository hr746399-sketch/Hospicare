import { useState } from "react";
import { Link } from "react-router-dom";
import { api, useApp, Field, Form, Title, Empty } from "./shared";
import { Cards } from "./Explore";
import { NearMe } from "./components/Home/Sections/Header";
export function Care() {
  const {
    me: { user: u },
    data,
    refresh,
    show,
    paths,
  } = useApp();
  const [role, change] = useState(u.need || "hospital");
  const [city, choose] = useState(u.city || "");
  const [speciality, filter] = useState(u.speciality || "");
  const clinical = ["doctor", "hospital"].includes(role);
  const items = data[role].filter((x) => {
    const h =
      role === "doctor" ? data.hospital.find((h) => h._id === x.hospitalId) : x;
    return (
      (!city || h?.city === city) &&
      (!clinical ||
        !speciality ||
        (role === "hospital"
          ? data.doctor.some(
              (d) => d.hospitalId === x._id && d.speciality === speciality,
            )
          : x.speciality === speciality))
    );
  });
  const cities = [
    ...new Set(
      [...data.hospital, ...data.lab, ...data.ngo]
        .map((h) => h.city)
        .filter(Boolean),
    ),
  ];
  const query = new URLSearchParams({
    city,
    speciality: clinical ? speciality : "",
  });
  return (
    <section className="care">
      <h2>What do you need, {u.fullName.split(" ")[0]}?</h2>
      <div className="filters">
        {Object.entries({
          hospital: "Find a hospital",
          doctor: "See a specialist",
          lab: "Book a lab test",
          ngo: "Community support",
        }).map(([key, label]) => (
          <button
            key={key}
            className={role === key ? "" : "outline"}
            onClick={() => change(key)}
          >
            {label}
          </button>
        ))}
      </div>
      <form
        className="filters"
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api(
              "preferences",
              { need: role, city, speciality: clinical ? speciality : "" },
              "PUT",
            );
            await refresh();
            show("Preferences saved.");
          } catch (e) {
            show(e.message);
          }
        }}
      >
        <select
          aria-label="Preferred city"
          value={city}
          onChange={(e) => choose(e.target.value)}
        >
          <option value="">All cities</option>
          {cities.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        {clinical && (
          <select
            aria-label="Preferred speciality"
            value={speciality}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">All specialities</option>
            {[...new Set(data.doctor.map((d) => d.speciality))].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
        {role === "hospital" && <NearMe go />}
        <button>Save preferences</button>
      </form>
      <Title to={paths[role] + "?" + query}>Your matches</Title>
      {items.length ? (
        <Cards
          role={role}
          items={items.slice(0, 3)}
          speciality={clinical ? speciality : ""}
        />
      ) : (
        <Empty>No matches. Try another city or speciality.</Empty>
      )}
    </section>
  );
}
