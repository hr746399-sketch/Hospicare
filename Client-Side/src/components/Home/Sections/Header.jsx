import { useState } from "react";
import { useApp } from "../../../shared";
import { LocateFixed, MapPin, Search } from "lucide-react";
export function distance(a, b) {
  if (!a || !Number.isFinite(b.latitude) || !Number.isFinite(b.longitude))
    return null;
  const rad = Math.PI / 180;
  const n =
    Math.sin(((b.latitude - a.latitude) * rad) / 2) ** 2 +
    Math.cos(a.latitude * rad) *
      Math.cos(b.latitude * rad) *
      Math.sin(((b.longitude - a.longitude) * rad) / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(Math.min(1, n)));
}
export function NearMe({ go = false }) {
  const { nav, setPosition } = useApp(),
    [msg, say] = useState("");
  function locate() {
    if (!navigator.geolocation) return say("Use city search on this device.");
    say("Locating…");
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPosition({ latitude: coords.latitude, longitude: coords.longitude });
        say("");
        if (go) nav("/hospitals?near=1");
      },
      () => say("Location unavailable. Choose a city instead."),
      { timeout: 9000, maximumAge: 120000 },
    );
  }
  return (
    <div>
      <button className="outline near-me-btn" type="button" onClick={locate}>
        <LocateFixed size={17} />
        Near me
      </button>
      {msg && <small role="status">{msg}</small>}
    </div>
  );
}
export default function Header() {
  const { nav, data, paths } = useApp();
  return (
    <section className="cityHero">
      <div className="wrap">
        <h1 className="header-title">
          Search Doctor, <em>Make an Appointment</em>
        </h1>
        <p>
          Find a hospital near you, explore its specialists and choose a time.
        </p>
        <form
          className="search-box1"
          onSubmit={(e) => {
            e.preventDefault();
            const b = Object.fromEntries(new FormData(e.currentTarget));
            const type=["orphanage","old-age-home"].includes(b.role)?b.role:"";
            nav(
              paths[type?"ngo":b.role] +
                "?" +
                new URLSearchParams({ q: b.q, city: b.city, ...(type?{type}:{}) }),
            );
          }}
        >
          <label>
            <MapPin size={19} />
            <select name="city" aria-label="Select city">
              <option value="">All cities</option>
              {[
                ...new Set(
                  [...data.hospital, ...data.lab, ...data.ngo]
                    .map((h) => h.city)
                    .filter(Boolean),
                ),
              ].map((city) => (
                <option key={city}>{city}</option>
              ))}
            </select>
          </label>
          <NearMe go />
          <select aria-label="Find" name="role">
            <option value="hospital">Hospitals</option>
            <option value="doctor">Doctors</option>
            <option value="lab">Lab tests</option>
            <option value="ngo">All NGOs</option>
            <option value="orphanage">Orphanages</option>
            <option value="old-age-home">Old Age Homes</option>
          </select>
          <input
            name="q"
            aria-label="Search"
            placeholder="Name, speciality or service"
          />
          <button>
            <Search size={18} /> Search
          </button>
        </form>
      </div>
      <img className="skyline" src="/search-bg.png" alt="" />
      <img src="/ambulance.gif" className="ambulance-img" alt="" />
    </section>
  );
}
